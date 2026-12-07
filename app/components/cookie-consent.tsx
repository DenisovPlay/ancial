'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';

import { useAuth } from '../context/AuthContext';
import {
  ensureYandexMetrika,
  hasGlobalPrivacyControl,
  readCookieConsent,
  saveCookieConsent,
} from '../lib/cookie-consent';
import { IS_NATIVE_APP } from '../lib/platform';
import { useAppearanceMotion } from '../lib/use-appearance';

/**
 * Ненавязчивый cookie-баннер только для веба:
 * - в нативном приложении (IS_NATIVE_APP) не показывается и аналитику не грузит;
 * - уважает браузерный сигнал Global Privacy Control (GPC);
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

  if (IS_NATIVE_APP || pathname?.startsWith('/cinema')) return null;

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
        <motion.aside
          key="cookie-consent-banner"
          aria-label={lang?.cookie_banner_more || 'Cookie notice'}
          initial={smooth ? { opacity: 0, y: 12, scale: 0.98 } : false}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={smooth ? { opacity: 0, y: 8, scale: 0.98 } : { opacity: 0 }}
          transition={{ duration: smooth ? 0.24 : 0, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-20 left-3 right-3 lg:bottom-3 lg:left-auto lg:right-3 lg:max-w-sm z-[1400] glass-panel [--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.86] rounded-3xl border border-zinc-600/30 p-3 shadow-2xl flex flex-col gap-3"
        >
          <p className="text-xs text-zinc-300 leading-relaxed">
            {lang?.cookie_banner_text || 'Мы используем обязательные cookie для работы сайта и, с вашего согласия, обезличенную аналитику.'}{' '}
            <Link
              href={lang?.cookie_banner_href || '/about/legal/cookies'}
              className="text-blue-400 hover:text-blue-300 duration-300 whitespace-nowrap"
            >
              {lang?.cookie_banner_more || 'Подробнее'}
            </Link>
          </p>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => choose(false)}
              className="px-3 py-1.5 rounded-full border border-zinc-600/30 bg-zinc-800/80 hover:bg-zinc-700/80 text-xs font-medium text-zinc-200 duration-300 active:scale-95 cursor-pointer"
            >
              {lang?.cookie_banner_essential || 'Только нужные'}
            </button>
            <button
              type="button"
              onClick={() => choose(true)}
              className="px-4 py-1.5 rounded-full border border-zinc-600/30 bg-purple-700 hover:bg-purple-600 text-xs font-medium text-white duration-300 active:scale-95 cursor-pointer"
            >
              {lang?.cookie_banner_accept || 'Принять'}
            </button>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
