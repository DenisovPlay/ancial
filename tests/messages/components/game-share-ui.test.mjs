import * as emailConfirmation from '../../../app/lib/email-confirmation.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
function load(file, mocks) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../../../app/${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => mocks[name] ?? requireModule(name));
  return exports;
}

const Image = { default: ({ src, alt }) => h('img', { src, alt }) };
const Icon = { default: ({ name }) => h('i', { 'data-icon': name }) };
const Link = { default: ({ children, href, ...props }) => {
  delete props.prefetch;
  return h('a', { ...props, href }, children);
} };

async function withDom(run) {
  const dom = new JSDOM('<div id="root"></div>');
  const old = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const el = document.getElementById('root');
  const root = createRoot(el);
  try {
    await run(el, node => act(async () => { root.render(node); }));
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, old);
  }
}

test('game preview is one Details link and reports when the original URL can be replaced', () => withDom(async (el, render) => {
  let finish;
  const source = new Promise(resolve => { finish = resolve; });
  const available = [];
  const Preview = load('messages/components/game-preview.tsx', {
    '@/app/components/app-link': Link,
    '../../apps/game-details-route': { gameDetailsHref: id => `/apps/game/${id}` },
    '../../apps/game-preview-model': { safeGamePreviewCover: src => src },
    '../../apps/game-preview-data': { readGamePreview: () => null, refreshGamePreview: () => source },
    '../../components/app-image': Image,
    '../../components/svg-icon': Icon,
    '../../context/AuthContext': { useAuth: () => ({ lang: { frame_more_info: 'Подробнее' } }) },
  }).default;
  await render(h(Preview, { gameId: 42, onAvailabilityChange: x => available.push(x) }));
  assert.deepEqual(available, [false]);
  assert.equal(el.querySelector('a'), null);
  await act(async () => { finish({ id: 42, name: 'Kart', desk: 'Race', cover: '/img/kart.png' }); });
  const link = el.querySelector('a');
  assert.equal(el.querySelectorAll('a,button').length, 1);
  assert.equal(link.getAttribute('href'), '/apps/game/42');
  assert.equal(link.textContent, 'KartRace');
  assert.deepEqual(available, [false, true]);
}));

test('Share presents the self-dialog as Favorites in the picker and after selection', () => withDom(async (el, render) => {
  const Share = load('components/share-modal.tsx', {
    './app-image': Image,
    './svg-icon': Icon,
    './modal': { default: ({ children }) => children },
    './share-modal-model': {},
    '../lib/email-confirmation': emailConfirmation,
    '../lib/api-v2': { AncialAPI: { getDialogList: async () => ({ dialogs: [
      { id: 64, creator_id: '10', recipient_id: '10', Uname: 'Own Full Name', Uimg: '/own.png' },
      { id: 65, creator_id: '10', recipient_id: '20', Uname: 'Friend Name', Uimg: '/friend.png' },
    ] }) } },
    '../pulse/pulse-components': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    '../context/AuthContext': { useAuth: () => ({ user: { id: 10 }, lang: { saved_messages: 'Избранное' } }) },
    '../context/NotificationContext': { useNotification: () => ({ showNote: () => {} }) },
    '../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
  }).default;
  await render(h(Share, { isOpen: true, shareUrl: 'https://zypo.cc/apps/game/42', title: 'Share' }));
  const saved = Array.from(el.querySelectorAll('button')).find(button => button.textContent === 'Избранное');
  assert.ok(saved.querySelector('[data-icon="IC-bookmark-filled"]'));
  assert.ok(el.querySelector('img[src="/friend.png"]'));
  assert.equal(el.querySelector('img[src="/own.png"]'), null);
  await act(async () => { saved.click(); });
  assert.match(el.textContent, /ИзбранноеЗаметки и файлы для себя/);
  assert.equal(el.querySelector('img[src="/own.png"]'), null);
  assert.doesNotMatch(el.textContent, /Own Full Name/);
}));
