import { toInternalPath } from './internal-link.ts';

const NATIVE_ORIGIN = 'https://localhost';
const BROWSER_HANDOFF = /^\/(?:pay|redirect|api)(?:[/?#]|$)/i;

/** Only page navigation belongs on a button. Downloads and browser hand-offs keep their link behavior. */
export function toNativeRouteHref(raw: string): string | null {
  const href = raw.trim();
  if (!href || /[\\\u0000-\u001f\u007f]/.test(href) || href.startsWith('//') || href.startsWith('#')) return null;
  if (href.startsWith('?')) return href;

  const nativeAbsolute = /^capacitor:\/\/localhost(?=\/|\?|#|$)|^https:\/\/localhost(?=\/|\?|#|$)/i;
  const path = nativeAbsolute.test(href) ? href.replace(nativeAbsolute, '') || '/' : toInternalPath(href);
  if (!path || path.startsWith('//')) return null;
  const { pathname, search, hash } = new URL(path, NATIVE_ORIGIN);
  const local = pathname + search + hash;
  return local.startsWith('//') || BROWSER_HANDOFF.test(local) ? null : local;
}
