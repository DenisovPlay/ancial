import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeCrossfadeVolumes,
  findNextCrossfadeTrackIndex,
  isDeckReadyToCrossfade,
  isDeckStopped,
  MIN_AUDIBLE_CROSSFADE_VOLUME,
  SILENT_WAV_DATA_URI,
} from '../../app/pulse/player/web-crossfade.ts';

test('SILENT_WAV_DATA_URI is a valid 16-bit mono PCM WAV filled with digital silence', () => {
  assert.ok(SILENT_WAV_DATA_URI.startsWith('data:audio/wav;base64,'));
  const raw = Buffer.from(SILENT_WAV_DATA_URI.slice('data:audio/wav;base64,'.length), 'base64');
  assert.equal(raw.toString('ascii', 0, 4), 'RIFF');
  assert.equal(raw.toString('ascii', 8, 12), 'WAVE');
  assert.equal(raw.toString('ascii', 12, 16), 'fmt ');
  assert.equal(raw.readUInt16LE(20), 1); // PCM
  assert.equal(raw.readUInt16LE(22), 1); // mono
  assert.equal(raw.readUInt16LE(34), 16); // 16-bit
  assert.equal(raw.toString('ascii', 36, 40), 'data');
  const dataSize = raw.readUInt32LE(40);
  assert.equal(raw.length, 44 + dataSize);
  assert.ok(dataSize > 0);
  for (let i = 44; i < raw.length; i += 1) {
    assert.equal(raw[i], 0);
  }
});

test('computeCrossfadeVolumes keeps incoming strictly audible (> 0) for Chromium background playback', () => {
  const start = computeCrossfadeVolumes(0, 0.8);
  assert.equal(start.outgoingVolume, 0.8);
  assert.equal(start.incomingVolume, MIN_AUDIBLE_CROSSFADE_VOLUME);

  const mid = computeCrossfadeVolumes(0.5, 1);
  assert.ok(Math.abs(mid.outgoingVolume - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(mid.incomingVolume - Math.SQRT1_2) < 1e-6);

  const end = computeCrossfadeVolumes(1, 0.7);
  assert.ok(end.outgoingVolume < 1e-6);
  assert.equal(end.incomingVolume, 0.7);

  const muted = computeCrossfadeVolumes(0.3, 0);
  assert.deepEqual(muted, { outgoingVolume: 0, incomingVolume: 0 });
});

test('findNextCrossfadeTrackIndex skips disliked tracks, wraps on repeat-all, and blocks repeat-one', () => {
  const tracks = [{ sid: 1 }, { sid: 2 }, { sid: 3 }];
  const isDisliked = (t: { sid: number }) => t.sid === 2;

  assert.equal(findNextCrossfadeTrackIndex(tracks, 0, 'none', false, isDisliked), 2);
  assert.equal(findNextCrossfadeTrackIndex(tracks, 2, 'none', false, isDisliked), -1);
  assert.equal(findNextCrossfadeTrackIndex(tracks, 2, 'all', false, isDisliked), 0);
  assert.equal(findNextCrossfadeTrackIndex(tracks, 2, 'all', true, isDisliked), -1);
  assert.equal(findNextCrossfadeTrackIndex(tracks, 0, 'one', false, isDisliked), -1);
});

test('deck state helpers detect ready and stopped states accurately', () => {
  assert.equal(isDeckReadyToCrossfade({ paused: false, ended: false, readyState: 2 }), true);
  assert.equal(isDeckReadyToCrossfade({ paused: true, ended: false, readyState: 4 }), false);
  assert.equal(isDeckReadyToCrossfade({ paused: false, ended: false, readyState: 1 }), false);

  assert.equal(isDeckStopped({ paused: false, ended: false, duration: 180, currentTime: 175 }), false);
  assert.equal(isDeckStopped({ paused: false, ended: false, duration: 180, currentTime: 179.96 }), true);
  assert.equal(isDeckStopped({ paused: true, ended: false, duration: 180, currentTime: 100 }), true);
  assert.equal(isDeckStopped({ paused: false, ended: true, duration: 180, currentTime: 180 }), true);
});
