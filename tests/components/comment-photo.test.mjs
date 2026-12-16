import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
function component(name, mocks) {
  const source = readFileSync(new URL(`../../app/components/${name}.tsx`, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, id => mocks[id] ?? requireModule(id));
  return exports;
}

test('Comment photo reserves its frame before load and keeps it through decode and failure', async () => {
  const dom = new JSDOM('<div id="list"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const list = document.getElementById('list');
  const root = createRoot(list);
  try {
    const image = component('app-image', {
      'next/image': { default: ({ unoptimized, ...props }) => React.createElement('img', { ...props, 'data-unoptimized': unoptimized }) },
      '../lib/cn': { cn: (...values) => values.filter(Boolean).join(' ') },
      '../lib/image-hosts': { canOptimizeImage: () => false },
      '../lib/use-native-image-src': { useNativeImageSrc: src => src },
      '../lib/image-loading': {
        TRANSPARENT_PIXEL: 'data:image/gif;base64,AA==', isSvgSrc: () => false, wasSlowNetworkLoad: () => true,
        watchImageSkeleton() {}, unwatchImageSkeleton() {}, abortImageLoadIfDetached() {},
      },
    });
    const Photo = component('comment-photo', {
      './app-image': image,
      '../context/AuthContext': { useAuth: () => ({ lang: { photo: 'Photo', loading: 'Loading', error: 'Error' } }) },
    }).default;
    let opened = 0;
    for (const [width, height, expectedWidth, ratio, event] of [
      [400, 800, 192, '400 / 800', 'load'],
      [320, 180, 320, '320 / 180', 'load'],
      [0, undefined, 576, '600 / 400', 'error'],
    ]) {
      await act(() => root.render(React.createElement(Photo, { width, height, src: '/' + width + '.jpg', onOpen: () => opened++ })));
      const button = list.querySelector('button');
      const img = list.querySelector('img');
      assert.equal(button.style.width, expectedWidth + 'px');
      assert.equal(button.style.aspectRatio, ratio);
      assert.match(button.className, /max-w-full/);
      assert.match(img.className, /absolute.*object-contain/);
      assert.match(img.className, /img-skeleton/);
      const frame = button.style.cssText;
      await act(() => img.dispatchEvent(new window.Event(event)));
      assert.equal(list.querySelector('button').style.cssText, frame);
      assert.doesNotMatch(list.querySelector('img').className, /img-skeleton/);
      assert.match(list.querySelector('img').className, event === 'error' ? /img-error/ : /img-reveal/);
      if (event === 'load') button.click();
    }
    assert.equal(opened, 2);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
