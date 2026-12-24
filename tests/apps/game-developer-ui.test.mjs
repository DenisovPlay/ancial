import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import * as routes from '../../app/apps/game-details-route.ts';
import { matchAppRoute } from '../../app/lib/app-routes.ts';

const runtime = createRequire(import.meta.url);
function load(file, lookup) {
  const component = ts.transpileModule(
    readFileSync(new URL(`../../app/${file}`, import.meta.url), 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const local = { exports: {} };
  new Function('module', 'exports', 'require', component)(local, local.exports, name => lookup(name) ?? runtime(name));
  return local.exports;
}

function page(read) {
  const common = {
    '@/app/components/app-link': { default: 'a' },
    './game-details-route': routes,
    '../../game-details-route': routes,
    './apps-model': { toBooleanFlag: Boolean },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
  };
  const shared = name => {
    if (name.endsWith('/app-image')) return { default: 'img' };
    if (name.endsWith('/svg-icon')) return { default: ({ name }) => React.createElement('span', { 'data-icon': name }) };
    if (name.endsWith('/error-state')) return { default: () => null };
    return common[name];
  };
  const layout = load('components/personal-collection-layout.tsx', shared);
  const grid = load('apps/app-catalog-grid.tsx', shared);
  const logo = load('apps/zynt-logo.tsx', shared);
  let capturedLayoutProps = null;
  const wrappedLayout = {
    ...layout,
    default: (props) => {
      capturedLayoutProps = props;
      return React.createElement(layout.default, props);
    },
  };
  const Content = load('apps/developer/[id]/developer-page-content.tsx', name => ({
    '../api': { developerApi: { cached: () => null, read } },
    '../../app-catalog-grid': grid,
    '../../zynt-logo': logo,
    '../../../components/personal-collection-layout': wrappedLayout,
    '../../../context/AuthContext': { useAuth: () => ({ lang: { developer_page_visit: 'Visit' } }) },
  })[name] ?? shared(name)).default;
  return { Content, getLayoutProps: () => capturedLayoutProps };
}

test('developer page links games, conditionally links the community, and discards late results', async () => {
  assert.equal(matchAppRoute('/apps/developer/2')?.params.id, '2');
  const dom = new JSDOM('<div id="root"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const el = document.getElementById('root');
  const root = createRoot(el);
  let resolveFirst;
  const first = new Promise((resolve) => { resolveFirst = resolve; });
  const profile = { name: 'Studio', games: [{ id: 7, name: 'Game', cover: '/game-cover' }], logo: '/logo', cover: '/cover' };
  const { Content, getLayoutProps } = page(async (id) => id === 1 ? first : { ...profile, community: id === 2 ? 'studio' : null });
  const render = (developerId) => act(async () => { root.render(React.createElement(Content, { developerId })); });
  try {
    await render('1');
    assert.equal(el.querySelector('header'), null, 'shared header lives in ZyntHeaderShell');
    assert.equal(getLayoutProps().hideHeader, true);
    assert.equal(getLayoutProps().homeHref, '/apps');
    assert.equal(el.querySelectorAll('[aria-busy="true"]').length, 2);
    const loadingGrid = [...el.querySelectorAll('[aria-busy="true"]')].find(node => node.className.includes('grid-cols-2'));
    assert.equal(loadingGrid.children.length, 5);
    await render('2');
    await act(async () => { resolveFirst({ ...profile, name: 'Other' }); });
    assert.equal(el.querySelector('h1').textContent, 'Studio');
    assert.ok(el.querySelector('img[src="/cover"]'));
    assert.ok(el.querySelector('img[src="/logo"]'));
    const card = el.querySelector('a[href="/apps/game/7"]');
    assert.equal(card.parentElement.className, loadingGrid.className);
    assert.ok(card.querySelector('img[src="/game-cover"]'));
    assert.ok(el.querySelector('a[href="/apps/game/7"]'));
    assert.equal(el.querySelector('a[href="/$studio"]').textContent, 'Visit');
    await render('3');
    assert.equal(el.querySelector('a[href="/$studio"]'), null);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
