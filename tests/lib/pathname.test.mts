import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizePathname } from '../../app/lib/pathname.ts';
import {
  getCreatorsNavigation,
  isCreatorsNavItemActive,
  isCreatorsNavTabActive,
} from '../../app/creators/creators-navigation.ts';

test('normalizePathname strips trailing slashes while preserving root', () => {
  assert.equal(normalizePathname('/'), '/');
  assert.equal(normalizePathname('///'), '/');
  assert.equal(normalizePathname('/creators/'), '/creators');
  assert.equal(normalizePathname('/creators/oauth/'), '/creators/oauth');
  assert.equal(normalizePathname('/pulse/'), '/pulse');
  assert.equal(normalizePathname('/creators'), '/creators');
  assert.equal(normalizePathname(null), '');
  assert.equal(normalizePathname(undefined), '');
});

test('Creators navigation highlights tabs and dropdown items with or without trailing slash', () => {
  const tabs = getCreatorsNavigation();
  const overview = tabs[0];
  const zynt = tabs[1];
  const pulse = tabs[2];
  const oauth = tabs[3];

  assert.equal(isCreatorsNavTabActive(overview, '/creators'), true);
  assert.equal(isCreatorsNavTabActive(overview, '/creators/'), true);

  assert.equal(isCreatorsNavTabActive(oauth, '/creators/oauth'), true);
  assert.equal(isCreatorsNavTabActive(oauth, '/creators/oauth/'), true);
  assert.equal(isCreatorsNavTabActive(oauth, '/creators/oauth/new/'), true);
  assert.equal(isCreatorsNavTabActive(oauth, '/creators/oauth/edit/'), true);

  assert.equal('items' in zynt, true);
  if ('items' in zynt) {
    assert.equal(isCreatorsNavTabActive(zynt, '/creators/games/'), true);
    assert.equal(isCreatorsNavTabActive(zynt, '/creators/games/overview/'), true);
    assert.equal(isCreatorsNavItemActive(zynt.items[0], '/creators/games/overview/'), true);
    assert.equal(isCreatorsNavItemActive(zynt.items[1], '/creators/games/'), true);
    assert.equal(isCreatorsNavItemActive(zynt.items[1], '/creators/games/new/'), true);
  }

  assert.equal('items' in pulse, true);
  if ('items' in pulse) {
    assert.equal(isCreatorsNavTabActive(pulse, '/creators/pulse/'), true);
    assert.equal(isCreatorsNavItemActive(pulse.items[0], '/creators/pulse/'), true);
    assert.equal(isCreatorsNavItemActive(pulse.items[1], '/creators/pulse/tracks/'), true);
  }
});
