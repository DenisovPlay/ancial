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

test('both Creators layouts share the same navigation, dropdowns, action and active scroll', () => withDom(async render => {
  let path = '/creators';
  const visits = [];
  const scrolls = [];
  const mocks = {
    ...common,
    '../context/AuthContext': { useAuth: () => ({ lang: { create: 'Create', back: 'Back' }, isAuthenticated: true }) },
    'next/navigation': { usePathname: () => path, useRouter: () => ({ push: href => visits.push(href) }) },
    '../hooks/useDragScroll': load('hooks/useDragScroll.ts'),
    './creators-navigation': load('creators/creators-navigation.ts'),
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
  const Workspace = load('creators/creators-workspace.tsx', mocks).default;
  const Layout = load('creators/layout.tsx', { './creators-workspace': { default: Workspace } }).default;
  const PulseLayout = load('pulse/create/layout.tsx', {
    '../../context/AuthContext': mocks['../context/AuthContext'],
    '../../creators/creators-workspace': { default: Workspace },
  }).default;
  const menuLinks = () => Array.from(document.querySelectorAll('[data-dropdown-menu] a'), a => a.getAttribute('href'));
  const toggle = label => act(() => document.querySelector(`[aria-label="${label}"]`).click());
  const navItems = () => Array.from(document.querySelectorAll('nav a, nav button'));
  window.HTMLElement.prototype.scrollTo = function (options) { scrolls.push([this.querySelector('[data-topic-active="true"]')?.textContent, options.behavior]); };
  await render(h(Layout));
  assert.ok(document.querySelector('img[src="/img/logos/creators.svg"]'));
  assert.equal(document.querySelector('nav [aria-current="page"]').getAttribute('href'), '/creators');
  assert.deepEqual(navItems().map(tab => tab.textContent), ['Обзор', 'ZYNT', 'PULSE', 'OAuth', 'Поддержка']);
  assert.deepEqual(navItems().map(tab => tab.querySelector('use')?.getAttribute('href')), [
    '#IC-home', '#IC-app-gamepad', '#IC-music', '#IC-link', '#IC-chats',
  ]);
  document.querySelector('[aria-label="Back"]').click();
  assert.deepEqual(visits, ['/apps/library']);
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);
  await toggle('Create');
  const actions = menuLinks();
  for (const href of ['/pulse/create/upload?mode=single', '/pulse/create/upload?mode=album', '/creators/games/new', '/creators/games/achievements/new', '/creators/oauth/new']) {
    assert.ok(actions.includes(href), href);
  }
  await toggle('Create');
  path = '/creators/games/achievements';
  await render(h(Layout));
  assert.equal(document.querySelector('nav [data-topic-active="true"]').textContent, 'ZYNT');
  assert.ok(navItems()[1].classList.contains('bg-lime-400/15'));
  await toggle('ZYNT');
  assert.deepEqual(menuLinks(), ['/creators/games/overview', '/creators/games', '/creators/games/developer', '/creators/games/achievements']);
  assert.deepEqual(Array.from(document.querySelectorAll('[data-dropdown-menu] [aria-current]'), a => a.getAttribute('href')), ['/creators/games/achievements']);
  await toggle('ZYNT');
  document.querySelector('[aria-label="Back"]').click();
  assert.equal(visits.at(-1), '/creators/games');
  path = '/pulse/create/albums';
  await render(h(PulseLayout));
  assert.deepEqual(navItems().map(tab => tab.textContent), ['Обзор', 'ZYNT', 'PULSE', 'OAuth', 'Поддержка']);
  assert.equal(document.querySelector('nav [data-topic-active="true"]').textContent, 'PULSE');
  assert.ok(navItems()[2].classList.contains('bg-purple-400/15'));
  await toggle('PULSE');
  assert.deepEqual(menuLinks(), ['/pulse/create', '/pulse/create/tracks', '/pulse/create/albums', '/pulse/create/artists']);
  assert.deepEqual(Array.from(document.querySelectorAll('[data-dropdown-menu] [aria-current]'), a => a.getAttribute('href')), ['/pulse/create/albums']);
  await toggle('PULSE');
  await toggle('Create');
  assert.deepEqual(menuLinks(), actions);
  await act(() => new Promise(resolve => setTimeout(resolve, 130)));
  assert.deepEqual(scrolls.at(-1), ['PULSE', 'smooth']);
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
  const ZyntOverview = load('creators/games/overview/page.tsx', {
    '../../../context/AuthContext': mocks['../context/AuthContext'],
    '../../creator-overview': mocks['./creator-overview'],
  }).default;
  await render(h(ZyntOverview));
  assert.deepEqual(Array.from(document.querySelectorAll('li a'), a => a.getAttribute('href')), ['/creators/games#creator-game-1']);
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

test('OAuth keeps list, creation and editing separate and preserves the authorized form submission', () => withDom(async render => {
  let path = '/creators/oauth';
  let id = 'client-a';
  const auth = { user: { id: 10 }, isAuthenticated: true, isLoading: false, lang: {} };
  const changes = [];
  const visits = [];
  const client = { client_id: id, name: 'Example app', site_url: 'https://example.com',
    redirect_uris: ['https://example.com/oauth'], created_at: '2026-01-02' };
  let response;
  const mocks = {
    '../account-form-style': load('creators/account-form-style.ts'),
    '../../components/loading-button': { LoadingButton: ({ type, onClick, children, disabled }) => h('button', { type, onClick, disabled }, children) },
    '../../components/brand-loader': { default: () => h('div', 'Loading') },
    '../../components/error-state': { default: ({ title }) => h('p', null, title) },
    '../../components/skeletons': { SkeletonRows: () => h('div'), SkeletonFields: () => h('div') },
    '../../components/modal': { default: ({ isOpen, children }) => isOpen ? h('div', null, children) : null },
    '../../components/navigation': {
      Dropdown: ({ children }) => h('div', null, children),
      DropdownItem: ({ children, href }) => href ? h('a', { href }, children) : h('button', null, children),
    },
    '../../components/svg-icon': common['../components/svg-icon'],
    '../../config': { API_BASE: 'https://test.invalid/', SITE_URL: 'https://test.invalid' },
    '../../context/AuthContext': { useAuth: () => auth },
    '../../context/NotificationContext': { useNotification: () => ({ showNote: () => {} }) },
    '../../lib/api-v2': { getApiMessage: value => value },
    './oauth-api': { developerOAuthApi: {
      list: async () => ({ clients: [client], csrf: 'test-csrf' }),
      change: (csrf, action) => {
        changes.push({ csrf, action });
        return new Promise(resolve => { response = resolve; });
      },
    } },
    'next/link': common['next/link'],
    'next/navigation': {
      usePathname: () => path,
      useSearchParams: () => new URLSearchParams({ id }),
      useRouter: () => ({ push: url => visits.push(url) }),
    },
  };
  const List = load('creators/oauth/oauth-content.tsx', mocks).default;
  const { default: Editor, EditOAuthEditor } = load('creators/oauth/oauth-editor.tsx', mocks);
  await render(h(List));
  assert.equal(document.querySelector('form, input, textarea'), null);
  assert.ok(document.querySelector('a[href="/creators/oauth/new"]'));
  assert.ok(document.querySelector('a[href="/creators/oauth/edit?id=client-a"]'));
  path = '/creators/oauth/new';
  await render(h(Editor));
  assert.equal(document.querySelector('form input').value, '');
  assert.ok(document.querySelector('main').classList.contains('w-full'));
  assert.ok(!document.querySelector('main').classList.contains('max-w-3xl'));
  path = '/creators/oauth/edit';
  await render(h(EditOAuthEditor));
  assert.equal(document.querySelector('form input').value, client.name);
  assert.equal(document.querySelector('form textarea').value, client.redirect_uris[0]);
  await act(() => document.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
  assert.deepEqual(changes, [{ csrf: 'test-csrf', action: { action: 'update', client_id: client.client_id,
    name: client.name, site_url: client.site_url, redirect_uris: client.redirect_uris } }]);
  assert.deepEqual(visits, []);
  await act(() => response({ clients: [client] }));
  assert.deepEqual(visits, ['/creators/oauth#creator-client-client-a']);
  id = 'missing';
  await render(h(EditOAuthEditor));
  assert.equal(document.querySelector('form'), null);
  assert.match(document.body.textContent, /Приложение не найдено/);
}));

test('ZYNT management views defer developer and achievement forms to separate destinations', () => withDom(async render => {
  const fakeGame = { app_id: 7, title: 'Example game' };
  const auth = { useAuth: () => ({ lang: {}, isAuthenticated: true }) };
  const skeletons = { SkeletonFields: () => h('div'), SkeletonRows: () => h('div') };
  const error = { default: ({ title }) => h('p', null, title) };
  const formStyle = load('creators/account-form-style.ts');
  const Achievement = load('creators/games/achievement-editor.tsx', {
    'next/link': common['next/link'],
    '../account-form-style': formStyle,
    './game-image-picker': { publishClass: '' },
    '../../components/error-state': error,
    '../../components/skeletons': skeletons,
    '../../components/loading-button': { LoadingButton: ({ type, children }) => h('button', { type }, children) },
    '../../context/AuthContext': auth,
    '../../lib/api-v2': { AncialAPI: { request: async () => ({ games: [fakeGame], requests: [] }) }, AncialAPIError: Error },
  }).default;
  await render(h(Achievement));
  assert.equal(document.querySelector('form'), null);
  assert.ok(document.querySelector('a[href="/creators/games/achievements/new"]'));
  await render(h(Achievement, { mode: 'create' }));
  assert.ok(document.querySelector('form select option[value="7"]'));
  const Developer = load('creators/games/developer/page.tsx', {
    'next/link': common['next/link'],
    '../../../apps/developer/api': { developerApi: { mine: async () => ({
      profile: { id: 8, name: 'Example developer', description: 'Makes games', live: true },
    }) } },
    '../../../components/app-image': Image,
    '../../../components/error-state': error,
    '../../../components/skeletons': skeletons,
    '../../../components/svg-icon': common['../components/svg-icon'],
    '../../../context/AuthContext': auth,
    '../../account-form-style': formStyle,
  }).default;
  await render(h(Developer));
  assert.equal(document.querySelector('form, input, textarea'), null);
  assert.ok(document.querySelector('a[href="/creators/games/developer/edit"]'));
  assert.ok(document.querySelector('a[href="/apps/developer/8"]'));
}));
