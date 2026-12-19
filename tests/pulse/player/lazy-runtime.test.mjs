import assert from 'node:assert/strict';
import test from 'node:test';
import { createPulseRuntimeBridge } from '../../../app/context/pulse-runtime-bridge.ts';

test('actions from the first click are forwarded once after Pulse mounts', async () => {
  const calls = [];
  let requests = 0;
  const bridge = createPulseRuntimeBridge(() => { requests++; return true; }, error => { throw error; });
  const start = bridge.pending.startWave('label');
  assert.equal(requests, 1);
  assert.equal(bridge.pending.currentSongId, 0);
  assert.deepEqual(calls, []);

  const runtime = {
    startWave: async label => { calls.push(label); return true; },
    playTrack: async id => { calls.push(id); },
  };
  bridge.settle(runtime);
  bridge.settle(runtime);
  assert.equal(await start, true);
  await bridge.pending.playTrack(73); // A previously captured callback still works.
  assert.equal(requests, 1);
  assert.deepEqual(calls, ['label', 73]);
});

test('failed load or leaving the boundary settles requests without playing later', async () => {
  let mounted = true;
  let calls = 0;
  const bridge = createPulseRuntimeBridge(() => mounted, error => { throw error; });
  const early = bridge.pending.startWave();
  mounted = false;
  bridge.settle();
  assert.equal(await early, false);
  assert.equal(await bridge.pending.startWave(), false);
  bridge.settle({ startWave: async () => { calls++; return true; } });
  assert.equal(calls, 0);
});
