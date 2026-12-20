import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const implementation = ts.transpileModule(
  readFileSync(new URL('../../app/settings/security/2fa/twofa-content.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;

test('disable form switches modes without losing the password and uses the existing authenticated action', async () => {
  const { window } = new JSDOM('<main></main>', { url: 'https://zypo.cc/settings/security/2fa' });
  const names = ['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'];
  const previous = Object.fromEntries(names.map(key => [key, globalThis[key]]));
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = require('react-dom/client');
  const root = createRoot(window.document.querySelector('main'));
  const calls = [];
  const cacheWrites = [];
  const notes = [];
  const auth = { user: { id: 1 }, isAuthenticated: true, isLoading: false, lang: {} };
  const router = {};
  const empty = () => null;
  const fixtures = {
    '@/app/components/app-link': { default: 'a' },
    'next/navigation': { useRouter: () => router },
    '../../../context/AuthContext': { useAuth: () => auth },
    '../../../context/NotificationContext': { useNotification: () => ({ showNote: note => notes.push(note) }) },
    '../../../lib/api-v2': { AncialAPI: {
      twoFactorStatus: async () => ({ enabled: true, recovery_remaining: 3 }),
      twoFactorDisable: (...args) => new Promise((resolve, reject) => calls.push({ args, resolve, reject })),
    }, getApiMessage: (_, __, fallback) => fallback },
    '../../../lib/cache': { cache: { get: () => null, set: (...args) => cacheWrites.push(args) } },
    '../../../components/otp-input': {
      OtpInput: ({ onChange, value, disabled, ariaLabel }) => React.createElement('input', {
        'data-otp': '', 'aria-label': ariaLabel, value, disabled, onChange: e => onChange(e.target.value),
      }),
    },
    '../../../components/app-image': { default: empty },
    '../../../components/svg-icon': { default: empty },
    '../../../components/skeletons': { SkeletonPage: empty, SkeletonSettings: empty },
    '../../../components/loading-button': {
      LoadingButton: ({ children, onClick, disabled, loading }) => React.createElement('button', { disabled: disabled || loading, type: 'button', onClick }, children),
    },
  };
  const mod = {};
  new Function('exports', 'require', implementation)(mod, name => fixtures[name] ?? require(name));

  const button = label => [...document.querySelectorAll('button')].find(b => b.textContent === label);
  const password = () => document.querySelector('input[type=password]');
  const otp = () => document.querySelector('input[data-otp]');
  const recovery = () => document.querySelector('input[autocomplete=one-time-code]');
  const click = label => act(async () => button(label).click());
  const fill = (input, value) => act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });

  try {
    await act(async () => root.render(React.createElement(mod.default)));
    await click('Отключить 2FA');
    assert.ok(otp());
    await fill(otp(), '123456');
    assert.equal(button('Продолжить').disabled, true, 'even a full code still needs a password');
    await fill(password(), 'fixture-password');
    assert.equal(button('Продолжить').disabled, false);
    await click('Использовать резервный код');
    assert.equal(password().value, 'fixture-password');
    assert.equal(otp(), null);
    assert.equal(recovery().value, '');
    assert.equal(button('Продолжить').disabled, true);

    await fill(recovery(), '   ');
    assert.equal(button('Продолжить').disabled, true);
    await fill(recovery(), ' abcd-0000 ');
    await click('Продолжить');
    assert.deepEqual(calls[0].args, ['fixture-password', 'abcd-0000', true]);
    assert.equal(button('Использовать код из приложения').disabled, true);
    await act(async () => calls[0].reject(new Error('fixture-invalid-code')));
    assert.match(document.body.textContent, /Неверный код/);
    assert.equal(cacheWrites.at(-1)[1].enabled, true, 'a failed action does not disable 2FA');

    await click('Использовать код из приложения');
    assert.equal(otp().value, '');
    assert.equal(password().value, 'fixture-password');
    assert.doesNotMatch(document.body.textContent, /Неверный код/);
    await fill(otp(), '12345');
    assert.equal(button('Продолжить').disabled, true);
    await fill(otp(), '123456');
    await click('Продолжить');
    assert.deepEqual(calls[1].args, ['fixture-password', '123456', false]);
    await act(async () => calls[1].resolve({ enabled: false }));
    assert.equal(cacheWrites.at(-1)[1].enabled, false);
    assert.equal(notes.at(-1).type, 'success');
    assert.ok(button('Включить 2FA'));

    await act(async () => root.render(React.createElement(mod.default, { key: 'fresh-status' })));
    await click('Отключить 2FA');
    await fill(password(), 'fixture-password');
    await click('Использовать резервный код');
    await fill(recovery(), 'abcd-0001');
    await click('Продолжить');
    assert.deepEqual(calls[2].args, ['fixture-password', 'abcd-0001', true]);
    await act(async () => calls[2].resolve({ enabled: false }));
    assert.equal(cacheWrites.at(-1)[1].enabled, false);
    assert.ok(button('Включить 2FA'));
  } finally {
    await act(async () => root.unmount());
    window.close();
    Object.assign(globalThis, previous);
  }
});
