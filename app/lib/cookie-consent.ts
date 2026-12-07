'use client';

const CONSENT_STORAGE_KEY = 'zypo_cookie_consent';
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

export function readCookieConsent(): CookieConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentRecord> | null;
    if (!parsed || typeof parsed.analytics !== 'boolean') return null;
    return {
      v: 1,
      analytics: parsed.analytics,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveCookieConsent(analytics: boolean): CookieConsentRecord {
  const record: CookieConsentRecord = {
    v: 1,
    analytics,
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage quota or private mode failures
    }
  }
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
