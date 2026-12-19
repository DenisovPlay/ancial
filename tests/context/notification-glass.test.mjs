import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const source = readFileSync(new URL('../../app/context/NotificationContext.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;
const mocks = {
  '../lib/use-is-client': { useIsClient: () => true },
  '../components/svg-icon': { default: () => null },
  '../lib/use-sanitized-html': { useSanitizedHtml: () => ({ __html: '' }) },
};
const component = {};
new Function('exports', 'require', compiled)(component, (name) => mocks[name] ?? requireModule(name));

test('toast visibility and swipe never fade an ancestor of the glass surface', async () => {
  const dom = new JSDOM('<main></main>');
  const raf = new Map();
  let id = 0;
  const globals = {
    window: dom.window,
    document: dom.window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (cb) => { raf.set(++id, cb); return id; },
    cancelAnimationFrame: (handle) => raf.delete(handle),
  };
  const originals = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  const root = createRoot(document.querySelector('main'));
  const frame = () => act(() => {
    for (const [handle, cb] of [...raf]) if (raf.delete(handle)) cb(0);
  });
  try {
    let toast;
    const Fixture = () => {
      toast = component.useNotification().showNote;
      return null;
    };
    await act(() => root.render(React.createElement(component.NotificationProvider, null, React.createElement(Fixture))));
    const show = (content) => toast({ type: 'info', content, time: 0 });
    await act(() => show('first'));
    const surface = document.querySelector('[role=status]');
    const swipe = surface.parentElement;
    const slot = swipe.parentElement;
    assert.equal(slot.style.visibility, 'hidden');
    const start = slot.style.transform;
    await frame();
    assert.equal(slot.style.visibility, '');
    assert.notEqual(slot.style.transform, start);
    assert.match(slot.style.transition, /transform/);
    assert.doesNotMatch(slot.style.transition, /opacity/);
    assert.equal(slot.style.opacity, '');

    swipe.setPointerCapture = () => {};
    const mouse = (name, clientX) => swipe.dispatchEvent(new window.MouseEvent(name, { bubbles: true, clientX }));
    await act(() => {
      mouse('pointerdown', 40);
      mouse('pointermove', 72);
    });
    assert.match(swipe.style.transform, /32px/);
    assert.equal(swipe.style.opacity, '');
    await act(() => mouse('pointercancel', 72));
    assert.match(swipe.style.transform, /0px/);
    assert.doesNotMatch(swipe.style.transition, /opacity/);

    await act(() => { show('second'); show('third'); show('fourth'); });
    await frame();
    assert.equal(slot.style.visibility, 'hidden');
    assert.equal(slot.style.opacity, '');
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
