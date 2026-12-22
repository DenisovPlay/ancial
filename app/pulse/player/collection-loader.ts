import type { PulseCollectionKind } from './pulse-player-types';

type Track = { sid?: string | number | null; src?: string | null };
type LoadOptions<T extends Track> = {
  kind: PulseCollectionKind;
  id: string;
  isOffline: boolean;
  remoteView?: boolean;
  fetchTracks: () => Promise<T[]>;
  readCachedTracks: () => T[];
  readDownloadedTracks: () => Promise<T[]>;
  resolveTrackId?: (sid: string | number | null | undefined) => string;
};

function defaultTrackKey(sid: string | number | null | undefined): string {
  return sid == null ? '' : String(sid).trim();
}

/** An offline playlist is the intersection of its own track list and this device's downloads. */
export async function loadPulseCollection<T extends Track>({
  kind, id, isOffline, remoteView, fetchTracks, readCachedTracks, readDownloadedTracks, resolveTrackId = defaultTrackKey,
}: LoadOptions<T>): Promise<{ tracks: T[]; offline: boolean }> {
  if (!id) return { tracks: [], offline: isOffline };
  if (kind === 'downloads') return { tracks: await readDownloadedTracks(), offline: true };

  if (!isOffline) {
    try {
      return { tracks: await fetchTracks(), offline: false };
    } catch (error) {
      // Don't replay an old snapshot if the service explicitly denied access.
      if (error && typeof error === 'object') {
        const status = 'status' in error ? Number(error.status) : 0;
        const code = 'message' in error ? String(error.message) : '';
        if ((status >= 400 && status < 500 && status !== 408 && status !== 429) ||
            ['access_denied', 'unauthorized', 'pagenotfound', 'playlist_not_found', 'not_logged_in'].includes(code)) {
          return { tracks: [], offline: false };
        }
      }
    }
  }

  if (kind === 'track') {
    const target = resolveTrackId(id) || defaultTrackKey(id);
    const downloaded = await readDownloadedTracks();
    return { tracks: downloaded.filter(track => defaultTrackKey(track.sid) === target).slice(0, 1), offline: true };
  }

  const cached = readCachedTracks();
  if (remoteView || !cached.length) return { tracks: cached, offline: true };
  const downloaded = await readDownloadedTracks();
  const ids = new Set(downloaded.flatMap(track => {
    const key = defaultTrackKey(track.sid);
    return key ? [key] : [];
  }));
  const tracks = cached
    .filter(track => {
      const key = resolveTrackId(track.sid) || defaultTrackKey(track.sid);
      return Boolean(key && ids.has(key));
    })
    .map(track => ({ ...track, src: 'offline-indexeddb' }));
  return { tracks, offline: true };
}
