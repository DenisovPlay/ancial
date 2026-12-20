import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { weatherAstroDisplay } from '../../app/apps/included/weather/weather-model.ts';

test('missing or invalid astronomy data does not acquire invented values', () => {
  for (const astro of [null, undefined, {}, { sunrise: ' ', sunset: '25:04', uvIndex: -1, moonVal: 4, moonPhase: null }]) {
    const display = weatherAstroDisplay(astro);
    for (const field of ['sunrise', 'sunset', 'uvIndex', 'uvText', 'moonPhase', 'moonPercent']) {
      assert.equal(display[field], null, field);
    }
  }
});

test('legitimate zero and midnight survive and illumination uses the reported phase', () => {
  assert.deepEqual(weatherAstroDisplay({
    sunrise: '00:00', sunset: ' 18:33 ', uvIndex: 0, uvText: 'Low',
    moonVal: 0, moonPhase: 'New Moon', moonEstimated: true,
  }), {
    sunrise: '00:00', sunset: '18:33', uvIndex: 0, uvText: 'Low',
    moonPercent: 0, moonPhase: 'New Moon', moonEstimated: true,
  });
  assert.equal(weatherAstroDisplay({ moonVal: 0.5 }).moonPercent, 100);
  assert.equal(weatherAstroDisplay({ moonVal: 0.25 }).moonPercent, 50);
});

test('both weather cards display no data when needed and flag estimated moon values', () => {
  const page = readFileSync(new URL('../../app/apps/included/weather/weather-content.tsx', import.meta.url), 'utf8');
  for (const field of ['sunrise', 'sunset', 'uvIndex']) assert.ok(page.includes(`astro.${field} ?? noAstroData`));
  assert.match(page, /astro\.moonPercent === null \? noAstroData/);
  assert.match(page, /astro\.moonEstimated \? '≈ '/);
  assert.doesNotMatch(page, /\b05:30\b|\b21:15\b|Полнолуние|astro\?\.uvIndex \?\? 3/);
});
