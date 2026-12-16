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
function page(read) {
  const component = ts.transpileModule(
    readFileSync(new URL('../../app/apps/developer/[id]/developer-page-content.tsx', import.meta.url), 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const local = { exports: {} };
  const requireMock = (path) => {
    if (path === '../api') return { developerApi: { cached: () => null, read } };
    if (path === '../../game-details-route') return routes;
    if (path === 'next/link') return { default: 'a' };
    if (path.endsWith('/AuthContext')) return { useAuth: () => ({ lang: { developer_page_visit: 'Visit' } }) };
    if (path.endsWith('/app-image')) return { default: 'img' };
    if (path.endsWith('/brand-loader') || path.endsWith('/error-state')) return { default: () => null };
    return runtime(path);
  };
  new Function('module', 'exports', 'require', component)(local, local.exports, requireMock);
  return local.exports.default;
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
  const profile = { name: 'Studio', games: [{ id: 7, name: 'Game' }], logo: '/logo', cover: '/cover' };
  const Content = page(async (id) => id === 1 ? first : { ...profile, community: id === 2 ? 'studio' : null });
  const render = (developerId) => act(async () => { root.render(React.createElement(Content, { developerId })); });
  try {
    await render('1');
    await render('2');
    await act(async () => { resolveFirst({ ...profile, name: 'Other' }); });
    assert.equal(el.querySelector('h1').textContent, 'Studio');
    assert.equal(el.querySelectorAll('img').length, 2);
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
