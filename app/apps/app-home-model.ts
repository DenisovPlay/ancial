import { SITE_URL } from '../config.ts';
import { rewriteLegacyPlayUrl, type LegacyAppSummary } from './apps-model.ts';

const RECENT_LIMIT = 8;
const FEATURED_LIMIT = 3;
export const RECENT_APP_CHANGE = 'zynt:recent-launches-change';

function appHistoryId(value: unknown): string | null {
  const id = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(id) ? id : null;
}

function uniqueCatalogGames(apps: readonly LegacyAppSummary[]): LegacyAppSummary[] {
  const seen = new Set<string>();
  return apps.filter((app) => {
    const id = appHistoryId(app.id);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Один выбор при открытии главной, без повторов и без требования red_chois. */
export function sampleHomeApps(apps: readonly LegacyAppSummary[], random = Math.random): LegacyAppSummary[] {
  const games = uniqueCatalogGames(apps);
  const count = Math.min(FEATURED_LIMIT, games.length);
  for (let index = 0; index < count; index += 1) {
    const next = index + Math.floor(random() * (games.length - index));
    [games[index], games[next]] = [games[next], games[index]];
  }
  return games.slice(0, count);
}

/** Сохраняет выбор при обновлении кэша, подставляя новую игру только вместо исчезнувшей. */
export function resolveHomeAppSample(apps: readonly LegacyAppSummary[], ids: readonly string[]): LegacyAppSummary[] {
  return uniqueCatalogGames([...resolveRecentApps(apps, ids), ...apps]).slice(0, FEATURED_LIMIT);
}

export function recentAppStorageKey(userId: number | string | null | undefined, authLoading: boolean): string | null {
  if (authLoading) return null;
  if (userId === null || userId === undefined) return 'zynt:recent-launches:v1:guest';
  const id = appHistoryId(userId);
  return id ? `zynt:recent-launches:v1:user:${id}` : null;
}

export function parseRecentAppIds(value: string): string[] {
  if (!value || value.length > 4096) return [];
  try {
    const data: unknown = JSON.parse(value);
    if (!Array.isArray(data)) return [];
    return [...new Set(data.map(appHistoryId).filter((id) => id !== null))].slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

export function nextRecentAppIds(value: string, appId: number | string): string[] {
  const previous = parseRecentAppIds(value);
  const id = appHistoryId(appId);
  return id ? [id, ...previous.filter((item) => item !== id)].slice(0, RECENT_LIMIT) : previous;
}

export function resolveRecentApps(apps: readonly LegacyAppSummary[], ids: readonly string[]): LegacyAppSummary[] {
  const byId = new Map(apps.map((app) => [String(app.id), app]));
  return ids.flatMap((id) => {
    const app = byId.get(id);
    return app ? [app] : [];
  });
}

export function appPlayDestination(link: string | null | undefined): string | null {
  if (!link?.trim()) return null;
  const destination = rewriteLegacyPlayUrl(link.trim());
  try {
    const url = new URL(destination, SITE_URL);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.origin === SITE_URL && /^\/apps\/?$/.test(url.pathname)) return null;
    return destination;
  } catch {
    return null;
  }
}

export function readRecentAppStore(key: string | null): string {
  if (!key || typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

export function recordRecentAppLaunch(key: string | null, appId: number | string) {
  if (!key || !appHistoryId(appId)) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(nextRecentAppIds(readRecentAppStore(key), appId)));
    window.dispatchEvent(new Event(RECENT_APP_CHANGE));
  } catch {
    // Отключённое хранилище не мешает запуску игры.
  }
}
