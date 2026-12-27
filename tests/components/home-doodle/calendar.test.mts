import test from 'node:test';
import assert from 'node:assert/strict';
import { doodleFor, nextMidnight, seasonFor } from '../../../app/components/home-doodle/calendar.ts';
import * as winter from '../../../app/components/home-doodle/winter.ts';
import * as spring from '../../../app/components/home-doodle/spring.ts';
import * as summer from '../../../app/components/home-doodle/summer.ts';
import * as autumn from '../../../app/components/home-doodle/autumn.ts';

function scene(date: string) {
  return doodleFor(new Date(date + 'T12:00:00'))?.id ?? null;
}

test('Only the first week has a seasonal doodle. Mobile backgrounds last all season', () => {
  for (const [month, background, art] of [
    [3, 'spring', 'springtime'], [6, 'summer', 'summertime'],
    [9, 'autumn', 'autumn'], [12, 'winter', 'winter'],
  ] as const) {
    const firstWeek = new Date(2027, month - 1, 7);
    assert.equal(doodleFor(firstWeek)?.id, art);
    assert.equal(seasonFor(firstWeek), background);
    const later = new Date(2027, month - 1, 16);
    assert.equal(doodleFor(later), null);
    assert.equal(seasonFor(later), background);
    assert.equal(seasonFor(new Date(2027, month + 1, 28)), background);
  }
  assert.equal(scene('2027-06-01'), 'kids');
  assert.equal(scene('2027-09-01'), 'school');
  assert.equal(scene('2027-11-01'), null);
  assert.equal(scene('2027-02-01'), null);
});

test('Local midnight and year boundary', () => {
  const date = new Date(2027, 11, 30, 23, 59, 59, 999);
  assert.equal(nextMidnight(date), date.getTime() + 1);
  assert.equal(doodleFor(date)?.days, 2);
  assert.equal(scene('2027-12-25'), 'christmas');
  assert.equal(scene('2027-12-26'), 'countdown');
  assert.equal(scene('2027-12-31'), 'midnight');
  assert.equal(scene('2028-01-01'), 'birthday');
});

test('Variable dates, leap years and overlapping events', () => {
  assert.equal(scene('2027-03-08'), 'spring');
  assert.equal(scene('2027-03-09'), 'pancakes');
  assert.equal(scene('2027-03-14'), 'piDay');
  assert.equal(scene('2027-03-15'), null);
  assert.equal(scene('2027-05-02'), 'easter');
  assert.equal(scene('2027-06-26'), 'youth');
  assert.equal(scene('2027-10-17'), 'father');
  assert.equal(scene('2027-11-28'), 'mum');
  assert.equal(scene('2027-09-13'), 'codeDay');
  assert.equal(scene('2028-09-12'), 'codeDay');
  assert.equal(scene('2027-02-14'), 'ytDay');
  assert.equal(scene('2028-02-14'), 'love');
});

test('All 72 scenes can be selected and resolve in the requested bundle', () => {
  const bundles = { winter, spring, summer, autumn };
  const found = new Set();
  for (const date = new Date(2026, 0, 1); date.getFullYear() < 2033; date.setDate(date.getDate() + 1)) {
    const selection = doodleFor(date);
    if (!selection) continue;
    assert.ok(Object.hasOwn(bundles[selection.bundle], selection.id), selection.id);
    found.add(selection.id);
  }
  assert.equal(found.size, 72);
});
