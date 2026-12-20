import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { toNativeRouteHref } from '../../app/lib/native-route-href.ts';

const require = createRequire(import.meta.url);
// Test the installed App Router Link, isolating the unrelated RSC prefetch cache.
const linkFile = require.resolve('next/dist/client/app-dir/link.js');
const linkRequire = createRequire(linkFile);
const linkModule = { exports: {} };
new Function('exports', 'module', 'require', readFileSync(linkFile, 'utf8'))(linkModule.exports, linkModule, name => {
  if (name === '../components/links') {
    return {
      IDLE_LINK_STATUS: {},
      mountLinkInstance: () => null,
      unmountPrefetchableInstance: () => {},
    };
  }
  return linkRequire(name);
});
const { AppRouterContext } = require('next/dist/shared/lib/app-router-context.shared-runtime.js');
function compile(path) {
  return ts.transpileModule(readFileSync(new URL('../../app/components/' + path, import.meta.url), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  }).outputText;
}
const implementation = compile('platform-route-action.tsx');
const appLink = compile('app-link.tsx');

function load(native, router = {}) {
  const mod = {}, link = {};
  new Function('exports', 'require', appLink)(link, name => {
    if (name === '../lib/platform') return { IS_NATIVE_APP: native };
    if (name === '../lib/native-route-href') return { toNativeRouteHref };
    if (name === 'next/navigation') return { useRouter: () => router };
    if (name === 'next/link') return { default: linkModule.exports.default ?? linkModule.exports };
    return require(name);
  });
  new Function('exports', 'require', implementation)(mod, name => name === './app-link' ? link : require(name));
  return { PlatformRouteAction: mod.PlatformRouteAction, AppLink: link.default };
}

test('native controls have no previewable href; real Next web links preserve middle and modified clicks', async () => {
  const { window } = new JSDOM('<main></main>', { url: 'https://zypo.cc/' });
  const old = { window: globalThis.window, document: globalThis.document, location: globalThis.location, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window, document: window.document, location: window.location, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(window.document.querySelector('main'));
  const router = {};
  let visits = 0;
  const h = React.createElement;
  const render = (native, href) => act(async () => {
    root.render(h(AppRouterContext.Provider, { value: router }, h(load(native).PlatformRouteAction, { href, onActivate: () => { visits++; } }, 'Открыть')));
  });
  // jsdom cannot open a tab; observe whether Next leaves the browser default intact.
  const handled = [];
  for (const type of ['click', 'auxclick']) {
    window.document.addEventListener(type, event => {
      handled.push(event.defaultPrevented);
      event.preventDefault();
    });
  }

  try {
    for (const href of ['/pulse/playlist/ext_album_yandex_42', '/apps/category/races']) {
      const start = visits;
      await render(false, href);
      const link = window.document.querySelector('a');
      assert.equal(link.getAttribute('href'), href);
      for (const [type, options] of [['auxclick', { button: 1 }], ['click', { ctrlKey: true }], ['click', { metaKey: true }]]) {
        link.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, ...options }));
        assert.equal(handled.at(-1), false);
        assert.equal(visits, start);
      }
      link.click();
      assert.equal(visits, start + 1);
      assert.equal(handled.at(-1), true);

      await render(true, href);
      assert.equal(window.document.querySelector('a[href]'), null);
      const button = window.document.querySelector('button');
      assert.equal(button.type, 'button');
      button.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      assert.equal(visits, start + 1);
      button.click();
      assert.equal(visits, start + 2);
    }
  } finally {
    await act(async () => root.unmount());
    window.close();
    Object.assign(globalThis, old);
  }
});

test('Pulse playlist covers, recently listened titles and playlist history rows share route actions', () => {
  const files = ['pulse-components.tsx', 'pulse-content.tsx', 'my/my-content.tsx'];
  for (const file of files) {
    const source = readFileSync(new URL('../../app/pulse/' + file, import.meta.url), 'utf8');
    assert.match(source, /<PlatformRouteAction [^>]*href=\{pulsePlaylistHref\((card|item)\.id\)\}/, file);
  }
});

test('native route classification preserves outbound handoffs and canonicalizes local URLs', () => {
  for (const [href, path] of [
    ['/settings/security?from=nav#passkeys', '/settings/security?from=nav#passkeys'],
    ['https://www.zypo.cc/@alice?q=1#posts', '/@alice?q=1#posts'],
    ['capacitor://localhost/apps/category/races/', '/apps/category/races/'],
    ['https://localhost/pulse', '/pulse'],
    ['?section=music', '?section=music'],
  ]) assert.equal(toNativeRouteHref(href), path, href);
  for (const href of [
    '/pay/123', '/other/../pay?order=1', '/redirect?url=go', '/api/V2/media/Image.php?id=1',
    'https://zypo.cc:8080/app', 'https://cdn.zypo.cc/app', '//outside.test/path', 'https://external.test',
    'mailto:test@example.test', 'tel:12345', '#contents', 'javascript:invalid', 'capacitor://localhost:2000/apps',
  ]) assert.equal(toNativeRouteHref(href), null, href);
});

test('native links route on tap without submitting their surrounding form; downloads and special targets stay links', async () => {
  const { window } = new JSDOM('<form></form>', { url: 'https://localhost/' });
  const old = { window: globalThis.window, document: globalThis.document, location: globalThis.location, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window, document: window.document, location: window.location, IS_REACT_ACT_ENVIRONMENT: true });
  const form = window.document.querySelector('form');
  const root = createRoot(form);
  const calls = [];
  const router = { push: (...args) => calls.push(['push', ...args]), replace: (...args) => calls.push(['replace', ...args]) };
  const { AppLink } = load(true, router);
  const h = React.createElement;
  let submits = 0;
  form.addEventListener('submit', () => submits++);
  const render = items => act(async () => root.render(h(React.Fragment, null, ...items)));
  try {
    await render([
      h(AppLink, { key: 'p', href: '/settings', replace: true, scroll: false, onClick: () => calls.push('click') }, 'Настройки'),
      h(AppLink, { key: 'a', href: '/profile', onClick: e => e.preventDefault() }, 'Отмена'),
      h(AppLink, { key: 'b', href: '/apps', onNavigate: e => e.preventDefault() }, 'Другая отмена'),
      h(AppLink, { key: 'c', href: '/api/download', download: '' }, 'Скачать'),
      h(AppLink, { key: 'd', href: '/groups', target: '_blank' }, 'Новое окно'),
      h(AppLink, { key: 'e', href: 'https://external.test' }, 'Внешний сайт'),
      h(AppLink, { key: 'f', href: '/pay/123' }, 'Оплата'),
    ]);
    for (const button of form.querySelectorAll('button')) button.click();
    assert.deepEqual(calls, ['click', ['replace', '/settings', { scroll: false }]]);
    assert.equal(submits, 0);
    assert.deepEqual([...form.querySelectorAll('a')].map(a => a.getAttribute('href')), [
      '/api/download', '/groups', 'https://external.test', '/pay/123',
    ]);
  } finally {
    await act(async () => root.unmount());
    window.close();
    Object.assign(globalThis, old);
  }
});

test('React navigation does not bypass the shared app link', () => {
  const app = new URL('../../app/', import.meta.url);
  const imports = readdirSync(app, { recursive: true }).filter(path => /\.[jt]sx?$/.test(path)).filter(path =>
    /from\s+['"]next\/link['"]/.test(readFileSync(new URL(path, app), 'utf8'))
  );
  assert.deepEqual(imports, ['components/app-link.tsx']);
});
