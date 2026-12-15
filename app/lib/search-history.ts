const STORAGE_KEY = 'zypo_search_history_v1';
const MAX_HISTORY_ITEMS = 8;

export function readSearchHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function writeSearchHistory(items: string[]): string[] {
  const clean = items.slice(0, MAX_HISTORY_ITEMS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Игнорируем переполнение / запрет localStorage
    }
  }
  return clean;
}

export function addSearchHistory(query: string): string[] {
  const normalized = query.trim();
  if (!normalized) return readSearchHistory();
  const prev = readSearchHistory();
  const lower = normalized.toLowerCase();
  const next = [normalized, ...prev.filter((item) => item.toLowerCase() !== lower)];
  return writeSearchHistory(next);
}

export function removeSearchHistoryItem(query: string): string[] {
  const lower = query.trim().toLowerCase();
  const next = readSearchHistory().filter((item) => item.toLowerCase() !== lower);
  return writeSearchHistory(next);
}

export function clearSearchHistory(): string[] {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return [];
}
