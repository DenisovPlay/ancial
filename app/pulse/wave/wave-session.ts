type WaveTrackId = {
  sid?: string | number | null;
  title?: string | null;
  artist?: string | null;
  src?: string | null;
};

function recordingKeys(track: WaveTrackId): string[] {
  const clean = (value: string | null | undefined) => (value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
  const title = clean(track.title);
  // An album and a single may each have a row for the same recording.
  // Preserve version labels; same title by a different artist isn't a match.
  const credits = clean(track.artist).split(/\s*,\s*/u).filter(Boolean).sort().join(',');
  const source = track.src?.trim();
  return [
    ...(title && credits ? [JSON.stringify(['credits', title, credits])] : []),
    ...(source ? [JSON.stringify(['source', source])] : []),
  ];
}

function sessionKey(sid: WaveTrackId['sid']): string {
  const key = String(sid ?? '').trim();
  return /^\d+$/.test(key) ? key.replace(/^0+/, '') : key;
}

/** Keep the whole Wave session locally; only the API exclusion window is bounded. */
export class WaveSession {
  private readonly seen = new Set<string>();
  private readonly recordings = new Set<string>();

  remember(tracks: readonly WaveTrackId[]) {
    for (const track of tracks) {
      const key = sessionKey(track.sid);
      if (key) this.seen.add(key);
      for (const recording of recordingKeys(track)) this.recordings.add(recording);
    }
  }

  rememberIds(ids: Iterable<WaveTrackId['sid']>) {
    for (const id of ids) {
      const key = sessionKey(id);
      if (key) this.seen.add(key);
    }
  }

  reset() {
    this.seen.clear();
    this.recordings.clear();
  }

  exclusions(resolved: Readonly<Record<string, number>> = {}): string[] {
    const out = new Set<string>();
    for (const key of this.seen) {
      out.add(key);
      if (Object.hasOwn(resolved, key) && resolved[key] > 0) {
        out.add(String(resolved[key]));
      }
    }
    return Array.from(out).slice(-200);
  }

  take<T extends WaveTrackId>(batch: readonly T[], resolved: Readonly<Record<string, number>> = {}): T[] {
    // An external track can gain a database ID once playback registers it.
    const identities = new Set(this.seen);
    for (const key of this.seen) {
      if (Object.hasOwn(resolved, key) && resolved[key] > 0) identities.add(String(resolved[key]));
    }
    return batch.filter((track) => {
      const key = sessionKey(track.sid);
      const local = Object.hasOwn(resolved, key) && resolved[key] > 0 ? String(resolved[key]) : key;
      const recordings = recordingKeys(track);
      if (!key || identities.has(key) || identities.has(local) ||
          recordings.some((recording) => this.recordings.has(recording))) return false;
      for (const recording of recordings) this.recordings.add(recording);
      this.seen.add(key);
      identities.add(key);
      identities.add(local);
      return true;
    });
  }
}
