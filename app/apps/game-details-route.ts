import { SITE_URL } from '../config.ts';

const GAME_PATH = /^\/apps\/game\/([^/]+)\/?$/;
const CATALOG_PATH = /^\/apps(?:\/category\/[^/]+)?\/?$/;

export const GAME_CATALOG_HISTORY_KEY = 'zyntGameCatalogEntry';

export function parseGameDetailsId(raw: number | string | null | undefined): number | null {
  if (typeof raw === 'string' && !/^[1-9][0-9]*$/.test(raw)) return null;
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function gameDetailsIdFromPath(pathname: string): number | null {
  const match = GAME_PATH.exec(pathname);
  if (!match) return null;
  try {
    return parseGameDetailsId(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
}

export function gameDetailsHref(id: number | string): string | null {
  const parsed = parseGameDetailsId(id);
  return parsed === null ? null : `/apps/game/${parsed}`;
}

export function gameDetailsShareUrl(id: number | string): string | null {
  const href = gameDetailsHref(id);
  return href && `${SITE_URL}${href}`;
}

/** Preserve current search/filter parameters and the previous catalog entry when opening in-place. */
export function gameDetailsNavigation(id: number | string, location: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  const href = gameDetailsHref(id);
  if (!href || !CATALOG_PATH.test(location.pathname)) return null;
  return { href: `${href}${location.search}${location.hash}`, state: { [GAME_CATALOG_HISTORY_KEY]: true } };
}

/** Back is only appropriate for an entry we created over the catalog; direct arrivals stay on Zypo. */
export function gameDetailsCloseTarget(state: unknown, search: string, hash: string): { back: true } | { back: false; href: string } {
  if (typeof state === 'object' && state !== null && GAME_CATALOG_HISTORY_KEY in state && state[GAME_CATALOG_HISTORY_KEY] === true) {
    return { back: true };
  }
  return { back: false, href: `/apps${search}${hash}` };
}
