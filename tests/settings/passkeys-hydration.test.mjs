import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../../app/settings/security/passkeys/passkeys-content.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;

function load(supported) {
  const modules = {
    '@/app/components/app-link': ({ href, children }) => React.createElement('a', { href }, children),
    'next/navigation': { useRouter: () => ({ replace: () => {} }) },
    '../../../context/AuthContext': { useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 1 } }) },
    '../../../context/NotificationContext': { useNotification: () => ({ showNote: () => {} }) },
    '../../../lib/api-v2': { AncialAPI: { passkeyList: async () => ({ passkeys: [] }) } },
    '../../../lib/cache': { cache: { get: () => null, set: () => {} } },
    '../../../lib/webauthn': { isPasskeySupported: () => typeof window !== 'undefined' && supported },
    '../../../components/modal': () => null,
    '../../../components/svg-icon': () => null,
    '../../../components/skeletons': { SkeletonPage: () => null, SkeletonSettings: () => null },
    '../../../components/loading-button': { LoadingButton: ({ children }) => React.createElement('button', null, children) },
  };
  const exports = {};
  new Function('require', 'exports', compiled)((name) => modules[name] ?? require(name), exports);
  return exports.default;
}

for (const supported of [false, true]) {
  test(`Passkeys: neutral HTML hydrates cleanly on a ${supported ? 'supported' : 'unsupported'} browser`, async () => {
    const add = 'Добавить passkey';
    const unsupported = 'Этот браузер не поддерживает passkey.';
    const Component = load(supported);
    const markup = renderToString(React.createElement(Component));
    assert.ok(!markup.includes(unsupported));
    assert.ok(!markup.includes(add));
    const dom = new JSDOM(`<div id="root">${markup}</div>`, { url: 'https://localhost' });
    const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
    const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    const errors = [];
    let root;
    try {
      for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true });
      const container = dom.window.document.getElementById('root');
      await act(async () => {
        root = hydrateRoot(container, React.createElement(Component), { onRecoverableError: (error) => errors.push(error) });
      });
      assert.deepEqual(errors, []);
      assert.equal(container.textContent.includes(unsupported), !supported);
      assert.equal(container.textContent.includes(add), supported);
    } finally {
      if (root) await act(async () => root.unmount());
      for (const [key, descriptor] of Object.entries(previous)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
      dom.window.close();
    }
  });
}
