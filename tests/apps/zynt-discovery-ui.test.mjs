import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import * as appHomeModel from '../../app/apps/app-home-model.ts';
import * as gameDetailsRoute from '../../app/apps/game-details-route.ts';
import { cache } from '../../app/lib/cache.ts';
import * as gameViewCache from '../../app/apps/game-view-cache.ts';

const requireModule = createRequire(import.meta.url);
const source = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const load = (path, mocks) => {
  const { outputText } = ts.transpileModule(source(path), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => mocks[name] ?? requireModule(name));
  return exports;
};

async function withUi(verify) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps/library' });
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.getElementById('root');
  const root = createRoot(container);
  try {
    await verify({ dom, container, render: component => act(async () => { root.render(component); }) });
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
}

const Image = ({ src, alt, sizes, className }) => React.createElement('img', { src, alt, sizes, className });
const Link = ({ children, ...props }) => React.createElement('a', Object.fromEntries(Object.entries(props).filter(([key]) => key !== 'prefetch')), children);
const Noop = () => null;
const Icon = ({ name, className }) => React.createElement('span', { className, 'data-icon': name });
const lang = {
  apps_home_slider: 'What to play?',
  apps_featured_previous: 'Previous game',
  apps_featured_next: 'Next game',
  apps_game_details: 'Game details',
  apps_library: 'Gaming profile',
  back: 'Back',
};
const catalog = [
  { id: 1, name: 'HexGL', desk: 'Race a spacecraft.', cover: '/hexgl.webp' },
  { id: 2, name: 'Snake', desk: 'Classic arcade.', cover: '/snake.webp' },
  { id: 3, name: 'Minecraft', desk: 'Build a world.', cover: '/minecraft.webp' },
];

const catalogGrid = load('app/apps/app-catalog-grid.tsx', {
  '@/app/components/app-link': { default: Link },
  './game-details-route': gameDetailsRoute,
  '../components/app-image': { default: Image },
  '../components/svg-icon': { default: Icon },
  './apps-model': { toBooleanFlag: Boolean },
});

test('ZYNT loading uses the same responsive grid, cover ratio and slider layout as loaded games', () => withUi(async ({ container, render }) => {
  const { AppsHomeFeatured, AppsHomeFeaturedSkeleton } = load('app/apps/apps-home-discovery.tsx', {
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../components/app-image': { default: Image },
    '../components/personal-collection-layout': { personalCollectionSectionTitleClass: 'profile-heading' },
    '../components/svg-icon': { default: Icon },
    './app-catalog-grid': catalogGrid,
    './app-home-model': appHomeModel,
    './apps-home-discovery.module.css': { default: {} },
  });
  const h = React.createElement;
  await render(h(React.Fragment, null, h(AppsHomeFeaturedSkeleton), h(catalogGrid.AppCatalogGridSkeleton)));
  const [sliderPending, gridPending] = container.children;
  assert.equal(sliderPending.querySelectorAll('button').length, 0);
  assert.equal(gridPending.children.length, 10);
  const columns = str => str.split(' ').filter(token => token.includes('grid-cols-'));
  const ratio = str => str.split(' ').find(token => token.startsWith('aspect-'));
  const pendingPoster = sliderPending.querySelector('[class*="aspect-"]');
  const gridClass = gridPending.className;
  const gridRatio = ratio(gridPending.firstElementChild.className);
  const sliderColumns = columns(sliderPending.firstElementChild.className);
  const sliderRatio = ratio(pendingPoster.className);
  await render(h(React.Fragment, null, h(AppsHomeFeatured, { apps: catalog, onOpen: Noop }), h(catalogGrid.AppCatalogGrid, { apps: catalog, onOpen: Noop })));
  const [slider, grid] = container.children;
  assert.equal(grid.className, gridClass);
  assert.equal(ratio(grid.querySelector('img').className), gridRatio);
  assert.deepEqual(columns(slider.firstElementChild.className), sliderColumns);
  assert.equal(ratio(slider.querySelector('[class*="aspect-"]').className), sliderRatio);
}));

test('featured carousel keeps one visible title, description and working game action across slide changes', () => withUi(async ({ dom, container, render }) => {
  const { AppsHomeFeatured } = load('app/apps/apps-home-discovery.tsx', {
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../components/app-image': { default: Image },
    '../components/personal-collection-layout': { personalCollectionSectionTitleClass: 'profile-heading' },
    '../components/svg-icon': { default: Noop },
    './app-home-model': { ...appHomeModel, sampleHomeApps: apps => appHomeModel.sampleHomeApps(apps, () => 0) },
    './app-catalog-grid': catalogGrid,
    './apps-home-discovery.module.css': { default: { fadeSlide: 'fadeSlide' } },
  });
  const opened = [];
  const view = apps => React.createElement(AppsHomeFeatured, { apps, onOpen: id => opened.push(id) });
  const label = value => container.querySelector(`button[aria-label="${value}"]`);
  const verifySlide = game => {
    const heading = container.querySelector('h2');
    assert.equal(heading.textContent, game.name);
    assert.equal(heading.parentElement.querySelector('p').textContent, game.desk);
    const images = Array.from(container.querySelectorAll('img'));
    assert.deepEqual(images.map(img => img.getAttribute('src')), [game.cover, game.cover], 'poster and background use the same artwork');
    assert.equal(images[0].sizes, images[1].sizes);
    assert.equal(container.querySelectorAll('button').length, 3, 'only the details and side arrows are controls');
    assert.doesNotMatch(container.textContent, /What to play\?|1\s*\/\s*3/, 'the section label is not rendered as copy and there is no counter');
  };
  await render(view(catalog));
  verifySlide(catalog[0]);
  const previous = label('Previous game');
  const next = label('Next game');
  assert.match(previous.className, /col-start-1/);
  assert.match(next.className, /sm:col-start-4/);
  await act(() => next.click());
  verifySlide(catalog[1]);
  assert.equal(container.querySelector('h2').parentElement.classList.contains('fadeSlide'), true);
  const details = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Game details');
  await act(() => details.click());
  assert.deepEqual(opened, [2]);
  await act(() => details.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })));
  verifySlide(catalog[0]);
  await act(() => previous.click());
  verifySlide(catalog[2]);
  assert.match(source('app/apps/apps-home-discovery.module.css'), /prefers-reduced-motion: reduce[^}]*animation: none/s);
  await render(view(catalog.slice(0, 1)));
  assert.equal(label('Previous game'), null);
  assert.equal(label('Next game'), null);
}));

test('featured poster preserves AppImage loading, failure, and reveal independently of the slide fade', () => withUi(async ({ dom, container, render }) => {
  const { default: AppImage } = load('app/components/app-image.tsx', {
    'next/image': { default: props => React.createElement('img', Object.fromEntries(Object.entries(props).filter(([key]) => !['fill', 'unoptimized'].includes(key)))) },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    '../lib/image-hosts': { canOptimizeImage: () => false },
    '../lib/image-loading': {
      abortImageLoadIfDetached: () => {},
      isSvgSrc: () => false,
      TRANSPARENT_PIXEL: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      unwatchImageSkeleton: () => {},
      wasSlowNetworkLoad: () => true,
      watchImageSkeleton: () => {},
    },
    '../lib/use-native-image-src': { useNativeImageSrc: src => src },
  });
  const { AppsHomeFeatured } = load('app/apps/apps-home-discovery.tsx', {
    '../context/AuthContext': { useAuth: () => ({ lang }) },
    '../components/app-image': { default: AppImage },
    '../components/personal-collection-layout': { personalCollectionSectionTitleClass: 'profile-heading' },
    '../components/svg-icon': { default: Noop },
    './app-home-model': { ...appHomeModel, sampleHomeApps: apps => appHomeModel.sampleHomeApps(apps, () => 0) },
    './app-catalog-grid': catalogGrid,
    './apps-home-discovery.module.css': { default: { fadeSlide: 'fadeSlide' } },
  });
  await render(React.createElement(AppsHomeFeatured, { apps: catalog, onOpen: Noop }));
  const backdrop = () => container.querySelectorAll('img')[0];
  const poster = () => container.querySelectorAll('img')[1];
  assert.equal(backdrop().classList.contains('img-skeleton'), false);
  assert.equal(poster().classList.contains('img-skeleton'), true);
  const frame = poster().parentElement.parentElement;
  assert.match(frame.className, /aspect-\[611\/785\]/);
  await act(() => poster().dispatchEvent(new dom.window.Event('load')));
  assert.equal(poster().classList.contains('img-skeleton'), false);
  assert.equal(poster().classList.contains('img-reveal'), true);
  await act(() => container.querySelector('button[aria-label="Next game"]').click());
  assert.equal(poster().parentElement.parentElement, frame, 'fixed frame is retained on slide change');
  assert.equal(poster().parentElement.classList.contains('fadeSlide'), true);
  assert.equal(poster().classList.contains('fadeSlide'), false, 'do not override the loading animation on the image');
  assert.equal(poster().classList.contains('img-skeleton'), true);
  await act(() => poster().dispatchEvent(new dom.window.Event('error')));
  assert.equal(poster().classList.contains('img-skeleton'), false);
  assert.equal(poster().classList.contains('img-error'), true);

  await render(React.createElement(AppImage, { src: '/img/zippy/zippy-nogames.webp', width: 224, height: 224 }));
  const sticker = () => container.querySelector('img');
  assert.equal(sticker().classList.contains('img-skeleton'), false);
  assert.equal(sticker().classList.contains('img-loading'), false);
  await act(() => sticker().dispatchEvent(new dom.window.Event('error')));
  assert.equal(sticker().classList.contains('img-error'), false, 'sticker stays transparent if the image cannot load');
}));

test('home recently played reuses catalog cards in the compact grid, in launch order', () => withUi(async ({ dom, container, render }) => {
  const { AppsHomeRecent } = load('app/apps/apps-home-discovery.tsx', {
    '../context/AuthContext': { useAuth: () => ({ user: { id: 20 } }) },
    '../components/app-image': { default: Image },
    '../components/personal-collection-layout': { personalCollectionSectionTitleClass: 'profile-heading' },
    '../components/svg-icon': { default: Icon },
    './app-catalog-grid': catalogGrid,
    './app-home-model': appHomeModel,
    './apps-home-discovery.module.css': { default: {} },
  });
  const opened = [];
  const onOpen = id => opened.push(id);
  const recent = React.createElement(AppsHomeRecent, { apps: catalog, onOpen });
  await render(recent);
  assert.equal(container.querySelector('section'), null);

  dom.window.localStorage.setItem(appHomeModel.recentAppStorageKey(20, false), '["2","1"]');
  await act(() => dom.window.dispatchEvent(new dom.window.Event(appHomeModel.RECENT_APP_CHANGE)));
  await render(React.createElement(React.Fragment, null,
    recent,
    React.createElement(catalogGrid.AppCatalogHeading, null, 'Популярно'),
    React.createElement(catalogGrid.AppCatalogGrid, { apps: catalog, onOpen }),
  ));

  const section = container.querySelector('section');
  const heading = section.querySelector('h2');
  const popularHeading = section.nextElementSibling;
  assert.equal(heading.textContent, 'Играли недавно');
  assert.equal(heading.className, popularHeading.className);
  assert.equal(section.querySelector('p'), null);
  const grid = heading.nextElementSibling;
  const popular = popularHeading.nextElementSibling;
  assert.equal(grid.className, catalogGrid.appCatalogCompactGridClass);
  assert.equal(popular.className, catalogGrid.appCatalogGridClass);
  assert.deepEqual([...grid.children].map(card => card.getAttribute('aria-label')), ['Snake', 'HexGL']);
  for (const [recentCard, popularCard] of [[grid.children[0], popular.children[1]], [grid.children[1], popular.children[0]]]) {
    assert.equal(recentCard.className, popularCard.className, 'shared catalog card interaction and appearance');
    const poster = recentCard.querySelector('img');
    const popularPoster = popularCard.querySelector('img');
    assert.equal(poster.getAttribute('src'), popularPoster.getAttribute('src'));
    assert.equal(poster.className, popularPoster.className, 'same cover aspect and treatment');
    assert.notEqual(poster.getAttribute('sizes'), popularPoster.getAttribute('sizes'), 'compact covers use smaller requests');
    assert.equal(recentCard.textContent.trim(), recentCard.getAttribute('aria-label'), 'compact cards omit the description');
  }
  await act(() => grid.querySelector('button').click());
  assert.deepEqual(opened, [2]);
}));

test('profile only shows recent-game placeholders for recorded launches that are still loading', () => withUi(async ({ dom, container, render }) => {
  const { AppsHomeRecent } = load('app/apps/apps-home-discovery.tsx', {
    '../context/AuthContext': { useAuth: () => ({ lang, user: { id: 20 } }) },
    '../components/app-image': { default: Image },
    '../components/personal-collection-layout': { personalCollectionSectionTitleClass: 'profile-heading' },
    '../components/svg-icon': { default: Noop },
    './app-home-model': appHomeModel,
    './app-catalog-grid': catalogGrid,
    './apps-home-discovery.module.css': { default: { fadeSlide: 'fadeSlide' } },
  });
  const opened = [];
  const view = (apps, pending) => React.createElement(AppsHomeRecent, { apps, pending, onOpen: id => opened.push(id) });
  await render(view([], true));
  assert.equal(container.querySelector('section'), null);
  dom.window.localStorage.setItem(appHomeModel.recentAppStorageKey(20, false), '["2"]');
  await act(() => dom.window.dispatchEvent(new dom.window.Event(appHomeModel.RECENT_APP_CHANGE)));
  assert.equal(container.querySelector('section').getAttribute('aria-busy'), 'true');
  assert.equal(container.querySelectorAll('[aria-busy="true"].grid > [aria-hidden="true"]').length, 1);
  await render(view(catalog, false));
  assert.equal(container.querySelector('section').hasAttribute('aria-busy'), false);
  assert.equal(container.querySelector('h2').textContent, 'Играли недавно');
  assert.match(container.querySelector('button img').className, /aspect-\[611\/785\]/);
  assert.doesNotMatch(container.textContent, /Только на этом устройстве/);
  await act(() => container.querySelector('button').click());
  assert.deepEqual(opened, [2]);
  await render(view([], false));
  assert.equal(container.querySelector('section'), null);
}));

function loadGameProgress(request) {
  return load('app/apps/game-progress-client.ts', {
    '../lib/api-v2': { AncialAPI: { request } },
    './game-achievements-model': { readGameAchievements: achievements => achievements },
  });
}

function loadProfile(useAuth, request) {
  const personalCollectionLayout = load('app/components/personal-collection-layout.tsx', {
    '@/app/components/app-link': { default: Link },
    './app-image': { default: Image },
    './svg-icon': { default: Icon },
  });
  const skeletons = load('app/components/skeletons.tsx', { '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') } });
  const zyntLogo = load('app/apps/zynt-logo.tsx', {
    '../components/app-image': { default: Image },
    '../lib/cn': { cn: (...classes) => classes.filter(Boolean).join(' ') },
  });
  const achievementsList = load('app/apps/game-achievements-list.tsx', {
    '@/app/components/app-link': { default: Link },
    '../components/app-image': { default: Image },
    '../components/svg-icon': { default: Icon },
    '../components/skeletons': skeletons,
    './game-details-route': gameDetailsRoute,
  });
  return load('app/apps/library/library-content.tsx', {
    '@/app/components/app-link': { default: Link },
    'next/navigation': { useRouter: () => ({}) },
    '../../components/error-state': { default: ({ onRetry }) => React.createElement('button', { type: 'button', onClick: onRetry }, 'Retry') },
    '../../components/personal-collection-layout': personalCollectionLayout,
    '../../context/AuthContext': { useAuth },
    '../../lib/api-v2': { AncialAPI: { request } },
    '../../lib/cache.ts': { cache },
    '../game-view-cache': gameViewCache,
    '../../lib/use-is-client': load('app/lib/use-is-client.ts', {}),
    '../../lib/convert': { decodeBrowserEntities: value => value.trim() },
    '../apps-home-discovery': { AppsHomeRecent: Noop },
    '../app-home-model': appHomeModel,
    '../game-achievements-list': achievementsList,
    '../game-progress-client': loadGameProgress(request),
    '../game-details-route': gameDetailsRoute,
    '../zynt-logo': zyntLogo,
  }).default;
}

const user = { id: 20, login: 'pilot', fname: 'Space', lname: 'Pilot', img: '/pilot.webp' };

test('gaming and Pulse profiles use the same back control, shell, avatar sizing and Creators affordance', () => withUi(async ({ container, render }) => {
  const Profile = loadProfile(
    () => ({ isAuthenticated: true, user, lang }),
    async () => ({ achievements: [], public_achievements: false }),
  );
  await render(React.createElement(Profile));
  assert.equal(container.querySelector('header'), null, 'shared header lives in ZyntHeaderShell');
  const librarySource = source('app/apps/library/library-content.tsx');
  assert.match(librarySource, /<PersonalCollectionLayout\s+hideHeader/);
  assert.match(librarySource, /homeHref="\/apps"/);
  assert.match(librarySource, /creatorsHref="\/creators\/games\/overview"/);
  const shellSource = source('app/apps/zynt-header-shell.tsx');
  assert.match(shellSource, /href="\/creators\/games\/overview"/);
  assert.match(shellSource, /aria-label="Creators"/);
  assert.match(shellSource, /<ZyntLogo className="w-28" \/>/);
  const avatar = container.querySelector('img[src="/pilot.webp"]');
  const name = container.querySelector('h1');
  assert.match(avatar.className, /h-48.*lg:h-64/);
  assert.equal(avatar.closest('a, button, [role="link"], [tabindex]'), null);
  assert.equal(name.closest('a, button, [role="link"], [tabindex]'), null);
  assert.equal(name.childElementCount, 0, 'the display name is plain text, not a public profile shortcut');
  assert.equal(name.textContent, 'Space Pilot');
  assert.doesNotMatch(container.textContent, /Gaming profile/);
  assert.equal(container.querySelector('input[type="checkbox"]'), null);
  assert.doesNotMatch(source('app/apps/apps-content.tsx'), /href="\/creators"/);
  assert.match(source('app/apps/apps-content.tsx'), /<ZyntLogo /);
  assert.match(source('app/pulse/my/my-content.tsx'), /<PersonalCollectionLayout\s+hideHeader\s+homeHref="\/pulse"/);
}));

test('gaming profile reserves inline skeletons during auth and achievements requests, then distinguishes retry, empty and populated', () => withUi(async ({ container, render }) => {
  let currentAuth = { isLoading: true, isAuthenticated: false, user: null, lang };
  const requests = [];
  const Profile = loadProfile(() => currentAuth, () => new Promise((resolve, reject) => requests.push({ resolve, reject })));
  const route = () => React.createElement(Profile);
  await render(route());
  assert.equal(container.querySelector('[aria-busy="true"] h1').className, 'sr-only');
  const section = () => container.querySelector('section');
  const rowCount = () => section()?.querySelectorAll('[aria-busy="true"] [data-achievement-skeleton]').length ?? 0;
  assert.equal(section(), null);
  assert.equal(requests.length, 0);

  currentAuth = { isLoading: false, isAuthenticated: true, user, lang };
  await render(route());
  assert.equal(rowCount(), 3);
  assert.equal(requests.length, 1);
  assert.equal(section().querySelector('input'), null);
  await act(async () => { requests[0].reject(new Error('offline')); });
  assert.equal(rowCount(), 0);
  assert.equal(section().querySelector('button').textContent, 'Retry');
  await act(() => section().querySelector('button').click());
  assert.equal(rowCount(), 3);
  await act(async () => { requests[1].resolve({ achievements: [], public_achievements: true }); });
  assert.equal(section(), null, 'No heading or empty copy when there are no achievements');

  currentAuth = { ...currentAuth, user: { ...user, id: 32 } };
  await render(route());
  assert.equal(rowCount(), 3, 'a new account starts with a skeleton, not the previous account data');
  await act(async () => {
    requests[2].resolve({ public_achievements: false, achievements: [{ appId: 5, key: 'win', title: 'First Win', gameTitle: 'Snake', gameCover: '/snake.webp' }] });
  });
  assert.equal(rowCount(), 0);
  assert.equal(section().querySelector('input'), null);
  assert.equal(section().querySelector('a[href="/apps/game/5"]').textContent, 'First Win');
}));

test('personal achievements restore per account and refresh without showing a privacy control', () => withUi(async ({ container, render }) => {
  let auth = { isLoading: false, isAuthenticated: true, user, lang };
  const requests = [];
  const Profile = loadProfile(() => auth, (url, init) => new Promise((resolve, reject) => requests.push({ url, init, resolve, reject })));
  const route = () => React.createElement(Profile);
  const achievement = title => ({ appId: 5, key: 'win', title, gameTitle: 'Snake', gameCover: '/snake.webp' });
  await render(route());
  await act(async () => requests[0].resolve({ public_achievements: false, achievements: [achievement('First Win')] }));

  await render(null);
  await render(route());
  assert.match(container.textContent, /First Win/);
  assert.equal(container.querySelector('input,[role="switch"]'), null);
  await act(async () => requests[1].resolve({ public_achievements: false, achievements: [achievement('New Win')] }));
  assert.match(container.textContent, /New Win/);
  assert.equal(container.querySelector('input,[role="switch"]'), null);
  auth = { ...auth, user: { ...user, id: 32 } };
  await render(route());
  assert.doesNotMatch(container.textContent, /New Win/);
  auth = { ...auth, user };
  await render(route());
  assert.match(container.textContent, /New Win/);
  await act(async () => requests[2].resolve({ public_achievements: false, achievements: [achievement('Different account')] }));
  assert.equal(cache.get('32', gameViewCache.ACHIEVEMENT_CACHE), null);
  await act(async () => requests[3].reject(Object.assign(new Error('unauthorized'), { status: 401 })));
  assert.doesNotMatch(container.textContent, /New Win/);
  assert.equal(cache.get('20', gameViewCache.ACHIEVEMENT_CACHE), null);
}));

test('achievement visibility uses ProfileInfo and UpdateProfile with the existing Save button', () => withUi(async ({ container, render }) => {
  const calls = [];
  let replyToSave = null;
  const ok = data => ({ ok: true, json: async () => ({ success: true, data }) });
  const authFetch = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/user/ProfileInfo.php')) return ok({ privacy: {}, public_achievements: false });
    if (url.endsWith('/user/UpdateProfile.php')) {
      if (!init.body.has('public_achievements')) return ok({ message: 'dataupdated' });
      return new Promise(resolve => { replyToSave = value => resolve(ok({ public_achievements: value })); });
    }
    assert.ok(url.endsWith('/presence/Privacy.php'), url);
    return ok({});
  };
  const api = load('app/lib/api-v2.ts', {
    './auth-fetch': { authFetch },
    './api-url': { apiUrl: value => value },
    './platform': { IS_NATIVE_APP: false },
    './format-api-message': { getApiMessage: () => 'Save failed' },
  });
  const h = React.createElement;
  const { default: Privacy } = load('app/settings/security/privacy/privacy-content.tsx', {
    '@/app/components/app-link': { default: Link },
    'next/navigation': { useRouter: () => ({ replace: Noop }) },
    '../../../context/AuthContext': { useAuth: () => ({ user, isAuthenticated: true, isLoading: false, lang, checkAuth: async () => {} }) },
    '../../../context/NotificationContext': { useNotification: () => ({ showNote: Noop }) },
    '../../../components/switch': { Switch: ({ ariaLabel, checked, onChange, disabled }) => h('button', { type: 'button', role: 'switch', 'aria-label': ariaLabel, 'aria-checked': checked, disabled, onClick: () => onChange(!checked) }) },
    '../../../lib/cache.ts': { cache },
    '../../../lib/api-v2': api,
    '../../../components/svg-icon': { default: Icon },
    '../../../components/skeletons': { SkeletonPage: Noop, SkeletonSettings: Noop },
    '../../../components/loading-button': { LoadingButton: ({ loading, success, onClick, children }) => h('button', { disabled: loading, 'data-success': success, onClick }, children) },
    '../../../components/select-dropdown': { default: Noop },
    '../../../components/settings-item': { SettingsItem: Noop },
    '../../../lib/profile-fields': { DEFAULT_PROFILE_PRIVACY: {} },
    '../../../apps/game-view-cache': gameViewCache,
  });
  cache.set('20', { achievements: [], publicAchievements: false }, gameViewCache.ACHIEVEMENT_CACHE);
  await render(h(Privacy));
  assert.equal(calls.filter(call => call.url.endsWith('/user/ProfileInfo.php')).length, 1);
  const toggle = container.querySelector('[aria-label="Показывать достижения в публичном профиле"]');
  const save = () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Сохранить');
  const profileWrites = () => calls.filter(call => call.url.endsWith('/user/UpdateProfile.php'));
  assert.equal(toggle.getAttribute('aria-checked'), 'false');
  await act(() => save().click());
  assert.equal(profileWrites().length, 1);
  assert.equal(profileWrites()[0].init.body.has('public_achievements'), false, 'unrelated saves leave this field alone');
  await act(() => toggle.click());
  assert.equal(toggle.getAttribute('aria-checked'), 'true');
  assert.equal(profileWrites().length, 1, 'toggle edits the draft, not the server');
  await act(() => save().click());
  const write = profileWrites()[1].init;
  assert.equal(write.body.get('public_achievements'), '1');
  assert.equal(write.headers['X-Requested-With'], 'XMLHttpRequest');
  assert.equal(write.method, 'POST');
  assert.equal(save().getAttribute('data-success'), 'false');
  await act(async () => replyToSave(true));
  assert.equal(save().getAttribute('data-success'), 'true');
  assert.equal(cache.get('20', gameViewCache.ACHIEVEMENT_CACHE).publicAchievements, true);
  await act(() => toggle.click());
  await act(() => save().click());
  assert.equal(profileWrites()[2].init.body.get('public_achievements'), '0');
  await act(async () => replyToSave(false));
  assert.equal(cache.get('20', gameViewCache.ACHIEVEMENT_CACHE).publicAchievements, false);
  assert.equal(calls.some(call => call.url.includes('GameProgress')), false);
}));

test('public profile uses icon-only achievement previews and compact detail rows', () => withUi(async ({ container, render }) => {
  const h = React.createElement;
  const Modal = ({ isOpen, title, children }) => isOpen ? h('div', { role: 'dialog', 'aria-label': title }, children) : null;
  const profileUi = load('app/components/profile-ui.tsx', {
    './zippy-empty-state': { default: Noop },
    '@/app/components/app-link': { default: Link },
    './app-image': { default: Image },
    '../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
    '../feed/editor-shared': { cn: (...classes) => classes.filter(Boolean).join(' ') },
    '../lib/avatar': { normalizeAvatarUrl: value => value },
    './modal': { default: Modal },
    './svg-icon': { default: Icon },
  });
  const { default: ProfileAchievements } = load('app/profile/[login]/profile-achievements.tsx', {
    '../../context/AuthContext': { useAuth: () => ({ lang }) },
    '../../apps/game-achievements-list': load('app/apps/game-achievements-list.tsx', {
      '@/app/components/app-link': { default: Link },
      '../components/app-image': { default: Image },
      '../components/svg-icon': { default: Icon },
      './game-details-route': gameDetailsRoute,
    }),
    '../../components/profile-ui': profileUi,
    '../../components/modal': { default: Modal },
    '../../components/svg-icon': { default: Icon },
  });
  const achievements = Array.from({ length: 7 }, (_, index) => ({
    appId: 3, gameTitle: 'Swooop', title: index ? `Achievement ${index}` : 'Летим!',
    key: `win-${index}`, gameCover: index === 1 ? null : '/swooop.webp', description: 'Собери импульс',
  }));
  await render(h(React.Fragment, null,
    h(profileUi.PeopleSection, { title: 'Сообщества', onOpen: Noop, borderClassName: 'border-x border-b rounded-b-3xl' },
      h(profileUi.GroupMiniCard, { image: '/community.webp', label: 'ZeniFlow', onClick: Noop })),
    h(ProfileAchievements, { achievements }),
  ));
  const [groups, shelf] = container.children;
  assert.equal(shelf.className, groups.className);
  assert.equal(shelf.firstElementChild.className, groups.firstElementChild.className);
  assert.equal(shelf.firstElementChild.textContent, 'Достижения ->');
  const icons = shelf.querySelectorAll('li button[aria-haspopup="dialog"]');
  assert.equal(icons.length, 6);
  assert.equal(icons[0].getAttribute('aria-label'), 'Летим! · Swooop');
  assert.doesNotMatch(shelf.textContent, /Swooop/);
  assert.match(shelf.querySelector('img').className, /object-cover/);
  assert.match(shelf.querySelector('img').parentElement.className, /aspect-\[611\/785\].*w-9/);
  assert.match(icons[0].className, /rounded-2xl/);
  assert.equal(icons[0].textContent, '');
  assert.ok(shelf.querySelector('[data-icon="IC-app-star"]'), 'an absent cover has a fallback');
  assert.equal(container.querySelector('[role="dialog"]'), null);
  await act(() => icons[0].click());
  const dialog = container.querySelector('[role="dialog"]');
  assert.equal(dialog.querySelectorAll('li').length, 7);
  assert.equal(dialog.querySelector('a').getAttribute('href'), '/apps/game/3');
  assert.equal(dialog.querySelector('a').textContent, 'Летим!Собери импульс');
  assert.doesNotMatch(dialog.querySelector('a').lastElementChild.className, /gap-/);
  assert.match(dialog.querySelector('img').parentElement.className, /w-11/);
  assert.match(dialog.querySelector('img').previousElementSibling.className, /aspect-\[611\/785\]/);
  await render(h(ProfileAchievements, { achievements: [] }));
  assert.equal(container.childElementCount, 0);
}));
