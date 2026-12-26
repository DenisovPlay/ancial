import type { Metadata } from 'next';
import { SITE_URL } from './config.ts';

export const SITE_CONFIG = {
  title: 'Zypo',
  tagline: 'Больше, чем социальная сеть',
  description: 'Социальная сеть с лентой новостей, сообщениями, звонками, музыкой, играми и кошельком. Современная платформа для общения и развлечений.',
  url: SITE_URL,
  locale: 'ru_RU',
  twitter: '@zypo_cc',
};

export const NO_INDEX: Metadata['robots'] = { index: false, follow: false };

export function resolveShareImage(source: string | null | undefined, base: string): string | undefined {
  if (!source?.trim()) return undefined;
  const url = URL.parse(source, base);
  return url?.protocol === 'https:' || url?.protocol === 'http:' ? url.href : undefined;
}

const DEFAULT_SHARE_IMAGE = { url: '/img/zypo/logo.webp', width: 1024, height: 1024, alt: SITE_CONFIG.title };

export const DEFAULT_SEO: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: SITE_CONFIG.title,
    template: `%s | ${SITE_CONFIG.title}`,
  },
  description: SITE_CONFIG.description,
  keywords: [
    'социальная сеть',
    'общение',
    'мессенджер',
    'лента новостей',
    'сообщества',
    'музыка',
    'игры',
    'Ancial',
    'Zypo'
  ],
  authors: [{ name: 'ZeniFlow', url: SITE_URL }],
  creator: 'ZeniFlow',
  openGraph: {
    type: 'website',
    locale: SITE_CONFIG.locale,
    siteName: SITE_CONFIG.title,
    title: {
      default: SITE_CONFIG.title,
      template: `%s | ${SITE_CONFIG.title}`,
    },
    description: SITE_CONFIG.description,
    images: [DEFAULT_SHARE_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: {
      default: SITE_CONFIG.title,
      template: `%s | ${SITE_CONFIG.title}`,
    },
    description: SITE_CONFIG.description,
    creator: SITE_CONFIG.twitter,
    images: [DEFAULT_SHARE_IMAGE],
  },
  robots: {
    googleBot: {
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    // Добавить при необходимости
    // google: 'your-google-verification-code',
    // yandex: 'your-yandex-verification-code',
  },
  other: {
    'google-adsense-account': 'ca-pub-9947484450577422',
  },
};

// Хелпер для создания метаданных страницы
export function createPageMetadata(options: {
  title: string;
  description?: string;
  keywords?: string[];
  canonical?: string;
  robots?: Metadata['robots'];
  openGraph?: Metadata['openGraph'];
  twitter?: Metadata['twitter'];
}): Metadata {
  const { title, description, keywords, canonical, robots, openGraph, twitter } = options;
  const canonicalUrl = canonical ? new URL(canonical, SITE_CONFIG.url).href : undefined;

  return {
    title,
    description: description || SITE_CONFIG.description,
    keywords: keywords || DEFAULT_SEO.keywords,
    ...(robots === undefined ? {} : { robots }),
    openGraph: {
      ...DEFAULT_SEO.openGraph,
      url: canonicalUrl,
      ...openGraph,
      title,
      description: description || SITE_CONFIG.description,
    },
    twitter: {
      ...DEFAULT_SEO.twitter,
      images: openGraph?.images ?? DEFAULT_SEO.twitter?.images,
      ...twitter,
      title,
      description: description || SITE_CONFIG.description,
    },
    alternates: canonicalUrl ? { canonical: canonicalUrl } : undefined,
  };
}

// Server-side safe HTML entities decoder
export function decodeHtmlEntities(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (match, dec) => String.fromCharCode(dec))
    .trim();
}
