import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresenceStore } from '../../app/lib/presence-store.ts';

test('one notification per affected selection per batch, stable unrelated snapshots', () => {
  const store = createPresenceStore<string>(1);
  const a = store.select([1, 2]);
  const b = store.select([3]);
  const prev = b.read();
  let calls = 0;
  a.subscribe(() => calls++);
  b.subscribe(() => assert.fail());
  store.publish([['1', 'a'], ['2', 'b']]);
  assert.equal(calls, 1);
  assert.deepEqual(a.read(), { 1: 'a', 2: 'b' });
  assert.equal(b.read(), prev);
});

test('overlapping subscriptions pin entries until the last unsubscribe', () => {
  const store = createPresenceStore<string>(1);
  const a = store.select([1]);
  const stop = a.subscribe(() => {});
  const stopOther = store.select([1]).subscribe(() => {});
  stop();
  store.publish([['1', 'a'], ['2', 'b'], ['3', 'c']]);
  assert.equal(a.read()[1], 'a');
  assert.equal(store.select([2]).read()[2], undefined);
  stopOther();
  store.publish([['4', 'd']]);
  assert.equal(a.read()[1], undefined);
});
