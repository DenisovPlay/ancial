import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import * as appearance from '../../app/lib/appearance.ts';
import { availableLocales, loadLocaleDict } from '../../app/locales/index.ts';

const requireModule = createRequire(import.meta.url);
const source = readFileSync(new URL('../../app/settings/ui/ui-settings-content.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;
const empty = { default: () => null };
const mocks = {
  '@/app/components/app-link': empty,
  '../../context/NotificationContext': { useNotification: () => ({ showNote() {} }) },
  '../../context/AuthContext': { useAuth: () => ({ lang: {}, langCode: 'ru' }) },
  '../../components/settings-item': { SettingsItem: ({ rightContent }) => rightContent },
  '../../components/setting-select': empty,
  '../../components/select-dropdown': { default: ({ options }) => React.createElement(
    'select', null, options.map(option => React.createElement('option', { key: option.value, value: option.value }, option.label)),
  ) },
  '../../components/switch': { Switch: () => null },
  '../../components/app-image': empty,
  '../../components/svg-icon': empty,
  '../../lib/api-v2': {},
  '../../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
  '../../locales': { availableLocales },
  '../../lib/appearance': appearance,
  '../../lib/use-appearance': { useAppearanceMotion: () => ({ expand: true }) },
};
const segmented = {};
const sliderSource = readFileSync(new URL('../../app/components/liquid-segmented.tsx', import.meta.url), 'utf8');
const sliderCompiled = ts.transpileModule(sliderSource, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
}).outputText;
const frames = [];
const springTargets = [];
let responsive = false;
const motionMock = {
  m: { div: ({ style, initial, animate, transition, ...props }) => {
    frames.push({ left: style.x.get(), width: style.width.get() });
    return React.createElement('div', props);
  } },
  animate: (value, target) => { springTargets.push(target); value.set(target); return { stop() {} }; },
  useMotionValue: initial => React.useMemo(() => {
    let value = initial;
    return { get: () => value, set: next => { value = next; } };
  }, []),
};
new Function('exports', 'require', sliderCompiled)(segmented, name => ({
  'framer-motion': motionMock,
  '../lib/cn': mocks['../../lib/cn'],
  '../lib/use-appearance': { useAppearanceMotion: () => ({ nav: responsive }) },
})[name] ?? requireModule(name));
mocks['../../components/liquid-segmented'] = segmented;
const component = {};
new Function('exports', 'require', compiled)(component, name => mocks[name] ?? requireModule(name));

test('glass exposes four presets and keeps stored appearance until the user chooses a mode', async () => {
  const dom = new JSDOM('<main></main>', { url: 'https://fixture.test/' });
  const globals = { window: dom.window, document: dom.window.document, Event: dom.window.Event, IS_REACT_ACT_ENVIRONMENT: true };
  const originals = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  Object.defineProperties(window.HTMLButtonElement.prototype, {
    offsetWidth: { get: () => 68 },
    offsetLeft: { get() { return 4 + [...this.parentElement.querySelectorAll('button')].indexOf(this) * 68; } },
  });
  const root = createRoot(document.querySelector('main'));
  try {
    const legacy = appearance.cloneAppearance();
    legacy.glass.preset = 'custom';
    legacy.glass.blur = 0.25;
    legacy.motion.snow = false;
    const original = JSON.stringify(legacy);
    window.localStorage.setItem(appearance.APPEARANCE_STORAGE_KEY, original);
    await act(() => root.render(React.createElement(component.default)));
    const glass = [...document.querySelectorAll('span')].find(span => span.textContent === 'Эффекты стекла').parentElement.parentElement.parentElement;
    const buttons = [...glass.querySelectorAll('button')];
    assert.deepEqual(buttons.map(button => button.textContent), ['Отключено', 'Лайт', 'Полное', 'Авто']);
    const control = glass.querySelector('[role="group"]');
    assert.ok(control.classList.contains('w-full'));
    assert.equal(control.querySelector('[aria-pressed="true"]'), null);
    assert.equal(frames.length, 0);
    assert.deepEqual([...document.querySelectorAll('select option')].map(option => option.textContent), ['Русский', 'English', 'Беларуская']);
    assert.ok(glass.querySelector('.glass-menu'), 'the live preview remains');
    assert.equal(window.localStorage.getItem(appearance.APPEARANCE_STORAGE_KEY), original);
    await act(() => buttons[1].click());
    assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
    assert.deepEqual(frames[0], { left: 72, width: 68 }, 'the first moving layer is already measured');
    await act(() => root.render(null));
    frames.length = 0;
    await act(() => root.render(React.createElement(component.default)));
    assert.deepEqual(frames[0], { left: 72, width: 68 }, 'a saved mode never starts with a zero-width layer');
    const off = document.querySelector('[role="group"]').querySelector('button');
    await act(() => off.click());
    await act(() => off.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 20 })));
    assert.ok(document.querySelector(".liquid-segmented-thumb[data-pressed='true']"));
    assert.equal(document.documentElement.dataset.glass, 'off');
    await act(() => window.dispatchEvent(new window.MouseEvent('pointerup', { button: 0 })));
    assert.equal(document.querySelector(".liquid-segmented-thumb[data-pressed='true']"), null);
    const saved = JSON.parse(window.localStorage.getItem(appearance.APPEARANCE_STORAGE_KEY));
    assert.equal(saved.glass.preset, 'off');
    assert.equal(saved.glass.blur, 0.25);
    assert.equal(saved.motion.snow, false);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});


test('glass initializes at the stored preset and only springs on a selection, not a resize', async () => {
  const element = React.createElement(component.default);
  const html = renderToString(element);
  const dom = new JSDOM(`<main>${html}</main>`, { url: 'https://fixture.test/' });
  let buttonWidth = 68;
  let resized;
  const globals = {
    window: dom.window,
    document: dom.window.document,
    Event: dom.window.Event,
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      constructor(callback) { resized = callback; }
      observe() {}
      disconnect() {}
    },
  };
  const originals = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  Object.defineProperties(window.HTMLButtonElement.prototype, {
    offsetWidth: { get: () => buttonWidth },
    offsetLeft: { get() { return 4 + [...this.parentElement.querySelectorAll('button')].indexOf(this) * buttonWidth; } },
  });
  const stored = appearance.cloneAppearance();
  stored.glass.preset = 'lite';
  window.localStorage.setItem(appearance.APPEARANCE_STORAGE_KEY, JSON.stringify(stored));
  responsive = true;
  frames.length = 0;
  springTargets.length = 0;
  let root;
  try {
    assert.equal(document.querySelector('[role="group"] [aria-pressed="true"]'), null);
    await act(() => { root = hydrateRoot(document.querySelector('main'), element); });
    const control = document.querySelector('[role="group"]');
    assert.equal(control.querySelector('[aria-pressed="true"]').textContent, 'Лайт');
    assert.deepEqual(frames[0], { left: 72, width: 68 });
    assert.deepEqual(springTargets, [], 'hydration never flies in from Auto');
    buttonWidth = 64;
    await act(() => resized());
    assert.equal(control.querySelector('.liquid-segmented-thumb').style.transform, 'translateX(68px)');
    assert.deepEqual(springTargets, [], 'geometry is corrected in place');
    await act(() => control.querySelectorAll('button')[3].click());
    assert.deepEqual(springTargets, [196, 64], 'actual selection keeps the spring');
  } finally {
    if (root) await act(() => root.unmount());
    responsive = false;
    frames.length = 0;
    springTargets.length = 0;
    dom.window.close();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

test('the short glass preset label follows the interface language', async () => {
  for (const [code, label] of [['ru', 'Лайт'], ['be', 'Лайт'], ['en', 'Lite']]) {
    assert.equal((await loadLocaleDict(code)).glass_mode_lite, label);
  }
});
