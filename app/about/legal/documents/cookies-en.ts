import type { LegalDoc } from './types';

export const COOKIES_EN: LegalDoc = {
  slug: 'cookies-en',
  lang: 'en',
  title: 'Cookie Policy',
  summary: 'Cookies, local storage and analytics',
  version: '2.1',
  effective: 'Version of 7 December 2026, effective upon publication.',
  intro: [
    'This Cookie Policy explains how Zypo uses cookies and similar browser storage technologies at https://zypo.cc in compliance with EU ePrivacy rules, GDPR and U.S. state privacy laws. The [[/about/legal/cookies|Russian version]] also reflects these controls.',
  ],
  sections: [
    {
      id: 'essential',
      title: '1. Strictly necessary cookies and storage',
      blocks: [
        'These technologies are strictly necessary to deliver the website you requested (authentication, security, language preferences, offline functionality) and cannot be disabled without breaking core features:',
        {
          table: {
            head: ['Technology / Name', 'Purpose', 'Retention'],
            rows: [
              ['Sign-in session cookie', 'Authenticating your session and preventing CSRF/abuse', 'Session / up to 60 days of inactivity'],
              ['lang cookie', 'Remembering your chosen interface language (ru, en, be)', '1 year'],
              ['zypo_cookie_consent (cookie & localStorage)', 'Saving your cookie banner choice so it is only asked once', '1 year (cookie) and until cleared'],
              ['localStorage (tokens, UI cache)', 'Auth token, glass/motion preferences, offline feed/chat cache', 'Until cleared in Settings → Cache or browser'],
              ['IndexedDB (ancial-offline-audio)', 'Tracks explicitly saved by you for offline Pulse playback', 'Until cleared in Settings → Cache'],
              ['Service Worker cache (ancial-pages/static/images)', 'Fast navigation and offline availability on the web', 'Until updated or cleared in Settings → Cache'],
              ['Cookieless status RUM (status.zypo.cc/rum.js)', 'Measuring site uptime/latency without storing cookies or cross-site tracking', 'Aggregated metrics only'],
            ],
          },
        },
      ],
    },
    {
      id: 'analytics',
      title: '2. Optional analytics cookies',
      blocks: [
        {
          table: {
            head: ['Provider / Cookie', 'Purpose', 'Retention & Opt-in'],
            rows: [
              ['Yandex Metrica (_ym_uid, _ym_d, _ym_isad)', 'Aggregated visit statistics and click maps to improve interface usability', 'Up to 1 year; loaded ONLY after you click Accept on the web cookie banner (disabled if you choose Essential only or enable Global Privacy Control)'],
            ],
          },
        },
        'We do not use advertising cookies, do not run retargeting pixels, and never sell or share visit data for behavioral advertising.',
      ],
    },
    {
      id: 'third',
      title: '3. Third-party embeds',
      blocks: [
        'Optional third-party embeds (Cinema video players, third-party games/apps, or the Telegram sign-in widget when you choose to interact with them) may set their own cookies under their own policies.',
      ],
    },
    {
      id: 'manage',
      title: '4. Managing your choices',
      blocks: [
        'On your first visit to zypo.cc, optional analytics remain paused until you choose "Accept" or "Essential only". We also respect browser Global Privacy Control (GPC) signals by keeping optional analytics off automatically.',
        'You can delete cookies or change browser permissions at any time, or clear cached app/storage data (including resetting your saved cookie choice) under Settings → Cache. In the native Zypo mobile apps, web analytics banners and Metrica cookies are not used.',
      ],
    },
  ],
};
