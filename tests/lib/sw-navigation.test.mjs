import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// HTML-навигация в Service Worker — Network-First: онлайн всегда свежий HTML, кэш только без сети.
const src = fs.readFileSync(new URL('../../public/firebase-messaging-sw.js', import.meta.url), 'utf8');
const code = src.slice(src.indexOf('/** Сколько ждём сеть'), src.indexOf('/** Stale-While-Revalidate: мгновенно'));

function setup({ fetchImpl, cachedBody }) {
  const store = new Map();
  if (cachedBody) store.set('req', cachedBody);
  const caches = {
    open: async () => ({
      match: async () => (store.has('req') ? { body: store.get('req') } : undefined),
      put: (key, value) => store.set(`put:${key}`, value),
    }),
  };
  let result;
  const event = { request: 'req', respondWith: (promise) => { result = promise; }, waitUntil() {} };
  const handler = new Function('caches', 'fetch', 'isCacheableResponse', 'Response', `${code}; return networkFirstNavigation;`) (
    caches,
    fetchImpl,
    () => true,
    class { constructor(body, init) { this.body = body; this.status = init?.status; } },
  );
  return (fallback) => {
    handler(event, 'pages', fallback);
    return result;
  };
}

function loadSwOfflineHelpers(fetchImpl = async () => { throw new Error("unexpected fetch"); }) {
  const start = src.indexOf('const CACHE_STATIC =');
  const end = src.indexOf('// ─── Install');
  const helperCode = src.slice(start, end);
  const warmCode = src.slice(src.indexOf("async function warmUrlEntry"), src.indexOf("// Клиент: SKIP_WAITING"));

  const fallbackStart = src.indexOf('async function navigationOfflineFallback(request)');
  const fallbackEnd = src.indexOf('// ─── Fetch');
  const fallbackCode = src.slice(fallbackStart, fallbackEnd);

  const buckets = new Map();
  const postedMessages = [];

  const getBucket = (name) => {
    if (!buckets.has(name)) buckets.set(name, new Map());
    return buckets.get(name);
  };

  const toKey = (req) => {
    const raw = typeof req === 'string' ? req : req.url;
    return new URL(raw, 'https://zypo.cc').pathname + new URL(raw, 'https://zypo.cc').search;
  };

  const cachesMock = {
    open: async (name) => {
      const map = getBucket(name);
      return {
        match: async (req) => map.get(toKey(req)),
        put: async (req, res) => { map.set(toKey(req), res); },
        delete: async (req) => map.delete(toKey(req)),
        keys: async () => Array.from(map.keys()).map((k) => ({ url: `https://zypo.cc${k}` })),
      };
    },
    delete: async (name) => buckets.delete(name),
  };

  class MockResponse {
    constructor(body = '', init = {}) {
      this._body = String(body);
      this.status = init.status ?? 200;
      const hdrs = new Map(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      this._headers = init.headers;
      this.headers = { get: (k) => hdrs.get(String(k).toLowerCase()) ?? null };
    }
    async text() { return this._body; }
    clone() { return new MockResponse(this._body, { status: this.status, headers: this._headers }); }
  }

  class MockRequest {
    constructor(url) {
      this.url = new URL(url, 'https://zypo.cc').toString();
    }
  }

  const selfMock = {
    location: { origin: 'https://zypo.cc' },
    clients: {
      matchAll: async () => [{ postMessage: (msg) => postedMessages.push(msg) }],
    },
  };

  const fns = new Function(
    'SW_VERSION',
    'caches',
    'self',
    'Response',
    'Request',
    'URL',
    'fetch',
    'isCacheableResponse',
    'IS_NATIVE_APP_SW',
    `${helperCode}\n${warmCode}\n${fallbackCode}\nreturn { extractBuildInfoFromHtml, syncServerBuildFromHtml, handleFreshHtmlResponse, warmUrlOnce, checkServerBuildOnce, navigationOfflineFallback, CACHE_PAGES, CACHE_RSC, CACHE_STATIC };`,
  )('105', cachesMock, selfMock, MockResponse, MockRequest, URL, fetchImpl, (res) => res.status === 200, false);

  return { ...fns, buckets, postedMessages, MockResponse };
}

test('онлайн отдаётся свежий HTML, даже если в кэше есть прошлая версия', async () => {
  const run = setup({ fetchImpl: async () => ({ body: 'fresh', clone() { return this; } }), cachedBody: 'stale' });
  assert.equal((await run(() => ({ body: 'offline' }))).body, 'fresh');
});

test('ошибка 502 на сервере — отдаёт кэш страницы вместо страницы ошибки', async () => {
  const run = setup({ fetchImpl: async () => ({ status: 502, body: 'bad gateway', clone() { return this; } }), cachedBody: 'cached-ok' });
  assert.equal((await run(() => ({ body: 'offline' }))).body, 'cached-ok');
});

test('без сети отдаётся кэш страницы', async () => {
  const run = setup({ fetchImpl: async () => { throw new Error('offline'); }, cachedBody: 'stale' });
  assert.equal((await run(() => ({ body: 'offline' }))).body, 'stale');
});

test('нет ни сети, ни кэша — офлайн-заглушка', async () => {
  const run = setup({ fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal((await run(() => ({ body: 'offline' }))).body, 'offline');
});

test('смена zypo-build чистит старый HTML/RSC/чанки и уведомляет вкладки', async () => {
  const { syncServerBuildFromHtml, buckets, postedMessages, CACHE_PAGES, CACHE_RSC, CACHE_STATIC, MockResponse } = loadSwOfflineHelpers();

  const htmlBuild1 = '<head><meta name="zypo-build" content="2.1.0-a"><script src="/_next/static/chunks/old-111.js"></script></head>';
  await syncServerBuildFromHtml(htmlBuild1, '/feed', true);

  const pagesMap = new Map([['/friends', new MockResponse('old friends')], ['/feed', new MockResponse('fresh feed v2')]]);
  buckets.set(CACHE_PAGES, pagesMap);
  buckets.set(CACHE_RSC, new Map([['/friends?__sw_ctx=abc', new MockResponse('old rsc')]]));
  const staticMap = buckets.get(CACHE_STATIC) || new Map();
  buckets.set(CACHE_STATIC, staticMap);
  staticMap.set('/_next/static/chunks/old-111.js', new MockResponse('old js'));
  staticMap.set('/_next/static/chunks/new-222.js', new MockResponse('new js'));
  staticMap.set('/img/zypo/logo-rounded.webp', new MockResponse('logo'));

  const htmlBuild2 = '<head><meta name="zypo-build" content="2.1.0-b"><script src="/_next/static/chunks/new-222.js"></script></head>';
  const res = await syncServerBuildFromHtml(htmlBuild2, '/feed', true);

  assert.equal(res.changed, true);
  assert.equal(buckets.get(CACHE_PAGES)?.has('/friends'), false);
  assert.equal(buckets.get(CACHE_PAGES)?.has('/feed'), true);
  assert.equal(buckets.has(CACHE_RSC), false);
  assert.equal(staticMap.has('/_next/static/chunks/old-111.js'), false);
  assert.equal(staticMap.has('/_next/static/chunks/new-222.js'), true);
  assert.equal(staticMap.has('/img/zypo/logo-rounded.webp'), true);
  assert.deepEqual(postedMessages, [{ type: 'BUILD_UPDATED', buildId: '2.1.0-b' }]);
});

test('фоновые страницы другой версии не объявляют новый билд и не сбрасывают кэш', async () => {
  let networkGets = 0;
  let resolveNetwork;
  const { syncServerBuildFromHtml, warmUrlOnce, handleFreshHtmlResponse, postedMessages, buckets, CACHE_PAGES, MockResponse } =
    loadSwOfflineHelpers(() => { networkGets++; return new Promise((resolve) => { resolveNetwork = resolve; }); });
  const current = '<meta name="zypo-build" content="current">';
  const old = '<meta name="zypo-build" content="old">';
  const html = (body) => new MockResponse(body, { headers: { 'Content-Type': 'text/html' } });
  await syncServerBuildFromHtml(current, '/', true);
  buckets.set(CACHE_PAGES, new Map([['/friends', html(current)]]));
  const pending = warmUrlOnce('/feed?_sw=1', true);
  assert.equal(warmUrlOnce('https://zypo.cc/feed?_sw=2', false), pending);
  await Promise.resolve();
  await Promise.resolve();
  resolveNetwork(html(old));
  await pending;
  await handleFreshHtmlResponse(html(old));
  assert.equal(warmUrlOnce('/feed', true), undefined);
  assert.equal(networkGets, 1);
  assert.deepEqual(postedMessages, []);
  assert.equal(buckets.get(CACHE_PAGES)?.has('/friends'), true);
  assert.equal(buckets.get(CACHE_PAGES)?.has('/feed'), false);
});

test('несколько вкладок используют одну проверку корня, настоящая смена билда работает', async () => {
  let networkGets = 0;
  const { syncServerBuildFromHtml, checkServerBuildOnce, postedMessages, MockResponse } =
    loadSwOfflineHelpers(async () => {
      networkGets++;
      return new MockResponse('<meta name="zypo-build" content="new">', { headers: { 'Content-Type': 'text/html' } });
    });
  await syncServerBuildFromHtml('<meta name="zypo-build" content="previous">', '/', true);
  const check = checkServerBuildOnce();
  assert.equal(checkServerBuildOnce(), check);
  await check;
  await checkServerBuildOnce();
  assert.equal(networkGets, 1);
  assert.deepEqual(postedMessages, [{ type: 'BUILD_UPDATED', buildId: 'new' }]);
});

test('offline fallback возвращает нужный раздел (/feed?topic -> /feed, /messages/hash -> /messages) и не подменяет неизвестный маршрут главной', async () => {
  const { navigationOfflineFallback, buckets, CACHE_PAGES, MockResponse } = loadSwOfflineHelpers();
  const pages = new Map([
    ['/', new MockResponse('HOME_HTML')],
    ['/feed', new MockResponse('FEED_HTML')],
    ['/messages', new MockResponse('MESSAGES_HTML')],
  ]);
  buckets.set(CACHE_PAGES, pages);

  const feedTopic = await navigationOfflineFallback('https://zypo.cc/feed?topic=music');
  assert.equal(await feedTopic.text(), 'FEED_HTML');

  const chatHash = await navigationOfflineFallback('https://zypo.cc/messages/abc123');
  assert.equal(await chatHash.text(), 'MESSAGES_HTML');

  const uncached = await navigationOfflineFallback('https://zypo.cc/profile/someone');
  const uncachedBody = await uncached.text();
  assert.notEqual(uncachedBody, 'HOME_HTML');
  assert.equal(uncachedBody.includes('/feed'), true);
  assert.equal(uncachedBody.includes('/messages'), true);
});

test('hashed asset hits share one refresh and skip rewriting identical ETags', async () => {
  const block = src.slice(src.indexOf('const staticCheckedAt'), src.indexOf('function networkFirstStatic'));
  const cached = new Response('cached', { headers: { etag: '"same"' } });
  let fetches = 0, writes = 0, deletes = 0;
  let now = 1_000_000;
  const cache = { match: async () => cached, put: () => writes++, delete: () => deletes++ };
  const handler = new Function('caches', 'fetch', 'isCacheableResponse', 'Date', block + 'return cacheFirstHashedStatic;')(
    { open: async () => cache },
    async () => ++fetches === 1 ? cached.clone() : new Response('', { status: 404 }),
    res => res.ok,
    { now: () => now },
  );
  for (const delay of [0, 100, 300001]) {
    now += delay;
    let response, refresh;
    handler({
      request: { url: 'https://zypo.cc/_next/static/chunks/abc.js' },
      respondWith: promise => { response = promise; },
      waitUntil: promise => { refresh = promise; },
    }, 'static');
    assert.equal(await response, cached);
    await refresh;
  }
  assert.equal(fetches, 2);
  assert.equal(writes, 0);
  assert.equal(deletes, 1);
});

test('cacheFirstImages skips opaque cached responses for CORS requests and upgrades cache', async () => {
  const block = src.slice(src.indexOf('function cacheFirstImages'), src.indexOf('// За короткую серию'));
  let stored = { type: 'opaque', status: 0, clone() { return this; } };
  let fetches = 0;
  let trimmed = 0;
  const corsOk = { type: 'cors', status: 200, clone() { return this; } };
  const cache = {
    match: async () => stored,
    put: async (_req, res) => { stored = res; },
  };
  const handler = new Function('caches', 'fetch', 'isCacheableResponse', 'trimImageCache', 'Response', `${block}; return cacheFirstImages;`)(
    { open: async () => cache },
    async () => { fetches += 1; return corsOk; },
    (res) => Boolean(res && (res.status === 200 || res.status === 0)),
    async () => { trimmed += 1; },
    Response,
  );
  // First: no-cors request gets the cached opaque response without network.
  let noCorsRes;
  handler({
    request: { url: 'https://i.ibb.co/Wvdnnjk7/600x600-1.jpg', mode: 'no-cors', cache: 'default' },
    respondWith: (p) => { noCorsRes = p; },
  }, 'images');
  assert.equal((await noCorsRes).type, 'opaque');
  assert.equal(fetches, 0);

  // Second: CORS request bypasses opaque cache, fetches CORS 200, and upgrades the cache entry.
  let corsRes;
  handler({
    request: { url: 'https://i.ibb.co/Wvdnnjk7/600x600-1.jpg', mode: 'cors', cache: 'default' },
    respondWith: (p) => { corsRes = p; },
  }, 'images');
  assert.equal(await corsRes, corsOk);
  assert.equal(fetches, 1);
  assert.equal(trimmed, 1);
  assert.equal(stored, corsOk);
});
