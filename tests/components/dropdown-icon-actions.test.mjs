import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const implementation = ts.transpileModule(
  readFileSync(new URL('../../app/components/dropdown-icon-actions.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;

test('paired dropdown icons stay neutral, named, independently actionable and close their menu', async () => {
  const local = { exports: {} };
  const requireMock = name => {
    if (name === '../lib/cn') return { cn: (...classes) => classes.filter(Boolean).join(' ') };
    if (name === './svg-icon') return { default: () => React.createElement('svg') };
    return requireModule(name);
  };
  new Function('module', 'exports', 'require', implementation)(local, local.exports, requireMock);
  const dom = new JSDOM('<div id="root"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.getElementById('root');
  const root = createRoot(container);
  try {
    const calls = [];
    await act(() => root.render(React.createElement(local.exports.DropdownIconActions, {
      actions: [
        { key: 'ignore', icon: 'IC-eye-off', label: 'Не игнорировать', onClick: () => calls.push('remove') },
        { key: 'block', icon: 'IC-block', label: 'В чёрный список', onClick: () => calls.push('block') },
      ],
      onClick: () => calls.push('close'),
    })));
    assert.match(container.firstElementChild.className, /grid-cols-2/);
    const buttons = [...container.querySelectorAll('button')];
    assert.deepEqual(buttons.map(button => button.getAttribute('aria-label')), ['Не игнорировать', 'В чёрный список']);
    assert.ok(buttons.every(button => button.classList.contains('text-white')));
    buttons.forEach(button => button.click());
    assert.deepEqual(calls, ['remove', 'close', 'block', 'close']);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
