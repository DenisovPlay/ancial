import { gameDetailsShareUrl, parseGameDetailsId } from './game-details-route.ts';
export { safePublicMediaUrl as safeGamePreviewCover } from '../lib/public-media-url.ts';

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
