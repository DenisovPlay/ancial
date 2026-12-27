import test from 'node:test';
import assert from 'node:assert/strict';

import {
  compactSnapshotTrack,
  matchRestoredTrackIndex,
  parseNativeSessionSnapshot,
  queueTrackToPulseTrack,
  serializeNativeSessionSnapshot,
  sliceSnapshotPlaylist,
  type NativeSessionSnapshot,
} from '../../app/pulse/player/native-session-snapshot.ts';
import { PERSISTENT_KEYS } from '../../app/lib/cache.ts';

test('pulse_native_active_session is protected in PERSISTENT_KEYS against localStorage eviction', () => {
  assert.equal(PERSISTENT_KEYS.has('pulse_native_active_session'), true);
});

test('compactSnapshotTrack strips heavy who_listen arrays and redundant artwork sizes', () => {
  const heavy = {
    sid: 42,
    title: 'Track',
    artist: 'Artist',
    src: '/uploads/42.mp3',
    who_listen: Array.from({ length: 2000 }, (_, i) => String(i + 1)),
    artwork: [
      { src: '/img/a.png' },
      { src: '/img/a.png' },
      { src: '/img/a.png' },
    ],
  };
  const compact = compactSnapshotTrack(heavy);
  assert.equal('who_listen' in compact, false);
  assert.equal(compact.artwork?.length, 1);
  assert.equal(compact.artwork?.[0]?.src, '/img/a.png');
  assert.ok(JSON.stringify(compact).length < 400);
});

test('sliceSnapshotPlaylist windows around current index past 300 tracks instead of dropping it', () => {
  const tracks = Array.from({ length: 500 }, (_, i) => ({
    sid: i + 1,
    title: `Track ${i + 1}`,
    artist: 'Artist',
  }));
  const sliced = sliceSnapshotPlaylist(tracks, 380, 300);
  assert.equal(sliced.playlist.length, 300);
  assert.equal(sliced.playlist[sliced.index]?.sid, 381);
  // Upcoming tracks after current track are preserved for background queue continuation.
  assert.equal(sliced.playlist[sliced.index + 1]?.sid, 382);
  assert.equal(sliced.playlist[sliced.playlist.length - 1]?.sid, 500);
});

test('serialize/parse preserves full playlist, radio, wave, and repeat context', () => {
  const snapshot: NativeSessionSnapshot = {
    playlist: [
      { sid: '10', title: 'One', artist: 'A', src: '/a.mp3' },
      { sid: '20', title: 'Two', artist: 'B', src: '/b.mp3' },
    ],
    index: 1,
    isPlaylist: true,
    collectionId: 'artist_wave_7',
    collectionKind: 'genlist',
    collectionRawId: 'ArtistWave_7',
    isRadioMode: true,
    infiniteKind: 'artist_wave',
    radioSeedName: 'CMH',
    radioSeedTrackId: 0,
    radioSeedRaw: '',
    artistWaveId: '7',
    repeatMode: 'all',
    queueShuffled: true,
    queueDirty: true,
    offlineCollection: false,
  };
  const parsed = parseNativeSessionSnapshot(serializeNativeSessionSnapshot(snapshot));
  assert.ok(parsed);
  assert.equal(parsed.isPlaylist, true);
  assert.equal(parsed.collectionId, 'artist_wave_7');
  assert.equal(parsed.infiniteKind, 'artist_wave');
  assert.equal(parsed.artistWaveId, '7');
  assert.equal(parsed.repeatMode, 'all');
  assert.equal(parsed.queueShuffled, true);
  assert.equal(parsed.index, 1);
  assert.equal(parsed.playlist.length, 2);
});

test('matchRestoredTrackIndex matches by sid, numeric id, url, title+artist, and hint fallback', () => {
  const playlist = [
    { sid: 'ext_yandex_1', title: 'Alpha', artist: 'A', src: '/a.mp3' },
    { sid: '55', title: 'Beta', artist: 'B', src: '/b.mp3' },
  ];
  const base = {
    resolveNumericId: (sid: number | string | null | undefined) => Number.parseInt(String(sid ?? ''), 10) || 0,
    normalizeUrl: (src: string | null | undefined) => String(src ?? ''),
    toApiUrl: (path: string) => `https://backend.ru.zypo.cc${path}`,
  };

  assert.equal(
    matchRestoredTrackIndex(playlist, { ...base, targetSid: '55', targetNumId: 55, targetUrl: '', title: '', artist: '' }),
    1,
  );
  assert.equal(
    matchRestoredTrackIndex(playlist, { ...base, targetSid: '', targetNumId: 0, targetUrl: 'https://backend.ru.zypo.cc/a.mp3', title: '', artist: '' }),
    0,
  );
  // Offline temp file URL + missing sid falls back to title + artist match.
  assert.equal(
    matchRestoredTrackIndex(playlist, { ...base, targetSid: '', targetNumId: 0, targetUrl: 'file:///tmp/x.mp3', title: 'Beta', artist: 'B' }),
    1,
  );
});

test('queueTrackToPulseTrack converts native Swift queue item into playable PulseTrack', () => {
  const track = queueTrackToPulseTrack({
    index: 4,
    sid: '99',
    url: 'https://backend.ru.zypo.cc/99.mp3',
    title: 'Next Song',
    artist: 'Band',
    album: 'LP',
    artwork: 'https://backend.ru.zypo.cc/cover.png',
  });
  assert.equal(track.sid, '99');
  assert.equal(track.title, 'Next Song');
  assert.equal(track.src, 'https://backend.ru.zypo.cc/99.mp3');
  assert.equal(track.artwork?.[0]?.src, 'https://backend.ru.zypo.cc/cover.png');
});
