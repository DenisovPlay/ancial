'use client';

import dynamic from 'next/dynamic';

import { IS_NATIVE_APP } from '../lib/platform';

/**
 * Веб-баннер согласия на cookie: в сборке приложения (IS_NATIVE_APP) сворачивается в null,
 * а код баннера и Яндекс Метрики не попадает в чанк приложения.
 */
const CookieConsent = IS_NATIVE_APP ? null : dynamic(() => import('./cookie-consent'), { ssr: false });

export default function CookieConsentSlot() {
  return CookieConsent ? <CookieConsent /> : null;
}
