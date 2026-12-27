import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('../../app/signup/signup-content.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
);

for (const [name, native, token, profile, destination] of [
  ['web after logout', false, 'new-session', 42, '/'],
  ['native after logout', true, 'new-session', '42', '/'],
  ['web cookie', false, null, 42, '/'],
  ['unconfirmed session', false, 'new-session', null, '/login'],
  ['stale profile', false, 'new-session', 41, '/login'],
]) {
  test('signup restores the registered account before redirecting – ' + name, async t => {
    const { window } = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/signup' });
    const globals = { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
    const old = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
    Object.assign(globalThis, globals);
    const root = createRoot(document.querySelector('#root'));
    t.after(async () => {
      await act(async () => root.unmount());
      window.close();
      Object.assign(globalThis, old);
    });

    const events = [];
    const router = { replace: path => events.push(path) };
    let resolveSession;
    const pending = new Promise(resolve => { resolveSession = resolve; });
    const auth = {
      isAuthenticated: false, user: null, lang: {},
      checkAuth: async options => {
        events.push(options);
        await pending;
        if (options.force && profile) {
          auth.isAuthenticated = true;
          auth.user = { id: profile };
        }
      },
    };
    const empty = () => null;
    const mocks = {
      'next/dynamic': { default: () => empty },
      'next/navigation': { useRouter: () => router },
      'framer-motion': { AnimatePresence: ({ children }) => children, m: { div: 'div' } },
      '../context/AuthContext': { useAuth: () => auth },
      '../lib/platform': { IS_NATIVE_APP: native },
      '../lib/use-appearance': { useAppearanceMotion: () => ({}) },
      '../lib/cache-helpers': { setAuthToken: value => events.push(value) },
      '../lib/api-v2': { AncialAPI: { signupResponse: async () => ({ success: true, data: { token, user: { id: 42 } } }) } },
      '../components/password-input': { PasswordInput: empty },
      '../components/loading-button': { LoadingButton: empty },
    };
    const exports = {};
    new Function('exports', 'require', outputText)(exports, id =>
      id.startsWith('react') ? requireModule(id) : mocks[id] || { default: empty });
    await act(async () => root.render(React.createElement(exports.default)));
    await act(async () => document.querySelector('input[type=checkbox]').click());
    await act(async () => {
      document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    });
    const expected = [...(token ? [token] : []), { force: true }];
    assert.deepEqual(events, expected);
    await act(async () => resolveSession());
    assert.deepEqual(events, [...expected, destination]);
  });
}
