import * as emailConfirmation from '../../app/lib/email-confirmation.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';
import { cache } from '../../app/lib/cache.ts';
import * as gameViewCache from '../../app/apps/game-view-cache.ts';
import { en } from '../../app/locales/en.ts';

const requireModule = createRequire(import.meta.url);
function load(file, lookup) {
  const local = { exports: {} };
  const implementation = ts.transpileModule(
    readFileSync(new URL(`../../app/${file}`, import.meta.url), 'utf8'),
    { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
  ).outputText;
  new Function('module', 'exports', 'require', implementation)(local, local.exports, name => lookup(name) ?? requireModule(name));
  return local.exports;
}

function loadUI(useAuth, request) {
  const h = React.createElement;
  const cn = (...args) => args.filter(Boolean).join(' ');
  const Icon = ({ name, className }) => h('i', { 'data-icon': name, className });
  const Composer = load('components/comment-composer.tsx', name => ({
    '../context/AuthContext': { useAuth },
    '../lib/cn': { cn },
    '../lib/upload': {},
    './comment-card': { ReplyBar: () => null },
    './comment-sticker-button': { default: () => null },
    './svg-icon': { default: Icon },
  })[name]);
  const Observer = load('hooks/use-load-more-observer.ts', () => undefined);
  const mocks = {
    '../components/error-state': { default: ({ title }) => h('span', null, title) },
    '../components/comment-composer': Composer,
    '../components/app-image': { default: ({ src, alt }) => h('img', { src, alt }) },
    '../components/svg-icon': { default: Icon },
    '../components/loading-button': { LoadingButton: ({ loading, loadingText, children, disabled, ...props }) => h('button', { ...props, disabled: loading || disabled }, loading ? loadingText : children) },
    '../components/navigation': { Dropdown: ({ children }) => children },
    '../components/dropdown-icon-actions': { DropdownIconActions: ({ actions }) => actions.map(action => h('button', { key: action.key, onClick: action.onClick }, action.label)) },
    '../components/report-modal': { default: ({ reasons, onReport }) => h('div', null, reasons.map(reason => h('button', { key: reason.value, onClick: () => onReport(reason.value) }, reason.label))) },
    '../hooks/use-load-more-observer': Observer,
    '../lib/avatar': { normalizeAvatarUrl: value => value || '/img/placeholders/user.png' },
    '../lib/time': { formatRelativeTime: value => value },
    '../lib/cn': { cn },
    '../context/AuthContext': { useAuth },
    '../context/NotificationContext': { useNotification: () => ({ showNote: () => {} }) },
    '../lib/email-confirmation': emailConfirmation,
    '../lib/api-v2': { AncialAPI: { request } },
    '../lib/cache': { cache },
    './game-view-cache': gameViewCache,
  };
  mocks['../components/zippy-empty-state'] = load('components/zippy-empty-state.tsx',
    name => mocks[name === './app-image' ? '../components/app-image' : name]);
  return load('apps/game-reviews.tsx', name => mocks[name]).default;
}

test('Game reviews shows text safely, scopes editor and reuses a single own review', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps/game/10', pretendToBeVisual: true });
  const globals = {
    Event: globalThis.Event, window: globalThis.window, document: globalThis.document,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT, IntersectionObserver: globalThis.IntersectionObserver,
  };
  globalThis.window = dom.window;
  globalThis.Event = dom.window.Event;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let nextBatch = null;
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe() { nextBatch = this.callback; }
    disconnect() { if (nextBatch === this.callback) nextBatch = null; }
  };
  const container = document.getElementById('root');
  const root = createRoot(container);
  const own = {
    id: 8, author_name: 'example', body: '<b>literal review</b>', recommended: true,
    created_at: '2026-01-02 12:34:56', updated_at: '2026-01-02 12:34:56',
  };
  let auth = { user: null, lang: en, langCode: 'en', isAuthenticated: false, isLoading: false };
  let draftReview = own;
  let confirmationRequired = true;
  let prompts = 0;
  window.addEventListener('email_confirmation_required', () => { prompts++; });
  let paged = false;
  const recorded = [];
  const reports = [];
  const page = (reviews = draftReview ? [draftReview] : []) => ({
    summary: { count: draftReview ? 2 : 0, positive_percent: draftReview ? 50 : null },
    reviews, next_before: draftReview ? 8 : null, can_review: auth.user?.id === 1,
    mine: auth.user?.id === 1 ? draftReview : null, moderated: false,
  });
  const GameReviews = loadUI(() => auth, async (url, init) => {
    if (init?.method === 'POST') {
      const input = JSON.parse(init.body);
      if (input.action === 'report') { reports.push(input); return {}; }
      if (confirmationRequired && input.action === 'save') throw new Error('email_confirmation_required');
      recorded.push(input);
      if (input.action === 'remove') draftReview = null;
      else draftReview = { ...draftReview, body: input.body, recommended: input.recommended };
      return page();
    }
    if (url.includes('before=8')) {
      paged = true;
      return { ...page([{ ...own, id: 2, author_name: 'earlier', body: 'Older review', recommended: false }]), next_before: null };
    }
    return page();
  });

  async function render() {
    await act(async () => root.render(React.createElement(GameReviews, { appId: 10 })));
  }
  async function clickText(text) {
    const button = [...container.querySelectorAll('button')].find(item => item.textContent === text);
    assert.ok(button, text);
    await act(async () => button.click());
  }

  try {
    await render();
    assert.equal(container.querySelector('h3').textContent, 'Game reviews (2)');
    assert.doesNotMatch(container.textContent, /Reviews:/);
    assert.doesNotMatch(container.textContent, /% recommend this game/);
    assert.match(container.textContent, /<b>literal review<\/b>/);
    assert.equal(container.querySelector('b'), null);
    assert.equal(container.querySelector('textarea'), null, 'guests can read but do not get a composer');

    assert.ok(nextBatch);
    await act(async () => nextBatch([{ isIntersecting: true }]));
    assert.ok(paged);
    assert.match(container.textContent, /Older review/);
    assert.match(container.textContent, /literal review/);

    auth = { ...auth, isAuthenticated: true, user: { id: 1 } };
    await render();
    assert.equal(container.querySelector('textarea'), null);
    await clickText('Edit');
    assert.equal(container.querySelector('textarea').value, own.body);
    assert.equal(container.querySelector('input[type=file]'), null);
    const choiceGroup = container.querySelector('[aria-label="Your recommendation"]');
    assert.equal(choiceGroup.parentElement, container.querySelector('textarea').parentElement);
    assert.equal(choiceGroup.nextElementSibling.type, 'submit');
    const like = choiceGroup.querySelector('[aria-label="Recommended"]');
    const dislike = choiceGroup.querySelector('[aria-label="Not recommended"]');
    assert.equal(like.getAttribute('aria-pressed'), 'true');
    assert.equal(choiceGroup.textContent, '');
    assert.equal(like.querySelector('[data-icon="IC-dislike"]').classList.contains('rotate-180'), true);
    assert.equal(dislike.querySelector('[data-icon="IC-dislike"]').classList.contains('rotate-180'), false);
    await act(async () => dislike.click());
    assert.equal(dislike.getAttribute('aria-pressed'), 'true');
    await act(async () => container.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(prompts, 1);
    assert.equal(recorded.length, 0);
    assert.equal(container.querySelector('textarea').value, own.body);
    assert.equal(dislike.getAttribute('aria-pressed'), 'true');
    confirmationRequired = false;
    await act(async () => container.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
    assert.deepEqual(recorded[0], { app_id: 10, action: 'save', body: own.body, recommended: false });

    await clickText('Delete');
    await clickText('Cancel');
    assert.equal(recorded.length, 1);
    await clickText('Delete');
    await clickText('Yes, delete');
    assert.deepEqual(recorded[1], { app_id: 10, action: 'remove' });
    assert.equal(cache.get('1:10', gameViewCache.REVIEW_CACHE).summary.count, 0);
    assert.equal(cache.get('1:10', gameViewCache.REVIEW_CACHE).mine, null);
    assert.equal(container.querySelector('h3').textContent, 'Game reviews (0)');
    assert.doesNotMatch(container.textContent, /Reviews:|% recommend this game/);

    auth = { ...auth, user: null, isAuthenticated: false, isLoading: true };
    await render();
    assert.equal(container.querySelector('section'), null, 'no reviews placeholder before guest state resolves');
    auth = { ...auth, isLoading: false };
    await render();
    assert.equal(cache.get('guest:10', gameViewCache.REVIEW_CACHE).summary.count, 0);
    assert.equal(container.querySelector('section'), null, 'the entire empty reviews section is hidden for guests');

    auth = { ...auth, isAuthenticated: true, user: { id: 2 } };
    await render();
    assert.equal(container.querySelector('h3').textContent, 'Game reviews (0)');
    assert.ok(container.querySelector('textarea').disabled);
    assert.doesNotMatch(container.textContent, /Launch this game before writing a review|Sign in to review/);
    assert.match(container.textContent, /No reviews yet/);

    draftReview = own;
    auth = { ...auth, user: { id: 3 } };
    await render();
    assert.equal(container.querySelector('[aria-label="Your review"]').disabled, true);
    await act(async () => container.querySelector('[aria-label="Report"]').click());
    await clickText('Spam');
    assert.deepEqual(reports, [{ app_id: 10, action: 'report', review_id: 8, reason: 'spam' }]);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, value] of Object.entries(globals)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

test('review cache paints immediately, revalidates permissions and never crosses games or accounts', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps/game/10' });
  const globals = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.getElementById('root');
  const root = createRoot(container);
  let auth = { user: { id: 1 }, langCode: 'en', isAuthenticated: true, isLoading: false };
  const page = body => ({
    summary: { count: 1, positive_percent: 100 }, next_before: null, can_review: true, mine: null, moderated: false,
    reviews: [{ id: 3, author_name: 'example', body, recommended: true, created_at: '2026-01-02 12:34:56', updated_at: '2026-01-02 12:34:56' }],
  });
  const requests = [];
  const GameReviews = loadUI(() => auth, (url, init) => new Promise((resolve, reject) => requests.push({ url, init, resolve, reject })));
  const render = appId => act(async () => root.render(appId ? React.createElement(GameReviews, { appId }) : null));
  try {
    await render(10);
    await act(async () => requests[0].resolve(page('first review')));
    assert.equal(cache.get('1:10', gameViewCache.REVIEW_CACHE).can_review, false);
    await render(null);
    await render(10);
    assert.match(container.textContent, /first review/);
    assert.equal(container.querySelector('textarea').disabled, true, 'cached permission is never used');
    assert.equal(requests[1].init.cache, 'no-store');

    await render(11);
    assert.doesNotMatch(container.textContent, /first review/);
    await act(async () => requests[1].resolve(page('late review')));
    assert.equal(cache.get('1:10', gameViewCache.REVIEW_CACHE).reviews[0].body, 'first review');

    auth = { ...auth, user: { id: 2 } };
    await render(10);
    assert.doesNotMatch(container.textContent, /first review/);
    await act(async () => requests[3].resolve(page('other account review')));
    assert.match(container.textContent, /other account review/);

    auth = { ...auth, user: { id: 1 } };
    await render(10);
    assert.match(container.textContent, /first review/);
    assert.doesNotMatch(container.textContent, /other account review/);
    await act(async () => requests[4].reject(new Error('offline')));
    assert.match(container.textContent, /first review/, 'temporary error retains the cached content');

    await render(null);
    await render(10);
    await act(async () => requests[5].reject(Object.assign(new Error('access_denied'), { status: 403 })));
    assert.doesNotMatch(container.textContent, /first review/);
    assert.equal(cache.get('1:10', gameViewCache.REVIEW_CACHE), null);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, globals);
  }
});
