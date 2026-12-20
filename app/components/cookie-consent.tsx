'use client';

import { useEffect, useState } from 'react';
import Link from "@/app/components/app-link";
import { usePathname } from 'next/navigation';
import { AnimatePresence, m } from 'framer-motion';

import { useAuth } from '../context/AuthContext';
import {
  ensureYandexMetrika,
  hasGlobalPrivacyControl,
  readCookieConsent,
  saveCookieConsent,
} from '../lib/cookie-consent';
import { IS_NATIVE_APP } from '../lib/platform';
import { useAppearanceMotion } from '../lib/use-appearance';

function CookieIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-16 h-16 -rotate-12 text-amber-300/85"
      fill="rgba(251, 191, 36, 0.16)"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" />
      <circle cx="9" cy="9.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="7.5" cy="14" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="11.5" cy="16" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="13.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

const HIDDEN_PATH_PREFIXES = [
  '/messages',
  '/cinema',
  '/call',
  '/wallet/qr',
  '/creators/pulse/lyrics',
  '/redirect',
];

function isBannerSuppressedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return HIDDEN_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Ненавязчивый cookie-баннер только для веба:
 * - в нативном приложении (IS_NATIVE_APP) не показывается и аналитику не грузит;
 * - уважает браузерный сигнал Global Privacy Control (GPC);
 * - не перекрывает экраны с нижними контролами (/messages, /cinema, /call, /wallet/qr и т.п.);
 * - двигается синхронно с навбаром при scrollHide и поднимается над мини-плеером;
 * - загружает Яндекс Метрику только после явного согласия пользователя.
 */
export default function CookieConsent() {
  const { lang } = useAuth();
  const smooth = useAppearanceMotion().expand;
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (IS_NATIVE_APP) return;

    if (hasGlobalPrivacyControl()) {
      return;
    }

    const saved = readCookieConsent();
    if (saved) {
      if (saved.analytics) ensureYandexMetrika();
      return;
    }

    const timer = window.setTimeout(() => setVisible(true), 700);
    return () => window.clearTimeout(timer);
  }, []);

  if (IS_NATIVE_APP || isBannerSuppressedPath(pathname)) return null;

  const choose = (analytics: boolean) => {
    saveCookieConsent(analytics);
    setVisible(false);
    if (analytics && !hasGlobalPrivacyControl()) {
      ensureYandexMetrika();
    }
  };

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <div className="cookie-consent-host pointer-events-none fixed bottom-[4.75rem] left-3 right-3 z-[55] lg:bottom-3 lg:left-auto lg:right-3 lg:w-96 lg:max-w-[calc(100vw-7.5rem)]">
          <m.aside
            key="cookie-consent-banner"
            aria-label={lang?.cookie_banner_more || 'Cookie notice'}
            initial={smooth ? { opacity: 0, y: 12, scale: 0.98 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={smooth ? { opacity: 0, y: 8, scale: 0.98 } : { opacity: 0 }}
            transition={{ duration: smooth ? 0.24 : 0, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto glass-panel [--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.86] rounded-3xl border border-zinc-600/30 p-3 shadow-2xl overflow-hidden relative flex flex-col gap-3"
          >
            <span className="pointer-events-none select-none absolute -bottom-3.5 -left-2 z-0" aria-hidden="true">
              <CookieIcon />
            </span>

            <p className="relative z-10 text-xs text-zinc-300 leading-relaxed">
              {lang?.cookie_banner_text || 'Мы используем обязательные cookie для работы сайта и, с вашего согласия, обезличенную аналитику.'}{' '}
              <Link
                href={lang?.cookie_banner_href || '/about/legal/cookies'}
                className="text-blue-400 hover:text-blue-300 transition-colors duration-300 whitespace-nowrap"
              >
                {lang?.cookie_banner_more || 'Подробнее'}
              </Link>
            </p>

            <div className="relative z-10 flex items-center justify-end">
              <button
                type="button"
                onClick={() => choose(true)}
                className="px-4 py-1.5 rounded-full border border-zinc-600/30 bg-purple-700 hover:bg-purple-600 text-xs font-medium text-white transition-colors duration-300 active:scale-95 cursor-pointer"
              >
                {lang?.cookie_banner_accept || 'Принять'}
              </button>
            </div>
          </m.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
