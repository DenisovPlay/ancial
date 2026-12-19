import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlobUrlCache } from '../../app/lib/blob-url-cache.ts';

test('private images survive pressure while shared and release after the last viewer', async () => {
  const cache = createBlobUrlCache(2, 4);
  const a = cache.retain('a');
  const b = cache.retain('a');
  const url = cache.put('a', new Blob(['large']));
  a();
  cache.clearUnused();
  assert.equal(await (await fetch(url)).text(), 'large');
  b();
  assert.equal(cache.get('a'), undefined);
  await assert.rejects(fetch(url));
});

test('both limits evict oldest unused images first', () => {
  const cache = createBlobUrlCache(2, 4);
  for (const key of ['a','b','c','ddd']) {
    const release = cache.retain(key);
    cache.put(key, new Blob([key]));
    release();
  }
  assert.equal(cache.get('b'), undefined);
  assert.ok(cache.get('c'));
  const release = cache.retain('e');
  cache.put('e', new Blob(['ee']));
  release();
  assert.equal(cache.get('ddd'), undefined);
  cache.clearUnused();
});
