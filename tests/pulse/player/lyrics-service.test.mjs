import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { isSyncedLyrics, parseLyricsText } from '../../../app/lib/lrc.ts';

function createService(respond) {
  const entries = new Map();
  let requests = 0;
  class ApiError extends Error { constructor(status) { super('API error'); this.status = status; } }
  const cache = {
    get(key) { return entries.get(key)?.value ?? null; },
    set(key, value, options) { entries.set(key, { value, ttl: options.ttl }); },
  };
  const modules = {
    '../../lib/api-v2': { AncialAPI: { pulseLyrics: async (...args) => { requests++; return respond(...args); } }, AncialAPIError: ApiError },
    '../../lib/cache': { cache },
    '../../lib/lrc': { isSyncedLyrics, parseLyricsText },
    './external-track-ids': { getResolvedExternalIds: () => ({}), songIdWith: (_map, sid) => Number(sid) || 0 },
  };
  const source = readFileSync(new URL('../../../app/pulse/player/lyrics-service.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: (name) => modules[name], Error, AbortController });
  return { load: exports.loadPulseLyrics, entries, calls: () => requests, ApiError };
}

test('empty lyrics are cached until the next refresh window', async () => {
  const service = createService(async () => ({ lyrics: '', source: 'none' }));
  await service.load({ sid: 42 });
  await service.load({ sid: 42 });
  assert.equal(service.calls(), 1);
  assert.equal(service.entries.get('lyrics:v2:42').ttl, 6 * 60 * 60 * 1000);
});

test('provider errors are cached briefly to avoid repeated requests', async () => {
  const service = createService(async () => { throw new Error('offline'); });
  assert.equal((await service.load({ sid: 43 })).failed, true);
  assert.equal((await service.load({ sid: 43 })).failed, true);
  assert.equal(service.calls(), 1);
  assert.equal(service.entries.get('lyrics:v2:43').ttl, 15 * 60 * 1000);
});

test('aborted requests are not cached', async () => {
  const abort = new Error('cancelled'); abort.name = 'AbortError';
  const service = createService(async () => { throw abort; });
  await assert.rejects(service.load({ sid: 44 }), { name: 'AbortError' });
  assert.equal(service.entries.size, 0);
});

test('cached lyrics with per-word timestamps are re-read instead of shown stripped', async () => {
  const service = createService(async () => ({ lyrics: '[00:00.40]<00:00.40>One <00:01.00>two', source: 'lrc.red' }));
  service.entries.set('lyrics:v2:46', { value: { lines: [{ text: '<00:00.40>One <00:01.00>two', time: 0.4 }], source: 'lrc.red' } });
  const result = await service.load({ sid: 46 });
  assert.equal(service.calls(), 1);
  assert.deepEqual(result.lines[0].words, [{ text: 'One', time: 0.4 }, { text: 'two', time: 1 }]);
});

test('synced cached lyrics without word markers do not request again', async () => {
  const service = createService(async () => { throw new Error('unexpected request'); });
  service.entries.set('lyrics:v2:47', { value: { lines: [{ text: 'One two', time: 1 }], source: 'lrc.red' } });
  const result = await service.load({ sid: 47 });
  assert.equal(result.lines[0].text, 'One two');
  assert.equal(result.lines[0].words, undefined);
  assert.equal(service.calls(), 0);
});

test('old empty and plain cache entries are revalidated once, then use the new result', async () => {
  const service = createService(async () => ({ lyrics: '[00:01.00]Upgraded', source: 'lrclib' }));
  service.entries.set('lyrics:v2:48', { value: { lines: parseLyricsText('Old plain'), source: 'lrclib' } });
  service.entries.set('lyrics:v2:49', { value: { lines: [], source: 'none' } });
  for (const sid of [48, 49]) {
    const { lines } = await service.load({ sid });
    assert.equal(isSyncedLyrics(lines), true);
    assert.ok(lines.some(line => line.text === 'Upgraded'));
  }
  assert.equal(service.entries.get('lyrics:v2:48').ttl, 24 * 60 * 60 * 1000);
  await service.load({ sid: 48 });
  await service.load({ sid: 49 });
  assert.equal(service.calls(), 2);
});

test('author plain text is retained without an early refresh', async () => {
  const service = createService(async () => { throw new Error('unexpected request'); });
  service.entries.set('lyrics:v2:50', { value: { lines: parseLyricsText('Author'), source: 'author' } });
  assert.equal((await service.load({ sid: 50 })).lines[0].text, 'Author');
  assert.equal(service.calls(), 0);
});

test('temporary upstream failure keeps plain text and uses the short cooldown', async () => {
  const service = createService(async () => ({ lyrics: 'Plain', source: 'lrclib', retry_soon: true }));
  assert.equal((await service.load({ sid: 51 })).lines[0].text, 'Plain');
  await service.load({ sid: 51 });
  assert.equal(service.calls(), 1);
  assert.equal(service.entries.get('lyrics:v2:51').ttl, 15 * 60 * 1000);

  const offline = createService(async () => { throw new Error('offline'); });
  offline.entries.set('lyrics:v2:52', { value: { lines: parseLyricsText('Previous'), source: 'lrclib' } });
  assert.equal((await offline.load({ sid: 52 })).lines[0].text, 'Previous');
});
