import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { createPulseRuntimeBridge } from '../../../app/context/pulse-runtime-bridge.ts';
import { isPlayerDisabledPath } from '../../../app/lib/player-routes.ts';

const requireModule = createRequire(import.meta.url);
function load(name, mocks) {
  const source = readFileSync(new URL(`../../../app/context/${name}.tsx`, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', compiled)(exports, specifier => mocks[specifier] ?? requireModule(specifier));
  return exports;
}

test('guest screens defer Pulse, preserving the page and mounted runtime during normal navigation', async () => {
  const dom = new JSDOM('<main></main>');
  const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const originals = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  const root = createRoot(document.querySelector('main'));
  try {
    const hooks = load('PulsePlayerContext', { '../pulse/player/pulse-player-types': { DOWNLOADS_COLLECTION_ID: 'downloads' } });
    let pathname = '/login';
    let importCount = 0;
    let mounts = 0;
    let unmounts = 0;
    const observed = [];
    const runtime = { playTrack: async id => { observed.push(id); } };
    function PulsePlayerEngine({ publish }) {
      React.useLayoutEffect(() => publish(runtime), [publish]);
      React.useEffect(() => {
        mounts++;
        return () => { unmounts++; };
      }, []);
      return React.createElement('audio', { id: 'htmlaudio' });
    }
    const Boundary = load('PulsePlayerBoundary', {
      'next/navigation': { usePathname: () => pathname },
      '../lib/use-live-pathname': { useLivePathname: () => pathname },
      '../lib/player-routes': { isPlayerDisabledPath },
      '../lib/platform': { IS_NATIVE_APP: false },
      './AuthContext': { useAuth: () => ({ isAuthenticated: false }) },
      './PulsePlayerContext': hooks,
      './pulse-runtime-bridge': { createPulseRuntimeBridge },
      './PulsePlayerEngine': { get PulsePlayerEngine() { importCount++; return PulsePlayerEngine; } },
    }).default;
    function Page() {
      return React.createElement('div', null, React.createElement('input', { defaultValue: '' }), React.createElement(Play));
    }
    function Play() {
      const player = hooks.usePulsePlayerOptional();
      // Components needing actions can be mounted before the engine has loaded.
      const { playTrack } = hooks.usePulsePlayer();
      return React.createElement('button', { onClick: () => void playTrack(17) }, player ? 'ready' : 'play');
    }
    const render = () => act(() => root.render(React.createElement(
      Boundary, null, pathname === '/cinema' ? React.createElement('div', null, 'cinema') : React.createElement(Page),
    )));
    await render();
    const field = document.querySelector('input');
    field.value = 'unsubmitted draft';
    assert.equal(importCount, 0);
    assert.equal(mounts, 0);
    await act(() => document.querySelector('button').click());
    assert.deepEqual(observed, [17]);
    const audio = document.querySelector('audio');
    assert.ok(audio);
    assert.equal(mounts, 1);
    assert.equal(importCount, 1);
    assert.equal(document.querySelector('input'), field);
    assert.equal(field.value, 'unsubmitted draft');

    pathname = '/settings';
    await render();
    assert.equal(document.querySelector('audio'), audio);
    assert.equal(unmounts, 0);

    pathname = '/cinema';
    await render();
    assert.equal(document.querySelector('audio'), null);
    assert.equal(unmounts, 1);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
