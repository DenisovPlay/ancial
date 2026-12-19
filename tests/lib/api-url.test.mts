import test from 'node:test';
import assert from 'node:assert/strict';

import { isBackendPath, toBackendUrl, webTrackProxyUrl } from '../../app/lib/api-url.ts';

test('backend paths go straight to the backend in the app', () => {
  assert.equal(toBackendUrl('/api/V2/auth/CheckStatus.php'), 'https://backend.ru.zypo.cc/api/V2/auth/CheckStatus.php');
  assert.equal(toBackendUrl('/image.php?id=5'), 'https://backend.ru.zypo.cc/image.php?id=5');
  assert.equal(toBackendUrl('/includes/img/x.png'), 'https://backend.ru.zypo.cc/includes/img/x.png');
});

test('app pages and bundle files stay local', () => {
  assert.equal(isBackendPath('/img/pulse/track.png'), false);
  assert.equal(isBackendPath('/apps/included/weather'), false);
  assert.equal(isBackendPath('/apps/included/weather/map'), false);
  assert.equal(isBackendPath('/apps/included/bingo/app.js'), true);
  assert.equal(isBackendPath('//evil.example/api/x'), false);
  assert.equal(isBackendPath('https://imgur.com/a.png'), false);
});

test('web Pulse uses its current origin for first-party track URLs', () => {
  const source = 'https://backend.ru.zypo.cc/track.php?track=1722510217.mp3&download=1';
  assert.equal(webTrackProxyUrl(source, 'https://zypo.cc'), 'https://zypo.cc/track.php?track=1722510217.mp3&download=1');
  assert.equal(webTrackProxyUrl(source, 'https://frontend.ru.zypo.cc'), 'https://frontend.ru.zypo.cc/track.php?track=1722510217.mp3&download=1');
  assert.equal(webTrackProxyUrl(source), source);
});

test('web audio proxy does not rewrite external, offline, or unrelated sources', () => {
  const sources = [
    'https://music.example/track.php?track=x.mp3',
    'https://backend.ru.zypo.cc.example.com/track.php?track=x.mp3',
    'https://backend.ru.zypo.cc/api/V2/pulse/stream.php',
    'https://backend.ru.zypo.cc/track.php/extra',
    'https://user@backend.ru.zypo.cc/track.php',
    'blob:https://zypo.cc/local',
    '/track.php?track=x.mp3',
    'offline-indexeddb',
  ];
  for (const source of sources) assert.equal(webTrackProxyUrl(source, 'https://zypo.cc'), source);
});
