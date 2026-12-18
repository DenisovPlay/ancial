import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appPlayDestination,
  nextRecentAppIds,
  parseRecentAppIds,
  recentAppStorageKey,
  resolveHomeAppSample,
  resolveRecentApps,
  sampleHomeApps,
} from '../../app/apps/app-home-model.ts';
import type { LegacyAppSummary } from '../../app/apps/apps-model.ts';

const game = (id: number, red_chois = 0): LegacyAppSummary => ({
  id, red_chois, downloads: 0, name: `Game ${id}`, cover: '', desk: '',
});

test('the slider samples exactly three distinct games without depending on editor selection', () => {
  const games = [game(1, 1), game(2), game(2), game(3), game(4)];
  assert.deepEqual(sampleHomeApps(games, () => 0).map(({ id }) => id), [1, 2, 3]);
  assert.deepEqual(sampleHomeApps(games, () => 0.99).map(({ id }) => id), [4, 1, 2]);
  assert.deepEqual(sampleHomeApps([game(2), game(2)], () => 0).map(({ id }) => id), [2]);
  assert.deepEqual(sampleHomeApps([], () => 0), []);
});

test('fresh catalogue data preserves sample order and fills only a missing slot', () => {
  assert.deepEqual(resolveHomeAppSample([game(3), game(4), game(2), game(5)], ['2', '1', '3']).map(({ id }) => id), [2, 3, 4]);
  assert.deepEqual(resolveHomeAppSample([game(3), game(1), game(2)], ['2', '1', '3']).map(({ id }) => id), [2, 1, 3]);
});

test('recent launch history is bounded, deduplicated and scoped by account readiness', () => {
  assert.equal(recentAppStorageKey(42, true), null);
  assert.notEqual(recentAppStorageKey(42, false), recentAppStorageKey(43, false));
  assert.notEqual(recentAppStorageKey(42, false), recentAppStorageKey(null, false));
  assert.equal(recentAppStorageKey('unsafe:account', false), null);
  assert.deepEqual(parseRecentAppIds('[]'), []);
  assert.deepEqual(parseRecentAppIds('{bad'), []);
  assert.deepEqual(parseRecentAppIds('["https://example.invalid",42,"42",null]'), ['42']);
  assert.deepEqual(nextRecentAppIds('["1","2","3","4","5","6","7","8"]', 9), ['9', '1', '2', '3', '4', '5', '6', '7']);
  assert.deepEqual(nextRecentAppIds('["2","3"]', 3), ['3', '2']);
  assert.deepEqual(resolveRecentApps([game(3), game(4), game(1)], ['4', '2', '1']).map(({ id }) => id), [4, 1]);
});

test('only real browser-play destinations are accepted at the launch button', () => {
  for (const link of [undefined, '', '/apps', 'https://zypo.cc/apps/', 'javascript:alert(1)', 'https://[']) {
    assert.equal(appPlayDestination(link), null);
  }
  assert.equal(appPlayDestination('/apps/overlay/hgl'), '/apps/overlay/hgl');
  assert.equal(appPlayDestination('/apps/overlay/5'), '/apps/overlay/5');
  assert.equal(appPlayDestination('/apps/play/5/?mode=x#start'), '/apps/overlay/5?mode=x#start');
  assert.equal(appPlayDestination('https://elsewhere.invalid/apps/play/5'), 'https://elsewhere.invalid/apps/play/5');
  assert.equal(appPlayDestination('/anui/apps/playoverlay?gm=hgl'), '/apps/overlay/hgl');
  assert.equal(appPlayDestination('https://example.invalid/game'), 'https://example.invalid/game');
});
