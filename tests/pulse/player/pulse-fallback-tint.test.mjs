import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file, mocks) {
  const path = new URL('../../../app/pulse/player/' + file, import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => mocks[name] ?? require(name));
  return exports;
}

test('mounted mini players and mobile page follow both fallback and visible CORS-restricted artwork', async () => {
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/pulse' });
  const saved = { window: globalThis.window, document: globalThis.document, Image: globalThis.Image, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  const fallback = '/img/pulse/track.png';
  const requests = new Map();
  class MockImage {
    set src(value) { this.path = value; requests.set(value, (requests.get(value) ?? []).concat(this)); }
  }
  Object.assign(globalThis, { window, document: window.document, Image: MockImage, IS_REACT_ACT_ENVIRONMENT: true });
  let image;
  window.HTMLCanvasElement.prototype.getContext = () => ({
    drawImage: (value) => { image = value; },
    getImageData: () => {
      if (image instanceof window.HTMLImageElement) throw new window.DOMException('Tainted canvas', 'SecurityError');
      const pixel = image.path === fallback ? [0, 255, 0, 255]
        : image.path.includes('TrackCoverSample') ? [0, 0, 255, 255] : [255, 0, 0, 255];
      return { data: new Uint8ClampedArray(pixel) };
    },
  });
  const root = createRoot(window.document.querySelector('#root'));
  const now = () => window.document.querySelector('output').dataset;
  let appearance = 'cover';
  try {
    const colors = load('cover-color.ts', {
      '../../lib/api-url': { apiUrl: (value) => value },
      '../../lib/platform': { IS_NATIVE_APP: true },
      '../../lib/image-hosts': { canOptimizeImage: () => false },
    });
    const { usePulseTint, usePulsePageTint } = load('use-pulse-tint.ts', {
      '../../lib/use-appearance': { useAppearanceMotion: () => ({ pulseColor: appearance }) },
      '../mood-color': { getPulseMoodColor: () => 'pink' },
      '../pulse-components': { getPulseBackgroundColorByMood: () => 'mood' },
      './cover-color': colors,
      './player-utils': { FALLBACK_TRACK_IMAGE: fallback, getPlayerTrackArtwork: (track) => track.src },
    });
    function Surfaces({ src }) {
      const lower = usePulseTint(src, null);
      const side = usePulseTint(src, null);
      const page = usePulsePageTint({ src });
      return React.createElement('output', { 'data-lower': lower, 'data-side': side, 'data-page': page.style?.backgroundColor });
    }
    const show = src => act(() => root.render(React.createElement(Surfaces, { src })));
    await show('/good.webp');
    await act(() => requests.get('/good.webp')[0].onload());
    assert.match(now().lower, /^hsl\(0 /);
    assert.equal(now().side, now().lower);
    const old = now().lower;
    await show('/broken.webp');
    assert.equal(now().lower, old);
    await act(() => requests.get('/broken.webp')[0].onerror());
    assert.equal(now().lower, old, 'no flash before fallback finishes');
    assert.equal(requests.get(fallback).length, 1, 'all surfaces share the fallback sample');
    await act(() => requests.get(fallback)[0].onload());
    assert.match(now().lower, /^hsl\(120 /);
    assert.equal(now().side, now().lower);
    assert.ok(now().page.includes(now().lower));
    const external = 'https://i.ibb.co/album/cover.jpg';
    const visible = window.document.createElement('img');
    visible.src = external;
    Object.defineProperties(visible, { complete: { value: true }, naturalWidth: { value: 320 } });
    window.document.body.append(visible);
    await show(external);
    await act(() => requests.get(external)[0].onerror());
    const sample = '/api/V2/pulse/TrackCoverSample.php?src=' + encodeURIComponent(external);
    assert.equal(requests.get(sample).length, 1);
    await act(() => requests.get(sample)[0].onload());
    assert.match(now().lower, /^hsl\(240 /);
    assert.equal(now().side, now().lower);
    assert.ok(now().page.includes(now().lower));
    appearance = 'off';
    await show('/broken.webp');
    assert.equal(now().lower, undefined);
    assert.equal(now().side, undefined);
    assert.equal(now().page, undefined);
  } finally {
    await act(() => root.unmount());
    window.close();
    Object.assign(globalThis, saved);
  }
});
