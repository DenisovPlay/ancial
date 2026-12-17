import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const implementation = ts.transpileModule(
  readFileSync(new URL('../../app/apps/apps-content.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;

const gridImplementation = ts.transpileModule(
  readFileSync(new URL('../../app/apps/app-catalog-grid.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;
function loadGrid(mocks) {
  const grid = {};
  new Function('exports', 'require', gridImplementation)(grid, name => name === './game-details-route' ? { gameDetailsHref: id => `/apps/game/${id}` } : mocks[name] ?? requireModule(name));
  return grid;
}

test('catalog ignores stale search success, errors and completion across navigation', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps' });
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.getElementById('root');
  const root = createRoot(container);
  const calls = [];
  const saved = new Map();
  const router = {};
  const lang = { connection_lost: 'Catalog failed' };
  const makeRequest = (query, signal) => new Promise((resolve, reject) => {
    // Deliberately ignore abort in the transport to verify the view guard itself.
    calls.push({ query, signal, resolve, reject });
  });
  const Noop = () => null;
  let q = '';
  const mocks = {
    'next/link': { default: ({ children, href }) => React.createElement('a', { href }, children) },
    'next/dynamic': { default: () => Noop },
    'next/navigation': { useRouter: () => router, usePathname: () => '/apps', useSearchParams: () => new URLSearchParams({ q }) },
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    './app-categories': { APP_CATEGORIES: [], getAppCategory: () => null },
    './apps-model': { toBooleanFlag: Boolean },
    '../lib/api-v2': {
      AncialAPI: { searchApps: makeRequest, getAppsHomePage: signal => makeRequest('HOME', signal) },
      getApiMessage: message => message,
    },
    '../lib/cache.ts': { cache: { get: key => saved.get(key), set: (key, value) => saved.set(key, value) } },
    './apps-home-discovery': { AppsHomeFeatured: Noop, AppsHomeRecent: Noop, AppsHomeFeaturedSkeleton: Noop },
    './zynt-logo': { default: Noop },
    './game-details-route': { gameDetailsIdFromPath: () => null },
    '../components/app-image': { default: Noop },
    '../components/svg-icon': { default: Noop },
    '../components/skeletons': { SkeletonGrid: Noop, SkeletonPage: Noop },
    '../components/error-state': { default: ({ title }) => React.createElement('div', null, title) },
  };
  const exports = {};
  mocks['./app-catalog-grid'] = loadGrid(mocks);
  new Function('exports', 'require', implementation)(exports, name => mocks[name] ?? requireModule(name));
  const go = query => {
    q = query;
    return act(() => root.render(React.createElement(exports.default)));
  };
  const rows = name => ({ apps: [{ id: 1, name }] });
  try {
    await go('old-success');
    await go('old-error');
    await go('current');
    assert.deepEqual(calls.map(call => call.signal.aborted), [true, true, false]);
    await act(async () => { calls[1].reject(new Error('old error')); });
    assert.equal(container.querySelectorAll('[aria-busy="true"] > [aria-hidden="true"]').length, 10, 'old catch/finally must not clear current spinner');
    assert.doesNotMatch(container.textContent, /Catalog failed/);
    await act(async () => { calls[2].resolve(rows('Current result')); });
    await act(async () => { calls[0].resolve(rows('Stale result')); });
    assert.match(container.textContent, /Current result/);
    assert.doesNotMatch(container.textContent, /Stale result/);
    assert.equal(saved.has('apps_cache_search_old-success'), false);

    await go('before-clear');
    await go('');
    assert.equal(calls[3].signal.aborted, true);
    assert.equal(calls[4].query, 'HOME');
    await act(async () => { calls[4].resolve(rows('Home result')); });
    await act(async () => { calls[3].resolve(rows('Old search result')); });
    assert.match(container.textContent, /Home result/);
    assert.doesNotMatch(container.textContent, /Old search result/);

    await go('unmount');
    await act(() => root.unmount());
    assert.equal(calls[5].signal.aborted, true);
    await act(async () => { calls[5].resolve(rows('Detached result')); });
    assert.equal(saved.has('apps_cache_search_unmount'), false);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});

test('opening and closing a game preserves the mounted catalog, sample and active slide', async () => {
  const routes = await import('../../app/apps/game-details-route.ts');
  const templateCode = ts.transpileModule(
    readFileSync(new URL('../../app/template.tsx', import.meta.url), 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
  ).outputText;
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps' });
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.querySelector('#root'));
  let reads = 0;
  let samples = 0;
  const Noop = () => null;
  const lang = {};
  const router = {
    replace: () => assert.fail('Closing an in-catalog game must not navigate via Next'),
  };
  const nav = {
    usePathname: () => dom.window.location.pathname,
    useRouter: () => router,
    useSearchParams: () => new URLSearchParams(dom.window.location.search),
  };
  function Featured({ onOpen }) {
    const [sample] = React.useState(() => ++samples);
    const [active, setActive] = React.useState(1);
    return React.createElement('section', { 'data-featured': sample, 'data-active': active },
      React.createElement('button', { id: 'next', onClick: () => setActive(2) }),
      React.createElement('button', { id: 'open', onClick: () => onOpen(active) }),
    );
  }
  const mocks = {
    'next/link': { default: ({ children, href }) => React.createElement('a', { href }, children) },
    'next/dynamic': { default: () => function TestModal({ appId, isOpen, onClose }) {
      return isOpen ? React.createElement('button', { id: 'close', 'data-game': appId, onClick: onClose }) : null;
    } },
    'next/navigation': nav,
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    './app-categories': { APP_CATEGORIES: [], getAppCategory: () => null },
    './apps-model': { toBooleanFlag: Boolean },
    '../lib/api-v2': { AncialAPI: { getAppsHomePage: async () => {
      reads++;
      return { apps: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }] };
    } } },
    '../lib/cache.ts': { cache: { get: () => undefined, set: () => {} } },
    './apps-home-discovery': { AppsHomeFeatured: Featured, AppsHomeRecent: Noop, AppsHomeFeaturedSkeleton: Noop },
    './zynt-logo': { default: Noop },
    './game-details-route': routes,
    '../components/app-image': { default: Noop },
    '../components/svg-icon': { default: Noop },
    '../components/skeletons': { SkeletonGrid: Noop, SkeletonPage: Noop },
    '../components/error-state': { default: Noop },
  };
  const apps = {};
  const template = {};
  mocks['./app-catalog-grid'] = loadGrid(mocks);
  new Function('exports', 'require', implementation)(apps, name => mocks[name] ?? requireModule(name));
  new Function('exports', 'require', templateCode)(template, name => ({
    'next/navigation': nav,
    './apps/game-details-route': routes,
  })[name] ?? requireModule(name));
  const render = () => act(async () => {
    root.render(React.createElement(template.default, null, React.createElement(apps.default)));
  });
  const q = selector => document.querySelector(selector);
  try {
    await render();
    const featured = q('[data-featured]');
    await act(async () => { q('#next').click(); });
    await act(async () => { q('#open').click(); });
    await render();
    assert.equal(window.location.pathname, '/apps/game/2');
    assert.equal(q('#close').dataset.game, '2');
    assert.strictEqual(q('[data-featured]'), featured);
    assert.equal(featured.dataset.active, '2');
    const wentBack = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    await act(async () => {
      q('#close').click();
      await wentBack;
    });
    await render();
    assert.equal(window.location.pathname, '/apps');
    assert.equal(q('#close'), null);
    assert.strictEqual(q('[data-featured]'), featured);
    assert.equal(featured.dataset.active, '2');
    const wentForward = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    await act(async () => {
      window.history.forward();
      await wentForward;
    });
    await render();
    assert.equal(q('#close').dataset.game, '2');
    assert.strictEqual(q('[data-featured]'), featured);
    assert.equal(featured.dataset.active, '2');
    assert.equal(samples, 1);
    assert.equal(reads, 1);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
