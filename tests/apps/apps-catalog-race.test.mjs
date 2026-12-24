import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import * as categories from '../../app/apps/app-categories.ts';
import * as searchQuery from '../../app/lib/search-query.ts';
import * as routes from '../../app/apps/game-details-route.ts';
import { toNativeRouteHref } from '../../app/lib/native-route-href.ts';

const requireModule = createRequire(import.meta.url);
const implementation = ts.transpileModule(
  readFileSync(new URL('../../app/apps/apps-content.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;

const actionImplementation = ts.transpileModule(
  readFileSync(new URL('../../app/components/platform-route-action.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;
const linkImplementation = ts.transpileModule(
  readFileSync(new URL('../../app/components/app-link.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;
const animatedCategoryImplementation = ts.transpileModule(
  readFileSync(new URL('../../app/apps/animated-category-icon.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;
const animatedCategory = {};
new Function('exports', 'require', animatedCategoryImplementation)(animatedCategory, requireModule);

const emptyStateImplementation = ts.transpileModule(
  readFileSync(new URL('../../app/components/zippy-empty-state.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
).outputText;

function wireActions(mocks) {
  const action = {}, link = {};
  const get = name => mocks[name] ?? requireModule(name);
  new Function('exports', 'require', linkImplementation)(link,
    name => name === '../lib/native-route-href' ? { toNativeRouteHref } : get(name));
  new Function('exports', 'require', actionImplementation)(action,
    name => name === './app-link' ? link : get(name));
  mocks['../components/platform-route-action'] = action;
  mocks['@/app/components/app-link'] = link;
  mocks['./animated-category-icon'] = animatedCategory;
  const emptyState = {};
  new Function('exports', 'require', emptyStateImplementation)(emptyState,
    name => name === './app-image' ? get('../components/app-image') : get(name));
  mocks['../components/zippy-empty-state'] = emptyState;
}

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
    'next/link': { default: ({ children, href, onNavigate, prefetch, ...props }) =>
      React.createElement('a', { ...props, href, onClick: onNavigate, 'data-prefetch': String(prefetch) }, children) },
    'next/dynamic': { default: () => Noop },
    'next/navigation': { useRouter: () => router, usePathname: () => '/apps', useSearchParams: () => new URLSearchParams({ q }) },
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
    '../lib/platform': { IS_NATIVE_APP: false },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    './app-categories': { ...categories, APP_CATEGORIES: [] },
    '../lib/search-query': searchQuery,
    './apps-model': { toBooleanFlag: Boolean },
    '../lib/api-v2': {
      AncialAPI: { searchApps: makeRequest, getAppsHomePage: signal => makeRequest('HOME', signal) },
      getApiMessage: message => message,
    },
    '../lib/cache.ts': { cache: { get: key => saved.get(key), set: (key, value) => saved.set(key, value) } },
    './apps-home-discovery': { AppsHomeFeatured: Noop, AppsHomeRecent: Noop, AppsHomeFeaturedSkeleton: Noop },
    './zynt-logo': { default: Noop },
    './zynt-header-shell': { useZyntHeaderSearch: () => ({ hasSharedHeader: false, query: '', setQuery: () => {} }) },
    './game-details-route': routes,
    '../components/app-image': { default: Noop },
    '../components/svg-icon': { default: Noop },
    '../components/skeletons': { SkeletonGrid: Noop, SkeletonPage: Noop },
    '../components/error-state': { default: ({ title }) => React.createElement('div', null, title) },
  };
  const exports = {};
  wireActions(mocks);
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

for (const native of [false, true]) test(`game details and category history retain the catalogue shell (${native ? 'native' : 'web'})`, async () => {
  const templateCode = ts.transpileModule(
    readFileSync(new URL('../../app/template.tsx', import.meta.url), 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
  ).outputText;
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps' });
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.querySelector('#root');
  const root = createRoot(container);
  let reads = 0;
  const categoryReads = [];
  let samples = 0;
  const Noop = () => null;
  const lang = {};
  const router = {
    replace: () => assert.fail('Closing an in-catalog game must not navigate via Next'),
    push: () => assert.fail('Selecting a category must not navigate via Next'),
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
    'next/link': { default: ({ children, href, onNavigate, prefetch, ...props }) =>
      React.createElement('a', { ...props, href, onClick: onNavigate, 'data-prefetch': String(prefetch) }, children) },
    'next/dynamic': { default: () => function TestModal({ appId, isOpen, onClose }) {
      return isOpen ? React.createElement('button', { id: 'close', 'data-game': appId, onClick: onClose }) : null;
    } },
    'next/navigation': nav,
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
    '../lib/platform': { IS_NATIVE_APP: native },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    './app-categories': categories,
    '../lib/search-query': searchQuery,
    './apps-model': { toBooleanFlag: Boolean },
    '../lib/api-v2': { AncialAPI: {
      getAppsHomePage: async () => {
        reads++;
        return { apps: [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }] };
      },
      getAppsCategory: async (key) => {
        categoryReads.push(key);
        return { apps: [{ id: 3, name: `Category result ${key}` }] };
      },
    } },
    '../lib/cache.ts': { cache: { get: () => undefined, set: () => {} } },
    './apps-home-discovery': { AppsHomeFeatured: Featured, AppsHomeRecent: Noop, AppsHomeFeaturedSkeleton: Noop },
    './zynt-logo': { default: Noop },
    './zynt-header-shell': { useZyntHeaderSearch: () => ({ hasSharedHeader: false, query: '', setQuery: () => {} }) },
    './game-details-route': routes,
    '../components/app-image': { default: Noop },
    '../components/svg-icon': { default: Noop },
    '../components/skeletons': { SkeletonGrid: Noop, SkeletonPage: Noop },
    '../components/error-state': { default: Noop },
  };
  const apps = {};
  const template = {};
  wireActions(mocks);
  mocks['./app-catalog-grid'] = loadGrid(mocks);
  new Function('exports', 'require', implementation)(apps, name => mocks[name] ?? requireModule(name));
  new Function('exports', 'require', templateCode)(template, name => ({
    'next/navigation': nav,
    './lib/use-live-pathname': { useLivePathname: nav.usePathname },
    './apps/game-details-route': routes,
    './settings/settings-header-shell': { default: ({ children }) => children },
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

    const navBack = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    await act(async () => {
      q('#close').click();
      await navBack;
    });
    await render();
    const templateNode = container.firstElementChild;
    const searchField = q('input');
    const categoryStrip = q('[data-category-active]').parentElement.parentElement;
    const control = (slug, label) => native
      ? [...categoryStrip.querySelectorAll('button[data-category-active]')].find(button => button.textContent.trim() === label)
      : q('a[href="/apps/category/' + slug + '"]');
    const raceLink = control('races', 'Гонки');
    if (native) {
      assert.equal(categoryStrip.querySelector('a[href]'), null);
      assert.equal(raceLink.type, 'button');
      raceLink.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      assert.equal(window.location.pathname, '/apps');
    } else {
      assert.equal(raceLink.dataset.prefetch, 'false');
    }
    assert.ok(categoryStrip.hasAttribute('data-zynt-touch-chrome'));
    assert.equal(searchField.closest('[data-zynt-touch-chrome]'), null);
    const scrollCalls = [];
    window.matchMedia = () => ({ matches: false });
    Object.defineProperties(categoryStrip, { scrollWidth: { value: 1250 }, clientWidth: { value: 390 } });
    categoryStrip.scrollLeft = 720;
    categoryStrip.getBoundingClientRect = () => ({ left: 0, width: 390 });
    categoryStrip.scrollTo = ({ left, behavior }) => {
      scrollCalls.push({ from: categoryStrip.scrollLeft, left, behavior });
      categoryStrip.scrollLeft = left;
    };
    raceLink.getBoundingClientRect = () => ({ left: 220, width: 144 });
    await act(async () => raceLink.click());
    await render();
    await new Promise(resolve => setTimeout(resolve, 130));
    assert.deepEqual(scrollCalls, [{ from: 720, left: 817, behavior: 'smooth' }]);
    assert.equal(window.location.pathname, '/apps/category/races');
    assert.equal(featured.parentElement.className, 'hidden');
    assert.match(container.textContent, /Category result Гонки/);
    assert.equal(raceLink.getAttribute('aria-current'), 'page');
    assert.strictEqual(container.firstElementChild, templateNode);
    assert.strictEqual(q('input'), searchField);
    assert.strictEqual(q('[data-category-active]').parentElement.parentElement, categoryStrip);
    assert.strictEqual(q('[data-featured]'), featured);

    const arcadeLink = control('arcades', 'Аркады');
    await act(async () => arcadeLink.click());
    await render();
    assert.equal(window.location.pathname, '/apps/category/arcades');
    assert.equal(arcadeLink.getAttribute('aria-current'), 'page');
    assert.match(container.textContent, /Category result Аркады/);

    const backCategory = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.back();
    await backCategory;
    await render();
    assert.equal(window.location.pathname, '/apps/category/races');
    assert.equal(raceLink.getAttribute('aria-current'), 'page');
    const forwardCategory = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
    window.history.forward();
    await forwardCategory;
    await render();
    assert.equal(window.location.pathname, '/apps/category/arcades');
    assert.equal(arcadeLink.getAttribute('aria-current'), 'page');
    assert.strictEqual(container.firstElementChild, templateNode);
    assert.deepEqual(categoryReads, ['Гонки', 'Аркады', 'Гонки', 'Аркады']);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
