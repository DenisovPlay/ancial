'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

import { IS_NATIVE_APP } from '../lib/platform';

const RELOAD_GUARD_KEY = 'ancial:sw-auto-reload-at';
const RELOAD_GUARD_MS = 15_000;
const CURRENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || 'dev';

// Ключевые разделы, которые должны открываться офлайн после первого визита на сайт.
const CORE_OFFLINE_ROUTES = [
  '/',
  '/feed',
  '/messages',
  '/friends',
  '/groups',
  '/notifications',
  '/pulse',
  '/pulse/my',
  '/pulse/library',
  '/wallet',
  '/apps',
  '/settings',
  '/settings/cache',
];

// Остальные статические страницы приложения: догреваются мягко в фоне, только если отсутствуют в текущем билде.
const EXTENDED_OFFLINE_ROUTES = [
  '/feed/create',
  '/pulse/library/dislikes',
  '/pulse/search',
  '/creators/pulse',
  '/wallet/history',
  '/wallet/merchant',
  '/settings/account',
  '/settings/ui',
  '/settings/notifications',
  '/settings/security',
  '/settings/socials',
  '/cinema',
  '/about',
  '/login',
];

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isSaveDataEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

function isUserEditing(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  const tag = active.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable;
}

function canAutoReload(): boolean {
  try {
    const raw = sessionStorage.getItem(RELOAD_GUARD_KEY);
    const last = raw ? Number(raw) : 0;
    if (Number.isFinite(last) && Date.now() - last < RELOAD_GUARD_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
}

function hardReloadForNewBuild() {
  if (!isOnline()) return;
  if (!canAutoReload()) return;
  // cache-bust query, чтобы не залипнуть на старом HTML из любого промежуточного кэша
  const url = new URL(window.location.href);
  url.searchParams.set('_sw', String(Date.now()));
  window.location.replace(url.toString());
}

function isChunkLoadError(reason: unknown): boolean {
  const message =
    typeof reason === 'string'
      ? reason
      : reason && typeof reason === 'object' && 'message' in reason
        ? String((reason as { message?: unknown }).message || '')
        : '';

  return (
    /Loading chunk [\d]+ failed/i.test(message) ||
    /ChunkLoadError/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message)
  );
}

export default function SWRegister() {
  const pathname = usePathname();

  // react-doctor-disable-next-line react-doctor/effect-needs-cleanup -- Регистрация ServiceWorker управляется глобальным жизненным циклом PWA
  useEffect(() => {
    // Приложение: код и страницы уже в APK — SW там только офлайн-кэш картинок (?app=1 выключает в нём
    // web-push). Логика обновлений сайта ниже не нужна: перезагрузка по ChunkLoadError на локальных чанках
    // только зациклилась бы.
    if (IS_NATIVE_APP) {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .register('/firebase-messaging-sw.js?app=1', { updateViaCache: 'none' })
          .catch((error: unknown) => console.error('[SW] Registration failed:', error));
      }
      return () => {};
    }
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return () => {};
    }

    // Убираем технический cache-bust _sw из адресной строки после перезагрузки
    try {
      const currentUrl = new URL(window.location.href);
      if (currentUrl.searchParams.has('_sw')) {
        currentUrl.searchParams.delete('_sw');
        window.history.replaceState(
          window.history.state,
          '',
          `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`,
        );
      }
    } catch {
      // ignore
    }

    // 1) Авто-активация нового SW без кнопки «Обновить»
    // Когда waiting SW становится active и берёт control — один hard reload,
    // чтобы текущая вкладка подтянула HTML/чанки нового билда.
    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing || !isOnline()) return;
      refreshing = true;
      hardReloadForNewBuild();
    };

    // Запоминаем, был ли уже controlling SW до register
    const hadController = Boolean(navigator.serviceWorker.controller);
    if (hadController) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    }

    navigator.serviceWorker
      .register('/firebase-messaging-sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        // Принудительная проверка обновления при каждом запуске
        registration.update().catch(() => {});

        // Если уже есть waiting worker — просим его активироваться сразу
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }

        // Новый worker найден (installing → installed/waiting)
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;

          worker.addEventListener('statechange', () => {
            // installed + есть активный controller = update, не first install
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              worker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch((error) => {
        console.error('[SW] Registration failed:', error);
      });

    const postToSW = (message: Record<string, unknown>) => {
      if (!isOnline()) return;
      navigator.serviceWorker.ready
        .then((reg) => {
          reg.active?.postMessage(message);
        })
        .catch(() => {});
    };

    // Прогрев HTML shell + /_next/static чанков для cold offline open
    const warmOfflineShell = (onlyIfMissing = true) => {
      if (!isOnline()) return;
      const urls = Array.from(new Set([window.location.pathname + window.location.search, ...CORE_OFFLINE_ROUTES]));
      postToSW({ type: 'WARM_URLS', urls, onlyIfMissing });
    };

    const warmExtendedRoutes = () => {
      if (!isOnline() || isSaveDataEnabled()) return;
      postToSW({ type: 'WARM_URLS', urls: EXTENDED_OFFLINE_ROUTES, onlyIfMissing: true });
    };

    const checkBuildFreshness = () => {
      if (!isOnline()) return;
      postToSW({ type: 'CHECK_BUILD' });
    };

    // Реакция на смену билда на сервере: SW уже вычистил старый кэш страниц/RSC/чанков.
    // Прогреваем заново ключевые разделы под новый билд; если текущая вкладка жила со старым билдом — обновляемся.
    const warmedBuilds = new Set<string>();
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; buildId?: string } | undefined;
      if (data?.type !== 'BUILD_UPDATED' || !data.buildId) return;

      if (!warmedBuilds.has(data.buildId)) {
        warmedBuilds.add(data.buildId);
        warmOfflineShell(true);
      }
      if (
        !data.buildId.startsWith('assets:') &&
        CURRENT_BUILD_ID !== 'dev' &&
        data.buildId !== CURRENT_BUILD_ID &&
        !isUserEditing() &&
        !refreshing
      ) {
        refreshing = true;
        hardReloadForNewBuild();
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);

    // Проверка версии билда сразу после монтирования, прогрев — чуть позже
    const checkBuildTimer = window.setTimeout(checkBuildFreshness, 150);
    const warmTimer = window.setTimeout(() => warmOfflineShell(true), 2500);
    const extendedWarmTimer = window.setTimeout(warmExtendedRoutes, 8000);

    // Явная проверка новой версии SW + build-id — чтобы после деплоя не застревать на старой
    const checkForUpdate = () => {
      if (!isOnline()) return;
      navigator.serviceWorker.getRegistration().then((reg) => {
        reg?.update().catch(() => {});
      });
      checkBuildFreshness();
    };

    // Периодическая проверка обновлений (вкладка открыта долго)
    const updateInterval = window.setInterval(() => {
      if (!document.hidden) checkForUpdate();
    }, 5 * 60 * 1000);

    // При возврате на вкладку — тоже check update + build freshness + soft warm
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
        warmOfflineShell(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // При возврате сети — сразу проверяем обновление/версию билда и прогреваем кэш заново
    const onOnline = () => {
      checkForUpdate();
      warmOfflineShell(true);
    };
    window.addEventListener('online', onOnline);

    // 2) ChunkLoadError / dynamic import fail → hard reload за новым HTML (только если есть сеть)
    // Это кейс «страница ссылается на старые /_next/static чанки после деплоя»
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (isChunkLoadError(event.reason) && isOnline()) {
        console.warn('[SW] Chunk load failed, reloading for fresh build', event.reason);
        hardReloadForNewBuild();
      }
    };
    const onError = (event: ErrorEvent) => {
      if (isChunkLoadError(event.error || event.message) && isOnline()) {
        console.warn('[SW] Chunk load error, reloading for fresh build', event.error || event.message);
        hardReloadForNewBuild();
      }
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onError);

    return () => {
      window.clearTimeout(checkBuildTimer);
      window.clearTimeout(warmTimer);
      window.clearTimeout(extendedWarmTimer);
      window.clearInterval(updateInterval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onError);
    };
  }, []);

  // Любую посещённую через SPA (<Link>) страницу (включая динамические /profile/[login], /feed/post/[id],
  // /pulse/playlist/[id]) догреваем как HTML + её статические чанки, чтобы она открылась и после F5 в офлайне.
  useEffect(() => {
    if (IS_NATIVE_APP) return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!pathname || !isOnline()) return;

    const timer = window.setTimeout(() => {
      if (!isOnline()) return;
      const target = `${pathname}${window.location.search}`;
      navigator.serviceWorker.ready
        .then((reg) => {
          reg.active?.postMessage({ type: 'WARM_URLS', urls: [target], onlyIfMissing: true });
        })
        .catch(() => {});
    }, 600);

    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
