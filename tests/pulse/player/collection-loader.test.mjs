import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPulseCollection } from '../../../app/pulse/player/collection-loader.ts';

const saved = [{ sid: '3', src: 'offline-indexeddb' }, { sid: '2', src: 'offline-indexeddb' }, { sid: '77', src: 'offline-indexeddb' }];
const cached = [
  { sid: '1', src: 'https://example.test/1.mp3', status: '1' },
  { sid: 2, src: 'https://example.test/2.mp3', status: '1', title: 'Second' },
  { sid: 3, src: 'https://example.test/3.mp3', status: '1', blockedin: ['CA'] },
];
const options = overrides => ({
  kind: 'playlist', id: '32', isOffline: true,
  fetchTracks: () => assert.fail('known offline playback must not wait for an API request'),
  readCachedTracks: () => cached,
  readDownloadedTracks: async () => saved,
  ...overrides,
});

test('offline play keeps just this playlist’s downloaded tracks in playlist order', async () => {
  const { tracks, offline } = await loadPulseCollection(options());
  assert.equal(offline, true);
  assert.deepEqual(tracks, cached.slice(1).map(track => ({ ...track, src: 'offline-indexeddb' })));
  assert.match(cached[1].src, /^https:/);
});

test('playlist playback falls back on a lost connection without mixing in other downloads', async () => {
  for (const kind of ['playlist', 'genlist']) {
    const { tracks, offline } = await loadPulseCollection(options({
      kind, isOffline: false,
      fetchTracks: async () => { throw new TypeError('Failed to fetch'); },
    }));
    assert.equal(offline, true);
    assert.deepEqual(tracks.map(track => track.sid), [2, 3]);
  }
});

test('online play uses the whole live playlist, and a denied request never falls back to a cache', async () => {
  const result = await loadPulseCollection(options({
    isOffline: false,
    fetchTracks: async () => cached,
    readDownloadedTracks: () => assert.fail('must not inspect downloads for an online collection'),
  }));
  assert.deepEqual(result, { tracks: cached, offline: false });
  const denied = await loadPulseCollection(options({
    isOffline: false,
    fetchTracks: async () => { throw Object.assign(new Error('access_denied'), { status: 403 }); },
    readCachedTracks: () => assert.fail('must not use a cache after an access denial'),
  }));
  assert.deepEqual(denied, { tracks: [], offline: false });
});

test('a playlist without a saved list or downloaded members does not become Downloads', async () => {
  for (const readCachedTracks of [() => [], () => [cached[0]]]) {
    const result = await loadPulseCollection(options({ readCachedTracks }));
    assert.deepEqual(result, { tracks: [], offline: true });
  }
  assert.deepEqual(await loadPulseCollection(options({ kind: 'downloads', id: 'downloads' })), { tracks: saved, offline: true });
  assert.deepEqual(await loadPulseCollection(options({ kind: 'track', id: '3' })), { tracks: [saved[0]], offline: true });
  assert.deepEqual(await loadPulseCollection(options({ kind: 'track', id: '1' })), { tracks: [], offline: true });
});

test('remote queue display never depends on which files are downloaded on this device', async () => {
  const result = await loadPulseCollection(options({
    remoteView: true,
    readDownloadedTracks: () => assert.fail('remote display should retain song positions'),
  }));
  assert.deepEqual(result.tracks, cached);
});

test('offline play matches resolved external track IDs and falls back on aborted fetch', async () => {
  const externalCached = [
    { sid: 'ext_yandex_900', src: 'https://example.test/ext.mp3', status: '1', title: 'External' },
    { sid: ' 3 ', src: 'https://example.test/3.mp3', status: '1', title: 'Trimmed' },
  ];
  const resolveTrackId = (sid) => (String(sid).trim() === 'ext_yandex_900' ? '77' : String(sid ?? '').trim());
  const abortError = Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });

  const playlistRes = await loadPulseCollection(options({
    isOffline: false,
    fetchTracks: async () => { throw abortError; },
    readCachedTracks: () => externalCached,
    resolveTrackId,
  }));
  assert.equal(playlistRes.offline, true);
  assert.deepEqual(playlistRes.tracks.map(track => track.sid), ['ext_yandex_900', ' 3 ']);
  assert.ok(playlistRes.tracks.every(track => track.src === 'offline-indexeddb'));

  const singleRes = await loadPulseCollection(options({
    kind: 'track',
    id: 'ext_yandex_900',
    isOffline: true,
    resolveTrackId,
  }));
  assert.equal(singleRes.offline, true);
  assert.deepEqual(singleRes.tracks, [saved[2]]);
});
