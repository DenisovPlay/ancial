import { API_BASE, SITE_URL } from '../config.ts';
import { gameDetailsShareUrl, parseGameDetailsId } from './game-details-route.ts';

const PREVIEW_LIMIT = 2;

/** Notice a complete canonical game link, never a lookalike or URL inside another URL. */
export function getMessageGameIds(body: string): number[] {
  const links = /\[url\|([^|\]\s]+)(?:\|[^\]\r\n]*)?\]|(?:^|[\s>])(https?:\/\/[^\s<>\[\]"]+)/gi;
  const ids = new Set<number>();
  for (const match of body.matchAll(links)) {
    const raw = match[1] ?? match[2];
    const id = parseGameDetailsId(/\/apps\/game\/([1-9][0-9]*)\/?$/.exec(raw)?.[1]);
    if (id === null) continue;
    const canonical = gameDetailsShareUrl(id);
    if (raw !== canonical && raw !== `${canonical}/`) continue;
    ids.add(id);
    if (ids.size >= PREVIEW_LIMIT) break;
  }
  return [...ids];
}

const ownOrigins = new Set([new URL(SITE_URL).origin, new URL(API_BASE).origin]);

/** No automatic chat-image loads from an arbitrary third-party game origin. */
export function safeGamePreviewCover(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string' || raw.trim() !== raw || /[\\\u0000-\u0020\u007f]/.test(raw)) return null;
  const relative = raw.startsWith('/') && !raw.startsWith('//');
  if (raw.startsWith('//')) return null;
  try {
    const url = new URL(raw, SITE_URL);
    if (!ownOrigins.has(url.origin) || url.username || url.password) return null;
    // Allow first-party media, not general first-party endpoints that may redirect.
    if (!/^\/(?:img|images|includes\/img|media|uploads|storage)\//.test(url.pathname)
        && url.pathname !== '/image.php'
        && !/\.(?:avif|gif|jpe?g|png|webp)$/i.test(url.pathname)) {
      return null;
    }
    return relative ? `${url.pathname}${url.search}` : url.href;
  } catch {
    return null;
  }
}

/** Remove only bare links whose replacement card is available; keep custom labels and other URLs. */
export function stripLoadedGamePreviewLinks(html: string, loadedGameIds: readonly number[]): string {
  if (loadedGameIds.length === 0) return html;
  const stripped = html.replace(
    /<a href="([^"]*)"[^>]*>([^<]*)<\/a>/gi,
    (anchor, href: string, label: string) => {
      const id = parseGameDetailsId(/^\/apps\/game\/([1-9][0-9]*)\/?$/.exec(href)?.[1]);
      if (id === null || !loadedGameIds.includes(id)) return anchor;
      const canonical = gameDetailsShareUrl(id);
      return label === canonical || label === `${canonical}/` ? '' : anchor;
    },
  );
  return stripped !== html && !stripped.replace(/<br\s*\/?>|&nbsp;/gi, '').trim() ? '' : stripped;
}
