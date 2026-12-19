import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const source = readFileSync(new URL('../../app/apps/included/weather/weather-background.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;
const component = {};
const mockImage = ({ fill: _fill, unoptimized: _unoptimized, ...props }) => React.createElement('img', props);
new Function('exports', 'require', compiled)(component, name => name === 'next/image'
  ? { default: mockImage }
  : requireModule(name));

test('weather loads its poster before video and releases playback offscreen, hidden or reduced-motion', async () => {
  const dom = new JSDOM('<main></main>', { pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  let visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => visibility });
  const motion = new window.EventTarget();
  motion.matches = false;
  window.matchMedia = () => motion;
  let intersect;
  let observing = false;
  window.IntersectionObserver = class {
    constructor(callback) { intersect = callback; }
    observe() { observing = true; }
    disconnect() { observing = false; }
  };
  const frames = new Map();
  let frameId = 0;
  window.requestAnimationFrame = callback => {
    const id = frameId++;
    frames.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = id => frames.delete(id);
  let pauses = 0;
  window.HTMLMediaElement.prototype.pause = () => { pauses++; };

  const globals = { window, document, IntersectionObserver: window.IntersectionObserver, IS_REACT_ACT_ENVIRONMENT: true };
  const original = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  const host = document.querySelector('main');
  const root = createRoot(host);
  let mounted = true;
  const poster = host.querySelector.bind(host, 'img');
  const video = host.querySelector.bind(host, 'video[src]');
  const frame = () => act(() => {
    for (const [id, callback] of [...frames]) if (frames.delete(id)) callback();
  });
  const overlap = (visible, ratio = visible ? 1 : 0) =>
    act(() => intersect([{ isIntersecting: visible, intersectionRatio: ratio }]));
  const pageVisibility = next => act(() => {
    visibility = next;
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
  const reducedMotion = next => act(() => {
    motion.matches = next;
    motion.dispatchEvent(new window.Event('change'));
  });

  try {
    await act(() => root.render(React.createElement(component.WeatherBackground, {
      posterUrl: '/weather/poster.webp', videoUrl: '/weather/video.webm',
    })));
    assert.equal(poster().getAttribute('src'), '/weather/poster.webp');
    assert.equal(video(), null);
    assert.equal(observing, false, 'waits for the poster');
    await act(() => poster().dispatchEvent(new window.Event('load')));
    assert.equal(observing, true);
    await overlap(true, 0);
    assert.equal(frames.size, 0, 'edge-only intersection is not visible');
    await overlap(true);
    await frame();
    assert.equal(video(), null, 'poster paints first');
    await pageVisibility('hidden');
    assert.equal(frames.size, 0, 'hidden tab cancels a pending load');
    await pageVisibility('visible');
    await frame();
    await frame();
    assert.equal(video().getAttribute('src'), '/weather/video.webm');
    assert.equal(video().getAttribute('preload'), 'none');
    assert.equal(video().style.opacity, '0', 'poster remains visible until the video plays');
    await act(() => video().dispatchEvent(new window.Event('playing')));
    assert.equal(video().style.opacity, '1');
    await reducedMotion(true);
    assert.equal(video(), null);
    assert.equal(pauses, 1);
    await overlap(false);
    await reducedMotion(false);
    assert.equal(frames.size, 0, 'does not restart outside the viewport');
    await overlap(true);
    await frame();
    await frame();
    assert.ok(video(), 'restarts once the background is visible again');
    await pageVisibility('hidden');
    assert.equal(video(), null);
    assert.equal(pauses, 2);
    await pageVisibility('visible');
    await frame();
    assert.equal(frames.size, 1);
    await act(() => root.unmount());
    mounted = false;
    assert.equal(frames.size, 0);
    assert.equal(observing, false);
  } finally {
    if (mounted) await act(() => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test('each day/night animation ships with a local static poster', () => {
  const source = readFileSync(new URL('../../app/apps/included/weather/weather-model.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  }).outputText;
  const model = {};
  new Function('exports', compiled)(model);
  for (const mode of ['day', 'night']) {
    const defaultMedia = model.buildWeatherMedia(mode, 'default');
    assert.equal(defaultMedia.videoUrl, null);
    assert.ok(readFileSync(new URL(`../../public${defaultMedia.backgroundImageUrl}`, import.meta.url)).length);
    for (const condition of ['clear', 'cloudy', 'snow', 'rain', 'fog']) {
      const { backgroundImageUrl, videoUrl } = model.buildWeatherMedia(mode, condition);
      const poster = readFileSync(new URL(`../../public${backgroundImageUrl}`, import.meta.url));
      const video = readFileSync(new URL(`../../public${videoUrl}`, import.meta.url));
      assert.equal(poster.toString('ascii', 8, 12), 'WEBP');
      assert.ok(poster.length < video.length);
    }
  }
});
