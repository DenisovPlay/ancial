import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync(new URL('../../public/signup-turnstile.html', import.meta.url), 'utf8');

function challenge(t, origin) {
  const { window } = new JSDOM(html, { url: 'https://zypo.cc/signup-turnstile.html', runScripts: 'outside-only' });
  t.after(() => window.close());
  const parent = {};
  Object.defineProperty(window, 'parent', { value: parent });
  const messages = [];
  const port = { postMessage: message => messages.push(JSON.parse(JSON.stringify(message))) };
  window.eval(window.document.querySelector('script').textContent);
  assert.equal(window.document.querySelector('script[src]'), null);
  window.dispatchEvent(new window.MessageEvent('message', {
    source: parent, origin, ports: [port], data: { sitekey: 'test_key', language: 'en' },
  }));
  return { window, messages, script: window.document.querySelector('script[src]') };
}

test('untrusted embedding origin cannot start the signup challenge', t => {
  assert.equal(challenge(t, 'https://zypo.cc.example.org').script, null);
});

for (const origin of ['https://zypo.cc', 'https://localhost', 'capacitor://localhost']) {
  test('signup challenge sends its result through the private port for ' + origin, t => {
    const { window, script, messages } = challenge(t, origin);
    let widget;
    window.turnstile = { render: (_selector, options) => { widget = options; } };
    script.onload();
    assert.equal(widget.size, 'normal');
    assert.equal(widget.action, 'signup');
    assert.equal(widget.sitekey, 'test_key');
    widget.callback('example-token');
    assert.deepEqual(messages, [{ ready: true }, { token: 'example-token' }]);
  });
}

test('failed challenge load signals a retry without a token', t => {
  const { script, messages } = challenge(t, 'https://zypo.cc');
  script.onerror();
  assert.deepEqual(messages, [{ error: true }]);
});
