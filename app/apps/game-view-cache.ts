// Use the shared app cache (included in account logout and cache settings).
export const REVIEW_CACHE = { category: 'apps', subcategory: 'reviews', ttl: 60_000 } as const;
export const ACHIEVEMENT_CACHE = { category: 'apps', subcategory: 'achievements', ttl: 5 * 60_000 } as const;

export function shouldDiscardGameSnapshot(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = 'status' in error ? error.status : null;
  if (status === 401 || status === 403 || status === 404 || status === 410) return true;
  return 'message' in error && ['access_denied', 'unauthorized', 'auth_required', 'pagenotfound', 'app_banned', 'app_not_found', 'not_logged_in'].includes(String(error.message));
}
