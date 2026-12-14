import { ru } from './ru.ts';

/**
 * Реестр языков приложения.
 *
 * В бандле только русский — язык по умолчанию и язык SSR. Остальные словари (~100–140 КБ каждый)
 * подгружаются отдельным чанком только при выборе: раньше все три ехали на каждую страницу.
 *
 * Добавить язык:
 * 1. Файл `app/locales/<код>.ts` с `langname` и `langtitle`.
 * 2. Строка в LOCALE_LOADERS и в availableLocales ниже.
 */
const LOCALE_LOADERS = {
  ru: () => Promise.resolve(ru),
  en: () => import('./en.ts').then((module) => module.en),
  be: () => import('./be.ts').then((module) => module.be),
} as const;

export type SupportedLang = keyof typeof LOCALE_LOADERS;

export interface LocaleMeta {
  code: string;
  title: string;
  flag: string;
}

/** Названия языков для селекта — без загрузки самих словарей. */
export const availableLocales: LocaleMeta[] = [
  { code: 'ru', title: 'Русский (Россия)', flag: '🇷🇺' },
  { code: 'en', title: 'English (US)', flag: '🇺🇸' },
  { code: 'be', title: 'Беларуская (Беларусь)', flag: '🇧🇾' },
];

/** Словарь по умолчанию: доступен сразу, без загрузки. */
export const defaultLocaleDict: Record<string, string> = ru;

export function isSupportedLang(code: unknown): code is SupportedLang {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(LOCALE_LOADERS, code);
}

const LOCALE_CACHE_PREFIX = 'ancial:locale_dict:';

/** Синхронно читает закэшированный словарь (для мгновенной подстановки в useLayoutEffect без мигания русского). */
export function readCachedLocaleDict(code: SupportedLang): Record<string, string> | null {
  if (code === 'ru') return ru;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCALE_CACHE_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : null;
  } catch {
    return null;
  }
}

export function writeCachedLocaleDict(code: SupportedLang, dict: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    if (code === 'ru') {
      // На русском словарь уже вшит в бандл — чистим кэш других языков, чтобы не занимать место.
      for (const loc of availableLocales) {
        if (loc.code !== 'ru') window.localStorage.removeItem(`${LOCALE_CACHE_PREFIX}${loc.code}`);
      }
      return;
    }
    window.localStorage.setItem(`${LOCALE_CACHE_PREFIX}${code}`, JSON.stringify(dict));
  } catch {
    // quota / private mode
  }
}

/** Словарь языка; неизвестный код — русский. */
export function loadLocaleDict(code?: unknown): Promise<Record<string, string>> {
  if (!isSupportedLang(code)) return Promise.resolve(ru);
  return LOCALE_LOADERS[code]().then((dict) => {
    writeCachedLocaleDict(code, dict);
    return dict;
  });
}

export function getStoredLangCode(): SupportedLang {
  if (typeof window === 'undefined') return 'ru';
  try {
    const stored = localStorage.getItem('lang');
    if (isSupportedLang(stored)) {
      return stored;
    }
    const cookieMatch = document.cookie.match(/(?:^|;\s*)lang=([^;]*)/);
    if (cookieMatch && isSupportedLang(cookieMatch[1])) {
      return cookieMatch[1];
    }
    const navLang = (navigator.language || '').toLowerCase().slice(0, 2);
    if (isSupportedLang(navLang)) {
      return navLang;
    }
  } catch {
    // Local storage / cookie access failed
  }
  return 'ru';
}

export function saveStoredLangCode(langCode: SupportedLang | string): void {
  if (typeof window === 'undefined') return;
  const targetCode = isSupportedLang(langCode) ? langCode : 'ru';
  try {
    localStorage.setItem('lang', targetCode);
    document.cookie = `lang=${targetCode}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Local storage / cookie access failed
  }
}
