import { API_BASE, SITE_URL } from '../config.ts';

const ownOrigins = new Set([new URL(SITE_URL).origin, new URL(API_BASE).origin]);

/** Public cards embed first-party media only, without following arbitrary links from user content. */
export function safePublicMediaUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || !raw || raw.startsWith('//') || /[\\\u0000-\u0020\u007f]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, SITE_URL);
  } catch {
    return null;
  }
  if (!ownOrigins.has(url.origin) || url.username || url.password) return null;
  if (!/^\/(?:img|images|includes\/img|media|uploads|storage)\//.test(url.pathname)
      && url.pathname !== '/image.php'
      && !/\.(?:avif|gif|jpe?g|png|webp)$/i.test(url.pathname)) return null;
  return raw.startsWith('/') ? `${url.pathname}${url.search}` : url.href;
}
