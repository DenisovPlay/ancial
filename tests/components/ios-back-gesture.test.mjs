import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import * as appBack from '../../app/lib/app-back.ts';

const requireModule = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('../../app/components/ios-back-gesture.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
);

test('iPhone swipe moves only the open chat; releasing closes it to the list instead of the originating profile', async () => {
  const { window } = new JSDOM('<div id="root"></div><main id="main-content"><div id="dialog-bg-old"></div></main>', {
    url: 'https://zypo.cc/@originating-profile',
  });
  const globals = { window, document: window.document, Element: window.Element, KeyboardEvent: window.KeyboardEvent, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  Object.defineProperty(window, 'innerWidth', { value: 390 });
  const root = createRoot(document.querySelector('#root'));
  const pane = document.querySelector('#dialog-bg-old');
  const main = document.querySelector('main');
  const visits = [];
  let pathname = '/messages/active-chat';
  window.history.pushState(null, '', pathname);
  const router = { replace: href => visits.push(href), back: () => visits.push('history') };
  const modules = {
    'next/navigation': { useRouter: () => router, usePathname: () => pathname },
    './svg-icon': { default: () => null },
    '../lib/app-back': appBack,
  };
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => modules[name] ?? requireModule(name));
  const Gesture = exports.default;
  const draw = () => act(() => root.render(React.createElement(Gesture)));
  function touch(type, x, y = 100) {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      touches: { value: [{ clientX: x, clientY: y }] },
      changedTouches: { value: [{ clientX: x, clientY: y }] },
    });
    pane.dispatchEvent(event);
    return event.defaultPrevented;
  }
  try {
    await draw();
    touch('touchstart', 8);
    assert.equal(touch('touchmove', 28, 155), false, 'vertical scrolling remains available');
    touch('touchend', 28, 155);
    assert.deepEqual(visits, []);
    touch('touchstart', 8);
    assert.equal(touch('touchmove', 38), true);
    assert.equal(pane.style.translate, '30px');
    touch('touchcancel', 38);
    assert.equal(pane.style.translate, '0px');
    assert.deepEqual(visits, []);
    touch('touchstart', 8);
    touch('touchmove', 108);
    assert.equal(pane.style.translate, '100px');
    assert.equal(main.style.translate, '');
    assert.equal(main.style.transform, '');
    touch('touchend', 108);
    assert.deepEqual(visits, ['/messages']);
    assert.equal(pane.style.translate, '100px', 'the exit animation starts where the finger released');
    pane.removeAttribute('style');

    pathname = '/settings';
    await draw();
    touch('touchstart', 8);
    touch('touchmove', 108);
    assert.equal(main.style.transform, '');
    assert.equal(main.style.translate, '');
    assert.equal(pane.style.translate, '');
    touch('touchend', 108);
    assert.deepEqual(visits, ['/messages', 'history']);

    pathname = '/messages/invite/example';
    assert.equal(appBack.getAppBackTarget(pathname, true), 'history');
    assert.equal(appBack.getAppBackTarget('/messages/active-chat'), 'history', 'Android back behavior is unchanged');
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);
    assert.equal(appBack.getAppBackTarget('/messages/active-chat', true), 'dialog');
  } finally {
    await act(() => root.unmount());
    window.close();
    Object.assign(globalThis, previous);
  }
});
