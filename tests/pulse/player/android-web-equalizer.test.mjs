import assert from 'node:assert/strict';
import test from 'node:test';

import { connectAndroidEqualizer, supportsAndroidWebEqualizer } from '../../../app/pulse/player/android-web-equalizer.ts';

test('Android EQ requires capture support and stays disabled on iOS PWA', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const browser = {
    navigator: { userAgent: 'Mozilla/5.0 (Android 16)' },
    AudioContext: function AudioContext() {},
    HTMLAudioElement: { prototype: { captureStream() {} } },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser });
  try {
    assert.equal(supportsAndroidWebEqualizer(), true);
    browser.navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)';
    assert.equal(supportsAndroidWebEqualizer(), false);
    browser.navigator.userAgent = 'Mozilla/5.0 (Android 16)';
    delete browser.HTMLAudioElement.prototype.captureStream;
    assert.equal(supportsAndroidWebEqualizer(), false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete globalThis.window;
  }
});

test('Android EQ returns to direct playback when the context or captured track is unavailable', () => {
  const cue = (target, type) => target.dispatchEvent(new Event(type));
  const makeTrack = () => Object.assign(new EventTarget(), {
    muted: false,
    readyState: 'live',
    stop() { this.readyState = 'ended'; },
  });
  const first = makeTrack();
  const next = makeTrack();
  let tracks = [first];
  const stream = Object.assign(new EventTarget(), {
    getAudioTracks: () => tracks,
    getTracks: () => tracks,
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'MediaStream');
  Object.defineProperty(globalThis, 'MediaStream', {
    configurable: true,
    value: class { constructor(sourceTracks) { this.tracks = sourceTracks; } },
  });

  const sources = [];
  const context = Object.assign(new EventTarget(), {
    state: 'running',
    createMediaStreamSource(captured) {
      const source = {
        track: captured.tracks[0],
        disconnected: false,
        connect() {},
        disconnect() { this.disconnected = true; },
      };
      sources.push(source);
      return source;
    },
  });
  const audio = Object.assign(new EventTarget(), {
    muted: false, paused: false, ended: false, readyState: 4, volume: 0.6,
    captureStream: () => stream,
  });
  const output = { gain: { value: 0 } };

  try {
    const eq = connectAndroidEqualizer(audio, context, {}, output);
    assert.equal(audio.muted, false);
    eq.setEnabled(true);
    assert.equal(audio.muted, true);
    assert.equal(output.gain.value, 0.6);

    context.state = 'suspended';
    cue(context, 'statechange');
    assert.equal(audio.muted, false);
    assert.equal(output.gain.value, 0);
    assert.equal(audio.paused, false);

    context.state = 'running';
    cue(context, 'statechange');
    assert.equal(audio.muted, true);
    first.muted = true;
    cue(first, 'mute');
    assert.equal(audio.muted, false);

    tracks = [];
    first.readyState = 'ended';
    cue(first, 'ended');
    assert.equal(sources[0].disconnected, true);
    tracks = [next];
    cue(stream, 'addtrack');
    assert.equal(sources[1].track, next);
    assert.equal(audio.muted, true);

    audio.volume = 0.2;
    cue(audio, 'volumechange');
    assert.equal(output.gain.value, 0.2);
    eq.disconnect();
    assert.equal(audio.muted, false);
    assert.equal(output.gain.value, 0);
    assert.equal(next.readyState, 'ended');
    cue(context, 'statechange');
    assert.equal(audio.muted, false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'MediaStream', original);
    else delete globalThis.MediaStream;
  }
});
