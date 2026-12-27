import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { handleEmailRequirement } from '../../app/lib/email-confirmation.ts';
import * as events from '../../app/lib/email-confirmation.ts';

const requireModule = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('../../app/components/email-confirmation-modal.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
);

for (const email of ['', 'test@example.org']) {
  test('email requirement opens only on demand ' + (email ? 'with email' : 'without email'), async t => {
    const { window } = new JSDOM('<main></main>');
    const globals = { window, document: window.document, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true };
    const old = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
    Object.assign(globalThis, globals);
    const root = createRoot(document.querySelector('main'));
    t.after(async () => {
      await act(async () => root.unmount());
      window.close();
      Object.assign(globalThis, old);
    });
    const mocks = {
      '../context/AuthContext': { useAuth: () => ({ user: { email }, lang: { email_confirmation_required: 'confirm' } }) },
      '../lib/email-confirmation': events,
      './app-link': { default: 'a' },
      './modal': { default: ({ isOpen, children }) => isOpen ? children : null },
    };
    const exports = {};
    new Function('exports', 'require', outputText)(exports, id => mocks[id] || requireModule(id));
    await act(async () => root.render(React.createElement(exports.default)));
    assert.equal(handleEmailRequirement(new Error('rate_limited')), false);
    assert.equal(document.querySelector('p'), null);
    await act(async () => { assert.equal(handleEmailRequirement(new Error('email_confirmation_required')), true); });
    assert.equal(document.querySelector('p').textContent, 'confirm');
    assert.ok(document.querySelector('a[href="/settings/security/contacts"]'));
    assert.equal(Boolean(document.querySelector('a[href="/emailverif"]')), Boolean(email));
  });
}
