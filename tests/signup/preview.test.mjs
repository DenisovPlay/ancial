import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { JSDOM } from 'jsdom';

const requireModule = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('../../app/signup/challenge-preview.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
);

for (const mode of ['demo', 'live']) {
  test('isolated Turnstile preview, close and retry – ' + mode, async t => {
    const { window } = new JSDOM('<main></main>', { url: 'http://localhost:3000/signup' });
    const globals = { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
    const previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
    Object.assign(globalThis, globals);
    const root = createRoot(document.querySelector('main'));
    t.after(async () => {
      await act(async () => root.unmount());
      window.close();
      Object.assign(globalThis, previous);
    });
    const calls = [];
    let widget;
    const mocks = {
      '../components/brand-loader': { default: () => null },
      '../components/error-state': { default: () => 'error' },
      '../context/AuthContext': { useAuth: () => ({ lang: { signup_challenge_demo: 'demo', signup_challenge_live: 'live' } }) },
      './signup-challenge': { default: props => { widget = props; return null; } },
      '../lib/api-v2': { AncialAPI: { requestRaw: async (path, options) => {
        calls.push([path, options.body?.toString()]);
        return { success: true, data: options.body ? { verified: true } : { turnstile_sitekey: 'public-key' } };
      } } },
    };
    const exports = {};
    new Function('exports', 'require', outputText)(exports, id => mocks[id] || requireModule(id));
    await act(async () => root.render(React.createElement(exports.default, { mode })));
    assert.equal(widget.siteKey, mode === 'demo' ? '3x00000000000000000000FF' : 'public-key');
    await act(async () => widget.onClose());
    assert.equal(document.querySelector('[role=status]'), null);
    await act(async () => document.querySelector('button').click());
    await act(async () => widget.onVerified('test'));
    assert.equal(document.querySelector('[role=status]').textContent, mode);
    assert.deepEqual(calls, mode === 'demo' ? [] : [
      ['/auth/TurnstilePreview.php', undefined],
      ['/auth/TurnstilePreview.php', 'token=test'],
    ]);
  });
}
