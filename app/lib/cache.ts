'use client';

import { setItemWithEviction } from './storage-eviction.ts';

export type CacheCategory =
  | 'home'
  | 'feed'
  | 'chats'
  | 'wallet'
  | 'friends'
  | 'groups'
  | 'profile'
  | 'pulse'
  | 'notifications'
  | 'apps'
  | 'users'
  | 'cinema'
  | 'drafts';

export type CacheSubcategory<C extends CacheCategory> =
  C extends 'home'
    ? 'currency' | 'weather' | 'geo'
    : C extends 'pulse'
    ? 'artists' | 'from_pulse' | 'listened' | 'now_listen' | 'we_like' | 'tracks' | 'favorites' | 'playlists' | 'artist_playlists' | 'offline_audio' | 'lyrics' | 'dislikes' | 'wave' | 'daily' | 'search' | 'shelves'
    : C extends 'wallet'
    ? 'overview' | 'merchants' | 'merchant_details' | 'accounts' | 'transactions' | 'history'
    : C extends 'chats'
    ? 'dialogs' | 'messages' | 'messages_hash' | 'previews' | 'members'
    : C extends 'feed'
    ? 'posts'
    : C extends 'friends'
    ? 'list'
    : C extends 'groups'
    ? 'list' | 'profile'
    : C extends 'profile'
    ? 'profile_data' | 'sessions' | 'passkeys' | 'twofa' | 'services' | 'profile_info' | 'presence_privacy' | 'blocks'
    : C extends 'notifications'
    ? 'list'
    : C extends 'apps'
    ? 'home' | 'category' | 'search' | 'info' | 'reviews' | 'achievements'
    : C extends 'users'
    ? 'info'
    : C extends 'drafts'
    ? 'dialog' | 'post'
    : C extends 'cinema'
    ? 'updates' | 'search' | 'video' | 'person' | 'translations' | 'genres' | 'history' | 'progress' | 'home_bundle' | 'info' | 'similar' | 'catalog_movies' | 'catalog_series' | 'catalog_cartoons' | 'catalog_anime'
    : never;

export const KNOWN_SUBCATEGORIES_BY_CATEGORY: Record<CacheCategory, ReadonlySet<string>> = {
  home: new Set(['currency', 'weather', 'geo']),
  feed: new Set(['posts']),
  chats: new Set(['dialogs', 'messages', 'messages_hash', 'previews', 'members']),
  wallet: new Set(['overview', 'merchants', 'merchant_details', 'accounts', 'transactions', 'history']),
  friends: new Set(['list']),
  groups: new Set(['list', 'profile']),
  profile: new Set(['profile_data', 'sessions', 'passkeys', 'twofa', 'services', 'profile_info', 'presence_privacy', 'blocks']),
  pulse: new Set([
    'artists', 'from_pulse', 'listened', 'now_listen', 'we_like', 'tracks',
    'favorites', 'playlists', 'artist_playlists', 'offline_audio', 'lyrics',
    'dislikes', 'wave', 'daily', 'search', 'shelves',
  ]),
  notifications: new Set(['list']),
  apps: new Set(['home', 'category', 'search', 'info', 'reviews', 'achievements']),
  users: new Set(['info']),
  cinema: new Set([
    'updates', 'search', 'video', 'person', 'translations', 'genres', 'history',
    'progress', 'home_bundle', 'info', 'similar', 'catalog_movies',
    'catalog_series', 'catalog_cartoons', 'catalog_anime',
  ]),
  drafts: new Set(['dialog', 'post']),
};

const PULSE_COLON_KEY_SUBCATEGORY: Record<string, CacheSubcategory<'pulse'>> = {
  pulse_home_daily: 'daily',
  pulse_search: 'search',
  pulse_search_artists: 'search',
  pulse_search_playlists: 'search',
  pulse_search_tracks: 'search',
  pulse_shelf: 'shelves',
  pulse_user_playlists: 'playlists',
};

export interface CacheOptions<C extends CacheCategory> {
  category: C;
  subcategory?: CacheSubcategory<C>;
  ttl?: number; // Time-to-Live in milliseconds
  raw?: boolean; // If true, store without envelope
  isPersistent?: boolean; // If true, mark envelope as persistent (never evict)
}

export interface CacheEnvelope<T> {
  __cacheEnvelope: true;
  value: T;
  createdAt: number;
  expiresAt?: number;
  category: CacheCategory;
  subcategory?: string;
  isPersistent?: boolean;
}

// Global set of keys that should never be deleted by normal cache clearing
// and are always stored in raw format (no envelope).
export const PERSISTENT_KEYS = new Set([
  'token',
  'pulse-volume',
  'pulse-eq-bands',
  'pulse_native_active_session',
  'ancial:cache_played_tracks_setting',
  'ancial:max_audio_cache_size_setting',
]);

export const SETTING_KEY_CACHE_TTL = 'ancial:cache_ttl_setting';
export const DEFAULT_CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

export const SETTING_KEY_CACHE_PLAYED_TRACKS = 'ancial:cache_played_tracks_setting';
export type AudioAutoSaveMode = 'listened' | 'liked' | 'none';
export const SETTING_KEY_MAX_AUDIO_CACHE_SIZE = 'ancial:max_audio_cache_size_setting';
export const DEFAULT_MAX_AUDIO_CACHE_SIZE = -1; // -1 = unlimited

// Map legacy keys to their categories and subcategories
export const LEGACY_KEY_MAPPINGS: Record<string, { category: CacheCategory; subcategory?: string }> = {
  'friends_cache': { category: 'friends', subcategory: 'list' },
  'groups_cache': { category: 'groups', subcategory: 'list' },
  'notifications_cache': { category: 'notifications', subcategory: 'list' },
  'wallet_overview_cache': { category: 'wallet', subcategory: 'overview' },
  'wallet_merchants_cache': { category: 'wallet', subcategory: 'merchants' },
  'pulse_home_artists': { category: 'pulse', subcategory: 'artists' },
  'pulse_home_frompulse': { category: 'pulse', subcategory: 'from_pulse' },
  'pulse_home_listened': { category: 'pulse', subcategory: 'listened' },
  'pulse_home_nowlisten': { category: 'pulse', subcategory: 'now_listen' },
  'pulse_home_welike': { category: 'pulse', subcategory: 'we_like' },
  'pulse_fav_ids': { category: 'pulse', subcategory: 'favorites' },
  'dialogs-cache': { category: 'chats', subcategory: 'dialogs' },
  'cinema_watch_history': { category: 'cinema', subcategory: 'history' },
};

/**
 * Resolves a cache key and its metadata from parameters.
 * Supports legacy keys and dynamic key naming patterns.
 */
export function resolveKeyInfo(
  key: string,
  options?: { category?: CacheCategory; subcategory?: string }
): {
  storageKey: string;
  category?: CacheCategory;
  subcategory?: string;
} {
  // Check if key is a global persistent key first!
  if (PERSISTENT_KEYS.has(key)) {
    return { storageKey: key };
  }

  // If options specify category/subcategory, construct the namespaced key
  if (options?.category) {
    const sub = options.subcategory ? `:${options.subcategory}` : '';
    return {
      storageKey: `ancial:${options.category}${sub}:${key}`,
      category: options.category,
      subcategory: options.subcategory,
    };
  }

  // Check if the key is already namespaced with "ancial:"
  if (key.startsWith('ancial:')) {
    const parts = key.split(':');
    if (parts.length >= 3) {
      if (parts[1] === 'locale_dict') {
        return { storageKey: key, category: undefined, subcategory: 'locales' };
      }
      if (!Object.prototype.hasOwnProperty.call(KNOWN_SUBCATEGORIES_BY_CATEGORY, parts[1])) {
        return { storageKey: key };
      }
      const category = parts[1] as CacheCategory;
      if (parts.length === 3) {
        return { storageKey: key, category, subcategory: undefined };
      }
      const candidateSub = parts[2];
      if (KNOWN_SUBCATEGORIES_BY_CATEGORY[category].has(candidateSub)) {
        return { storageKey: key, category, subcategory: candidateSub };
      }
      if (category === 'pulse' && Object.prototype.hasOwnProperty.call(PULSE_COLON_KEY_SUBCATEGORY, candidateSub)) {
        return { storageKey: key, category, subcategory: PULSE_COLON_KEY_SUBCATEGORY[candidateSub] };
      }
      // Key itself contains ":" without a subcategory segment — keep it under category general.
      return { storageKey: key, category, subcategory: undefined };
    }
    return { storageKey: key };
  }

  // Check legacy map
  const legacyMapping = LEGACY_KEY_MAPPINGS[key];
  if (legacyMapping) {
    return {
      storageKey: key,
      category: legacyMapping.category,
      subcategory: legacyMapping.subcategory,
    };
  }

  // Check dynamic key patterns
  if (key.startsWith('lyrics:')) {
    return { storageKey: key, category: 'pulse', subcategory: 'lyrics' };
  }
  if (key.startsWith('msg-cache-hash:')) {
    return { storageKey: key, category: 'chats', subcategory: 'messages_hash' };
  }
  if (key.startsWith('msg-cache:')) {
    return { storageKey: key, category: 'chats', subcategory: 'messages' };
  }
  if (key.startsWith('preview_track_')) {
    return { storageKey: key, category: 'chats', subcategory: 'previews' };
  }
  if (key.startsWith('preview_post_')) {
    return { storageKey: key, category: 'chats', subcategory: 'previews' };
  }
  if (key.startsWith('wallet_merchant_detail_cache_')) {
    return { storageKey: key, category: 'wallet', subcategory: 'merchant_details' };
  }
  if (key.startsWith('wallet_account_cache_')) {
    return { storageKey: key, category: 'wallet', subcategory: 'accounts' };
  }
  if (key.startsWith('wallet_account_trans_cache_')) {
    return { storageKey: key, category: 'wallet', subcategory: 'transactions' };
  }
  if (key.startsWith('wallet_history_cache_')) {
    return { storageKey: key, category: 'wallet', subcategory: 'history' };
  }
  if (key.startsWith('playlist_tracks_gid_')) {
    return { storageKey: key, category: 'pulse', subcategory: 'tracks' };
  }
  if (key.startsWith('pulse_collection_')) {
    return { storageKey: key, category: 'pulse', subcategory: 'tracks' };
  }
  if (key.startsWith('apps_cache_')) {
    return { storageKey: key, category: 'apps', subcategory: key.startsWith('apps_cache_home') ? 'home' : key.startsWith('apps_cache_category_') ? 'category' : 'search' };
  }
  if (key.startsWith('group_cache_')) {
    return { storageKey: key, category: 'groups', subcategory: 'profile' };
  }
  if (key.startsWith('user_profile_cache:')) {
    return { storageKey: key, category: 'profile', subcategory: 'profile_data' };
  }
  if (key.startsWith('feed_cache:')) {
    return { storageKey: key, category: 'feed', subcategory: 'posts' };
  }
  if (key.startsWith('cinema_progress_')) {
    return { storageKey: key, category: 'cinema', subcategory: 'progress' };
  }

  return { storageKey: key };
}

/**
 * Remove all expired enveloped items from localStorage.
 */
function removeExpiredInternal() {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const keysToRemove: string[] = [];

  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (!k) continue;

    const raw = window.localStorage.getItem(k);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.__cacheEnvelope === true) {
          if (parsed.expiresAt && now > parsed.expiresAt) {
            keysToRemove.push(k);
          }
        }
      } catch {
        // Not JSON, ignore
      }
    }
  }

  keysToRemove.forEach((k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Ignore errors
    }
  });
}

/**
 * Запись с вытеснением старых не-персистентных записей при переполнении (один проход, см. storage-eviction).
 */
function trySetItemWithEviction(key: string, valueStr: string): boolean {
  if (typeof window === 'undefined') return false;
  return setItemWithEviction(window.localStorage, key, valueStr, PERSISTENT_KEYS);
}

const DB_NAME = 'ancial-offline-audio';
const STORE_NAME = 'tracks';
const META_STORE_NAME = 'meta';
const DB_VERSION = 2;

export interface AudioTrackMeta {
  id: string;
  title?: string;
  artist?: string;
  artwork?: string;
  size: number;
  savedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function getDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(META_STORE_NAME)) {
          db.createObjectStore(META_STORE_NAME, { keyPath: 'id' });
        }
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function toAudioTrackMeta(record: {
  id: string;
  title?: string;
  artist?: string;
  artwork?: unknown;
  blob?: Blob;
  size?: number;
  savedAt?: number;
}): AudioTrackMeta {
  return {
    id: String(record.id),
    title: record.title,
    artist: record.artist,
    artwork: typeof record.artwork === 'string' ? record.artwork : undefined,
    size: typeof record.size === 'number' ? record.size : record.blob instanceof Blob ? record.blob.size : 0,
    savedAt: record.savedAt || 0,
  };
}

/**
 * Читает лёгкие метаданные треков без загрузки Blob-ов (1.5+ ГБ не попадают в память).
 * Для старых записей из v1 один раз добирает размер по ключу поштучно и кэширует в `meta`.
 */
async function readAllAudioMeta(db: IDBDatabase): Promise<AudioTrackMeta[]> {
  if (!db.objectStoreNames.contains(META_STORE_NAME)) {
    // Fallback, если БД открылась в старой схеме без `meta`: читаем курсором по одной записи.
    return new Promise((resolve) => {
      try {
        const list: AudioTrackMeta[] = [];
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            list.push(toAudioTrackMeta(cursor.value));
            cursor.continue();
          } else {
            resolve(list);
          }
        };
        req.onerror = () => resolve(list);
      } catch {
        resolve([]);
      }
    });
  }

  const [trackKeysRaw, metaRaw] = await new Promise<[IDBValidKey[], AudioTrackMeta[]]>((resolve, reject) => {
    try {
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], 'readonly');
      const keysReq = tx.objectStore(STORE_NAME).getAllKeys();
      const metaReq = tx.objectStore(META_STORE_NAME).getAll();
      let keys: IDBValidKey[] | null = null;
      let metas: AudioTrackMeta[] | null = null;
      const done = () => {
        if (keys !== null && metas !== null) resolve([keys, metas]);
      };
      keysReq.onsuccess = () => { keys = keysReq.result || []; done(); };
      metaReq.onsuccess = () => { metas = (metaReq.result || []) as AudioTrackMeta[]; done(); };
      tx.onerror = () => reject(tx.error);
    } catch (e) {
      reject(e);
    }
  });

  const trackIds = new Set(trackKeysRaw.map((k) => String(k)));
  const metaMap = new Map<string, AudioTrackMeta>();
  const staleIds: string[] = [];

  for (const item of metaRaw) {
    if (!item || !item.id) continue;
    const id = String(item.id);
    if (trackIds.has(id)) {
      metaMap.set(id, item);
    } else {
      staleIds.push(id);
    }
  }

  const missingIds = [...trackIds].filter((id) => !metaMap.has(id));
  if (missingIds.length === 0 && staleIds.length === 0) {
    return metaRaw;
  }

  // Одноразовая ленивая миграция недостающих метаданных по одному треку (без getAll на весь стор).
  const backfilled: AudioTrackMeta[] = [];
  for (const id of missingIds) {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const record = await idbRequest(tx.objectStore(STORE_NAME).get(id));
      if (record) {
        const meta = toAudioTrackMeta(record);
        metaMap.set(id, meta);
        backfilled.push(meta);
      }
    } catch {
      // Пропускаем битую запись, остальное читаем дальше.
    }
  }

  if (backfilled.length > 0 || staleIds.length > 0) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(META_STORE_NAME, 'readwrite');
        const store = tx.objectStore(META_STORE_NAME);
        for (const meta of backfilled) store.put(meta);
        for (const id of staleIds) store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Игнорируем ошибку записи кэша метаданных — данные уже собраны в metaMap.
    }
  }

  return [...metaMap.values()];
}

let cachedAudioKeys: Set<string> | null = null;
let cachedAudioKeysPromise: Promise<Set<string>> | null = null;

function loadAudioKeys(): Promise<Set<string>> {
  if (cachedAudioKeys) return Promise.resolve(cachedAudioKeys);
  if (cachedAudioKeysPromise) return cachedAudioKeysPromise;
  cachedAudioKeysPromise = (async () => {
    const db = await getDB();
    if (!db) return new Set<string>();
    return new Promise<Set<string>>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAllKeys();
        req.onsuccess = () => {
          const keys = new Set<string>((req.result || []).map((k) => String(k)));
          cachedAudioKeys = keys;
          resolve(keys);
        };
        req.onerror = () => resolve(new Set<string>());
      } catch {
        resolve(new Set<string>());
      }
    });
  })().finally(() => {
    cachedAudioKeysPromise = null;
  });
  return cachedAudioKeysPromise;
}

export const cache = {
  audio: {
    /**
     * Какие треки сохранять офлайн автоматически: все прослушиваемые, только лайкнутые
     * (после засчитанного прослушивания) или никакие. Ключ прежний: старые 'true'/'false'
     * читаются как 'listened'/'none', поэтому выбор пользователя не теряется.
     */
    getAutoSaveMode(): AudioAutoSaveMode {
      if (typeof window === 'undefined') return 'listened';
      try {
        const val = window.localStorage.getItem(SETTING_KEY_CACHE_PLAYED_TRACKS);
        if (val === 'liked' || val === 'none') return val;
        return val === 'false' ? 'none' : 'listened';
      } catch {
        return 'listened';
      }
    },

    setAutoSaveMode(mode: AudioAutoSaveMode): void {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(SETTING_KEY_CACHE_PLAYED_TRACKS, mode);
      } catch {}
    },

    getMaxCacheSizeMB(): number {
      if (typeof window === 'undefined') return DEFAULT_MAX_AUDIO_CACHE_SIZE;
      try {
        const val = window.localStorage.getItem(SETTING_KEY_MAX_AUDIO_CACHE_SIZE);
        return val !== null ? parseInt(val, 10) : DEFAULT_MAX_AUDIO_CACHE_SIZE;
      } catch {
        return DEFAULT_MAX_AUDIO_CACHE_SIZE;
      }
    },

    setMaxCacheSizeMB(sizeMB: number): void {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(SETTING_KEY_MAX_AUDIO_CACHE_SIZE, String(sizeMB));
      } catch {}
      if (sizeMB > 0) {
        void this.trimToMaxSize(sizeMB * 1024 * 1024);
      } else if (sizeMB === 0) {
        void this.clear();
      }
    },

    async trimToMaxSize(maxSizeBytes?: number): Promise<void> {
      const limitBytes = maxSizeBytes ?? (this.getMaxCacheSizeMB() > 0 ? this.getMaxCacheSizeMB() * 1024 * 1024 : -1);
      if (limitBytes <= 0) return;

      const db = await getDB();
      if (!db) return;

      try {
        const records = await readAllAudioMeta(db);
        let totalBytes = 0;
        for (const record of records) {
          totalBytes += record.size;
        }

        if (totalBytes <= limitBytes) return;

        // Sort by savedAt ascending (oldest first)
        records.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));

        const toDelete: string[] = [];
        for (const record of records) {
          if (totalBytes <= limitBytes) break;
          if (record.id) {
            toDelete.push(record.id);
            totalBytes -= record.size;
          }
        }

        if (toDelete.length === 0) return;

        const stores = db.objectStoreNames.contains(META_STORE_NAME)
          ? [STORE_NAME, META_STORE_NAME]
          : [STORE_NAME];

        await new Promise<void>((resolve) => {
          const tx = db.transaction(stores, 'readwrite');
          const tracksStore = tx.objectStore(STORE_NAME);
          const metaStore = stores.includes(META_STORE_NAME) ? tx.objectStore(META_STORE_NAME) : null;
          for (const id of toDelete) {
            tracksStore.delete(id);
            metaStore?.delete(id);
          }
          tx.oncomplete = () => {
            if (cachedAudioKeys) {
              for (const id of toDelete) cachedAudioKeys.delete(String(id));
            }
            resolve();
          };
          tx.onerror = () => resolve();
        });
      } catch (err) {
        console.error('Failed to trim audio cache', err);
      }
    },

    hasSync(trackId: number | string): boolean | null {
      return cachedAudioKeys ? cachedAudioKeys.has(String(trackId)) : null;
    },

    async has(trackId: number | string): Promise<boolean> {
      const key = String(trackId);
      if (cachedAudioKeys) return cachedAudioKeys.has(key);
      const keys = await loadAudioKeys();
      return keys.has(key);
    },

    async get(trackId: number | string): Promise<Blob | null> {
      const db = await getDB();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const transaction = db.transaction(STORE_NAME, 'readonly');
          const store = transaction.objectStore(STORE_NAME);
          const request = store.get(String(trackId));
          request.onsuccess = () => {
            const data = request.result;
            resolve(data && data.blob instanceof Blob ? data.blob : null);
          };
          request.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    },

    /**
     * Сохраняет трек в IndexedDB. `force: true` — явное сохранение пользователем
     * (кнопка «Сохранить»): игнорирует выключенный автокэш и нулевой лимит.
     * Возвращает true, если трек в кэше (сохранён сейчас или был раньше).
     */
    async save(
      trackId: number | string,
      url: string,
      metadata?: { title?: string; artist?: string; artwork?: string },
      signal?: AbortSignal,
      force = false
    ): Promise<boolean> {
      if (!force && this.getAutoSaveMode() === 'none') {
        return false; // Автосохранение выключено пользователем
      }
      const maxMB = this.getMaxCacheSizeMB();
      if (!force && maxMB === 0) {
        return false; // Cache size limit is 0 (disabled)
      }
      if (await this.has(trackId)) {
        return true; // Already cached
      }
      const db = await getDB();
      if (!db) return false;

      try {
        const response = await fetch(url, { signal });
        if (!response.ok) return false;
        const blob = await response.blob();
        
        const id = String(trackId);
        const savedAt = Date.now();
        const stores = db.objectStoreNames.contains(META_STORE_NAME)
          ? [STORE_NAME, META_STORE_NAME]
          : [STORE_NAME];

        await new Promise<void>((resolve, reject) => {
          try {
            const transaction = db.transaction(stores, 'readwrite');
            transaction.objectStore(STORE_NAME).put({
              id,
              blob,
              title: metadata?.title,
              artist: metadata?.artist,
              artwork: metadata?.artwork,
              savedAt,
            });
            if (stores.includes(META_STORE_NAME)) {
              transaction.objectStore(META_STORE_NAME).put({
                id,
                title: metadata?.title,
                artist: metadata?.artist,
                artwork: metadata?.artwork,
                size: blob.size,
                savedAt,
              } satisfies AudioTrackMeta);
            }
            transaction.oncomplete = () => {
              cachedAudioKeys?.add(id);
              resolve();
            };
            transaction.onerror = () => reject(transaction.error);
          } catch (e) {
            reject(e);
          }
        });

        if (maxMB > 0) {
          await this.trimToMaxSize(maxMB * 1024 * 1024);
        }
        return true;
      } catch (err) {
        if (!(err instanceof Error && err.name === 'AbortError') && (typeof err !== 'object' || err === null || !('message' in err) || err.message !== 'Failed to fetch')) {
          console.error('Failed to cache audio file', err);
        }
        return false;
      }
    },

    async getDownloadedList(): Promise<AudioTrackMeta[]> {
      const db = await getDB();
      if (!db) return [];
      try {
        return await readAllAudioMeta(db);
      } catch {
        return [];
      }
    },

    async remove(trackId: number | string): Promise<void> {
      const db = await getDB();
      if (!db) return;
      const stores = db.objectStoreNames.contains(META_STORE_NAME)
        ? [STORE_NAME, META_STORE_NAME]
        : [STORE_NAME];
      const id = String(trackId);
      return new Promise((resolve) => {
        try {
          const transaction = db.transaction(stores, 'readwrite');
          transaction.objectStore(STORE_NAME).delete(id);
          if (stores.includes(META_STORE_NAME)) {
            transaction.objectStore(META_STORE_NAME).delete(id);
          }
          transaction.oncomplete = () => {
            cachedAudioKeys?.delete(id);
            resolve();
          };
          transaction.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    },

    async clear(): Promise<void> {
      const db = await getDB();
      if (!db) return;
      const stores = db.objectStoreNames.contains(META_STORE_NAME)
        ? [STORE_NAME, META_STORE_NAME]
        : [STORE_NAME];
      return new Promise((resolve) => {
        try {
          const transaction = db.transaction(stores, 'readwrite');
          transaction.objectStore(STORE_NAME).clear();
          if (stores.includes(META_STORE_NAME)) {
            transaction.objectStore(META_STORE_NAME).clear();
          }
          transaction.oncomplete = () => {
            cachedAudioKeys?.clear();
            resolve();
          };
          transaction.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    },

    async getCacheSize(): Promise<number> {
      const db = await getDB();
      if (!db) return 0;
      try {
        const metas = await readAllAudioMeta(db);
        return metas.reduce((acc, item) => acc + item.size, 0);
      } catch {
        return 0;
      }
    }
  },

  /**
   * Retrieves a typed value from the cache. Handles backward compatibility.
   */
  get<T>(
    key: string,
    options?: { category?: CacheCategory; subcategory?: string; defaultValue?: T; allowStale?: boolean }
  ): T | null {
    if (typeof window === 'undefined') {
      return options?.defaultValue ?? null;
    }

    const { storageKey } = resolveKeyInfo(key, options);
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) {
      return options?.defaultValue ?? null;
    }

    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.__cacheEnvelope === true) {
        // Expiration check: while offline (or when stale fallback is requested), keep and return cached data.
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!isOffline && !options?.allowStale && parsed.expiresAt && Date.now() > parsed.expiresAt) {
          try {
            window.localStorage.removeItem(storageKey);
          } catch {
            // Ignore
          }
          return options?.defaultValue ?? null;
        }
        return parsed.value as T;
      }
      return parsed as T;
    } catch {
      // If parsing fails, it's a raw string (e.g. token)
      return raw as unknown as T;
    }
  },

  /**
   * Saves a value in the cache with the given category/subcategory and optional TTL.
   */
  set<T>(key: string, value: T, options: CacheOptions<CacheCategory>): void {
    if (typeof window === 'undefined') return;

    const { storageKey, category, subcategory } = resolveKeyInfo(key, options);
    const isPersistentKey = PERSISTENT_KEYS.has(storageKey);

    if (isPersistentKey || options.raw) {
      const valueStr = typeof value === 'string' ? value : JSON.stringify(value);
      trySetItemWithEviction(storageKey, valueStr);
      return;
    }

    const envelope: CacheEnvelope<T> = {
      __cacheEnvelope: true,
      value,
      createdAt: Date.now(),
      category: category || 'profile',
      subcategory,
    };

    if (options.ttl !== undefined) {
      if (options.ttl > 0) {
        envelope.expiresAt = Date.now() + options.ttl;
      }
    } else if (!options.isPersistent) {
      let userTtl = DEFAULT_CACHE_TTL;
      try {
        const raw = window.localStorage.getItem(SETTING_KEY_CACHE_TTL);
        if (raw) {
          userTtl = parseInt(raw, 10);
        }
      } catch {}
      if (userTtl > 0) {
        envelope.expiresAt = Date.now() + userTtl;
      }
    }
    if (options.isPersistent) {
      envelope.isPersistent = true;
    }

    trySetItemWithEviction(storageKey, JSON.stringify(envelope));
  },

  /**
   * Removes a specific key from localStorage.
   */
  remove(key: string, options?: { category?: CacheCategory; subcategory?: string }): void {
    if (typeof window === 'undefined') return;

    const { storageKey } = resolveKeyInfo(key, options);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  },

  /**
   * Clears the cache. Can clear all caches, or a specific category/subcategory.
   * By default, preserves persistent keys like auth token and language.
   */
  clear(options?: {
    category?: CacheCategory;
    subcategory?: string;
    keepPersistent?: boolean;
  }): void {
    if (typeof window === 'undefined') return;

    const keepPersistent = options?.keepPersistent !== false;
    const category = options?.category;
    const subcategory = options?.subcategory;

    const keysToRemove: string[] = [];

    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;

      const isKeyPersistent = PERSISTENT_KEYS.has(k);
      let isEnvelopePersistent = false;

      if (!isKeyPersistent) {
        const raw = window.localStorage.getItem(k);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.__cacheEnvelope === true && parsed.isPersistent) {
              isEnvelopePersistent = true;
            }
          } catch {
            // Ignore JSON parse errors
          }
        }
      }

      const isPersistent = isKeyPersistent || isEnvelopePersistent;

      if (keepPersistent && isPersistent) {
        continue;
      }

      if (category) {
        const info = resolveKeyInfo(k);
        if (info.category !== category) {
          continue;
        }
        if (subcategory && info.subcategory !== subcategory) {
          continue;
        }
      }

      keysToRemove.push(k);
    }

    keysToRemove.forEach((k) => {
      try {
        window.localStorage.removeItem(k);
      } catch {
        // Ignore
      }
    });

    if (!category || category === 'pulse') {
      this.audio.clear().catch((err) => {
        console.error('Failed to clear audio cache in IndexedDB:', err);
      });
    }
  },

  /**
   * Explicitly triggers removal of all expired enveloped items.
   */
  removeExpired(): void {
    removeExpiredInternal();
  },

  /**
   * Returns details about keys, total size in characters, and item counts per category.
   */
  getInfo(): {
    totalSize: number;
    keysCount: number;
    byCategory: Record<string, number>;
  } {
    if (typeof window === 'undefined') {
      return { totalSize: 0, keysCount: 0, byCategory: {} };
    }

    let totalSize = 0;
    let keysCount = 0;
    const byCategory: Record<string, number> = {};

    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;

      const val = window.localStorage.getItem(k) || '';
      totalSize += k.length + val.length;
      keysCount++;

      const info = resolveKeyInfo(k);
      const cat = info.category || 'other';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    }

    return { totalSize, keysCount, byCategory };
  },
};

export const CacheManager = cache;
export default cache;
