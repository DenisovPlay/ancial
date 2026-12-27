import { PERSISTENT_KEYS } from '../../lib/cache.ts';
import { setItemWithEviction } from '../../lib/storage-eviction.ts';
import type { PulseCollectionKind } from './pulse-player-types.ts';
import type { QueueTrack } from './native-ios-audio.ts';
import type { RepeatMode } from './pulse-player-full-controls.ts';
import type { PulseTrack } from '../pulse-components.tsx';

export const NATIVE_SESSION_STORAGE_KEY = 'pulse_native_active_session';
export const MAX_NATIVE_SESSION_TRACKS = 300;
const SNAPSHOT_LOOKBACK_TRACKS = 50;

export type NativeInfiniteKind = 'radio' | 'wave' | 'artist_wave';

export type NativeSessionSnapshot = {
  playlist: PulseTrack[];
  index: number;
  isPlaylist: boolean;
  collectionId: string;
  collectionKind: PulseCollectionKind | '';
  collectionRawId: string;
  isRadioMode: boolean;
  infiniteKind: NativeInfiniteKind;
  radioSeedName: string;
  radioSeedTrackId: number;
  radioSeedRaw: string;
  artistWaveId: string;
  repeatMode: RepeatMode;
  queueShuffled: boolean;
  queueDirty: boolean;
  offlineCollection: boolean;
};

/**
 * Убираем тяжёлые поля (who_listen на сотни ID, 6 дублирующих размеров artwork),
 * чтобы снимок 300 треков занимал десятки килобайт, а не мегабайты (и никогда
 * не падал с QuotaExceededError в WKWebView localStorage).
 */
export function compactSnapshotTrack(track: PulseTrack): PulseTrack {
  const artwork = Array.isArray(track.artwork) ? track.artwork : [];
  const bestArtwork = artwork.find((item) => String(item?.src ?? '').trim());
  return {
    sid: track.sid,
    title: track.title,
    artist: track.artist,
    artists_ids: track.artists_ids,
    album: track.album,
    albumid: track.albumid,
    src: track.src,
    status: track.status,
    explicit: track.explicit,
    blockedin: track.blockedin,
    mood: track.mood,
    genre: track.genre,
    lang: track.lang,
    listens: track.listens,
    uploaded_by: track.uploaded_by,
    artwork: bestArtwork ? [{ src: bestArtwork.src }] : [],
  };
}

/**
 * Вырезаем окно вокруг текущего индекса (не с нуля!), чтобы при плейлисте на 500+ треков
 * текущий и следующие ~250 треков гарантированно остались в снимке после фона.
 */
export function sliceSnapshotPlaylist(playlist: readonly PulseTrack[], index: number, maxTracks = MAX_NATIVE_SESSION_TRACKS) {
  if (!playlist.length) return { playlist: [] as PulseTrack[], index: 0 };
  const clampedIndex = Math.max(0, Math.min(index, playlist.length - 1));
  if (playlist.length <= maxTracks) {
    return {
      playlist: playlist.map(compactSnapshotTrack),
      index: clampedIndex,
    };
  }
  const maxStart = playlist.length - maxTracks;
  const start = Math.max(0, Math.min(clampedIndex - SNAPSHOT_LOOKBACK_TRACKS, maxStart));
  return {
    playlist: playlist.slice(start, start + maxTracks).map(compactSnapshotTrack),
    index: clampedIndex - start,
  };
}

export function serializeNativeSessionSnapshot(snapshot: NativeSessionSnapshot): string {
  const windowed = sliceSnapshotPlaylist(snapshot.playlist, snapshot.index);
  return JSON.stringify({
    ...snapshot,
    playlist: windowed.playlist,
    index: windowed.index,
  });
}

export function parseNativeSessionSnapshot(raw: string | null | undefined): NativeSessionSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<NativeSessionSnapshot> | null;
    if (!parsed || !Array.isArray(parsed.playlist) || !parsed.playlist.length) return null;
    const rawKind = parsed.infiniteKind;
    const infiniteKind: NativeInfiniteKind =
      rawKind === 'wave' || rawKind === 'artist_wave' || rawKind === 'radio' ? rawKind : 'radio';
    const rawRepeat = parsed.repeatMode;
    const repeatMode: RepeatMode =
      rawRepeat === 'one' || rawRepeat === 'all' || rawRepeat === 'none' ? rawRepeat : 'none';
    const index = Number.isFinite(parsed.index)
      ? Math.max(0, Math.min(Number(parsed.index), parsed.playlist.length - 1))
      : 0;
    return {
      playlist: parsed.playlist,
      index,
      isPlaylist: Boolean(parsed.isPlaylist),
      collectionId: String(parsed.collectionId ?? '0'),
      collectionKind: parsed.collectionKind ?? '',
      collectionRawId: String(parsed.collectionRawId ?? '0'),
      isRadioMode: Boolean(parsed.isRadioMode),
      infiniteKind,
      radioSeedName: String(parsed.radioSeedName ?? ''),
      radioSeedTrackId: Number.isFinite(parsed.radioSeedTrackId) ? Number(parsed.radioSeedTrackId) : 0,
      radioSeedRaw: String(parsed.radioSeedRaw ?? ''),
      artistWaveId: String(parsed.artistWaveId ?? ''),
      repeatMode,
      queueShuffled: Boolean(parsed.queueShuffled),
      queueDirty: Boolean(parsed.queueDirty),
      offlineCollection: Boolean(parsed.offlineCollection),
    };
  } catch {
    return null;
  }
}

export function saveNativeSessionSnapshotToStorage(snapshot: NativeSessionSnapshot | null): string {
  if (typeof window === 'undefined') return '';
  try {
    if (!snapshot || !snapshot.playlist.length) {
      window.localStorage.removeItem(NATIVE_SESSION_STORAGE_KEY);
      return '';
    }
    const serialized = serializeNativeSessionSnapshot(snapshot);
    setItemWithEviction(window.localStorage, NATIVE_SESSION_STORAGE_KEY, serialized, PERSISTENT_KEYS);
    return serialized;
  } catch {
    return '';
  }
}

export function readNativeSessionSnapshotFromStorage(): NativeSessionSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    return parseNativeSessionSnapshot(window.localStorage.getItem(NATIVE_SESSION_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Преобразует элемент нативной очереди Swift в PulseTrack (фолбэк, если снимок не найден). */
export function queueTrackToPulseTrack(track: QueueTrack): PulseTrack {
  const artworkUrl = String(track.artwork ?? '').trim();
  return {
    sid: track.sid || '0',
    title: track.title || '',
    artist: track.artist || '',
    album: track.album || undefined,
    src: track.url || undefined,
    status: '1',
    artwork: artworkUrl ? [{ src: artworkUrl }] : [],
  };
}

export function matchRestoredTrackIndex(
  playlist: readonly PulseTrack[],
  options: {
    targetSid: string;
    targetNumId: number;
    targetUrl: string;
    title: string;
    artist: string;
    hintIndex?: number;
    resolveNumericId: (sid: PulseTrack['sid']) => number;
    normalizeUrl: (src: PulseTrack['src']) => string;
    toApiUrl: (path: string) => string;
  },
): number {
  const { targetSid, targetNumId, targetUrl, title, artist, hintIndex, resolveNumericId, normalizeUrl, toApiUrl } = options;

  if (targetSid) {
    const bySid = playlist.findIndex((item) => String(item.sid ?? '').trim() === targetSid);
    if (bySid >= 0) return bySid;
  }
  if (targetNumId > 0) {
    const byNum = playlist.findIndex((item) => resolveNumericId(item.sid) === targetNumId);
    if (byNum >= 0) return byNum;
  }
  if (targetUrl) {
    const byUrl = playlist.findIndex((item) => {
      const normalized = normalizeUrl(item.src);
      return Boolean(normalized && (normalized === targetUrl || toApiUrl(normalized) === targetUrl));
    });
    if (byUrl >= 0) return byUrl;
  }
  const cleanTitle = title.trim().toLowerCase();
  const cleanArtist = artist.trim().toLowerCase();
  if (cleanTitle) {
    const byMeta = playlist.findIndex((item) => {
      const itemTitle = String(item.title ?? '').trim().toLowerCase();
      const itemArtist = String(item.artist ?? '').trim().toLowerCase();
      return itemTitle === cleanTitle && (!cleanArtist || !itemArtist || itemArtist === cleanArtist);
    });
    if (byMeta >= 0) return byMeta;
  }
  if (typeof hintIndex === 'number' && Number.isInteger(hintIndex) && hintIndex >= 0 && hintIndex < playlist.length) {
    return hintIndex;
  }
  return -1;
}
