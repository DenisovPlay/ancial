import * as emailConfirmation from '../../app/lib/email-confirmation.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

function load(file, mocks = {}) {
  const path = new URL(`../../app/${file}`, import.meta.url);
  const requireModule = createRequire(path);
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => mocks[name] ?? requireModule(name));
  return exports;
}

const DropdownFixture = { default: ({ id, value, onChange, options, required, placeholder }) =>
  h('div', { id, 'data-value': value, 'aria-required': required || undefined, 'data-placeholder': placeholder },
    [...(required ? [] : [{ value: '', label: placeholder }]), ...options].map(option =>
      h('button', { key: option.value, type: 'button', onClick: () => onChange(option.value) }, option.label))) };
const Image = { default: ({ src, alt }) => h('img', { src, alt }) };
const common = {
  react: { ...React, default: React },
  '@/app/components/app-link': { default: props => h('a', props) },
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
  const auth = { lang: { create: 'Create', back: 'Back' }, isAuthenticated: false, isLoading: true, user: null };
  const redirects = [];
  const visits = [];
  const router = { push: href => visits.push(href), replace: href => redirects.push(href) };
  const scrolls = [];
  const mocks = {
    ...common,
    '../context/AuthContext': { useAuth: () => auth },
    'next/navigation': { usePathname: () => path, useRouter: () => router },
    '../lib/use-live-pathname': { useLivePathname: () => path },
    '../lib/not-found-state': load('lib/not-found-state.ts'),
    '../lib/pathname': load('lib/pathname.ts'),
    '../hooks/useDragScroll': load('hooks/useDragScroll.ts'),
    '../lib/use-appearance': { useAppearanceMotion: () => ({ menu: true }) },
    './creators-navigation': load('creators/creators-navigation.ts'),
  };
  const noop = () => null;
  mocks['../components/navigation'] = load('components/navigation.tsx', {
    ...mocks, './app-image': Image, './svg-icon': common['../components/svg-icon'],
    '../lib/use-live-pathname': { useLivePathname: () => path },
    '../lib/api-v2': {}, '../lib/avatar': {}, '../lib/use-appearance': { useAppearanceMotion: () => ({ menu: false }) },
    './motion-provider': {}, '../lib/nav-dock': {}, '../pulse/player/pulse-player-rail': {},
    '../pulse/player/pulse-player-visibility': load('pulse/player/pulse-player-visibility.ts'),
    'framer-motion': { m: { div: props => h('div', { ref: props.ref, 'data-dropdown-menu': props['data-dropdown-menu'] }, props.children) },
      AnimatePresence: React.Fragment, useMotionValue: noop, useSpring: noop, useMotionTemplate: noop },
  });
  mocks['./creators-shell'] = load('creators/creators-shell.tsx', mocks);
  const Workspace = load('creators/creators-workspace.tsx', mocks).default;
  const Gate = load('components/account-route-gate.tsx', { ...mocks, '../lib/login-return': load('lib/login-return.ts') });
  const layouts = { '../components/account-route-gate': Gate, './creators-workspace': { default: Workspace } };
  const Layout = load('creators/layout.tsx', layouts).default;
  const PrivateLibrary = load('apps/library/page.tsx', {
    '../../components/account-route-gate': Gate,
    '../../seo': { createPageMetadata: () => ({}) },
    './library-content': { default: () => h('p', null, 'Gaming profile') },
  }).default;
  for (const href of ['/creators', '/creators/games/new?draft=1', '/creators/oauth/edit?id=a%2Bb#form', '/creators/pulse/upload?mode=album#files', '/apps/library']) {
    const url = new URL(href, window.location.origin);
    window.history.replaceState(null, '', href);
    path = url.pathname;
    const screen = () => href === '/apps/library' ? h(PrivateLibrary) : h(Layout, null, h('p', null, 'Private form'));
    auth.isLoading = true;
    const count = redirects.length;
    await render(screen());
    assert.equal(document.querySelector('#root').textContent, '');
    assert.equal(redirects.length, count);
    auth.isLoading = false;
    await render(screen());
    assert.equal(document.querySelector('#root').textContent, '');
    assert.equal(new URL(redirects.at(-1), url.origin).searchParams.get('backurl'), href);
  }
  path = '/creators';
  window.history.replaceState(null, '', path);
  Object.assign(auth, { isAuthenticated: true, user: { id: 1 } });
  const PulseLayout = load('creators/pulse/layout.tsx', {
    '../../context/AuthContext': mocks['../context/AuthContext'],
  }).default;
  const menuLinks = () => Array.from(document.querySelectorAll('[data-dropdown-menu] a'), a => a)
    .filter(link => !link.closest('[inert]')).map(link => link.getAttribute('href'));
  const toggle = label => act(() => document.querySelector(`[aria-label="${label}"]`).click());
  const navItems = () => Array.from(document.querySelectorAll('nav a, nav button'));
  window.HTMLElement.prototype.scrollTo = function (options) { scrolls.push([this.querySelector('[data-topic-active="true"]')?.textContent, options.behavior]); };
  await render(h(Layout));
  assert.ok(document.querySelector('img[src="/img/logos/creators.svg"]'));
  assert.equal(document.querySelector('nav [aria-current="page"]').getAttribute('href'), '/creators');
  assert.ok(navItems()[0].classList.contains('bg-white!'));
  assert.deepEqual(navItems().map(tab => tab.textContent), ['Обзор', 'ZYNT', 'PULSE', 'OAuth', 'Поддержка']);
  assert.deepEqual(navItems().map(tab => tab.querySelector('use')?.getAttribute('href')), [
    '#IC-home', '#IC-app-gamepad', '#IC-music', '#IC-link', '#IC-chats',
  ]);
  document.querySelector('[aria-label="Back"]').click();
  assert.deepEqual(visits, ['/apps/library']);
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);
  await toggle('Create');
  const menuButtons = () => Array.from(document.querySelectorAll('[data-dropdown-menu] button'))
    .filter(button => !button.closest('[inert]'));
  const clickMenuButton = label => act(() => menuButtons().find(button => button.textContent === label).click());
  const escapeMenu = () => act(() => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.deepEqual(menuButtons().map(button => button.textContent), ['Музыка', 'Игры']);
  assert.deepEqual(menuLinks(), ['/creators/oauth/new']);

  const frame = document.querySelector('[data-create-view]');
  const rootPanel = frame.querySelector('[data-create-panel="root"]');
  const gamesPanel = frame.querySelector('[data-create-panel="games"]');
  assert.ok(frame.classList.contains('transition-[height]'));
  assert.ok(frame.classList.contains('duration-150'));
  assert.ok(gamesPanel.classList.contains('transition-transform'));
  assert.ok(gamesPanel.classList.contains('duration-150'));
  assert.ok(rootPanel.classList.contains('p-1'));
  assert.ok(gamesPanel.classList.contains('p-1'));
  assert.ok(frame.classList.contains('h-37'));
  await clickMenuButton('Игры');
  assert.equal(document.querySelector('[aria-label="Create"]').getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('[data-create-view]'), frame);
  assert.equal(frame.dataset.createView, 'games');
  assert.ok(rootPanel.hasAttribute('inert'));
  assert.ok(rootPanel.classList.contains('-translate-x-full'));
  assert.equal(gamesPanel.getAttribute('aria-hidden'), 'false');
  assert.deepEqual(menuLinks(), ['/creators/games/new', '/creators/games/achievements/new', '/creators/games/developer/new']);
  assert.ok(frame.classList.contains('h-49'));
  assert.ok(gamesPanel.contains(document.activeElement));
  await clickMenuButton('Back: Игры');
  assert.equal(frame.dataset.createView, 'root');
  assert.ok(gamesPanel.hasAttribute('inert'));
  assert.match(document.activeElement.textContent, /Игры/);

  await clickMenuButton('Музыка');
  assert.equal(frame.dataset.createView, 'music');
  assert.ok(frame.classList.contains('h-49'));
  assert.deepEqual(menuLinks(), ['/creators/pulse/upload?mode=single', '/creators/pulse/upload?mode=album', '/creators/pulse/edit-artist']);
  await escapeMenu();
  assert.deepEqual(menuLinks(), ['/creators/oauth/new']);
  await clickMenuButton('Игры');
  await toggle('Create');
  await toggle('Create');
  assert.deepEqual(menuLinks(), ['/creators/oauth/new']);
  await escapeMenu();
  assert.equal(document.querySelector('[aria-label="Create"]').getAttribute('aria-expanded'), 'false');
  path = '/creators/games/overview';
  await render(h(Layout));
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);
  path = '/creators/games/achievements';
  await render(h(Layout));
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);
  assert.equal(document.querySelector('nav [data-topic-active="true"]').textContent, 'ZYNT');
  assert.ok(navItems()[1].classList.contains('bg-lime-400!'));
  assert.ok(navItems()[1].classList.contains('text-zinc-800!'));
  assert.ok(!navItems()[1].querySelector('svg').classList.contains('text-lime-400'));
  await toggle('ZYNT');
  assert.deepEqual(menuLinks(), ['/creators/games/overview', '/creators/games', '/creators/games/developer', '/creators/games/achievements']);
  assert.deepEqual(Array.from(document.querySelectorAll('[data-dropdown-menu] [aria-current]'), a => a.getAttribute('href')), ['/creators/games/achievements']);
  await toggle('ZYNT');
  document.querySelector('[aria-label="Back"]').click();
  assert.equal(visits.at(-1), '/creators/games');
  path = '/creators/pulse/albums';
  await render(h(Layout, null, h(PulseLayout)));
  assert.deepEqual(navItems().map(tab => tab.textContent), ['Обзор', 'ZYNT', 'PULSE', 'OAuth', 'Поддержка']);
  assert.equal(document.querySelector('nav [data-topic-active="true"]').textContent, 'PULSE');
  assert.ok(navItems()[2].classList.contains('bg-purple-400!'));
  await toggle('PULSE');
  assert.deepEqual(menuLinks(), ['/creators/pulse', '/creators/pulse/tracks', '/creators/pulse/albums', '/creators/pulse/artists']);
  assert.deepEqual(Array.from(document.querySelectorAll('[data-dropdown-menu] [aria-current]'), a => a.getAttribute('href')), ['/creators/pulse/albums']);
  await toggle('PULSE');
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);
  await act(() => new Promise(resolve => setTimeout(resolve, 130)));
  assert.deepEqual(scrolls.at(-1), ['PULSE', 'smooth']);
  path = '/creators/oauth/edit';
  await render(h(Layout));
  assert.ok(navItems()[3].classList.contains('bg-blue-400!'));
  assert.ok(navItems()[4].classList.contains('hover:bg-sky-400!'));
  assert.equal(document.querySelectorAll('[aria-label="Create"]').length, 1);

}));

test('one project list: scoped rows, bounded reads, skeleton, partial failure, retry and genuine empty state', () => withDom(async render => {
  const auth = { user: { id: 1 }, isAuthenticated: true, isLoading: true, lang: {} };
  let fail = true;
  let empty = false;
  const limits = [];
  const projects = load('creators/creator-projects.ts', {
    './pulse/creator-track-page': { listCreatorTracks: async ({ limit }) => {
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
    '/creators/oauth#creator-client-a', '/creators/pulse/edit-track?id=1', '/creators/games#creator-game-1',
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
  assert.equal(document.querySelector('main, a'), null);
  assert.deepEqual(limits, [5, 5, 5]);
}));

test('project rows fill the list when native navigation renders buttons', () => withDom(async render => {
  const visits = [];
  const link = load('components/app-link.tsx', {
    'next/link': common['@/app/components/app-link'],
    'next/navigation': { useRouter: () => ({ push: path => visits.push(path) }) },
    '../lib/platform': { IS_NATIVE_APP: true },
    '../lib/native-route-href': load('lib/native-route-href.ts'),
  });
  const Overview = load('creators/creator-overview.tsx', {
    ...common,
    '@/app/components/app-link': link,
    '../context/AuthContext': { useAuth: () => ({ lang: {} }) },
    '../components/skeletons': { SkeletonRows: () => null },
    '../components/error-state': { default: () => null },
    './creator-projects': { listCreatorProjects: async () => ({
      items: ['Short', 'A much longer track name'].map((title, index) => ({
        type: 'track', key: title, title, status: 'public', href: `/creators/pulse/edit-track?id=${index + 1}`,
      })),
      failed: false,
    }) },
  }).default;
  await render(h(Overview));
  const buttons = [...document.querySelectorAll('li > button[data-native-route-button]')];
  assert.equal(buttons.length, 2);
  assert.ok(buttons.every(button => button.classList.contains('w-full')));
  buttons[1].click();
  assert.deepEqual(visits, ['/creators/pulse/edit-track?id=2']);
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
    '@/app/components/app-link': common['@/app/components/app-link'],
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
  assert.equal(document.querySelector('a[href="/creators/oauth/new"]'), null);
  assert.ok(document.querySelector('a[href="/creators/oauth/edit?id=client-a"]'));
  path = '/creators/oauth/new';
  await render(h(Editor));
  assert.equal(document.querySelector('form input').value, '');
  const callbacks = document.querySelector('#oauth-callbacks');
  assert.equal(callbacks.placeholder, 'До 5-ти, с новой строки');
  assert.ok(callbacks.classList.contains('-mt-3'));
  assert.ok(callbacks.parentElement.parentElement.classList.contains('gap-y-0.5'));
  assert.equal(document.querySelector('#oauth-callback-help'), null);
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
    '@/app/components/app-link': common['@/app/components/app-link'],
    '../account-form-style': formStyle,
    './game-image-picker': { publishClass: '' },
    '../../components/select-dropdown': DropdownFixture,
    '../../components/error-state': error,
    '../../components/skeletons': skeletons,
    '../../components/loading-button': { LoadingButton: ({ type, children }) => h('button', { type }, children) },
    '../../context/AuthContext': auth,
    '../../lib/api-v2': { AncialAPI: { request: async () => ({ games: [fakeGame], requests: [] }) }, AncialAPIError: Error },
  }).default;
  await render(h(Achievement));
  assert.equal(document.querySelector('form'), null);
  assert.equal(document.querySelector('a[href="/creators/games/achievements/new"]'), null);
  await render(h(Achievement, { mode: 'create' }));
  assert.equal(document.querySelector('form select'), null);
  const gameDropdown = document.querySelector('#achievement-game');
  assert.equal(gameDropdown.getAttribute('aria-required'), 'true');
  assert.equal(gameDropdown.dataset.placeholder, 'Не выбрано');
  assert.equal(gameDropdown.dataset.value, '');
  await act(() => gameDropdown.querySelector('button').click());
  assert.equal(gameDropdown.dataset.value, '7');
  assert.ok(gameDropdown.closest('fieldset').classList.contains('gap-y-0.5'));
  const Developer = load('creators/games/developer/page.tsx', {
    '@/app/components/app-link': common['@/app/components/app-link'],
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
  assert.equal(document.querySelector('a[href="/creators/games/developer/new"]'), null);
}));

test('developer creation opens the existing editor if there is already a profile', () => withDom(async render => {
  const navigations = [];
  const writes = [];
  const profile = { id: 8, name: 'Studio', community_id: 12 };

  let groupsLoaded = false;
  const router = { replace: path => navigations.push(path) };
  const blank = () => null;
  const Editor = load('creators/games/developer-editor.tsx', {
    '@/app/components/app-link': common['@/app/components/app-link'],
    'next/navigation': { useRouter: () => router },
    '../account-form-style': load('creators/account-form-style.ts'),
    '../../components/select-dropdown': DropdownFixture,
    '../../apps/developer/api': { developerApi: { mine: async () => ({ profile }), save: async input => { writes.push(input); return { ...profile, ...input }; } } },
    './game-image-picker': { default: blank },
    '../../components/loading-button': { LoadingButton: blank },
    '../../components/skeletons': { SkeletonFields: blank },
    '../../components/error-state': { default: blank },
    '../../context/AuthContext': { useAuth: () => ({ lang: {} }) },
    '../../context/NotificationContext': { useNotification: () => ({ showNote: blank }) },
    '../../lib/api-v2': { AncialAPI: { getManagedCommunities: async () => { groupsLoaded = true; return { communities: [{ id: 12, name: 'First' }, { id: 13, name: 'Second' }] }; } } },
    '../../lib/upload': {},
  }).default;
  await render(h(Editor, { mode: 'new' }));
  assert.deepEqual(navigations, ['/creators/games/developer/edit']);
  assert.equal(groupsLoaded, false);
  assert.equal(document.querySelector('form'), null);
  await render(h(Editor, { mode: 'edit' }));
  assert.equal(document.querySelector('select'), null);
  const community = document.querySelector('#developer-community');
  assert.equal(community.dataset.value, '12');
  assert.ok(community.parentElement.classList.contains('gap-y-0.5'));
  const nativeFormData = globalThis.FormData;
  globalThis.FormData = window.FormData;
  try {
    await act(() => community.querySelector('button:first-child').click());
    assert.equal(community.dataset.value, '');
    await act(() => document.querySelector('form').requestSubmit());
    assert.equal(writes.at(-1).community_id, null);
    await act(() => document.querySelector('#developer-community button:last-child').click());
    await act(() => document.querySelector('form').requestSubmit());
    assert.equal(writes.at(-1).community_id, 13);
  } finally {
    globalThis.FormData = nativeFormData;
  }
}));

test('Pulse creator pages keep creation centralized without removing existing item actions', () => {
  const page = path => readFileSync(new URL(`../../app/creators/pulse/${path}`, import.meta.url), 'utf8');
  for (const path of ['page.tsx', 'tracks/page.tsx', 'albums/page.tsx', 'artists/page.tsx']) {
    assert.doesNotMatch(page(path), /href="\/creators\/pulse\/(upload\?|edit-artist")/, path);
  }
  for (const [path, route] of [['tracks', 'edit-track'], ['albums', 'edit-album'], ['artists', 'edit-artist']]) {
    assert.ok(page(`${path}/page.tsx`).includes(`/creators/pulse/${route}?id=`), path);
  }
});

test('Pulse release editor wires both original modes to the shared Liquid selector', () => withDom(async render => {
  window.history.replaceState(null, '', '/creators/pulse/upload?mode=album&source=creators#release');
  const replace = window.history.replaceState.bind(window.history);
  const subscribe = (change) => {
    window.addEventListener('historychange', change);
    return () => window.removeEventListener('historychange', change);
  };
  window.history.replaceState = (...args) => {
    replace(...args);
    window.dispatchEvent(new window.Event('historychange'));
  };

  const toButton = (option, value, onChange) => h('button', {
    key: option.value, type: 'button', className: option.className, 'aria-pressed': option.value === value,
    onClick: () => onChange(option.value),
  }, option.label);
  const renderNothing = () => null;
  const notes = [];
  const publish = () => [...document.querySelectorAll('button')].find(button => button.textContent.startsWith('Опубликовать'));
  const Upload = load('creators/pulse/upload/upload-content.tsx', {
    '../../../lib/use-preview-url': await import('../../app/lib/use-preview-url.ts'),
    '../use-cover-upload': { useCoverUpload: () => ({ url: '', uploading: false, forSubmit: () => '' }) },
    react: common.react,
    'next/navigation': { useSearchParams: () => new URLSearchParams(React.useSyncExternalStore(subscribe, () => window.location.search)), useRouter: () => ({}) },
    '../../../context/AuthContext': { useAuth: () => ({ lang: {}, isAuthenticated: true }) },
    '../../../context/NotificationContext': { useNotification: () => ({ showNote: note => notes.push(note.content) }) },
    '../../../lib/email-confirmation': emailConfirmation,
    '../../../lib/api-v2': { AncialAPI: { pulseManagement: async () => [] } },
    '../../../lib/upload': {},
    '../../../pulse/pulse-constants': { PULSE_GENRES: ['Rock'], PULSE_MOODS: [{ id: 'happy', labelKey: 'happy' }], PULSE_TRACK_LANGUAGES: [{ code: '', label: '—' }, { code: 'en', label: 'English' }] },
    '../pulse-artist-link-picker': { PulseArtistLinkPicker: renderNothing },
    '../../../components/app-image': Image,
    '../../../components/svg-icon': { default: renderNothing },
    '../../../components/loading-button': { LoadingButton: ({ children, onClick }) => h('button', { onClick }, children) },
    '../../../components/select-dropdown': { default: props => h('div', { 'data-select': props.id || 'compact', 'data-value': props.value, 'data-placeholder': props.placeholder, 'data-empty-label': props.emptyLabel, 'data-required': props.required ? 'true' : undefined, 'data-tiny': props.tiny ? 'true' : undefined, 'data-trigger-class': props.triggerClassName },
      props.options.map(option => h('button', { key: option.value, type: 'button', onClick: () => props.onChange(option.value) }, option.label))) },
    '../../../components/liquid-segmented': { LiquidSegmented: ({ options, value, onChange }) =>
      h('div', { 'data-shared-liquid': true }, options.map(option => toButton(option, value, onChange))) },
  }).default;
  await render(h(Upload));
  assert.ok(document.querySelector('#album-cover-file'));
  assert.equal(document.querySelectorAll('[data-select]').length, 5);
  assert.equal(document.querySelectorAll('[data-select="compact"][data-tiny="true"][data-trigger-class="h-10!"]').length, 3);
  assert.equal(document.querySelectorAll('select').length, 0);
  const language = document.querySelector('[data-select="compact"][data-placeholder="Язык трека"]');
  assert.equal(document.querySelectorAll('[data-select="compact"][data-empty-label="Не выбрано"]').length, 3);
  assert.deepEqual([...language.querySelectorAll('button')].map(button => button.textContent), ['English']);

  const explicit = document.querySelector('[data-select="compact"][data-required="true"]');
  assert.equal(explicit.dataset.value, '');
  await act(() => publish().click());
  assert.match(notes.at(-1), /плохие слова в треке №1/);
  await act(() => explicit.querySelector('button').click());
  assert.equal(explicit.dataset.value, '0');
  await act(() => publish().click());
  assert.match(notes.at(-1), /обложку альбома/);

  const buttons = [...document.querySelectorAll('[data-shared-liquid] button')];
  assert.deepEqual(buttons.map(button => button.textContent), ['Сингл (1 трек)', 'Альбом / EP']);
  assert.ok(buttons.every(button => button.classList.contains('px-3') && button.classList.contains('whitespace-nowrap')));
  assert.equal(buttons[1].getAttribute('aria-pressed'), 'true');
  await act(() => buttons[0].click());
  assert.ok(document.querySelector('#single-cover-file'));
  assert.equal(window.location.search, '?mode=single&source=creators');
  assert.equal(window.location.hash, '#release');
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
  const singleExplicit = document.querySelector('[data-select="single-explicit"][data-required="true"]');
  await act(() => publish().click());
  assert.match(notes.at(-1), /в треке плохие слова/);
  await act(() => singleExplicit.querySelectorAll('button')[1].click());
  assert.equal(singleExplicit.dataset.value, '1');
  await act(() => publish().click());
  assert.match(notes.at(-1), /аудиофайл/);
  const genre = document.querySelector('[data-select="single-genre"]');
  const mood = document.querySelector('[data-select="single-mood"]');
  await act(() => { genre.querySelector('button').click(); mood.querySelector('button').click(); });
  assert.equal(genre.getAttribute('data-value'), 'Rock');
  assert.equal(mood.getAttribute('data-value'), 'happy');
  await act(() => buttons[1].click());
  assert.ok(document.querySelector('#album-cover-file'));
  assert.equal(window.location.search, '?mode=album&source=creators');
  await act(() => buttons[0].click());
  assert.equal(document.querySelector('[data-select="single-genre"]').getAttribute('data-value'), 'Rock');
  assert.equal(document.querySelector('[data-select="single-mood"]').getAttribute('data-value'), 'happy');
}));

test('shared SelectDropdown keeps an explicit empty language choice unique', () => withDom(async render => {
  const changes = [];
  const Select = load('components/select-dropdown.tsx', {
    'framer-motion': { AnimatePresence: React.Fragment },
    '../hooks/use-floating-place': { useFloatingPlace: () => ({ top: 12, left: 8, width: 200, maxHeight: 320 }) },
    '../hooks/use-needs-scroll': { useNeedsScroll: () => false },
    '../lib/cn': common['../lib/cn'],
    '../lib/use-appearance': { useAppearanceMotion: () => ({ menu: false }) },
    './menu-button': { default: ({ children, className, 'aria-disabled': disabled, tabIndex, onClick }) => h('button', { 'data-option': true, className, 'aria-disabled': disabled, tabIndex, onClick }, children) },
    './navigation': { DropdownMenuPanel: ({ children }) => h('div', null, children) },
    './svg-icon': { default: () => null },
  }).default;
  const opts = [{ value: '', label: '—' }, { value: 'en', label: 'English' }];
  await render(h(Select, { value: '', options: opts, placeholder: 'Язык трека', onChange: value => changes.push(value) }));
  await act(() => document.querySelector('[role="combobox"]').click());
  const buttons = [...document.querySelectorAll('[data-option]')];
  assert.deepEqual(buttons.map(button => button.textContent), ['—', 'English']);
  await act(() => buttons[0].click());
  assert.deepEqual(changes, ['']);
  const props = { options: opts.slice(1), placeholder: 'Язык трека', emptyLabel: 'Не выбрано' };
  const Harness = () => {
    const [value, setValue] = React.useState('');
    return h(Select, { ...props, value, onChange: setValue });
  };
  await render(h(Harness));
  const trigger = document.querySelector('[role="combobox"]');
  assert.equal(trigger.textContent, 'Язык трека');
  await act(() => trigger.click());
  const choices = [...document.querySelectorAll('[data-option]')];
  assert.deepEqual(choices.map(button => button.textContent), ['Не выбрано', 'English']);
  assert.equal(choices[0].getAttribute('aria-disabled'), 'true');
  assert.equal(choices[0].tabIndex, -1);
  assert.ok(!choices[0].classList.contains('active:scale-95'));
  assert.ok(choices[1].classList.contains('active:scale-95'));
  await act(() => choices[0].click());
  assert.ok(document.body.contains(choices[0]));
  await act(() => choices[1].click());
  assert.equal(trigger.textContent, 'English');
  await act(() => trigger.click());
  const reset = document.querySelector('[data-option]');
  assert.equal(reset.getAttribute('aria-disabled'), null);
  await act(() => reset.click());
  assert.equal(trigger.textContent, 'Язык трека');

  const requiredChanges = [];
  await render(h(Select, { ...props, required: true, value: 'en', onChange: value => requiredChanges.push(value) }));
  const requiredTrigger = document.querySelector('[role="combobox"]');
  assert.equal(requiredTrigger.getAttribute('aria-required'), 'true');
  await act(() => requiredTrigger.click());
  const unavailable = document.querySelector('[data-option]');
  assert.equal(unavailable.getAttribute('aria-disabled'), 'true');
  await act(() => unavailable.click());
  assert.deepEqual(requiredChanges, []);
  assert.ok(document.body.contains(unavailable));
}));
