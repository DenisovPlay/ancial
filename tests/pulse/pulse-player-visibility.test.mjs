import test from 'node:test';
import assert from 'node:assert/strict';

import { shouldRunPulseFullPlayerWork, usesPulseBottomPlayerOnDesktop } from '../../app/pulse/player/pulse-player-visibility.ts';

test('full-player work is disabled while the player is mini', () => {
  assert.equal(shouldRunPulseFullPlayerWork('mini', true, true), false);
});

test('full-player work is disabled while the player is closed', () => {
  assert.equal(shouldRunPulseFullPlayerWork('full', false, true), false);
  assert.equal(shouldRunPulseFullPlayerWork('full', true, false), false);
});

test('full-player work runs only when full player is actually visible', () => {
  assert.equal(shouldRunPulseFullPlayerWork('full', true, true), true);
});

test('desktop keeps the Pulse player on the rail in every Creators section', () => {
  for (const path of ['/creators', '/creators/games', '/creators/oauth', '/creators/pulse', '/creators/pulse/', '/creators/pulse/upload', '/creators/pulse/lyrics']) {
    assert.equal(usesPulseBottomPlayerOnDesktop(path), false, path);
  }
  for (const path of ['/pulse', '/pulse/', '/pulse/my', '/pulse/track/52', '/new/pulse']) {
    assert.equal(usesPulseBottomPlayerOnDesktop(path), true, path);
  }
});
