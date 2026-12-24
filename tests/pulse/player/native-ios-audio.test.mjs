import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { NativeIosAudioElement } from '../../../app/pulse/player/native-ios-audio.ts';

function player(playResult = (_, state) => state) {
  let send;
  const calls = [];
  const seeks = [];
  const playCommands = [];
  const loads = [];
  let state = { loadID: 0, step: 0, seekID: 0 };
  const plugin = {
    addListener: async (_, listener) => { send = listener; return { remove() {} }; },
    loadTrack: async (options) => {
      const { loadID, url } = options;
      loads.push(options);
      calls.push(['load', url]);
      state = { loadID, step: 0, seekID: 0 };
      return state;
    },
    play: async options => { playCommands.push(options); calls.push(['play']); return playResult(options, state); },
    pause: async () => { calls.push(['pause']); return state; },
    seek: ({ time }) => new Promise(resolve => {
      const seekID = seeks.length + 1;
      seeks.push(() => resolve({ ...state, seekID, currentTime: time, paused: true }));
    }),
    setQueue: async options => calls.push(['queue', options]),
    getState: async () => state,
  };
  const audio = new NativeIosAudioElement(Promise.resolve({ plugin }));
  audio.src = 'first.mp3';
  audio.load();
  return { audio, calls, seeks, playCommands, loads, emit: event => send({ ...state, ...event }) };
}

test('Pulse iOS: поздние позиции до и после подтверждения перемотки не возвращают бегунок', async () => {
  const { audio, seeks, emit } = player();
  await tick();
  audio.currentTime = 45;
  await tick();
  audio.currentTime = 110;
  await tick();
  emit({ type: 'timeupdate', currentTime: 9 });
  assert.equal(audio.currentTime, 110);
  seeks[1]();
  await tick();
  seeks[0]();
  await tick();
  emit({ type: 'timeupdate', seekID: 1, currentTime: 45 });
  assert.equal(audio.currentTime, 110);
  emit({ type: 'timeupdate', seekID: 2, currentTime: 111 });
  assert.equal(audio.currentTime, 111);
});

test('Pulse iOS: переход в фоне принимается один раз, старый ended и старые секунды игнорируются', async () => {
  const { audio, calls, emit } = player();
  const events = [];
  for (const type of ['advance', 'ended']) audio.addEventListener(type, () => events.push(type));
  await audio.play();
  const track = { index: 1, sid: '2', url: 'second.mp3' };
  await audio.prepareQueue([track]);
  const advance = { type: 'advance', track, step: 1, duration: 123, currentTime: 0 };
  emit(advance);
  emit(advance);
  emit({ type: 'timeupdate', currentTime: 250, duration: 250 });
  emit({ type: 'ended', ended: true });
  assert.equal(audio.src, track.url);
  assert.equal(audio.duration, 123);
  assert.deepEqual(events, ['advance']);
  assert.deepEqual(calls.map(([name]) => name), ['load', 'play', 'queue']);
  emit({ type: 'ended', step: 1, ended: true, paused: true });
  emit({ type: 'ended', step: 1, ended: true, paused: true });
  assert.deepEqual(events, ['advance', 'ended']);
});

test('Pulse iOS: когда следующий источник ещё ищется, запоздалый play не перезапускает закончившийся трек', async () => {
  const { audio, calls, playCommands, emit } = player();
  await audio.play();

  // Play was scheduled while the old item was current, but native ended arrives first.
  const delayedPlay = audio.play();
  emit({ type: 'ended', ended: true, paused: true, currentTime: 123, duration: 123 });
  await delayedPlay;
  await audio.play();
  assert.equal(audio.ended, true);
  assert.equal(audio.paused, true);
  assert.equal(audio.currentTime, 123);
  assert.deepEqual(calls, [['load', 'first.mp3'], ['play']]);

  audio.src = 'second.mp3';
  audio.load();
  await audio.play();
  assert.deepEqual(calls, [['load', 'first.mp3'], ['play'], ['load', 'second.mp3'], ['play']]);
  assert.deepEqual(playCommands, [
    { loadID: 1, step: 0, restartEnded: false },
    { loadID: 2, step: 0, restartEnded: false },
  ]);
});

test('Pulse iOS: явный повтор разрешён, а отложенный play не переезжает между шагами нативной очереди', async () => {
  const { audio, calls, playCommands, emit } = player();
  await audio.play();
  emit({ type: 'ended', ended: true, paused: true });
  await audio.play(true);
  assert.deepEqual(playCommands.at(-1), { loadID: 1, step: 0, restartEnded: true });

  const retry = audio.play(true);
  emit({ type: 'advance', track: { index: 1, sid: '2', url: 'second.mp3' }, step: 1, ended: false });
  await retry;
  assert.equal(calls.filter(([kind]) => kind === 'play').length, 2);
  assert.equal(audio.src, 'second.mp3');
});

test('Pulse iOS: быстрый выбор нового трека отменяет предыдущий запуск, даже с тем же URL', async () => {
  const { audio, calls, emit } = player();
  const first = audio.play();
  audio.load();
  await Promise.all([first, audio.play()]);
  emit({ type: 'ended', loadID: 1, ended: true, duration: 245 });
  assert.deepEqual(calls, [['load', 'first.mp3'], ['play']]);
  assert.equal(audio.ended, false);
  assert.equal(audio.duration, 0);
});

test('Pulse iOS: пауза до завершения загрузки не позволяет отложенному play запустить звук', async () => {
  const { audio, calls } = player();
  const pending = audio.play();
  audio.pause();
  await pending;
  assert.equal(audio.paused, true);
  assert.ok(!calls.some(([name]) => name === 'play'));
});

test('Pulse iOS: после разблокировки восстанавливается трек из AVPlayer, даже если advance пропущен', async (t) => {
  const page = new EventTarget();
  globalThis.document = page;
  t.after(() => { delete globalThis.document; });
  const track = { index: 3, url: 'third.mp3', sid: '3' };
  const plugin = {
    addListener: async () => ({ remove() {} }),
    loadTrack: async () => ({}),
    getState: async () => ({ loadID: 1, step: 2, track, duration: 220, currentTime: 50, paused: true }),
  };
  const audio = new NativeIosAudioElement(Promise.resolve({ plugin }));
  const events = [];
  audio.addEventListener('advance', () => events.push(audio.advancedTrack.index));
  audio.src = 'first.mp3';
  audio.load();
  await tick();
  page.dispatchEvent(new Event('visibilitychange'));
  await tick();
  page.dispatchEvent(new Event('visibilitychange'));
  await tick();
  assert.deepEqual(events, [3]);
  assert.equal(audio.duration, 220);
  assert.equal(audio.currentTime, 50);
  assert.equal(audio.currentSrc, track.url);
  audio.destroy();
});

test('Pulse iOS: переход назад с 180 на 15 секунд не стирается поздним событием из конца трека', async () => {
  const { audio, seeks, emit } = player();
  await tick();
  emit({ type: 'timeupdate', seekID: 0, currentTime: 180, duration: 200, paused: true });
  audio.currentTime = 15;
  await tick();
  emit({ type: 'timeupdate', seekID: 0, currentTime: 181 });
  assert.equal(audio.currentTime, 15);
  seeks[0]();
  await tick();
  emit({ type: 'timeupdate', seekID: 0, currentTime: 182 });
  assert.equal(audio.currentTime, 15);
  emit({ type: 'timeupdate', seekID: 1, currentTime: 16 });
  assert.equal(audio.currentTime, 16);
});

test('Pulse iOS: часы текста ждут движения аудио, даже если получены play, canplay и длительность', async (t) => {
  let now = 100;
  t.mock.method(performance, 'now', () => now);
  const { audio, emit } = player();
  await audio.play();
  for (const type of ['loadstart', 'canplay', 'play', 'timeupdate', 'loadedmetadata', 'playing', 'timeupdate']) {
    emit({ type, currentTime: 0, duration: 230, paused: false, advancing: type === 'playing' });
    now += 2000;
    assert.equal(audio.currentTime, 0);
  }
  emit({ type: 'timeupdate', currentTime: 0.25, advancing: true });
  now += 100;
  assert.equal(audio.currentTime, 0.35);
  now += 5000;
  assert.equal(audio.currentTime, 0.5);
  emit({ type: 'waiting', currentTime: 0.5, advancing: false });
  emit({ type: 'timeupdate', currentTime: 0.5, advancing: false });
  now += 3000;
  assert.equal(audio.currentTime, 0.5);
});

test('Pulse iOS: поздняя длительность и подмена потока файлом не сбрасывают перемотку и очередь', async () => {
  const { audio, calls, emit, seeks } = player();
  await audio.play();
  emit({ type: 'timeupdate', currentTime: 70, duration: 0, advancing: true });
  emit({ type: 'loadedmetadata', currentTime: 70, duration: 190 });
  audio.currentTime = 12;
  await tick();
  emit({ type: 'loadedmetadata', currentTime: 0, duration: 190, advancing: false });
  assert.equal(audio.currentTime, 12);
  seeks[0]();
  await tick();
  assert.equal(audio.currentTime, 12);
  assert.equal(audio.duration, 190);
  assert.deepEqual(calls, [['load', 'first.mp3'], ['play']]);
});

test('Pulse iOS: ошибка сети восстанавливает позицию в одном load без промежуточного старта с нуля', async () => {
  const { audio, calls, loads, emit } = player();
  await audio.play();
  emit({ type: 'error', currentTime: 86, duration: 200, paused: true, recoverable: true });
  const failure = audio.failureVersion;
  assert.notEqual(failure, undefined);
  await audio.retryFailedPlayback(failure);
  assert.equal(audio.currentTime, 86);
  assert.deepEqual(loads.at(-1), { loadID: 2, url: 'first.mp3', resumeAt: 86, durationHint: 200 });
  assert.deepEqual(calls.map(([kind]) => kind), ['load', 'play', 'load', 'play']);
  assert.equal(audio.failureVersion, undefined);
});

test('Pulse iOS: пауза, новый трек и конец отменяют ретрай; запоздалая ошибка конца не вызывает повтор', async () => {
  const { audio, calls, emit } = player();
  await audio.play();
  emit({ type: 'error', currentTime: 90, paused: true, recoverable: true });
  const retry = audio.failureVersion;
  audio.pause();
  await audio.retryFailedPlayback(retry);
  emit({ type: 'error', currentTime: 90, paused: true, recoverable: false });
  assert.equal(audio.failureVersion, undefined);
  await audio.retryFailedPlayback(retry);
  audio.src = 'second.mp3';
  audio.load();
  await audio.play();
  const events = [];
  audio.addEventListener('ended', () => events.push('ended'));
  audio.addEventListener('error', () => events.push('error'));
  emit({ type: 'ended', currentTime: 220, duration: 220, revision: 15, ended: true, paused: true });
  emit({ type: 'error', currentTime: 0, revision: 16, ended: false, recoverable: true });
  await audio.retryFailedPlayback(retry);
  assert.equal(audio.currentTime, 220);
  assert.deepEqual(events, ['ended']);
  assert.deepEqual(calls.map(([kind]) => kind), ['load', 'play', 'pause', 'load', 'play']);
});

test('Pulse iOS: обычный снимок новой позиции подтверждает фоновый переход и не принимает устаревшие снимки', async () => {
  const { audio, emit } = player();
  await audio.play();
  const events = [];
  for (const event of ['advance', 'ended']) audio.addEventListener(event, () => events.push(event));
  const track = { index: 4, sid: 'five', url: 'five.mp3' };
  emit({ type: 'ended', track, step: 4, revision: 20, ended: true, paused: true, currentTime: 260, duration: 260 });
  emit({ type: 'timeupdate', track, step: 4, revision: 19, ended: false, paused: false, currentTime: 0 });
  assert.equal(audio.advancedTrack.sid, 'five');
  assert.equal(audio.currentTime, 260);
  assert.equal(audio.ended, true);
  assert.deepEqual(events, ['advance', 'ended']);
});

test('Pulse iOS: восстановление на 80% замораживает прогресс, не запускает трек заново и не глотает переход', async () => {
  const { audio, calls, emit } = player();
  const events = [];
  for (const type of ['waiting', 'advance', 'ended']) audio.addEventListener(type, () => events.push(type));
  await audio.play();
  emit({ type: 'timeupdate', revision: 10, seekID: 1, currentTime: 160, duration: 200, paused: false, advancing: true });
  // Swift keeps reporting its checkpoint until the real seek has completed.
  emit({ type: 'waiting', revision: 11, seekID: 2, currentTime: 160, duration: 200, paused: false, advancing: false });
  await new Promise(resolve => setTimeout(resolve, 35));
  assert.equal(audio.currentTime, 160);
  emit({ type: 'timeupdate', revision: 10, seekID: 1, currentTime: 0, advancing: true });
  assert.equal(audio.currentTime, 160);
  emit({ type: 'timeupdate', revision: 12, seekID: 2, currentTime: 160.3, paused: false, advancing: true });
  assert.ok(audio.currentTime >= 160.3);
  const track = { index: 1, sid: '2', url: 'second.mp3' };
  emit({ type: 'advance', revision: 13, seekID: 3, step: 1, track, currentTime: 0, duration: 180 });
  assert.equal(audio.src, track.url);
  assert.equal(audio.currentTime, 0);
  assert.deepEqual(events, ['waiting', 'advance']);
  assert.deepEqual(calls.map(([name]) => name), ['load', 'play']);
});

test('Pulse iOS: ручной Play после прерывания снимает паузу на той же позиции без повторной загрузки', async () => {
  const { audio, playCommands, calls, emit } = player((options, state) => ({
    ...state, currentTime: 42, paused: !options.userInitiated,
  }));
  await audio.play();
  emit({ type: 'pause', currentTime: 42, paused: true, advancing: false });
  const pauseEvents = [];
  audio.addEventListener('pause', () => pauseEvents.push(audio.currentTime));
  await audio.play(true); // Repeat may restart an ended item, but cannot reclaim an interrupted session.
  assert.equal(audio.paused, true);
  assert.deepEqual(pauseEvents, [42]);
  assert.equal(playCommands.at(-1).userInitiated, undefined);
  await audio.play(true, true);
  assert.equal(audio.paused, false);
  assert.deepEqual(playCommands.at(-1), { loadID: 1, step: 0, restartEnded: true, userInitiated: true });
  assert.equal(audio.currentTime, 42);
  assert.deepEqual(calls.filter(([kind]) => kind === 'load'), [['load', 'first.mp3']]);
});

test('Pulse iOS: отказ аудиосессии оставляет кнопку Play доступной для повтора', async () => {
  let attempts = 0;
  const { audio } = player((_, state) => {
    if (++attempts === 1) throw new Error('Audio session still busy');
    return { ...state, paused: false };
  });
  let pausedEvents = 0;
  audio.addEventListener('pause', () => pausedEvents++);
  await assert.rejects(audio.play(true, true), /still busy/);
  assert.equal(audio.paused, true);
  assert.equal(pausedEvents, 1);
  await audio.play(true, true);
  assert.equal(audio.paused, false);
});

test('offline bridge sends bounded chunks sequentially, including a partial last chunk', async (t) => {
  const { JSDOM } = await import('jsdom');
  const { writeOfflineChunks } = await import('../../../app/pulse/player/native-ios-audio.ts');
  const { window } = new JSDOM();
  const original = globalThis.FileReader;
  globalThis.FileReader = window.FileReader;
  t.after(() => {
    window.close();
    if (original) globalThis.FileReader = original;
    else delete globalThis.FileReader;
  });
  const input = Buffer.alloc(2 * 768 * 1024 + 17);
  for (let i = 0; i < input.length; i++) input[i] = i % 251;
  let received = 0;
  let calls = 0;
  const url = await writeOfflineChunks(new window.Blob([input]), 'track', {
    async writeTempAudio({ id, base64, offset, final }) {
      assert.equal(id, 'track');
      assert.equal(offset, received);
      assert.ok(base64.length <= 1024 * 1024);
      const data = Buffer.from(base64, 'base64');
      assert.deepEqual(data, input.subarray(offset, offset + data.length));
      await tick();
      received += data.length;
      calls++;
      assert.equal(final, received === input.length);
      return { url: final ? 'file:///track.mp3' : '' };
    },
  });
  assert.equal(calls, 3);
  assert.equal(received, input.length);
  assert.equal(url, 'file:///track.mp3');
});

test('Pulse iOS: офлайн blob-URL читается напрямую из памяти без fetch(blob:)', async (t) => {
  const { JSDOM } = await import('jsdom');
  const { registerOfflineBlobUrl, unregisterOfflineBlobUrl } = await import('../../../app/pulse/player/offline-blob-registry.ts');
  const { window } = new JSDOM();
  const originalFileReader = globalThis.FileReader;
  const originalFetch = globalThis.fetch;
  globalThis.FileReader = window.FileReader;
  globalThis.fetch = () => assert.fail('must not fetch registered offline blob URL');
  const blobUrl = 'blob:capacitor://localhost/test-offline-track';
  const payload = Buffer.from('ID3-test-audio-bytes');
  registerOfflineBlobUrl(blobUrl, new window.Blob([payload]));
  t.after(() => {
    unregisterOfflineBlobUrl(blobUrl);
    window.close();
    if (originalFileReader) globalThis.FileReader = originalFileReader;
    else delete globalThis.FileReader;
    globalThis.fetch = originalFetch;
  });

  let written = Buffer.alloc(0);
  const loaded = [];
  const plugin = {
    addListener: async () => ({ remove() {} }),
    writeTempAudio: async ({ base64, final }) => {
      written = Buffer.concat([written, Buffer.from(base64, 'base64')]);
      return { url: final ? 'file:///offline-direct.mp3' : '' };
    },
    loadTrack: async (opts) => {
      loaded.push(opts.url);
      return { loadID: opts.loadID, step: 0, seekID: 0 };
    },
    getState: async () => ({ loadID: 0, step: 0, seekID: 0, src: '', paused: true, ended: false }),
    play: async () => ({ loadID: 1, step: 0, seekID: 0, paused: false }),
  };

  const audio = new NativeIosAudioElement(Promise.resolve({ plugin }));
  audio.src = blobUrl;
  audio.load();
  await audio.play();
  assert.deepEqual(written, payload);
  assert.deepEqual(loaded, ['file:///offline-direct.mp3']);
});

test('Pulse iOS: после перезагрузки WebView плеер восстанавливает играющий нативный трек и метаданные', async () => {
  const track = { index: 2, sid: '42', url: 'https://example.test/42.mp3', title: 'Song', artist: 'Artist', album: 'Album', artwork: 'https://example.test/42.jpg' };
  const metadata = { title: 'Song', artist: 'Artist', album: 'Album', artwork: 'https://example.test/42.jpg' };
  const plugin = {
    addListener: async () => ({ remove() {} }),
    getState: async () => ({
      loadID: 3,
      step: 1,
      seekID: 2,
      revision: 12,
      src: track.url,
      track,
      metadata,
      currentTime: 74,
      duration: 180,
      paused: false,
      ended: false,
    }),
  };

  const audio = new NativeIosAudioElement(Promise.resolve({ plugin }));
  const events = [];
  audio.addEventListener('restore', () => events.push('restore'));
  audio.addEventListener('loadedmetadata', () => events.push('loadedmetadata'));
  await tick();
  await tick();

  assert.deepEqual(events, ['restore', 'loadedmetadata']);
  assert.equal(audio.hasRestored, true);
  assert.equal(audio.src, track.url);
  assert.equal(audio.currentTime, 74);
  assert.equal(audio.duration, 180);
  assert.equal(audio.paused, false);
  assert.deepEqual(audio.advancedTrack, track);
  assert.deepEqual(audio.restoredMetadata, metadata);
  audio.destroy();
});

test('Pulse iOS: loadTrack передаёт метаданные трека сразу, чтобы фон не показал Zypo', async () => {
  const { audio, loads } = player();
  const meta = { index: 0, sid: '99', url: 'first.mp3', title: 'Track 99', artist: 'Singer', album: 'LP', artwork: 'https://example.test/99.jpg' };
  audio.setTrackMeta(meta);
  audio.src = 'first.mp3';
  audio.load();
  await tick();
  assert.deepEqual(loads.at(-1)?.meta, meta);
});
