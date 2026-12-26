// Версия SW: при её повышении ротируются кэши static/pages/rsc (см. CACHE_* ниже)
// v31: HTML-навигация была Stale-While-Revalidate. v58: снова Network-First с таймаутом — SWR при каждом
// заходе сначала показывал страницу прошлого визита (после деплоя мелькала старая версия сайта).
// v105: синхронизация build-id с сервером (автосброс устаревших HTML/RSC/чанков при деплое),
// кэширование RSC-переходов с защитой по состоянию роутера, прогрев чанков HTML и честный offline fallback.
const SW_VERSION = '172';

// Нативное приложение (Capacitor) регистрирует SW с ?app=1: там он только кэширует картинки для офлайна.
// Пуши приложения нативные (FCM через @capacitor/push-notifications), web-push и его скрипты не нужны.
// Файлы самого приложения лежат в APK (https://localhost) — их обходит правило localhost ниже.
const IS_NATIVE_APP_SW = new URL(self.location.href).searchParams.get('app') === '1';

if (!IS_NATIVE_APP_SW) {
  importScripts("https://www.gstatic.com/firebasejs/12.4.0/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/12.4.0/firebase-messaging-compat.js");

  firebase.initializeApp({
    apiKey: "AIzaSyASzxKce3_K8UU0tq-Z6FP_9XIP4v491Rw",
    authDomain: "ancial-notification.firebaseapp.com",
    projectId: "ancial-notification",
    messagingSenderId: "952168193669",
    appId: "1:952168193669:web:6b238d3552d90280cfd3ec"
  });

  const messaging = firebase.messaging();

  // Rich-пуш: заголовок — имя актёра, иконка — его аватар, картинка — превью, tag — группа уведомления
  // (новые события группы обновляют одно окно, а не затирают чужие). Поля приходят из notify_dispatch().
  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = data.title || 'Zypo';
    const options = {
      body: data.body || 'Новое уведомление',
      icon: data.icon || '/img/zypo/logo-rounded.webp',
      badge: '/img/zypo/logo-rounded.webp',
      tag: data.tag || ('n' + (data.notification_id || Date.now())),
      renotify: Boolean(data.tag),
      data: {
        url: data.click_action || self.location.origin + '/',
        notificationId: data.notification_id || ''
      }
    };
    if (data.image) options.image = data.image;
    return self.registration.showNotification(title, options);
  });

  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const notificationData = event.notification.data || {};
    const urlToOpen = notificationData.url || self.location.origin + '/';
    // Нажали — значит прочитано: помечаем на сервере (best-effort, куки сайта уходят вместе с запросом).
    if (notificationData.notificationId) {
      event.waitUntil(
        fetch('/api/V2/user/Notifications.php', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'action=mark_read&id=' + encodeURIComponent(notificationData.notificationId)
        }).catch(() => null)
      );
    }
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            return client.focus().then(() => client.navigate(urlToOpen));
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
    );
  });
}

// ─── OFFLINE CACHING ────────────────────────────────────────────────────────

const CACHE_STATIC = `ancial-static-v${SW_VERSION}`;
const CACHE_PAGES = `ancial-pages-v${SW_VERSION}`;
const CACHE_RSC = `ancial-rsc-v${SW_VERSION}`;
const CACHE_META = 'ancial-meta-v1';
const CACHE_IMAGES = 'ancial-images-v1';
const CACHE_API = 'ancial-api-v1';

const META_BUILD_KEY = '/__sw_meta/build_id';

/** Soft cap for image cache entries (FIFO trim). Keeps phones from filling storage. */
const IMAGE_CACHE_MAX_ENTRIES = 280;

const CACHEABLE_API_PATHS = [];

// App shell — манифесты, иконки
const PRECACHE_STATIC = [
  '/manifest.webmanifest',
  '/icons.svg',
  '/img/branding/pulse.svg',
  '/img/zypo/logo-rounded.webp',
];

const ROUTE_LABELS = [
  ['/', 'Главная'],
  ['/feed', 'Лента'],
  ['/messages', 'Чаты'],
  ['/friends', 'Друзья'],
  ['/groups', 'Сообщества'],
  ['/notifications', 'Уведомления'],
  ['/pulse', 'Pulse'],
  ['/pulse/my', 'Моя музыка'],
  ['/pulse/library', 'Библиотека'],
  ['/wallet', 'Кошелёк'],
  ['/apps', 'Приложения'],
  ['/cinema', 'Кино'],
  ['/settings', 'Настройки'],
  ['/settings/cache', 'Кэш'],
];

let activeBuildId = null;
let buildSyncQueue = Promise.resolve();

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeUrlPathAndSearch(rawUrl) {
  try {
    const url = new URL(String(rawUrl), self.location.origin);
    url.searchParams.delete('_sw');
    return url.pathname + url.search;
  } catch {
    return String(rawUrl || '/');
  }
}

function normalizeNavCacheRequest(request) {
  try {
    const raw = typeof request === 'string' ? request : request.url;
    const url = new URL(raw, self.location.origin);
    if (url.searchParams.has('_sw')) {
      url.searchParams.delete('_sw');
      return new Request(url.pathname + url.search, { method: 'GET' });
    }
  } catch {
    // ignore
  }
  return request;
}

function extractBuildInfoFromHtml(html) {
  if (!html) return { buildId: null, assetUrls: [] };

  let buildId = null;
  const metaMatch =
    html.match(/<meta[^>]+name=["']zypo-build["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']zypo-build["']/i);
  if (metaMatch && metaMatch[1]) {
    const candidate = metaMatch[1].trim();
    if (candidate) buildId = candidate;
  }

  const assetSet = new Set();
  const assetRegex = /(?:src|href)=["'](\/_next\/static\/[^"'#]+)["']/gi;
  let match;
  while ((match = assetRegex.exec(html)) !== null) {
    if (match[1]) {
      assetSet.add(match[1]);
    }
  }
  const assetUrls = Array.from(assetSet);

  if (!buildId && assetUrls.length > 0) {
    const coreAssets = assetUrls
      .filter((u) => /\/_next\/static\/(?:css\/|chunks\/(?:webpack|main-app|app\/layout|framework))/.test(u))
      .sort();
    if (coreAssets.length > 0) {
      buildId = `assets:${coreAssets.join('|')}`;
    }
  }

  return { buildId, assetUrls };
}

async function readStoredBuildId() {
  if (activeBuildId) return activeBuildId;
  try {
    const metaCache = await caches.open(CACHE_META);
    const res = await metaCache.match(META_BUILD_KEY);
    if (res) {
      const value = (await res.text()).trim();
      if (value) {
        activeBuildId = value;
        return value;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function writeStoredBuildId(buildId) {
  activeBuildId = buildId;
  try {
    const metaCache = await caches.open(CACHE_META);
    await metaCache.put(
      META_BUILD_KEY,
      new Response(buildId, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }),
    );
  } catch {
    // ignore
  }
}

async function purgeStaleBuildCaches(keepPageKey, keepAssetUrls) {
  try {
    const pageCache = await caches.open(CACHE_PAGES);
    const pageKeys = await pageCache.keys();
    await Promise.all(
      pageKeys.map((req) => {
        const keyPath = normalizeUrlPathAndSearch(req.url);
        if (keepPageKey && keyPath === keepPageKey) return undefined;
        return pageCache.delete(req);
      }),
    );
  } catch {
    // ignore
  }

  try {
    await caches.delete(CACHE_RSC);
  } catch {
    // ignore
  }

  try {
    const keepSet = new Set((keepAssetUrls || []).map((u) => new URL(u, self.location.origin).pathname));
    const staticCache = await caches.open(CACHE_STATIC);
    const staticKeys = await staticCache.keys();
    await Promise.all(
      staticKeys.map((req) => {
        const pathname = new URL(req.url).pathname;
        if (pathname.startsWith('/_next/static/') && !keepSet.has(pathname)) {
          return staticCache.delete(req);
        }
        return undefined;
      }),
    );
  } catch {
    // ignore
  }
}

function syncServerBuildFromHtml(html, currentPageUrlKey, notifyClients = true) {
  const { buildId, assetUrls } = extractBuildInfoFromHtml(html);

  const run = buildSyncQueue.then(async () => {
    if (!buildId) {
      return { buildId: await readStoredBuildId(), changed: false, assetUrls };
    }

    const stored = await readStoredBuildId();
    if (!stored) {
      await writeStoredBuildId(buildId);
      return { buildId, changed: false, assetUrls };
    }

    // A fallback asset signature must never replace a known explicit build ID.
    if (stored === buildId || (buildId.startsWith('assets:') && !stored.startsWith('assets:'))) {
      return { buildId: stored, changed: false, assetUrls };
    }

    await writeStoredBuildId(buildId);
    await purgeStaleBuildCaches(currentPageUrlKey, assetUrls);

    if (notifyClients) {
      try {
        const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of windowClients) {
          client.postMessage({ type: 'BUILD_UPDATED', buildId });
        }
      } catch {
        // ignore
      }
    }

    return { buildId, changed: true, assetUrls };
  });

  buildSyncQueue = run.catch(() => null);
  return run;
}

// Несколько прогреваемых страниц часто ссылаются на один и тот же чанк.
const warmingChunks = new Map();
function warmChunk(staticCache, raw) {
  if (warmingChunks.has(raw)) return warmingChunks.get(raw);
  const job = (async () => {
    const u = new URL(raw, self.location.origin);
    const req = new Request(u.pathname + u.search, { credentials: 'same-origin' });
    if (await staticCache.match(req)) return;
    const res = await fetch(req);
    if (isCacheableResponse(res)) await staticCache.put(req, res);
  })().finally(() => warmingChunks.delete(raw));
  warmingChunks.set(raw, job);
  return job;
}

async function warmStaticAssets(assetUrls) {
  if (!Array.isArray(assetUrls) || assetUrls.length === 0) return;
  try {
    const staticCache = await caches.open(CACHE_STATIC);
    const candidates = assetUrls.filter((raw) => {
      try {
        const u = new URL(raw, self.location.origin);
        return u.origin === self.location.origin && u.pathname.startsWith('/_next/static/');
      } catch {
        return false;
      }
    });

    const BATCH_SIZE = 5;
    for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
      const batch = candidates.slice(i, i + BATCH_SIZE);
      await Promise.allSettled(batch.map(raw => warmChunk(staticCache, raw)));
    }
  } catch {
    // ignore
  }
}

async function handleFreshHtmlResponse(responseClone) {
  try {
    const contentType = responseClone.headers.get('Content-Type') || '';
    if (!contentType.includes('text/html')) return;
    const html = await responseClone.text();
    const { buildId, assetUrls } = extractBuildInfoFromHtml(html);
    const knownBuild = await readStoredBuildId();
    // A navigation can be cached or routed to a different build at the edge.
    // Only the explicit root check may publish a build change.
    if (buildId && knownBuild && buildId !== knownBuild) return;
    await warmStaticAssets(assetUrls);
  } catch {
    // ignore
  }
}

function offlineShellHtml(requestedPath = '/', availablePaths = []) {
  const cachedSet = new Set(availablePaths);
  const availableLinks = ROUTE_LABELS.filter(([href]) => cachedSet.has(href) && href !== requestedPath).slice(0, 8);

  const linksHtml = availableLinks.length > 0
    ? `<span class="label">Доступно офлайн</span><div class="links">${availableLinks
      .map(([href, label]) => `<a class="link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`)
      .join('')}</div>`
    : '';

  return new Response(
    `<!doctype html><html lang="ru"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"/>
<meta name="theme-color" content="#000000"/>
<title>Zypo — Нет сети</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;background:#000;color:#fff;font-family:system-ui,-apple-system,sans-serif}
  .wrap{min-height:100%;display:flex;align-items:center;justify-content:center;padding:12px}
  .card{width:100%;max-width:420px;background:#18181b;border:1px solid rgba(82,82,91,.3);border-radius:24px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}
  .icon{width:64px;height:64px;border-radius:9999px;background:#27272a;border:1px solid rgba(82,82,91,.3);display:flex;align-items:center;justify-content:center}
  .icon svg{width:32px;height:32px;fill:none;stroke:#a1a1aa;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .title{font-size:20px;font-weight:700;color:#fff;margin:0}
  .desc{font-size:14px;line-height:1.4;color:#a1a1aa;margin:0}
  .label{font-size:12px;color:#71717a;margin-top:12px}
  .links{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
  .link{padding:8px 12px;border-radius:9999px;background:#27272a;border:1px solid rgba(82,82,91,.3);color:#f4f4f5;font-size:14px;text-decoration:none;transition:transform .3s,background .3s}
  .link:active,.btn:active{transform:scale(.95)}
  .actions{display:flex;gap:12px;width:100%;margin-top:12px}
  .btn{flex:1;cursor:pointer;padding:10px 16px;border-radius:9999px;border:1px solid rgba(82,82,91,.3);background:#7e22ce;color:#fafafa;font-size:16px;font-weight:600;transition:transform .3s,background .3s}
  .btn:hover{background:#6b21a8}
  .btn-sec{background:#27272a}
  .btn-sec:hover{background:#3f3f46}
</style>
</head><body>
  <div class="wrap">
    <div class="card">
      <div class="icon">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.8a15 15 0 0 1 4.2-2.6"/><path d="M10.7 5.1A15 15 0 0 1 22 8.8"/><path d="M5 12.9a10 10 0 0 1 5.2-2.7"/><path d="M13.9 10.3A10 10 0 0 1 19 12.9"/><path d="M12 20h.01"/></svg>
      </div>
      <h1 class="title">Нет сети</h1>
      <p class="desc">Страница откроется, когда вернётся интернет.</p>
      ${linksHtml}
      <div class="actions">
        <button class="btn btn-sec" type="button" onclick="history.back()">Назад</button>
        <button class="btn" type="button" onclick="location.reload()">Повторить</button>
      </div>
    </div>
  </div>
  <script>
    window.addEventListener('online', function () {
      location.reload();
    });
  </script>
</body></html>`,
    {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    },
  );
}

function precacheList(cacheName, urls) {
  return caches.open(cacheName).then((cache) =>
    Promise.all(
      urls.map((url) =>
        cache.add(url).catch(() => {
          // ignore individual failures (route may 404 on first deploy)
        }),
      ),
    ),
  );
}

// ─── Install ─────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  // skipWaiting сразу: новый SW активируется без кнопки «Обновить»
  event.waitUntil(
    precacheList(CACHE_STATIC, PRECACHE_STATIC).then(() => self.skipWaiting()),
  );
});

// ─── Activate ────────────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  const allowed = [CACHE_STATIC, CACHE_PAGES, CACHE_RSC, CACHE_META, CACHE_IMAGES, CACHE_API];
  event.waitUntil(
    caches.keys()
      .then((names) =>
        Promise.all(
          names.map((n) => (!allowed.includes(n)) ? caches.delete(n) : undefined),
        ),
      )
      // Сбрасываем сохранённый build_id старого SW, чтобы новая версия не залипала на старом кэше.
      .then(() => caches.open(CACHE_META).then((c) => c.delete(META_BUILD_KEY)).catch(() => { }))
      .then(() => { activeBuildId = null; })
      // clients.claim: новый SW сразу контролирует все вкладки
      .then(() => self.clients.claim())
      .then(() => (IS_NATIVE_APP_SW ? undefined : checkServerBuildOnce())),
  );
});

async function warmUrlEntry(rawUrl, { onlyIfMissing = false } = {}) {
  try {
    const url = new URL(String(rawUrl), self.location.origin);
    if (url.origin !== self.location.origin) return;
    url.searchParams.delete('_sw');

    const normalizedPath = url.pathname + url.search;
    const req = new Request(normalizedPath, { credentials: 'same-origin' });
    const path = url.pathname;
    const isImage =
      /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/i.test(path) ||
      path.includes('/includes/img/');
    const isStatic =
      path.startsWith('/_next/static/') ||
      path.startsWith('/img/') ||
      path.startsWith('/fonts/') ||
      path.startsWith('/includes/') ||
      /\.(js|css|woff2?|ico)(\?|$)/i.test(path);

    if (isImage) {
      const imageCache = await caches.open(CACHE_IMAGES);
      if (onlyIfMissing && (await imageCache.match(req))) return;
      const res = await fetch(req);
      if (!isCacheableResponse(res)) return;
      await imageCache.put(req, res.clone());
      await trimImageCache(imageCache);
      return;
    }

    if (isStatic) {
      const staticCache = await caches.open(CACHE_STATIC);
      if (onlyIfMissing && (await staticCache.match(req))) return;
      const res = await fetch(req);
      if (!isCacheableResponse(res)) return;
      await staticCache.put(req, res.clone());
      return;
    }

    const pageCache = await caches.open(CACHE_PAGES);
    if (onlyIfMissing) {
      const existing = await pageCache.match(req);
      if (existing) {
        const knownBuild = await readStoredBuildId();
        const existingHtml = await existing.clone().text().catch(() => '');
        const existingInfo = extractBuildInfoFromHtml(existingHtml);
        if (existingInfo.buildId && (!knownBuild || existingInfo.buildId === knownBuild)) {
          await warmStaticAssets(existingInfo.assetUrls);
          return;
        }
      }
    }

    const res = await fetch(new Request(normalizedPath, { cache: 'no-store', credentials: 'same-origin' }));
    if (!res || res.status !== 200 || res.redirected) return;
    const contentType = res.headers.get('Content-Type') || '';
    if (!contentType.includes('text/html')) return;

    const html = await res.clone().text();
    const { buildId, assetUrls } = extractBuildInfoFromHtml(html);
    const knownBuild = await readStoredBuildId();
    if (buildId && knownBuild && buildId !== knownBuild) return;
    await pageCache.put(req, res);
    await warmStaticAssets(assetUrls);
  } catch {
    // ignore warm failures
  }
}

async function checkServerBuild() {
  if (IS_NATIVE_APP_SW) return;
  try {
    const res = await fetch(new Request('/', { cache: 'no-store', credentials: 'same-origin' }));
    if (!res || res.status !== 200 || res.redirected) return;
    const contentType = res.headers.get('Content-Type') || '';
    if (!contentType.includes('text/html')) return;

    const html = await res.clone().text();
    const { changed, assetUrls } = await syncServerBuildFromHtml(html, '/', true);
    const pageCache = await caches.open(CACHE_PAGES);
    if (changed) warmAttemptAt.clear();
    if (changed || !(await pageCache.match('/'))) {
      await pageCache.put(new Request('/', { method: 'GET' }), res);
    }
    await warmStaticAssets(assetUrls);
  } catch {
    // ignore offline check failures
  }
}

const warmingUrls = new Map();
const warmAttemptAt = new Map();
function warmUrlOnce(rawUrl, onlyIfMissing) {
  let url;
  try { url = new URL(rawUrl, self.location.origin); } catch { return; }
  if (url.origin !== self.location.origin) return;
  const key = normalizeUrlPathAndSearch(url.href);
  const active = warmingUrls.get(key);
  if (active) return active;
  const now = Date.now();
  if (now - (warmAttemptAt.get(key) ?? -Infinity) < 30_000) return;
  warmAttemptAt.delete(key);
  warmAttemptAt.set(key, now);
  if (warmAttemptAt.size > 256) warmAttemptAt.delete(warmAttemptAt.keys().next().value);

  const work = warmUrlEntry(key, { onlyIfMissing }).finally(() => warmingUrls.delete(key));
  warmingUrls.set(key, work);
  return work;
}

let buildCheck = null;
let lastBuildCheckAt = -Infinity;
function checkServerBuildOnce() {
  if (buildCheck) return buildCheck;
  const now = Date.now();
  if (now - lastBuildCheckAt < 10_000) return Promise.resolve();
  lastBuildCheckAt = now;
  buildCheck = checkServerBuild().finally(() => { buildCheck = null; });
  return buildCheck;
}

// Клиент: SKIP_WAITING | WARM_URLS | CHECK_BUILD
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CHECK_BUILD') {
    event.waitUntil(checkServerBuildOnce());
    return;
  }

  if (data.type === 'WARM_URLS' && Array.isArray(data.urls)) {
    if (IS_NATIVE_APP_SW) return;
    const onlyIfMissing = data.onlyIfMissing === true;
    event.waitUntil(
      (async () => {
        const urls = [...new Set(data.urls.filter((url) => typeof url === 'string'))].slice(0, 40);
        const CONCURRENCY = 3;
        for (let i = 0; i < urls.length; i += CONCURRENCY) {
          const chunk = urls.slice(i, i + CONCURRENCY);
          await Promise.all(chunk.map((rawUrl) => warmUrlOnce(rawUrl, onlyIfMissing)));
        }
      })(),
    );
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isCacheableResponse(response) {
  return Boolean(response && (response.status === 200 || response.status === 0));
}

function saveToCache(cacheName, request, response) {
  if (isCacheableResponse(response)) {
    caches.open(cacheName)
      .then(async (c) => {
        await c.put(request, response.clone());
        if (cacheName === CACHE_IMAGES) {
          await trimImageCache(c);
        }
      })
      .catch(() => { });
  }
}

function deleteFromCache(cacheName, request) {
  return caches.open(cacheName)
    .then((c) => c.delete(request))
    .catch(() => false);
}

/** FIFO trim: drop oldest keys when over IMAGE_CACHE_MAX_ENTRIES */
async function trimImageCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= IMAGE_CACHE_MAX_ENTRIES) return;
    const overflow = keys.length - IMAGE_CACHE_MAX_ENTRIES;
    await Promise.all(keys.slice(0, overflow).map((req) => cache.delete(req)));
  } catch {
    // ignore
  }
}

function simpleHash(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildRscCacheRequest(request) {
  try {
    const url = new URL(request.url);
    url.searchParams.delete('_rsc');
    url.searchParams.delete('_sw');
    const nextUrl = request.headers.get('Next-Url') || '';
    const stateTree = request.headers.get('Next-Router-State-Tree') || '';
    url.searchParams.set('__sw_ctx', simpleHash(`${nextUrl}|${stateTree}`));
    return new Request(url.pathname + url.search, { method: 'GET' });
  } catch {
    return request;
  }
}

function networkFirstRsc(event, cacheName) {
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cacheKeyReq = buildRscCacheRequest(event.request);
    try {
      const res = await fetch(event.request);
      if (res && res.status === 200) {
        const contentType = res.headers.get('Content-Type') || '';
        if (!contentType.includes('text/html')) {
          await cache.put(cacheKeyReq, res.clone());
        }
      }
      if (res && res.status >= 500) {
        throw new Error('Server error ' + res.status);
      }
      return res;
    } catch {
      const cached = await cache.match(cacheKeyReq);
      if (cached) return cached;
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
}

/** Сколько ждём сеть при обычной HTML-навигации, прежде чем показать кэш (медленная связь). */
const NAVIGATION_TIMEOUT_MS = 5000;

/**
 * Network-First для HTML-навигации: онлайн всегда свежий HTML (после деплоя не мелькает прошлая версия
 * страницы и нет ссылок на удалённые чанки). При явной перезагрузке (Reload/F5) не отдаём кэш по таймауту.
 * Кэш — только когда сети нет, сервер отдал 5xx или обычная навигация дольше NAVIGATION_TIMEOUT_MS;
 * при показе кэша фоново проверяем свежий билд на сервере.
 * Нет ни сети, ни кэша — offlineFallback.
 */
function networkFirstNavigation(event, cacheName, offlineFallback) {
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cacheKeyReq = typeof normalizeNavCacheRequest === 'function'
      ? normalizeNavCacheRequest(event.request)
      : event.request;
    const isReload = Boolean(event.request && typeof event.request === 'object' && event.request.cache === 'reload');
    const network = fetch(event.request).then((res) => {
      if (res && typeof res.status === 'number' && res.status >= 500) {
        throw new Error('Server error ' + res.status);
      }
      if (isCacheableResponse(res)) {
        cache.put(cacheKeyReq, res.clone());
        if (typeof handleFreshHtmlResponse === 'function' && typeof event.waitUntil === 'function') {
          event.waitUntil(handleFreshHtmlResponse(res.clone()));
        }
      }
      return res;
    });
    try {
      if (isReload) {
        return await network;
      }
      return await Promise.race([
        network,
        new Promise((_, reject) => setTimeout(() => reject(new Error('navigation timeout')), NAVIGATION_TIMEOUT_MS)),
      ]);
    } catch {
      const cached = await cache.match(cacheKeyReq);
      if (cached) {
        if (typeof event.waitUntil === 'function') {
          event.waitUntil(network.catch(() => null));
          if (typeof checkServerBuildOnce === 'function') {
            event.waitUntil(checkServerBuildOnce());
          }
        }
        return cached;
      }
      try {
        return await network;
      } catch {
        return offlineFallback ? offlineFallback(event.request) : new Response('', { status: 503, statusText: 'Offline' });
      }
    }
  })());
}

/** Stale-While-Revalidate: мгновенно из кэша + фоновое обновление */
function staleWhileRevalidate(event, cacheName) {
  event.respondWith(
    caches.open(cacheName).then((cache) =>
      cache.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then(async (res) => {
            if (isCacheableResponse(res)) {
              await cache.put(event.request, res.clone());
              if (cacheName === CACHE_IMAGES) {
                await trimImageCache(cache);
              }
            } else if (res && res.status === 404) {
              // Пропавший ассет — вычищаем, чтобы не отдавать «зомби»
              await cache.delete(event.request);
            }
            return res;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }
        return networkFetch.then((res) => res || new Response('', { status: 504, statusText: 'Gateway Timeout' }));
      })
    )
  );
}

/** Cache-First для изображений: если в кэше есть — отдаём мгновенно (0ms),
 *  без постоянного фонового перезапроса сети, чтобы картинки не моргали.
 *  Для mode: 'cors' (чтение пикселей обложки в canvas) никогда не отдаём opaque-ответ (status 0),
 *  иначе браузер роняет запрос с net::ERR_FAILED. */
function cacheFirstImages(event, cacheName) {
  const needsCors = event.request.mode === 'cors';
  const bypassCache = event.request.cache === 'no-store' || event.request.cache === 'reload';
  event.respondWith(
    caches.open(cacheName).then((cache) =>
      cache.match(event.request).then((cached) => {
        const cachedOpaque = Boolean(cached && (cached.type === 'opaque' || cached.status === 0));
        if (cached && !bypassCache && !(needsCors && cachedOpaque)) {
          return cached;
        }

        return fetch(event.request)
          .then(async (res) => {
            const resOpaque = res.type === 'opaque' || res.status === 0;
            if (isCacheableResponse(res) && !(needsCors && resOpaque)) {
              await cache.put(event.request, res.clone());
              await trimImageCache(cache);
            }
            return res;
          })
          .catch(() => (cached && !needsCors ? cached : new Response('', { status: 504, statusText: 'Gateway Timeout' })));
      })
    )
  );
}

// За короткую серию переходов достаточно одной фоновой проверки каждого хеша.
const staticCheckedAt = new Map();
function shouldCheckStatic(url) {
  const now = Date.now();
  if (now - (staticCheckedAt.get(url) || 0) < 300000) return false;
  staticCheckedAt.delete(url);
  staticCheckedAt.set(url, now);
  if (staticCheckedAt.size > 512) staticCheckedAt.delete(staticCheckedAt.keys().next().value);
  return true;
}

/**
 * Cache-First для hashed /_next/static (immutable по URL).
 * Если в кэше есть — отдаём сразу (офлайн + скорость).
 * Если нет — сеть, кладём в кэш.
 * Если сеть 404 — чистим кэш и отдаём 404 (клиент сделает hard-reload за новым HTML).
 */
function cacheFirstHashedStatic(event, cacheName) {
  event.respondWith(
    caches.open(cacheName).then((cache) =>
      cache.match(event.request).then((cached) => {
        if (cached) {
          if (!shouldCheckStatic(event.request.url)) return cached;
          // Фоново обновим; 404 → удалим. Обязательно в event.waitUntil,
          // чтобы SW не завершился до записи в кэш.
          event.waitUntil(
            fetch(event.request)
              .then((res) => {
                if (res && res.status === 404) {
                  return cache.delete(event.request);
                } else if (isCacheableResponse(res)) {
                  const etag = res.headers.get('etag');
                  if (etag && cached.headers.get('etag') === etag) return;
                  return cache.put(event.request, res);
                }
              })
              .catch(() => { })
          );
          return cached;
        }

        return fetch(event.request)
          .then((res) => {
            if (res && res.status === 404) {
              cache.delete(event.request);
              return res;
            }
            if (isCacheableResponse(res)) {
              cache.put(event.request, res.clone());
            }
            return res;
          })
          .catch(() => new Response('', { status: 504, statusText: 'Gateway Timeout' }));
      })
    )
  );
}

/**
 * Network-First для прочих static (img/, fonts, /includes/) с 404-eviction.
 * Онлайн — свежие файлы; офлайн — кэш.
 */
function networkFirstStatic(event, cacheName) {
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.status === 404) {
          deleteFromCache(cacheName, event.request);
        } else if (isCacheableResponse(res)) {
          saveToCache(cacheName, event.request, res);
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((cached) =>
          cached || new Response('', { status: 404 })
        )
      )
  );
}

async function navigationOfflineFallback(request) {
  const pageCache = await caches.open(CACHE_PAGES);
  let reqUrl = null;
  try {
    reqUrl = request ? new URL(typeof request === 'string' ? request : request.url, self.location.origin) : null;
  } catch {
    reqUrl = null;
  }

  const pathname = reqUrl?.pathname || '/';
  const candidates = [];

  // 1. Точный путь без query (например /feed?topic=music → /feed, /friends?tab=requests → /friends)
  candidates.push(pathname);
  if (pathname.length > 1 && pathname.endsWith('/')) {
    candidates.push(pathname.slice(0, -1));
  } else if (pathname.length > 1) {
    candidates.push(`${pathname}/`);
  }

  // 2. Catch-all оболочки, которые читают параметры из URL на клиенте
  if (pathname.startsWith('/messages/') && !pathname.startsWith('/messages/invite/')) {
    candidates.push('/messages');
  }
  if (pathname.startsWith('/pay/')) {
    candidates.push('/pay');
  }

  for (const path of candidates) {
    const hit = await pageCache.match(path);
    if (hit) return hit;
  }

  // Никогда не подменяем /messages или /feed главной страницей '/':
  // показываем честный офлайн-экран со списком реально сохранённых разделов.
  let availablePaths = [];
  try {
    const keys = await pageCache.keys();
    availablePaths = keys.map((req) => new URL(req.url).pathname);
  } catch {
    availablePaths = [];
  }

  return offlineShellHtml(pathname, availablePaths);
}

// ─── Fetch ───────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Только GET
  if (req.method !== 'GET') return;

  // Разработка (localhost/127.0.0.1) — не кэшируем, чтобы HMR работал
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return;

  // Firebase, Google APIs, External Cinema CDNs — пропускаем без кэша
  if (
    url.hostname.includes('firebase') ||
    url.hostname.includes('googleapis') ||
    url.hostname.includes('firebaseio') ||
    url.hostname.includes('gstatic.com') ||
    url.hostname.includes('yandex.net') ||
    url.hostname.includes('factorios.live') ||
    url.hostname.includes('cdnhubstream.pro')
  ) return;

  // ── 0. Избранные API-эндпоинты → Stale-While-Revalidate ─────────────────
  if (!IS_NATIVE_APP_SW && CACHEABLE_API_PATHS.some((p) => url.pathname === p || url.pathname.endsWith(p))) {
    staleWhileRevalidate(event, CACHE_API);
    return;
  }

  // Бэкенд PHP/V2 API (динамические данные — кэшируются в localStorage)
  if (url.pathname.includes('/V2/') || url.pathname.includes('/api/V2/')) return;

  // Next RSC / data payloads (SPA-переходы по Link):
  // В онлайне — всегда сеть + сохранение в CACHE_RSC под контекстом роутера;
  // В офлайне — отдаём сохранённый payload или 504 (Next переключит на HTML из CACHE_PAGES).
  const isRscRequest =
    url.searchParams.has('_rsc') ||
    req.headers.get('RSC') === '1' ||
    url.pathname.includes('/_next/data/');

  if (isRscRequest) {
    if (IS_NATIVE_APP_SW) return;
    const isPrefetch =
      req.headers.get('Next-Router-Prefetch') === '1' ||
      req.headers.has('Next-Router-Segment-Prefetch');
    if (isPrefetch) {
      event.respondWith(
        fetch(req).catch(() => new Response('', { status: 504, statusText: 'Offline' }))
      );
      return;
    }
    networkFirstRsc(event, CACHE_RSC);
    return;
  }

  // Аудио .mp3 — IndexedDB-плеер, HTTP Range не дружит с Cache API
  if (req.destination === 'audio' || url.pathname.endsWith('.mp3')) return;

  // ── 1. Изображения → Cache-First (0ms из кэша)
  const isImage =
    req.destination === 'image' ||
    url.pathname.includes('/includes/img/') ||
    url.pathname.startsWith('/_next/image') ||
    /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/.test(url.pathname);

  if (isImage) {
    cacheFirstImages(event, CACHE_IMAGES);
    return;
  }

  // В нативном приложении SW отвечает только за картинки.
  if (IS_NATIVE_APP_SW) return;

  // ── 2a. Hashed Next chunks/CSS → Cache-First (URL = content hash)
  // Это и скорость, и офлайн. 404 на сервере → eviction + клиентский hard-reload.
  if (url.pathname.startsWith('/_next/static/')) {
    cacheFirstHashedStatic(event, CACHE_STATIC);
    return;
  }

  // ── 2b. Прочие static (img public, fonts, /includes/) → Network First + 404 eviction
  const isStaticAsset =
    url.pathname.startsWith('/img/') ||
    url.pathname.startsWith('/includes/') ||
    url.pathname.startsWith('/fonts/') ||
    /\.(js|css|woff2?|ico)(\?|$)/.test(url.pathname) ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('fonts.googleapis.com');

  if (isStaticAsset) {
    networkFirstStatic(event, CACHE_STATIC);
    return;
  }

  // ── 3. HTML-навигация — Network First (онлайн всегда свежий shell без мёртвых чанков)
  // Офлайн → кэш страницы → совместимая оболочка → честный offline screen
  const isNavigate = req.mode === 'navigate' || (req.headers.get('Accept') || '').includes('text/html');

  if (isNavigate) {
    networkFirstNavigation(event, CACHE_PAGES, (request) => navigationOfflineFallback(request));
  }
});
