import { getAuthToken } from './cache-helpers';
import { apiUrl, isBackendPath } from './api-url';
import { APP_VERSION } from './app-version';
import { API_BASE } from '../config';
import { getAppPlatform, isInstalledApp, IS_NATIVE_APP } from './platform';

const FALLBACK_ORIGIN = 'https://ancial.local';
export const AUTH_SESSION_RESTORED_EVENT = 'ancial-auth-session-restored';
export const AUTH_SESSION_FAILED_EVENT = 'ancial-auth-session-failed';

export type RestoreSessionStatus = 'restored' | 'invalid' | 'network';

let authSessionRefreshPromise: Promise<RestoreSessionStatus> | null = null;

function getBaseOrigin() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }

  return FALLBACK_ORIGIN;
}

function isAbsoluteUrl(value: string) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value);
}

function isLegacyAuthenticatedPath(pathname: string) {
  return (pathname.startsWith('/api/V2/') || pathname.startsWith('/api/')) && pathname.endsWith('.php');
}

function getUrl(input: string) {
  try {
    return new URL(input, getBaseOrigin());
  } catch {
    return null;
  }
}

function shouldTryLegacySessionRestore(input: string) {
  const url = getUrl(input);
  if (!url) return false;

  if (isAbsoluteUrl(input) && url.origin !== getBaseOrigin()) {
    return false;
  }

  if (!isLegacyAuthenticatedPath(url.pathname)) {
    return false;
  }

  return !url.pathname.startsWith('/api/V2/auth/') && !url.pathname.startsWith('/api/auth/');
}

export function isLegacyNotLoggedInResponseText(value: string) {
  const text = String(value ?? '').trim().toLowerCase();
  if (!text) return false;

  return text === 'not logged in'
    || text === 'not_logged_in'
    || text.includes('"not logged in"')
    || text.includes("'not logged in'")
    || text.includes('not logged in')
    || text.includes('auth required')
    || text.includes('"auth required"')
    || text.includes('войдите в аккаунт')
    || text.includes('необходима авторизация')
    || text.includes('пожалуйста, авторизуйтесь');
}

export function getStoredAuthToken() {
  return getAuthToken();
}

export async function restoreLegacyAuthSessionDetailed(
  token = getStoredAuthToken(),
  options?: { timeoutMs?: number }
): Promise<RestoreSessionStatus> {
  // Приложение живёт без PHP-сессии по куке: авторизует заголовок Bearer.
  if (IS_NATIVE_APP) return 'invalid';
  const nextToken = String(token ?? '').trim();
  if (!nextToken) return 'invalid';

  if (authSessionRefreshPromise) {
    return authSessionRefreshPromise;
  }

  authSessionRefreshPromise = (async (): Promise<RestoreSessionStatus> => {
    const params = new URLSearchParams();
    params.set('do_login', 'True');
    params.set('token', nextToken);

    const timeoutMs = options?.timeoutMs ?? 8000;
    const controller = typeof AbortController !== 'undefined' && timeoutMs > 0 ? new AbortController() : null;
    const timer = controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;

    try {
      const response = await fetch('/api/V2/auth/Login.php', {
        body: params.toString(),
        cache: 'no-store',
        credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        method: 'POST',
        signal: controller?.signal,
      });

      if (response.status === 401 || response.status === 403) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(AUTH_SESSION_FAILED_EVENT));
        }
        return 'invalid';
      }

      if (!response.ok) {
        // 502/503/504/429 и прочие временные ошибки прокси/сервера — не считаем токен протухшим
        return 'network';
      }

      const data = await response.json().catch(() => null) as { success?: boolean } | null;
      if (!data || typeof data !== 'object') {
        return 'network';
      }

      if (data.success === true) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(AUTH_SESSION_RESTORED_EVENT));
        }
        return 'restored';
      }

      if (data.success === false) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event(AUTH_SESSION_FAILED_EVENT));
        }
        return 'invalid';
      }

      return 'network';
    } catch {
      // При сетевой ошибке или таймауте (офлайн / captive portal) событие AUTH_SESSION_FAILED_EVENT
      // не генерируется, чтобы AuthContext не сбросил токен пользователя.
      return 'network';
    } finally {
      if (timer !== null && typeof window !== 'undefined') {
        window.clearTimeout(timer);
      }
      authSessionRefreshPromise = null;
    }
  })();

  return authSessionRefreshPromise;
}

export async function restoreLegacyAuthSession(
  token = getStoredAuthToken(),
  options?: { timeoutMs?: number }
): Promise<boolean> {
  return (await restoreLegacyAuthSessionDetailed(token, options)) === 'restored';
}

export function withAuthToken(input: string, token = getStoredAuthToken()) {
  // Приложение: только заголовок Authorization, токен в URL не пишем.
  if (IS_NATIVE_APP) return apiUrl(input);
  const nextToken = String(token ?? '').trim();
  if (!nextToken) return input;

  const baseOrigin = getBaseOrigin();
  let url: URL;

  try {
    url = new URL(input, baseOrigin);
  } catch {
    return input;
  }

  if (isAbsoluteUrl(input) && url.origin !== baseOrigin) {
    return input;
  }

  if (!isLegacyAuthenticatedPath(url.pathname) || url.searchParams.has('token')) {
    return input;
  }

  url.searchParams.append('token', nextToken);

  if (isAbsoluteUrl(input)) {
    return url.toString();
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export function authFetch(input: string, init?: RequestInit) {
  if (IS_NATIVE_APP) return nativeAuthFetch(input, init);
  return fetchWithLegacySessionRestore(input, init);
}

const API_ORIGIN = API_BASE.replace(/\/+$/, '');

/** Запрос уходит на бэкенд: относительный путь бэкенда или абсолютный адрес API_BASE. */
function isBackendRequest(input: string) {
  return isBackendPath(input) || input.startsWith(`${API_ORIGIN}/`);
}

function isBackendAuthPath(url: string) {
  return url.includes('/api/V2/auth/') || url.includes('/api/auth/');
}

let nativeSessionFailureNotified = false;

/**
 * Приложение: прямой запрос к бэкенду. Абсолютный URL, `Authorization: Bearer <token>`,
 * `credentials: 'omit'` (куки приложению не нужны, а с 'include' CORS-ответ заблокируется),
 * без ?token= и без восстановления PHP-сессии. Ответ «не залогинен» при сохранённом токене —
 * токен отозван: AuthContext перепроверит статус и разлогинит.
 */
async function nativeAuthFetch(input: string, init?: RequestInit) {
  const url = apiUrl(input);
  const token = getStoredAuthToken();
  const headers = new Headers(init?.headers);
  if (isBackendRequest(input)) {
    if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    headers.set('X-App-Version', APP_VERSION);
    headers.set('X-App-Platform', getAppPlatform());
  }
  const response = await fetch(url, { cache: 'no-store', ...init, credentials: 'omit', headers });

  if (token && isBackendRequest(input) && !isBackendAuthPath(url) && typeof window !== 'undefined') {
    const notLoggedIn = response.status === 401
      || isLegacyNotLoggedInResponseText(await response.clone().text().catch(() => ''));
    if (notLoggedIn && !nativeSessionFailureNotified) {
      nativeSessionFailureNotified = true;
      window.setTimeout(() => {
        nativeSessionFailureNotified = false;
      }, 5000);
      window.dispatchEvent(new Event(AUTH_SESSION_FAILED_EVENT));
    }
  }
  return response;
}

/**
 * Прямой запрос к бэкенду мимо AncialAPI (fetch('/api/V2/…')). Сайт: обычный fetch, как был.
 * Приложение: абсолютный URL + Bearer (как authFetch).
 */
export function backendFetch(input: string, init?: RequestInit) {
  if (IS_NATIVE_APP) return nativeAuthFetch(input, init);
  return fetch(input, init);
}

async function fetchWithLegacySessionRestore(input: string, init?: RequestInit) {
  const fetchInit: RequestInit = {
    cache: 'no-store',
    credentials: 'include',
    ...init,
  };
  // Сайт, установленный как PWA: бэкенд подписывает сессию «Zypo», а не браузером (Активные сессии).
  if (isInstalledApp() && isBackendRequest(input)) {
    const headers = new Headers(init?.headers);
    headers.set('X-App-Platform', 'pwa');
    headers.set('X-App-Version', APP_VERSION);
    fetchInit.headers = headers;
  }
  const response = await fetch(withAuthToken(input), fetchInit);

  if (!shouldTryLegacySessionRestore(input)) {
    return response;
  }

  const hasAuthToken = Boolean(getStoredAuthToken());
  if (!hasAuthToken) {
    return response;
  }

  const notLoggedIn = response.status === 401
    || response.status === 403
    || isLegacyNotLoggedInResponseText(await response.clone().text().catch(() => ''));

  if (!notLoggedIn) {
    return response;
  }

  const restored = await restoreLegacyAuthSession();
  if (!restored) {
    return response;
  }

  return fetch(withAuthToken(input), fetchInit);
}

export async function authFetchJson<T>(input: string, init?: RequestInit) {
  const response = await authFetch(input, init);

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function authFetchText(input: string, init?: RequestInit) {
  const response = await authFetch(input, init);

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return response.text();
}
