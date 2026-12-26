import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const raw = readFileSync(new URL('../../../app/messages/components/chat-create-button.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(raw, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
});
const compiled = {};
new Function('exports', 'require', outputText)(compiled, name => ({
  '../../components/svg-icon': { default: ({ name }) => h('i', { 'data-icon': name }) },
  '../../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
  '../../lib/platform': { IS_NATIVE_APP: true },
})[name] ?? requireModule(name));

test('mobile add button is visible on first chat-list entry, then follows user scrolling only', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
  };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  window.matchMedia = () => ({ matches: true });
  const element = document.getElementById('root');
  const root = createRoot(element);
  const click = [];
  const render = child => act(async () => { root.render(child); });
  const action = () => h(compiled.MobileChatCreateButton, { label: 'Новый чат', onClick: () => click.push('open'), playerActive: true });
  const scroll = top => act(async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: top });
    window.dispatchEvent(new window.Event('scroll'));
  });

  try {
    await render(h('p', null, 'Another section'));
    await render(action());
    const button = () => element.querySelector('button');
    assert.match(button().className, /opacity-100/);
    assert.match(button().className, /chat-create-button/);
    assert.equal(button().getAttribute('aria-hidden'), null);

    // History restoration arrives after the new list's first paint; it is not a swipe.
    await scroll(250);
    assert.match(button().className, /opacity-100/);
    await act(async () => { button().click(); });
    assert.deepEqual(click, ['open']);

    window.dispatchEvent(new window.Event('touchmove'));
    await scroll(300);
    assert.match(button().className, /opacity-0/);
    assert.equal(button().tabIndex, -1);
    await scroll(270);
    assert.match(button().className, /opacity-100/);

    await scroll(320);
    assert.match(button().className, /opacity-0/);
    await render(null);
    await scroll(20); // Detail view can move without altering the list's next visit.
    await render(action());
    assert.match(button().className, /opacity-100/);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, saved);
  }
});

test('the mobile action is mounted outside the dialogs-loading branch and only on the list', () => {
  const page = readFileSync(new URL('../../../app/messages/messages-content.tsx', import.meta.url), 'utf8');
  assert.match(page, /if \(authLoading \|\| !isAuthenticated\) \{[\s\S]*?<BrandLoader/);
  assert.match(page, /<DialogsSidebar\b/);
  const src = readFileSync(new URL('../../../app/messages/components/dialogs-sidebar.tsx', import.meta.url), 'utf8');
  assert.match(src, /\{dialogsLoading && dialogs\.length === 0 \? \([\s\S]*?\)\}\s*<\/div>\s*<\/div>\s*<\/div>\s*<DesktopChatCreateButton/);
  assert.match(src, /\{!routeHash && !paramsHash && \(\s*<MobileChatCreateButton/);
});
