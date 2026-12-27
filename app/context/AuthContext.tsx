'use client';

import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  defaultLocaleDict,
  getStoredLangCode,
  saveStoredLangCode,
  isSupportedLang,
  loadLocaleDict,
  type SupportedLang,
} from '../lib/lang';
import { readCachedLocaleDict, writeCachedLocaleDict } from '../locales';
import { restoreLegacyAuthSessionDetailed, type RestoreSessionStatus } from '../lib/auth-fetch';
import { AncialAPI, AncialAPIError } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import { normalizePathname } from '../lib/pathname';
import { IS_NATIVE_APP } from '../lib/platform';

// Типизация пользователя на основе данных обоих методов (check.php и info.php)
export interface User {
  id?: string;
  username?: string;
  login?: string;
  fname?: string;
  lname?: string;
  img?: string;
  desk?: string;
  description?: string;
  birth_date?: string | null;
  cover?: string;
  active?: string;
  status?: string;
  verify?: string;
  badges?: string;
  country?: string;
  city?: string;
  address?: string;
  zip?: string;
  phone?: string;
  yandex_phone?: string;
  email?: string;
  connected_yacc?: string;
  connected_telegram?: string;
  /** false — аккаунт создан через Яндекс/Telegram и пароль ещё не задан. */
  has_password?: boolean;
  searchshow?: string;
  msgopen?: string;
  group_add_privacy?: number | string;
  pushsid?: string;
  pushdevice?: string;
  numberverif?: boolean | string;
  emailverif?: boolean | string;
  email_confirmation_required?: boolean;
  veriflevel?: number | string;
  language?: string;
  lang?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  lang: Record<string, string> | null;
  langCode: SupportedLang;
  setLanguage: (code: SupportedLang) => void;
  checkAuth: (options?: { silent?: boolean; force?: boolean }) => Promise<void>;
  logout: () => Promise<void>;
  updateLang: (targetCode?: SupportedLang) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Canonical localStorage key for user_profile — must match cache.set() output.
// cache.set('user_profile', val, { category: 'profile' }) → key = 'ancial:profile:user_profile'
const USER_PROFILE_STORAGE_KEY = 'ancial:profile:user_profile';
const AUTH_CHECK_TIMEOUT_MS = 5000;

function hasRealUserData(candidate: User | null | undefined): boolean {
  return Boolean(candidate && (candidate.id || candidate.username || candidate.login || candidate.email));
}

function getInitialUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const cachedUser = cache.get<User>('user_profile', { category: 'profile' });
    if (cachedUser) return cachedUser;
  } catch {}
  return null;
}

function getInitialAuth(cachedUser: User | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const token = cache.get<string>('token');
    return Boolean((cachedUser && token) || (token && typeof navigator !== 'undefined' && !navigator.onLine));
  } catch {
    return false;
  }
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  // Стартовые значения обязаны совпадать с серверными: localStorage на SSR недоступен,
  // и чтение его прямо в useState даёт расхождение гидратации (React #418) на каждой странице.
  // Реальные значения подставляет mount-эффект ниже — checkAuth() и setLanguage().
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [langCode, setLangCode] = useState<SupportedLang>('ru');
  const [lang, setLang] = useState<Record<string, string>>(defaultLocaleDict);
  /** Номер последнего выбора языка: словарь, догрузившийся после более нового выбора, не применяем. */
  const langRequestRef = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  const authStateRef = useRef<{ isAuthenticated: boolean; user: User | null }>({
    isAuthenticated: false,
    user: null,
  });
  useLayoutEffect(() => {
    const cachedUser = getInitialUser();
    authStateRef.current = { isAuthenticated: getInitialAuth(cachedUser), user: cachedUser };
  }, []);
  // Флаг: идёт процесс выхода — блокирует любые повторные checkAuth до явного сброса
  const isLoggingOutRef = useRef(false);

  const publishLangState = useCallback((nextLang: Record<string, string> | null) => {
    if (typeof window === 'undefined') return;
    (window as Window & { lang?: Record<string, string> | null }).lang = nextLang;
  }, []);

  const publishAuthState = useCallback((auth: boolean, nextUser: User | null, authChecking: boolean) => {
    if (typeof window === 'undefined') return;
    const legacyWindow = window as Window & {
      auth?: boolean;
      authChecking?: boolean;
      user?: User | null;
    };

    legacyWindow.auth = auth;
    legacyWindow.user = nextUser;
    legacyWindow.authChecking = authChecking;
  }, []);

  const setLanguage = useCallback((code: SupportedLang) => {
    const validCode = isSupportedLang(code) ? code : 'ru';
    saveStoredLangCode(validCode);
    const request = ++langRequestRef.current;
    // Не русский словарь — отдельный чанк: применяем, когда догрузится (и только если выбор не сменился).
    void loadLocaleDict(validCode)
      .then((dict) => {
        if (request !== langRequestRef.current) return;
        setLangCode(validCode);
        setLang(dict);
        publishLangState(dict);
      })
      .catch((err: unknown) => console.error('Failed to load locale', err));
  }, [publishLangState]);

  const updateLang = useCallback(async (targetCode?: SupportedLang) => {
    const code = targetCode || getStoredLangCode();
    setLanguage(code);
  }, [setLanguage]);

  const checkAuth = useCallback(async (options: { silent?: boolean; force?: boolean } = {}) => {
    // force=true сбрасывает флаг выхода (используется при новом логине)
    if (options.force) {
      isLoggingOutRef.current = false;
    }
    // Если идёт выход — не авторизовываем заново
    if (isLoggingOutRef.current) return;
    const silent = options.silent === true;
    let nextPublishedAuth = authStateRef.current.isAuthenticated;
    let nextPublishedUser = authStateRef.current.user;

    const clearStoredCredentials = () => {
      cache.remove('token');
      try {
        window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
      } catch (e) {
        console.error('[Auth] Failed to remove user_profile from localStorage', e);
      }
    };

    const applyAuthState = (auth: boolean, nextUser: User | null, opts?: { persistProfile?: boolean }) => {
      nextPublishedAuth = auth;
      nextPublishedUser = nextUser;
      authStateRef.current = {
        isAuthenticated: auth,
        user: nextUser,
      };
      setUser(nextUser);
      setIsAuthenticated(auth);
      publishAuthState(auth, nextUser, false);

      if (auth && nextUser && hasRealUserData(nextUser)) {
        if (opts?.persistProfile !== false) {
          try {
            // Профиль храним бессрочно и не вытесняем при нехватке места — иначе в офлайне теряется сессия
            cache.set('user_profile', nextUser, { category: 'profile', isPersistent: true, ttl: 0 });
          } catch (e) {
            console.error('[Auth] Failed to cache user profile', e);
          }
        }

        const userLang = (nextUser.language || nextUser.lang) as string | undefined;
        if (userLang && isSupportedLang(userLang)) {
          setLanguage(userLang);
        }
      }
    };

    // Правильное чтение кэша с указанием category: 'profile',
    // чтобы resolveKeyInfo сформировал ключ 'ancial:profile:user_profile'
    const tryRestoreFromOfflineCache = () => {
      try {
        const cachedUser = cache.get<User>('user_profile', { category: 'profile' });
        const token = cache.get<string>('token');
        if (cachedUser && token) {
          applyAuthState(true, cachedUser, { persistProfile: false });
          return true;
        }
        if (token) {
          // Профиль мог быть очищен вручную, но persistent token на месте —
          // удерживаем сессию офлайн с безопасным объектом до выхода в сеть.
          applyAuthState(true, authStateRef.current.user ?? {}, { persistProfile: false });
          return true;
        }
      } catch (e) {
        console.error('[Auth] Не удалось прочитать локальный кэш пользователя', e);
      }
      return false;
    };

    const storedToken = cache.get<string>('token');
    const cachedUser = cache.get<User>('user_profile', { category: 'profile' });
    const pathname = typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '';
    const isAuthScreen = pathname === '/login' || pathname === '/signup';

    // Если устройство офлайн — сразу используем локальный кэш профиля (или мгновенно завершаем без сети)
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!tryRestoreFromOfflineCache() && !silent) {
        applyAuthState(false, null);
      }
      if (!silent) setIsLoading(false);
      return;
    }

    // Оптимистичная гидратация из локального кэша на старте вне страниц входа:
    // на нестабильном Wi-Fi интерфейс открывается сразу из кэша, пока сервер проверяется в фоне.
    let optimisticallyHydrated = false;
    if (!silent && storedToken && cachedUser && !isAuthScreen) {
      applyAuthState(true, cachedUser, { persistProfile: false });
      setIsLoading(false);
      optimisticallyHydrated = true;
    } else if (!silent) {
      setIsLoading(true);
    }
    publishAuthState(authStateRef.current.isAuthenticated, authStateRef.current.user, true);

    try {
      const readSessionUser = async (): Promise<{
        auth?: boolean;
        user?: User;
        token?: string;
        isNetworkError?: boolean;
      }> => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller && typeof window !== 'undefined'
          ? window.setTimeout(() => controller.abort(), AUTH_CHECK_TIMEOUT_MS)
          : null;
        try {
          const result = await AncialAPI.checkStatusResponse<{ auth?: boolean; user?: User; token?: string }>(
            controller ? { signal: controller.signal } : undefined
          );
          if (result.success && result.data) {
            return result.data;
          }
          return { auth: false };
        } catch (error) {
          if (error instanceof AncialAPIError && (error.status === 401 || error.status === 403)) {
            return { auth: false };
          }
          return { auth: false, isNetworkError: true };
        } finally {
          if (timer !== null && typeof window !== 'undefined') {
            window.clearTimeout(timer);
          }
        }
      };

      // Шаг 0: Если есть токен — сначала восстанавливаем PHP-сессию ДО CheckStatus.
      // Это решает проблему «разлогинивает без перезагрузки»: PHP-сессия протухла,
      // но токен валидный — устанавливаем сессию, потом CheckStatus видит auth: true.
      let step0Status: RestoreSessionStatus | null = null;
      if (storedToken && !IS_NATIVE_APP) {
        step0Status = await restoreLegacyAuthSessionDetailed(storedToken, { timeoutMs: AUTH_CHECK_TIMEOUT_MS });
        if (step0Status === 'network') {
          if (tryRestoreFromOfflineCache()) {
            return;
          }
          return;
        }
      }

      // 1. Проверяем текущую сессию на сервере
      let checkData = await readSessionUser();

      if (checkData.isNetworkError) {
        // Ошибка сети — пытаемся восстановить авторизацию из локального кэша
        if (tryRestoreFromOfflineCache()) {
          return;
        }
        // Кэша нет — не разлогиниваем принудительно при сетевой ошибке
        return;
      }

      if (checkData.auth === true && checkData.user) {
        if (checkData.token) {
          cache.set('token', checkData.token, { category: 'profile', isPersistent: true });
        }
        // Пользователь авторизован на сервере
        applyAuthState(true, checkData.user);
        window.GlobalWS?.init();
      } else if (storedToken) {
        if (IS_NATIVE_APP) {
          // В приложении авторизация идёт по Bearer: раз CheckStatus онлайн ответил auth: false — токен отозван.
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            tryRestoreFromOfflineCache();
          } else {
            applyAuthState(false, null);
            clearStoredCredentials();
          }
          return;
        }

        // CheckStatus вернул auth: false, но токен есть.
        // Если на Шаге 0 Login.php ответил success, даём ещё один шанс (возможна гонка установки куки).
        const finalStatus = step0Status === 'restored'
          ? await restoreLegacyAuthSessionDetailed(storedToken, { timeoutMs: AUTH_CHECK_TIMEOUT_MS })
          : step0Status;

        if (finalStatus === 'restored') {
          checkData = await readSessionUser();

          if (checkData.auth === true && checkData.user) {
            if (checkData.token) {
              cache.set('token', checkData.token, { category: 'profile', isPersistent: true });
            }
            applyAuthState(true, checkData.user);
            window.GlobalWS?.init();
          } else if (checkData.isNetworkError) {
            // Сеть пропала — фоллбэк на кэш, без удаления токена
            tryRestoreFromOfflineCache();
          } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
            tryRestoreFromOfflineCache();
          } else {
            // Токен невалидный (не нашёл пользователя в БД после двух попыток)
            applyAuthState(false, null);
            clearStoredCredentials();
          }
        } else if (finalStatus === 'network' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          // Офлайн / таймаут / 5xx — сохраняем сессию из кэша, не удаляем токен
          tryRestoreFromOfflineCache();
        } else {
          // Онлайн, сервер явно отклонил токен (invalid) — это настоящий разлогин
          applyAuthState(false, null);
          clearStoredCredentials();
        }
      } else {
        // Ни сессии, ни токена
        applyAuthState(false, null);
      }
    } catch (error) {
      console.error('Ошибка при проверке авторизации:', error);
      if (!tryRestoreFromOfflineCache()) {
        if (!silent && !optimisticallyHydrated) {
          applyAuthState(false, null);
        }
      }
    } finally {
      if (!silent && !optimisticallyHydrated) {
        setIsLoading(false);
      }
      if (silent || optimisticallyHydrated) {
        publishAuthState(nextPublishedAuth, nextPublishedUser, false);
      }
    }
  }, [publishAuthState, setLanguage]);

  // Синхронно подставляем закэшированный словарь до отрисовки кадра, чтобы не мелькал русский при выбранном en/be.
  useLayoutEffect(() => {
    const initialCode = getStoredLangCode();
    if (initialCode === 'ru') return;
    const cachedDict = readCachedLocaleDict(initialCode);
    if (cachedDict) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLangCode(initialCode);
      setLang(cachedDict);
      publishLangState(cachedDict);
    }
  }, [publishLangState]);

  useLayoutEffect(() => {
    document.documentElement.lang = langCode;
  }, [langCode]);

  // Проверяем авторизацию при первой загрузке приложения
  useEffect(() => {
    // Сеттлеры лоадера внутри checkAuth синхронны по отношению к эффекту — источник правды там,
    // альтернативы без каскада нет (проверка должна стартовать сразу при монтировании).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    checkAuth();
    // Старый ключ больше не используется; кэш актуального словаря лежит в ancial:locale_dict:<code>.
    cache.remove('lang_cache', { category: 'profile' });
    const initialCode = getStoredLangCode();
    if (initialCode === 'ru') writeCachedLocaleDict('ru', defaultLocaleDict);
    // Подгружаем свежий чанк словаря (и обновляем кэш, если переводы поменялись в новом билде).
    setLanguage(initialCode);
  }, [checkAuth, setLanguage]);

  useEffect(() => {
    let onlineRetryTimer: number | undefined;

    const refreshAuth = (withReconnectRetry = false) => {
      if (isLoggingOutRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const onAuthPath = normalizePathname(window.location.pathname);
      const onAuthPage = onAuthPath === '/login' || onAuthPath === '/signup';
      const hasToken = Boolean(cache.get<string>('token'));
      if (onAuthPage && !hasToken) {
        return;
      }

      void checkAuth({ silent: true });

      if (withReconnectRetry) {
        // При появлении сети браузер часто шлёт 'online' чуть раньше, чем поднимается DNS/Wi-Fi.
        window.clearTimeout(onlineRetryTimer);
        onlineRetryTimer = window.setTimeout(() => {
          if (!isLoggingOutRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
            void checkAuth({ silent: true });
          }
        }, 2000);
      }
    };

    const onFocusOrEvent = () => refreshAuth(false);
    const onOnline = () => refreshAuth(true);

    // 'storage' намеренно исключён: cache.set() внутри checkAuth сам генерирует
    // storage-события, что создаёт рекурсивный цикл CheckStatus запросов.
    window.addEventListener('focus', onFocusOrEvent);
    window.addEventListener('online', onOnline);
    window.addEventListener('ancial-auth-session-restored', onFocusOrEvent);
    window.addEventListener('ancial-auth-session-failed', onFocusOrEvent);

    return () => {
      window.clearTimeout(onlineRetryTimer);
      window.removeEventListener('focus', onFocusOrEvent);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('ancial-auth-session-restored', onFocusOrEvent);
      window.removeEventListener('ancial-auth-session-failed', onFocusOrEvent);
    };
  }, [checkAuth]);

  const logout = useCallback(async () => {
    // Блокируем любые checkAuth во время и после выхода
    isLoggingOutRef.current = true;

    // Сначала обновляем React-состояние, чтобы UI мгновенно отреагировал
    setUser(null);
    setIsAuthenticated(false);
    authStateRef.current = { isAuthenticated: false, user: null };
    publishAuthState(false, null, false);

    // Приложению нужен токен для запроса выхода (Bearer) — запоминаем до удаления.
    const tokenForLogout = cache.get<string>('token') || '';
    // Удаляем токен и профиль ДО остальных операций
    // cache.remove('token') удаляет сырой ключ 'token' (persistent, без namespace)
    cache.remove('token');
    // user_profile хранится с namespace: ancial:profile:user_profile — удаляем напрямую
    try {
      window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
    } catch (e) {
      console.error('[Auth] Failed to remove user_profile from localStorage', e);
    }

    // Отключаем WebSocket, чтобы не было reconnect-попыток после выхода
    try {
      if (window.GlobalWS) {
        // init() с пустым токеном закроет сокет без реконнекта
        window.GlobalWS.init();
      }
    } catch (e) {
      console.error('[Auth] Ошибка при отключении WS', e);
    }

    // Чистим всё остальное (cache.clear() скипает PERSISTENT_KEYS, т.е. 'token' уже удалён выше)
    cache.clear();

    try {
      // ОБЯЗАТЕЛЬНО убиваем сессию на сервере (PHP cookie),
      // иначе CheckStatus.php будет продолжать возвращать auth: true
      await AncialAPI.logout(tokenForLogout);
    } catch (e) {
      console.error('Ошибка при логауте на сервере', e);
    }

    window.PlayerClose?.();

    // Мягкая навигация — без перезагрузки страницы.
    // router.replace вместо push, чтобы /login не попал в историю браузера
    // (нельзя вернуться назад на защищённую страницу).
    router.replace('/login');
  }, [publishAuthState, router]);

  const value = useMemo(() => ({
    user,
    isAuthenticated,
    isLoading,
    lang,
    langCode,
    setLanguage,
    checkAuth,
    logout,
    updateLang,
  }), [
    user,
    isAuthenticated,
    isLoading,
    lang,
    langCode,
    setLanguage,
    checkAuth,
    logout,
    updateLang,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// Хук для упрощенного доступа к контексту
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return context;
};
