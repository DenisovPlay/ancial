import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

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
  const Icon = ({ name }) => h('i', { 'data-icon': name });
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
    '../lib/api-v2': { AncialAPI: { request } },
  };
  return load('apps/game-reviews.tsx', name => mocks[name]).default;
}

test('Game reviews shows text safely, scopes editor and reuses a single own review', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps/game/10', pretendToBeVisual: true });
  const globals = {
    window: globalThis.window, document: globalThis.document,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT, IntersectionObserver: globalThis.IntersectionObserver,
  };
  globalThis.window = dom.window;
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
  let auth = { user: null, langCode: 'en', isLoading: false };
  let draftReview = own;
  let paged = false;
  const recorded = [];
  const reports = [];
  const page = (reviews = draftReview ? [draftReview] : []) => ({
    summary: { count: draftReview ? 2 : 1, positive_percent: draftReview ? 50 : 0 },
    reviews, next_before: draftReview ? 8 : null, can_review: auth.user?.id === 1,
    mine: auth.user?.id === 1 ? draftReview : null, moderated: false,
  });
  const GameReviews = loadUI(() => auth, async (url, init) => {
    if (init?.method === 'POST') {
      const input = JSON.parse(init.body);
      if (input.action === 'report') { reports.push(input); return {}; }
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
    assert.match(container.textContent, /50% recommend this game/);
    assert.match(container.textContent, /<b>literal review<\/b>/);
    assert.equal(container.querySelector('b'), null);
    assert.ok(container.querySelector('textarea').disabled);

    assert.ok(nextBatch);
    await act(async () => nextBatch([{ isIntersecting: true }]));
    assert.ok(paged);
    assert.match(container.textContent, /Older review/);
    assert.match(container.textContent, /literal review/);

    auth = { ...auth, user: { id: 1 } };
    await render();
    assert.equal(container.querySelector('textarea'), null);
    await clickText('Save review');
    assert.equal(container.querySelector('textarea').value, own.body);
    assert.equal(container.querySelector('input[type=file]'), null);
    await clickText('Not recommended');
    await act(async () => container.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
    assert.deepEqual(recorded[0], { app_id: 10, action: 'save', body: own.body, recommended: false });

    await clickText('Delete review');
    await clickText('Cancel');
    assert.equal(recorded.length, 1);
    await clickText('Delete review');
    await clickText('Yes, delete');
    assert.deepEqual(recorded[1], { app_id: 10, action: 'remove' });

    auth = { ...auth, user: { id: 2 } };
    await render();
    assert.ok(container.querySelector('textarea').disabled);
    assert.doesNotMatch(container.textContent, /Launch this game before writing a review|Sign in to review|No reviews yet/);

    draftReview = own;
    auth = { ...auth, user: { id: 3 } };
    await render();
    assert.equal(container.querySelector('[aria-label="Your review"]').disabled, true);
    await act(async () => container.querySelector('[aria-label="Пожаловаться"]').click());
    await clickText('Спам');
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
