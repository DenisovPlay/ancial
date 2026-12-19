import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

import { DEFAULT_WAVE } from '../../../app/pulse/wave/wave-utils.ts';

const requireModule = createRequire(import.meta.url);
const source = readFileSync(new URL('../../../app/pulse/wave/pulse-wave-card.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;

test('Wave loading keeps the same unfiltered title and only swaps the play icon', async () => {
  const dom = new JSDOM('<main></main>');
  const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const originals = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  const root = createRoot(document.querySelector('main'));
  let resolvePlayback;
  let starts = 0;
  const empty = { default: () => null };
  const dependencies = {
    '../../components/svg-icon': { default: ({ name }) => React.createElement('svg', { 'data-icon': name }) },
    '../../context/AuthContext': { useAuth: () => ({ isAuthenticated: true, isLoading: false, lang: { pulse_wave: 'Вейв' } }) },
    '../../context/NotificationContext': { useNotification: () => ({ showNote() {} }) },
    '../../context/PulsePlayerContext': { usePulsePlayer: () => ({
      currentCollectionId: '', currentTrackObj: null, isPlaying: false, togglePlay() {},
      startWave: () => { starts++; return new Promise(resolve => { resolvePlayback = resolve; }); },
    }) },
    '../../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    './use-pulse-wave': { usePulseWavePrefs: () => ({ wave: DEFAULT_WAVE }) },
    './wave-picks': { WAVE_PICKS: [] },
    './wave-pick-reel': empty,
    './wave-utils': { summarizeWave: () => 'Моё' },
    './wave-backdrop': empty,
    './wave-font': { waveFont: { className: 'wave-fixture-font' } },
  };
  const component = {};
  new Function('exports', 'require', compiled)(component, name => dependencies[name] ?? requireModule(name));
  try {
    await act(() => root.render(React.createElement(component.default)));
    const play = document.querySelector('#pulse-wave-title button');
    const title = play.lastElementChild;
    const originalClass = title.className;
    assert.equal(title.textContent, 'Вейв');
    assert.match(originalClass, /text-shadow/);
    assert.doesNotMatch(originalClass, /drop-shadow|filter|scale-/);
    assert.match(play.className, /appearance-none/);
    assert.doesNotMatch(play.className, /scale-|transition-transform/);
    assert.equal(play.querySelector('[data-icon]').dataset.icon, 'IC-play');
    await act(() => play.click());
    assert.equal(starts, 1);
    assert.equal(play.getAttribute('aria-busy'), 'true');
    assert.equal(play.querySelector('[data-icon]').dataset.icon, 'IC-loader');
    assert.equal(play.lastElementChild, title);
    assert.equal(title.className, originalClass);
    await act(() => resolvePlayback(true));
    assert.equal(play.getAttribute('aria-busy'), 'false');
    assert.equal(play.querySelector('[data-icon]').dataset.icon, 'IC-play');
    assert.equal(play.lastElementChild, title);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
