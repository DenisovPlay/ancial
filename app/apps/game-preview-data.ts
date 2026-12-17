'use client';

import { AncialAPI } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import type { LegacyAppInfo } from './apps-model';
import { parseGameDetailsId } from './game-details-route';

export type CatalogGamePreview = Omit<LegacyAppInfo, 'link_web'>;

const APP_INFO_CACHE = { category: 'apps', subcategory: 'info' } as const;
const RECENT_REFRESH_MS = 60_000;
const REFRESH_CACHE_LIMIT = 48;
const requests = new Map<number, Promise<CatalogGamePreview | null>>();
const results = new Map<number, { result: CatalogGamePreview | null; until: number }>();

function validPreview(app: CatalogGamePreview | null | undefined, id: number): app is CatalogGamePreview {
  return Boolean(app && parseGameDetailsId(app.id) === id && typeof app.name === 'string' && app.name.trim());
}

export function readGamePreview(id: number): CatalogGamePreview | null {
  if (parseGameDetailsId(id) === null) return null;
  const preview = cache.get<CatalogGamePreview>(String(id), APP_INFO_CACHE);
  return validPreview(preview, id) ? preview : null;
}

export function refreshGamePreview(id: number): Promise<CatalogGamePreview | null> {
  if (parseGameDetailsId(id) === null) return Promise.resolve(null);
  const pending = requests.get(id);
  if (pending) return pending;
  const cached = results.get(id);
  if (cached && cached.until > Date.now()) return Promise.resolve(cached.result);

  const invalidate = () => {
    cache.remove(String(id), APP_INFO_CACHE);
    return null;
  };
  const lookup = AncialAPI.getAppInfo<{ app?: LegacyAppInfo | LegacyAppInfo[] | null }>(id)
    .then(({ app }) => {
      const current = Array.isArray(app) ? app[0] : app;
      if (!validPreview(current, id)) return invalidate();
      const { id: gameId, name, developer, developer_id, img, cover, screenshots, desk, downloads, red_chois } = current;
      const preview = { id: gameId, name, developer, developer_id, img, cover, screenshots, desk, downloads, red_chois };
      cache.set(String(id), preview, APP_INFO_CACHE);
      return preview;
    })
    .catch((error: unknown) => {
      if (error instanceof Error && (error.message === 'pagenotfound' || error.message === 'app_banned')) return invalidate();
      throw error;
    })
    .then(result => {
      results.delete(id);
      results.set(id, { result, until: Date.now() + RECENT_REFRESH_MS });
      if (results.size > REFRESH_CACHE_LIMIT) {
        const first = results.keys().next().value;
        if (first !== undefined) results.delete(first);
      }
      return result;
    })
    .finally(() => requests.delete(id));
  requests.set(id, lookup);
  return lookup;
}
