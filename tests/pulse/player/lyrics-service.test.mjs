import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { stripLrcWordTimestamps } from '../../../app/lib/lrc.ts';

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
    '../../lib/lrc': { parseLyricsText: (lyrics) => lyrics ? [{ text: lyrics }] : [], stripLrcWordTimestamps },
    './external-track-ids': { getResolvedExternalIds: () => ({}), songIdWith: (_map, sid) => Number(sid) || 0 },
  };
  const source = readFileSync(new URL('../../../app/pulse/player/lyrics-service.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: (name) => modules[name], Error, AbortController });
  return { load: exports.loadPulseLyrics, entries, calls: () => requests, ApiError };
}

test('empty lyrics are cached and not requested again', async () => {
  const service = createService(async () => ({ lyrics: '', source: 'none' }));
  await service.load({ sid: 42 });
  await service.load({ sid: 42 });
  assert.equal(service.calls(), 1);
  assert.equal(service.entries.get('lyrics:v2:42').ttl, 24 * 60 * 60 * 1000);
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

test('older cached lyrics are cleaned without another network request', async () => {
  const service = createService(async () => { throw new Error('unexpected request'); });
  service.entries.set('lyrics:v2:45', { value: { lines: [{ text: '<00:01.00>One <00:02.00>two', time: 1 }], source: 'lrc.red' } });
  const result = await service.load({ sid: 45 });
  assert.equal(result.lines[0].text, 'One two');
  assert.equal(result.lines[0].time, 1);
  assert.equal(service.calls(), 0);
});
