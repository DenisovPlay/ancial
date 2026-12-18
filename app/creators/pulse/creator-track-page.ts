import { AncialAPI } from '../../lib/api-v2';

export type CreatorTrackFilter = 'all' | 'public' | 'hidden';
export type CreatorTrackPage<T> = { tracks: T[]; next_before: number | null };

export function listCreatorTracks<T>(options: { q?: string; visibility?: CreatorTrackFilter; before?: number; limit?: number } = {}) {
  const { q = '', visibility = 'all', before, limit = 30 } = options;
  return AncialAPI.pulseManagement<CreatorTrackPage<T>>('track', 'list', {
    pagination: 'cursor', visibility, q, limit: String(limit), ...(before ? { before: String(before) } : {}),
  });
}

export function mergeCreatorTracks<T extends { id: string | number }>(left: T[], right: T[]): T[] {
  const seen = new Set(left.map(({ id }) => String(id)));
  return left.concat(right.filter(({ id }) => {
    const key = String(id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }));
}
