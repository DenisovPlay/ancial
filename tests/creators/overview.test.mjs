import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../../app/${file}`, import.meta.url), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => mocks[name] ?? requireModule(name));
  return exports;
}

const Image = { default: ({ src, alt }) => h('img', { src, alt }) };
const common = {
  react: { ...React, default: React },
  'next/link': { default: props => h('a', props) },
  '../components/app-image': Image,
  '../components/svg-icon': load('components/svg-icon.tsx'),
  '../lib/cn': load('lib/cn.ts'),
  '../lib/go-back': load('lib/go-back.ts'),
};

async function withDom(check) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/creators', pretendToBeVisual: true });
  const { window } = dom;
  const overrides = { window, document: window.document, Node: window.Node, HTMLElement: window.HTMLElement,
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window), IS_REACT_ACT_ENVIRONMENT: true };
  const old = Object.fromEntries(Object.keys(overrides).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, overrides);
  window.HTMLElement.prototype.scrollTo = () => {};
  const root = createRoot(document.querySelector('#root'));
  try {
    await check(node => act(async () => root.render(node)));
  } finally {
    await act(() => root.unmount());
    window.close();
    Object.assign(globalThis, old);
  }
}

test('Creators uses the Pulse header, one Create menu, and a working fallback from nested game routes', () => withDom(async render => {
  let path = '/creators';
  const visits = [];
  const mocks = {
    ...common,
    '../context/AuthContext': { useAuth: () => ({ lang: { create: 'Create', back: 'Back' } }) },
    'next/navigation': { usePathname: () => path, useRouter: () => ({ push: href => visits.push(href) }) },
    '../hooks/useDragScroll': load('hooks/useDragScroll.ts'),
  };
  const noop = () => null;
  mocks['../components/navigation'] = load('components/navigation.tsx', {
    ...mocks, './app-image': Image, './svg-icon': common['../components/svg-icon'],
    '../lib/use-live-pathname': { useLivePathname: () => path },
    '../lib/api-v2': {}, '../lib/avatar': {}, '../lib/use-appearance': { useAppearanceMotion: () => ({ menu: false }) },
    './motion-provider': {}, '../lib/nav-dock': {}, '../pulse/player/pulse-player-rail': {},
    'framer-motion': { m: { div: props => h('div', { ref: props.ref, 'data-dropdown-menu': props['data-dropdown-menu'] }, props.children) },
      AnimatePresence: React.Fragment, useMotionValue: noop, useSpring: noop, useMotionTemplate: noop },
  });
  mocks['./creators-shell'] = load('creators/creators-shell.tsx', mocks);
  const Layout = load('creators/layout.tsx', mocks).default;
  await render(h(Layout));
  assert.ok(document.querySelector('img[src="/img/logos/creators.svg"]'));
  assert.equal(document.querySelector('nav [aria-current="page"]').getAttribute('href'), '/creators');
  const tabs = Array.from(document.querySelectorAll('nav a'));
  assert.deepEqual(tabs.map(tab => tab.querySelector('use')?.getAttribute('href')), [
    '#IC-home', '#IC-app-gamepad', '#IC-music', '#IC-album', '#IC-user', '#IC-link', '#IC-chats',
  ]);
  assert.deepEqual(tabs.map(tab => tab.querySelector('svg').className.baseVal.split(' ').at(-1)), [
    'fill-current', 'text-lime-400', 'text-purple-400', 'text-purple-400', 'text-purple-400', 'text-blue-400', 'text-sky-400',
  ]);
  assert.equal(tabs[5].textContent, 'OAuth');
  document.querySelector('[aria-label="Back"]').click();
  assert.deepEqual(visits, ['/apps/library']);
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);
  assert.equal(document.querySelector('[data-dropdown-menu]'), null);
  await act(() => document.querySelector('[aria-label="Create"]').click());
  const links = Array.from(document.querySelectorAll('[data-dropdown-menu] a'), a => a.getAttribute('href'));
  for (const href of ['/pulse/create/upload?mode=single', '/pulse/create/upload?mode=album', '/creators/games/new', '/creators/games/achievements', '/creators/oauth#oauth-client-form']) {
    assert.ok(links.includes(href), href);
  }
  path = '/creators/games/achievements';
  await render(h(Layout));
  assert.equal(document.querySelector('nav [aria-current="page"]').getAttribute('href'), '/creators/games');
  assert.ok(tabs[1].classList.contains('bg-lime-400/15'));
  document.querySelector('[aria-label="Back"]').click();
  assert.equal(visits.at(-1), '/creators/games');
}));

test('one project list: scoped rows, bounded reads, skeleton, partial failure, retry and genuine empty state', () => withDom(async render => {
  const auth = { user: { id: 1 }, isAuthenticated: true, isLoading: true, lang: {} };
  let fail = true;
  let empty = false;
  const limits = [];
  const projects = load('creators/creator-projects.ts', {
    '../pulse/create/creator-track-page': { listCreatorTracks: async ({ limit }) => {
      limits.push(limit);
      return { tracks: empty ? [] : [{ id: 1, name: 'Track', artist: 'Artist', status: '1' }] };
    } },
    './creator-games-api': { creatorGamesApi: { list: async () => ({ submissions: empty ? [] : [
      { id: 1, title: 'Game', status: 'pending', created_at: '2026-01-01 11:10:00' },
    ] }) } },
    './oauth/oauth-api': { developerOAuthApi: { list: async () => {
      if (fail) throw new Error('test');
      return { clients: empty ? [] : [{ client_id: 'a', name: 'Integration', created_at: '2026-01-02 11:10:00' }], csrf: 'not-for-ui' };
    } } },
  });
  const mocks = {
    ...common, '../context/AuthContext': { useAuth: () => auth }, './creator-projects': projects,
    '../components/skeletons': load('components/skeletons.tsx', common),
    '../components/error-state': { default: ({ onRetry }) => h('button', { onClick: onRetry }, 'Retry') },
  };
  mocks['./creator-overview'] = load('creators/creator-overview.tsx', mocks);
  mocks['./creators-home'] = load('creators/creators-home.tsx', mocks);
  const Page = load('creators/page.tsx', { ...mocks, '../seo': { createPageMetadata: () => ({}) } }).default;
  await render(h(Page));
  assert.ok(document.querySelector('main [aria-busy="true"]'));
  assert.deepEqual(limits, []);
  auth.isLoading = false;
  await render(h(Page));
  assert.equal(document.querySelectorAll('ul').length, 1);
  assert.equal(document.querySelectorAll('li').length, 2);
  assert.match(document.body.textContent, /На проверке/);
  fail = false;
  await act(() => document.querySelector('button').click());
  assert.deepEqual(Array.from(document.querySelectorAll('li a'), a => a.getAttribute('href')), [
    '/creators/oauth#creator-client-a', '/pulse/create/edit-track?id=1', '/creators/games#creator-game-1',
  ]);
  assert.doesNotMatch(document.body.textContent, /not-for-ui/);
  empty = true;
  auth.user = { id: 2 };
  await render(h(Page));
  assert.match(document.body.textContent, /Здесь появятся ваши проекты/);
  assert.equal(document.querySelector('li'), null);
  auth.isAuthenticated = false;
  await render(h(Page));
  assert.ok(document.querySelector('a[href="/login?backurl=%2Fcreators"]'));
  assert.deepEqual(limits, [5, 5, 5]);
}));
