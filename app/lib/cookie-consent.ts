'use client';

const CONSENT_STORAGE_KEY = 'zypo_cookie_consent';
const CONSENT_COOKIE_MAX_AGE = 31536000; // 1 year
const YM_COUNTER_ID = 95401676;
const YM_SCRIPT_URL = 'https://mc.yandex.ru/metrika/tag.js';

export type CookieConsentRecord = {
  v: 1;
  analytics: boolean;
  updatedAt: number;
};

type MetrikaWindow = Window & {
  __zypoYmLoaded?: boolean;
  ym?: ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
};

export function hasGlobalPrivacyControl(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

function readConsentFromCookie(): CookieConsentRecord | null {
  if (typeof document === 'undefined') return null;
  try {
    const match = document.cookie.match(/(?:^|;\s*)zypo_cookie_consent=(1|0)(?:;|$)/);
    if (!match) return null;
    return {
      v: 1,
      analytics: match[1] === '1',
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

function writeConsentCookie(analytics: boolean): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${CONSENT_STORAGE_KEY}=${analytics ? '1' : '0'}; path=/; max-age=${CONSENT_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie write restrictions
  }
}

function writeConsentStorage(record: CookieConsentRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function readCookieConsent(): CookieConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CookieConsentRecord> | null;
      if (parsed && typeof parsed.analytics === 'boolean') {
        const record: CookieConsentRecord = {
          v: 1,
          analytics: parsed.analytics,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        };
        if (!readConsentFromCookie()) {
          writeConsentCookie(record.analytics);
        }
        return record;
      }
    }
  } catch {
    // Fallback to cookie below
  }

  const fromCookie = readConsentFromCookie();
  if (fromCookie) {
    writeConsentStorage(fromCookie);
    return fromCookie;
  }
  return null;
}

export function saveCookieConsent(analytics: boolean): CookieConsentRecord {
  const record: CookieConsentRecord = {
    v: 1,
    analytics,
    updatedAt: Date.now(),
  };
  writeConsentStorage(record);
  writeConsentCookie(analytics);
  return record;
}

export function ensureYandexMetrika(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const win = window as MetrikaWindow;
  if (win.__zypoYmLoaded) return;
  win.__zypoYmLoaded = true;

  if (typeof win.ym !== 'function') {
    const stub = ((...args: unknown[]) => {
      stub.a = stub.a || [];
      stub.a.push(args);
    }) as NonNullable<MetrikaWindow['ym']>;
    stub.l = Date.now();
    win.ym = stub;
  }

  const alreadyInserted = Array.from(document.scripts).some((s) => s.src === YM_SCRIPT_URL);
  if (!alreadyInserted) {
    const script = document.createElement('script');
    script.async = true;
    script.src = YM_SCRIPT_URL;
    document.head.appendChild(script);
  }

  win.ym(YM_COUNTER_ID, 'init', {
    clickmap: true,
    referrer: document.referrer,
    url: window.location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  });
}
