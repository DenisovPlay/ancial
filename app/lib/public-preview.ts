import { cache } from 'react';
import { notFound } from 'next/navigation';

import { API_BASE } from '../config';
import { createPageMetadata, decodeHtmlEntities, NO_INDEX } from '../seo';
import { httpsGetJson } from './https-get';
import { cleanNotificationPreview } from './notifications/clean-preview';
import { safePublicMediaUrl } from './public-media-url';

type PreviewKind = 'post' | 'profile' | 'group' | 'game';
type PreviewResult =
  | { state: 'public'; slug: string; title: string; description: string; image: string | undefined }
  | { state: 'missing' | 'unlisted' | 'unavailable' };

interface PreviewResponse {
  success?: boolean;
  error?: string;
  data?: {
    indexable?: boolean;
    slug?: string;
    title?: string;
    description?: string;
    covers?: unknown;
  } | null;
}

function previewText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const withoutScripts = decodeHtmlEntities(value).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  return cleanNotificationPreview(withoutScripts) ?? '';
}

function truncate(value: string, limit: number): string {
  const chars = Array.from(value);
  return chars.length > limit ? `${chars.slice(0, limit - 1).join('').trimEnd()}…` : value;
}

const lookupPublicPreview = cache(async (kind: PreviewKind, key: string): Promise<PreviewResult> => {
  const url = new URL('/api/V2/info/PublicPreview.php', API_BASE);
  url.searchParams.set('kind', kind);
  url.searchParams.set('key', kind === 'post' ? key.replace(/^0+(?=\d)/, '') : key);

  try {
    const response = await httpsGetJson<PreviewResponse>(url);
    if (response?.success === false && (response.error === 'pagenotfound' || response.error === 'invalid_params')) {
      return { state: 'missing' };
    }
    const data = response?.data;
    if (!response?.success || !data) return { state: 'unavailable' };
    if (data.indexable === false) return { state: 'unlisted' };
    if (data.indexable !== true || typeof data.slug !== 'string' || !data.slug) return { state: 'unavailable' };

    const description = previewText(data.description);
    const title = previewText(data.title) || (kind === 'post' ? description : '');
    const covers = Array.isArray(data.covers) ? data.covers : [];
    const image = covers.map((cover: unknown) => typeof cover === 'string' ? safePublicMediaUrl(cover) : null).find(Boolean);
    return { state: 'public', slug: data.slug, title: truncate(title, 70), description: truncate(description, 160), image: image ?? undefined };
  } catch (error) {
    console.error(`Public preview lookup failed for ${kind}:`, error);
    return { state: 'unavailable' };
  }
});

/** Запрос выполняется без cookies и одинаков для метаданных и страницы в рамках одного SSR. */
export async function requirePublicPreview(kind: PreviewKind, key: string) {
  const preview = await lookupPublicPreview(kind, key);
  if (preview.state === 'missing') notFound();
  return preview;
}

export function createPublicPreviewMetadata(preview: PreviewResult, fallback: Parameters<typeof createPageMetadata>[0]) {
  if (preview.state !== 'public') {
    return createPageMetadata({ ...fallback, ...(preview.state === 'unlisted' ? { robots: NO_INDEX } : {}) });
  }
  return createPageMetadata({
    ...fallback,
    title: preview.title || fallback.title,
    description: preview.description || fallback.description,
    openGraph: {
      ...fallback.openGraph,
      ...(preview.image ? { images: [{ url: preview.image }] } : {}),
    },
  });
}
