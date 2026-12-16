import assert from 'node:assert/strict';
import test from 'node:test';

import {
  gameDetailsCloseTarget,
  gameDetailsHref,
  gameDetailsIdFromPath,
  gameDetailsNavigation,
  gameDetailsShareUrl,
  parseGameDetailsId,
} from '../../app/apps/game-details-route.ts';

test('game IDs are strict positive safe integers', () => {
  assert.equal(parseGameDetailsId('24'), 24);
  for (const invalid of ['', '0', '-1', '+1', '01', '2e3', '1.2', '1&foo=2', '1/2', ' 3 ', '9007199254740992', 0, 3.2, Infinity, null]) {
    assert.equal(parseGameDetailsId(invalid), null, String(invalid));
  }
  assert.equal(gameDetailsIdFromPath('/apps/game/24/'), 24);
  assert.equal(gameDetailsIdFromPath('/apps/game/24/extra'), null);
  assert.equal(gameDetailsIdFromPath('/apps/game/%2F'), null);
  assert.equal(gameDetailsIdFromPath('/apps/game/%E0%A4%A'), null);
  assert.equal(gameDetailsIdFromPath('/apps/overlay/24'), null);
});

test('share always emits the canonical public game details link, never the player', () => {
  assert.equal(gameDetailsHref(24), '/apps/game/24');
  assert.equal(gameDetailsShareUrl('24'), 'https://zypo.cc/apps/game/24');
  assert.equal(gameDetailsShareUrl('24?q=private'), null);
});

test('opening preserves catalog URL state and closing only goes Back for a catalog entry', () => {
  const location = new URL('https://localhost/apps/category/adventures?q=dogs&view=grid#featured');
  const opened = gameDetailsNavigation(42, location);
  assert.equal(opened?.href, '/apps/game/42?q=dogs&view=grid#featured');
  assert.deepEqual(gameDetailsCloseTarget(opened?.state, location.search, location.hash), { back: true });
  assert.deepEqual(gameDetailsCloseTarget(null, location.search, location.hash), { back: false, href: '/apps?q=dogs&view=grid#featured' });
  assert.equal(gameDetailsNavigation(42, new URL('https://localhost/apps/game/11')), null);
});
