import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clearAudioPreload } from '../../../app/pulse/player/audio-preload.ts';

test('clearing the audio preloader drops the old source before reloading and is idempotent', () => {
  let source = '/next-track.mp3';
  const calls = [];
  const audio = {
    hasAttribute: name => name === 'src' && source !== null,
    removeAttribute: name => { assert.equal(name, 'src'); source = null; calls.push('remove'); },
    load: () => { assert.equal(source, null); calls.push('load'); },
  };
  clearAudioPreload(audio);
  clearAudioPreload(audio);
  clearAudioPreload(null);
  assert.deepEqual(calls, ['remove', 'load']);
});

test('Pulse releases the network preloader on close and teardown, not in the exit animation', () => {
  const code = readFileSync(new URL('../../../app/context/PulsePlayerContext.tsx', import.meta.url), 'utf8');
  const close = code.slice(code.indexOf('  const closePlayer = () =>'), code.indexOf('    }, 600);'));
  assert.ok(close.includes('clearAudioPreload(preloadAudioRef.current);'));
  assert.ok(close.indexOf('clearAudioPreload') < close.indexOf('window.setTimeout'));
  assert.match(code, /stopProgressLoop\(\);\s+clearAudioPreload\(preloadAudioRef.current\);\s+preloadAudioRef.current = null;/);
});

test('native queue lookup cannot retain a downloaded next track after player close', () => {
  const code = readFileSync(new URL('../../../app/context/PulsePlayerContext.tsx', import.meta.url), 'utf8');
  const nativePreparation = code.slice(code.indexOf('// Готовим очередь до блокировки экрана.'), code.indexOf('      preloadAudioRef.current = new Audio();'));
  assert.match(nativePreparation, /const isCurrent = \(\) => !cancelled && sourceRequest.current === request;/);
  assert.match(nativePreparation, /if \(!isCurrent\(\)\) \{\s+releaseObjectUrl\(blob\);\s+return;/);
});
