import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const source = readFileSync(new URL('../../app/apps/included/weather/map/weather-map-content.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;
const empty = { default: () => null };
const mocks = {
  'next/navigation': { useRouter: () => ({}), useSearchParams: () => new URLSearchParams() },
  '../../../../context/AuthContext': { useAuth: () => ({ lang: {}, langCode: 'en' }) },
  '../weather-model': { isDayTime: () => true },
  '../../../../components/app-image': empty,
  '../../../../components/svg-icon': empty,
};
const component = {};
new Function('exports', 'require', compiled)(component, name => mocks[name] ?? requireModule(name));

for (const advance of [false, true]) {
  test(`weather map cancels zoom and inertia on exit ${advance ? 'mid-animation' : 'before the first frame'}`, async t => {
    const dom = new JSDOM('<main></main>');
    const pending = new Map();
    let nextId = 0; // Zero is a valid frame handle.
    const globals = {
      window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
      requestAnimationFrame: cb => { const id = nextId++; pending.set(id, cb); return id; },
      cancelAnimationFrame: id => pending.delete(id),
    };
    const originals = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    let time = 0;
    t.mock.method(performance, 'now', () => time);
    const tick = () => act(() => {
      for (const [id, cb] of [...pending]) if (pending.delete(id)) cb(time);
    });
    let root;
    try {
      Object.assign(globalThis, globals);
      const host = document.querySelector('main');
      root = createRoot(host);
      await act(() => root.render(React.createElement(component.default)));
      const surface = host.querySelector('.cursor-grab');
      const layer = surface.firstElementChild;
      const zoomIn = host.querySelector('[aria-label="Zoom in"]');
      await act(() => zoomIn.click());
      assert.equal(pending.size, 1, 'zoom scheduled its first frame');
      if (advance) {
        await act(() => zoomIn.click());
        assert.equal(pending.size, 1, 'retargeting zoom reuses its pending frame even if the handle is zero');
      }
      const mouse = (target, type, x) => act(() => {
        target.dispatchEvent(new window.MouseEvent(type, { clientX: x, clientY: 0, bubbles: true }));
      });
      await mouse(surface, 'mousedown', 0);
      time += 16;
      await mouse(window, 'mousemove', 80);
      await mouse(window, 'mouseup', 80);
      assert.equal(pending.size, 2, 'both gestures scheduled a frame');
      if (advance) {
        const [translation, scale] = layer.style.transform.split(' scale(');
        await tick();
        const [nextTranslation, nextScale] = layer.style.transform.split(' scale(');
        assert.notEqual(nextTranslation, translation, 'inertia still pans the mounted map');
        assert.notEqual(nextScale, scale, 'zoom still advances on the mounted map');
        assert.equal(pending.size, 2, 'both animations scheduled their next frame');
      }
      await act(() => root.unmount());
      root = undefined;
      assert.equal(pending.size, 0, 'neither callback survives the map');
    } finally {
      if (root) await act(() => root.unmount());
      dom.window.close();
      for (const [key, descriptor] of Object.entries(originals)) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else delete globalThis[key];
      }
    }
  });
}
