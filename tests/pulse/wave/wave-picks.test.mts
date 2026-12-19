import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_WAVE } from '../../../app/pulse/wave/wave-utils.ts';
import { matchesWavePick, WAVE_PICKS, wavePickPrefs } from '../../../app/pulse/wave/wave-picks.ts';

test('a quick Wave pick replaces the genre and mood, preserving account preferences', () => {
  const prefs = { ...DEFAULT_WAVE, genres: ['Pop'], moods: ['happy'], langs: ['ru'], explicit: false, character: 'discover' as const };
  const morning = WAVE_PICKS.find(pick => pick.value === 'morning')!;
  const fromMorning = wavePickPrefs(prefs, morning);
  assert.deepEqual(fromMorning.moods, ['energetic', 'happy', 'funny']);
  assert.deepEqual(fromMorning.genres, []);
  assert.equal(fromMorning.preset, 'morning');
  assert.equal(matchesWavePick(fromMorning, morning), true);

  const dance = WAVE_PICKS.find(pick => pick.value === 'Dance')!;
  const fromDance = wavePickPrefs(fromMorning, dance);
  assert.deepEqual(fromDance.genres, ['Dance']);
  assert.deepEqual(fromDance.moods, []);
  assert.equal(fromDance.preset, null);
  assert.equal(fromDance.explicit, false);
  assert.equal(fromDance.character, 'discover');
  assert.deepEqual(fromDance.langs, ['ru']);
  assert.equal(matchesWavePick(fromDance, morning), false);
  assert.equal(matchesWavePick(fromDance, dance), true);
  assert.deepEqual(prefs.genres, ['Pop']);
});

test('the reels rebase after either edge without changing the displayed offset', async () => {
  const { loopWavePickOffset } = await import('../../../app/pulse/wave/wave-picks.ts');
  assert.equal(loopWavePickOffset(251, 1000), 1251);
  assert.equal(loopWavePickOffset(2251, 1000), 1251);
  assert.equal(loopWavePickOffset(1251, 1000), 1251);
  assert.equal(loopWavePickOffset(2000, 1000), 1000);
  assert.equal(loopWavePickOffset(251, 0), 251);
});

test('original Wave character modes are available as quick picks', () => {
  const discoveries = WAVE_PICKS.find(pick => pick.kind === 'character' && pick.value === 'discover')!;
  const mine = WAVE_PICKS.find(pick => pick.kind === 'character' && pick.value === 'familiar')!;
  const value = wavePickPrefs({ ...DEFAULT_WAVE, genres: ['Dance'] }, discoveries);
  assert.equal(value.character, 'discover');
  assert.deepEqual(value.genres, []);
  assert.equal(matchesWavePick(value, discoveries), true);
  assert.equal(matchesWavePick(value, mine), false);
});
