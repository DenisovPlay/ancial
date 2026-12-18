import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { MessageChannel } from 'node:worker_threads';
import vm from 'node:vm';
import { parseBridgeRequest } from '../../app/apps/overlay/game-bridge-protocol.ts';

const source = readFileSync(new URL('../../public/sdk/zynt-v1.js', import.meta.url), 'utf8');
const scopes = ['player_id', 'player_login', 'achievements'];

function session({ standalone = false } = {}) {
  const events = new Map();
  const timers = new Map();
  const received = [];
  let counter = 0;
  let channel;
  const parent = {
    postMessage(data, origin, ports) {
      assert.equal(origin, 'https://zypo.cc');
      assert.equal(data.zypoGame, 1);
      assert.equal(data.kind, 'connect');
      assert.equal(ports.length, 1);
      channel = ports[0];
      channel.onmessage = ({ data: request }) => {
        received.push(request);
        assert.ok(parseBridgeRequest(request, scopes), 'uses the actual host schema');
      };
    },
  };
  const window = {
    MessageChannel,
    parent,
    addEventListener(name, handler) { events.set(name, handler); },
    removeEventListener(name) { events.delete(name); },
    setTimeout(fn, duration) {
      const id = ++counter;
      timers.set(id, { fn, duration });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  if (standalone) window.parent = window;
  vm.runInNewContext(source, { window });
  function hello(origin = 'https://zypo.cc', sender = parent, data = { zypoGame: 1, kind: 'ready' }) {
    events.get('message')?.({ origin, source: sender, data });
  }
  function send(data) { channel.postMessage({ zypoGame: 1, ...data }); }
  function expire(ms) {
    for (const [id, timer] of timers) {
      if (timer.duration !== ms) continue;
      timers.delete(id);
      timer.fn();
    }
  }
  return {
    api: window.ZYNT, hello, send, expire, received, events, timers,
    get port() { return channel; },
    cleanup() { channel?.close(); },
  };
}
async function requestAt(host, index) {
  for (let retries = 0; retries < 20; retries++) {
    if (host.received[index]) return host.received[index];
    await setImmediate();
  }
  assert.fail('MessagePort did not receive request');
}

test('reusable SDK accepts only the trusted immediate parent and acknowledges handshake once', async () => {
  const host = session();
  let connected = 0;
  let disconnected = 0;
  const client = host.api.createClient({ onConnected: () => connected++, onDisconnected: () => disconnected++ });
  try {
    assert.equal(host.api.version, 1);
    const ready = client.waitForConnection(200);
    host.hello('https://zypo.cc.example.net');
    host.hello('https://zypo.cc:443');
    host.hello('https://zypo.cc', {});
    host.hello(undefined, undefined, { zypoGame: 2, kind: 'ready' });
    assert.equal(host.port, undefined);
    assert.equal(client.connected, false);
    await assert.rejects(client.getIdentity(), { code: 'unavailable' });

    host.hello();
    const port = host.port;
    assert.ok(port);
    host.hello();
    assert.equal(port, host.port);
    host.send({ kind: 'connected' });
    host.send({ kind: 'connected' });
    await ready;
    assert.equal(client.connected, true);
    assert.equal(connected, 1);
    assert.equal(host.timers.size, 0);
    client.disconnect();
    assert.equal(client.connected, false);
    assert.equal(disconnected, 1);
    assert.equal(host.events.size, 0);
    host.hello();
    assert.equal(port, host.port);
  } finally { client.disconnect(); host.cleanup(); }
});

test('SDK correlates typed concurrent requests and surfaces host denial or missing capabilities', async () => {
  const host = session();
  const client = host.api.createClient();
  try {
    host.hello();
    host.send({ kind: 'connected' });
    await client.waitForConnection();
    const access = client.requestAccess(['achievements']);
    const list = client.listAchievements();
    await assert.rejects(client.getIdentity(), { code: 'rate_limited' });
    const first = await requestAt(host, 0);
    const second = await requestAt(host, 1);
    assert.deepEqual(first.scopes, ['achievements']);
    assert.equal(second.action, 'achievements.list');
    host.send({ kind: 'result', id: 'foreign-id', result: { shouldIgnore: true } });
    host.send({ kind: 'result', id: second.id, result: { achievements: [] } });
    host.send({ kind: 'result', id: first.id, error: 'permission_denied' });
    await Promise.all([
      assert.rejects(access, { code: 'permission_denied' }),
      list.then(result => assert.deepEqual(result, { achievements: [] })),
    ]);

    const earned = client.earnAchievement('first_bite');
    const unlock = await requestAt(host, 2);
    assert.equal(unlock.key, 'first_bite');
    host.send({ kind: 'result', id: unlock.id, result: { earned_at: '2026-01-01' } });
    assert.deepEqual(await earned, { earned_at: '2026-01-01' });

    const login = client.requestLoginCode('x'.repeat(43));
    const code = await requestAt(host, 3);
    assert.equal(code.action, 'auth.code');
    assert.equal(code.challenge, 'x'.repeat(43));
    assert.deepEqual(Object.keys(code).sort(), ['action', 'challenge', 'id', 'kind', 'zypoGame']);
    host.send({ kind: 'result', id: code.id, error: 'unsupported_request' });
    await assert.rejects(login, { code: 'unsupported_request' });
    await assert.rejects(client.requestLoginCode('bad'), { code: 'invalid_params' });
    await assert.rejects(client.earnAchievement('BAD/key'), { code: 'invalid_params' });
    await assert.rejects(client.requestAccess([, 'achievements']), { code: 'invalid_params' });
    await assert.rejects(client.requestAccess(['saves']), { code: 'invalid_params' });
  } finally { client.disconnect(); host.cleanup(); }
});

test('standalone, timeout, and teardown never force the game to authenticate', async () => {
  const direct = session({ standalone: true });
  const local = direct.api.createClient();
  await assert.rejects(local.waitForConnection(), { code: 'unavailable' });
  await assert.rejects(local.requestAccess(['player_id']), { code: 'unavailable' });
  local.disconnect();
  assert.equal(direct.events.size, 0);

  const host = session();
  const client = host.api.createClient();
  try {
    const noBridge = client.waitForConnection(100);
    host.expire(100);
    await assert.rejects(noBridge, { code: 'unavailable' });

    host.hello();
    host.send({ kind: 'connected' });
    await client.waitForConnection();
    const access = client.requestAccess(['player_id']);
    const identity = client.getIdentity();
    const failIdentity = assert.rejects(identity, { code: 'timeout' });
    host.expire(9000);
    await failIdentity;
    assert.equal(host.timers.size, 1, 'user has longer to respond to consent');
    const failAccess = assert.rejects(access, { code: 'unavailable' });
    client.disconnect();
    await failAccess;
    assert.equal(host.timers.size, 0);
  } finally { client.disconnect(); host.cleanup(); }
});
