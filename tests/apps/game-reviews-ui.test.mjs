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
  readFileSync(new URL('../../app/apps/game-reviews.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } },
).outputText;

function loadUI(useAuth, request) {
  const local = { exports: {} };
  const requireMock = name => {
    if (name === '../components/brand-loader' || name === '../components/error-state') return { default: () => null };
    if (name === '../components/loading-button') return { LoadingButton: ({ loading, loadingText, children, disabled, ...props }) => React.createElement('button', { ...props, disabled: loading || disabled }, loading ? loadingText : children) };
    if (name === '../context/AuthContext') return { useAuth };
    if (name === '../lib/api-v2') return { AncialAPI: { request } };
    return requireModule(name);
  };
  new Function('module', 'exports', 'require', implementation)(local, local.exports, requireMock);
  return local.exports.default;
}

test('Game reviews shows text safely, scopes editor and reuses a single own review', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/apps/game/10' });
  const globals = {
    window: globalThis.window, document: globalThis.document,
    IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
  };
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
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
  const page = (reviews = draftReview ? [draftReview] : []) => ({
    summary: { count: draftReview ? 2 : 1, positive_percent: draftReview ? 50 : 0 },
    reviews, next_before: draftReview ? 8 : null, can_review: auth.user?.id === 1,
    mine: auth.user?.id === 1 ? draftReview : null, moderated: false,
  });
  const GameReviews = loadUI(() => auth, async (url, init) => {
    if (init?.method === 'POST') {
      const input = JSON.parse(init.body);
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
    assert.equal(container.querySelector('textarea'), null);

    await clickText('More reviews');
    assert.ok(paged);
    assert.match(container.textContent, /Older review/);
    assert.match(container.textContent, /literal review/);

    auth = { ...auth, user: { id: 1 } };
    await render();
    assert.equal(container.querySelector('textarea').value, own.body);
    const negative = container.querySelectorAll('input[type=radio]')[1];
    await act(async () => negative.click());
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
    assert.equal(container.querySelector('textarea'), null);
    assert.match(container.textContent, /Launch this game before writing a review/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, value] of Object.entries(globals)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
