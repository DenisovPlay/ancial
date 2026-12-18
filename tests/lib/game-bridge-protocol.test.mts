import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptsBridgeEnvelope, gameBridgeSupported, parseBridgeRequest } from '../../app/apps/overlay/game-bridge-protocol.ts';

test('game protocol accepts approved capabilities but discards a frame-supplied identity and URL', () => {
  assert.deepEqual(parseBridgeRequest({
    id: '1', action: 'identity', data: { level: 2 },
    app_id: 99, launch_url: 'https://different.example/', user_id: 7, player_id: 8,
  }, ['player_id']), { id: '1', action: 'identity', scope: 'player_id', arguments: {} });
  const scopes = ['player_id', 'achievements'] as const;
  for (const action of ['save.get', 'save.put']) {
    assert.equal(parseBridgeRequest({ id: '1', action, slot: 'campaign', version: 0, data: {} }, scopes), null);
  }
  for (const scope of ['email', 'saves']) {
    assert.equal(parseBridgeRequest({ id: '1', action: 'request-access', scopes: ['player_id', scope] }, scopes), null);
  }
  assert.deepEqual(parseBridgeRequest({ id: '2', action: 'achievements.earn', key: 'win', data: {} }, scopes),
    { id: '2', action: 'achievements.earn', scope: 'achievements', arguments: { key: 'win' } });
});

test('game sign-in requires a dedicated permission and only forwards the S256 challenge', () => {
  const challenge = 'A'.repeat(43);
  const request = { id: 'auth', action: 'auth.code', challenge, app_id: 99, data: 'discard' };
  const enabled = ['player_id', 'player_login'] as const;
  assert.equal(parseBridgeRequest(request, ['player_id']), null);
  assert.equal(parseBridgeRequest({ ...request, challenge: 'short' }, enabled), null);
  assert.deepEqual(parseBridgeRequest(request, enabled),
    { id: 'auth', action: 'auth.code', scope: 'player_login', arguments: { challenge } });
});

test('only the exact first-party wrapper window with matching marker can relay', () => {
  const frame = {} as Window;
  const accepted = { source: frame, origin: 'https://zypo.cc', data: { zypoBridge: 1, marker: 'fresh' } };
  assert.equal(acceptsBridgeEnvelope(accepted, frame, accepted.origin, 'fresh'), true);
  assert.equal(acceptsBridgeEnvelope({ ...accepted, origin: 'null' }, frame, accepted.origin, 'fresh'), false);
  assert.equal(acceptsBridgeEnvelope({ ...accepted, origin: 'https://tiles.creator-test.net' }, frame, accepted.origin, 'fresh'), false);
  assert.equal(acceptsBridgeEnvelope({ ...accepted, source: {} as Window }, frame, accepted.origin, 'fresh'), false);
  assert.equal(acceptsBridgeEnvelope(accepted, frame, accepted.origin, 'old'), false);
});

test('local/native, mismatched and first-party origins fail closed', () => {
  const game = 'https://tiles.creator-test.net';
  assert.equal(gameBridgeSupported('https://zypo.cc', game, game + '/start'), true);
  assert.equal(gameBridgeSupported('https://localhost', game, game + '/start'), false);
  assert.equal(gameBridgeSupported('https://zypo.cc', game, 'https://other.example/start'), false);
  assert.equal(gameBridgeSupported('https://zypo.cc', 'https://backend.ru.zypo.cc', 'https://backend.ru.zypo.cc/start'), false);
});
