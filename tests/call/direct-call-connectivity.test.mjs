import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loginHref, loginReturnPath } from '../../app/lib/login-return.ts';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const direct = read('app/call/[hash]/call-client.tsx');
const group = read('app/call/group/[hash]/group-call-client.tsx');
const invite = read('app/call/invite/[code]/call-invite-client.tsx');

test('personal call passes unwrapped ICE servers to its peer connection setup', async () => {
  const body = direct.match(/const turn = await AncialAPI\.getTurnConfig\(\);[\s\S]*?setupWebRTC\(iceServers, activeStream\);/)?.[0];
  assert.ok(body);
  assert.match(direct, /new RTCPeerConnection\(\{ iceServers \}\)/);
  const run = new Function('AncialAPI', 'setupWebRTC', 'activeStream', `return (async () => { ${body} })();`);
  const iceServers = [{ urls: 'stun:fixture.invalid' }, { urls: 'turn:fixture.invalid', username: 'test', credential: 'test' }];
  const stream = {};
  const capture = (...args) => calls.push(args);
  const calls = [];
  await run({ getTurnConfig: async () => ({ iceServers }) }, capture, stream);
  await run({ getTurnConfig: async () => null }, capture, stream);
  assert.deepEqual(calls, [[iceServers, stream], [[], stream]]);
});

test('personal and group call login returns to the same local route including query and hash', () => {
  for (const [source, path] of [
    [direct, '/call/personal%2Bhash'],
    [group, '/call/group/room?return=%2Fmessages%2Froom%3Ftab%3Done#voice'],
  ]) {
    const code = source.match(/const \{ pathname, search, hash: fragment \} = window\.location;\s*router\.replace\(loginHref\(pathname \+ search \+ fragment\)\);/)?.[0];
    assert.ok(code);
    const hrefs = [];
    new Function('window', 'router', 'loginHref', code)(
      { location: new URL(path, 'https://zypo.cc') },
      { replace: (href) => hrefs.push(href) },
      loginHref,
    );
    assert.equal(hrefs.length, 1);
    assert.equal(loginReturnPath(new URL(hrefs[0], 'https://zypo.cc').search), path);
  }
});

test('invite sign-in returns to the original invite without changing guest entry', () => {
  const expression = invite.match(/href=\{(loginHref\(`\/call\/invite\/\${encodeURIComponent\(code\)\}`\))\}/)?.[1];
  assert.ok(expression);
  const href = new Function('loginHref', 'code', `return ${expression};`)(loginHref, 'invite+code');
  assert.equal(loginReturnPath(new URL(href, 'https://zypo.cc').search), '/call/invite/invite%2Bcode');
  assert.match(group, /if \(guestCode\) \{[\s\S]*?if \(authLoading\) return;/);
});
