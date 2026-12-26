import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const repo = name => new URL('../../' + name, import.meta.url);
const noop = () => {};
const empty = () => null;
const errorState = ({ onRetry }) => React.createElement('button', { onClick: onRetry }, 'Retry network');
const requestQueue = () => {
  const requests = [];
  const request = (...args) => new Promise((resolve, reject) => requests.push({ args, resolve, reject }));
  return { requests, request };
};

function load(path, mocks, override) {
  const compiled = ts.transpileModule(readFileSync(override ?? repo(path), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  new Function('require', 'exports', compiled)((key) => mocks[key] ?? require(key), exports);
  return exports.default;
}

async function fixture(t, run) {
  const dom = new JSDOM('<main></main>', { url: 'https://localhost/' });
  const { window } = dom;
  const values = { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const original = Object.fromEntries(Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, configurable: true });
  const timers = new Map();
  let timerId = 0;
  window.setTimeout = (callback) => { timers.set(++timerId, callback); return timerId; };
  window.clearTimeout = (id) => timers.delete(id);
  const root = createRoot(window.document.querySelector('main'));
  const render = (Component, props) => act(async () => { root.render(React.createElement(Component, props)); });
  const tick = () => act(async () => {
    for (const [id, callback] of timers) {
      timers.delete(id);
      void callback();
    }
  });
  const text = () => window.document.querySelector('main').textContent;
  const click = (label) => act(async () => {
    const element = [...window.document.querySelectorAll('button')].find(button => button.textContent === label);
    assert.ok(element, 'Missing button: ' + label);
    element.click();
  });
  const type = (value) => act(async () => {
    const input = window.document.querySelector('input');
    // Supply the React onChange handler directly to avoid jsdom's platform-specific input shim.
    const propsKey = Object.keys(input).find(key => key.startsWith('__reactProps'));
    assert.ok(propsKey);
    input[propsKey].onChange({ target: { value } });
  });
  t.mock.method(console, 'error', () => {});
  try { await run({ render, tick, text, click, type }); }
  finally {
    await act(async () => root.unmount());
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    dom.window.close();
  }
}

const page = (text, more = false) => ({ items: [{ id: 20, text, date: '2025' }], next_before_id: 19, has_more: more });
test('changing chat invalidates search pagination and old results; a network failure can be retried', async t => {
  const { requests, request } = requestQueue();
  const Dialog = load('app/messages/components/dialog-search.tsx', {
    '../../context/AuthContext': { useAuth: () => ({}) },
    '../../lib/api-v2': { AncialAPI: { searchDialog: request } },
    '../../components/error-state': errorState,
    '../../components/app-image': empty,
    '../../components/zippy-empty-state': empty,
  }, process.env.ZYPO_DIALOG_BEFORE);
  await fixture(t, async ({ render, tick, text, click, type }) => {
    await render(Dialog, { dialogId: 5, onSelect: noop });
    await type('hello');
    await tick();
    await act(async () => requests[0].resolve(page('hello from old chat', true)));
    assert.match(text(), /from old chat/);
    await click('Показать ещё');
    assert.deepEqual(requests[1].args, [5, 'hello', 19]);
    await render(Dialog, { dialogId: 6, onSelect: noop });
    assert.doesNotMatch(text(), /from old chat/);
    await type('world');
    await tick();
    const initialSignal = requests[2].args[3].signal;
    assert.ok(initialSignal instanceof AbortSignal && !initialSignal.aborted);
    assert.deepEqual(requests[2].args, [6, 'world', 0, { signal: initialSignal }]);
    await act(async () => requests[2].reject(new Error('network offline')));
    assert.match(text(), /Retry network/);
    await click('Retry network');
    await tick();
    assert.equal(initialSignal.aborted, true);
    const retrySignal = requests[3].args[3].signal;
    assert.ok(retrySignal instanceof AbortSignal && !retrySignal.aborted);
    assert.deepEqual(requests[3].args, [6, 'world', 0, { signal: retrySignal }]);
    await act(async () => requests[3].resolve(page('world from new chat')));
    await act(async () => requests[1].resolve(page('late old page')));
    assert.match(text(), /from new chat/);
    assert.doesNotMatch(text(), /late old page|Retry network/);
  });
});

test('Pulse switches queries without stale results and recovers from a failed uncached request', async t => {
  const { requests, request } = requestQueue();
  const router = { push: noop };
  const index = new Map([['pulse_search:cached', { tracks: [{ sid: 8, title: 'Cached track' }] }]]);
  let query = 'first';
  const Search = load('app/pulse/search/search-content.tsx', {
    'next/navigation': { useRouter: () => router, useSearchParams: () => new URLSearchParams({ q: query }) },
    '../../components/error-state': errorState,
    '../../components/report-modal': empty,
    '../../context/AuthContext': { useAuth: () => ({}) },
    '../../context/PulsePlayerContext': { usePulsePlayer: () => ({}) },
    '../../hooks/useDragScroll': { useDragScroll: () => null },
    '../../hooks/use-pulse-note': { usePulseNote: () => noop },
    '../../hooks/use-pulse-track-report': { usePulseTrackReport: () => ({}) },
    '../../hooks/use-require-auth': { useRequireAuth: () => () => true },
    '../../lib/api-v2': { AncialAPI: { pulseSearch: request } },
    '../player/use-pulse-tint': { usePulsePageTint: () => ({}) },
    '../player/external-track-ids': {},
    '../../lib/report-reasons': { buildPulseTrackReportReasons: () => [] },
    '../../lib/user-geo': { useUserCountry: () => '' },
    '../pulse-upload-track-modal': { __esModule: true, default: empty, PulseDeleteTrackModal: empty },
    '../pulse-header': { PulseHeader: empty },
    '../pulse-search-shell': { usePulseHeaderSearch: () => ({ hasSharedHeader: false, query: '', setQuery: noop, submitSearch: noop }) },
    '../pulse-cache': { readPulseJsonCache: key => index.get(key), writePulseJsonCache: (key, value) => index.set(key, value) },
    '../pulse-components': {
      PulseArtistTile: empty, PulsePlaylistTile: empty, PulseScrollSection: empty, PulseSectionHeader: empty,
      PulseTrackRow: ({ track }) => React.createElement('div', {}, track.title),
      normalizeText: value => value?.trim() ?? '', cn: (...classes) => classes.filter(Boolean).join(' '),
    },
    '../../hooks/use-pulse-track-share': { usePulseTrackShare: () => ({}) },
    '../../components/app-image': empty,
    '../../components/zippy-empty-state': empty,
    './search-history': { savePulseSearchQuery: noop },
    '../playlist/playlist-model': { pulsePlaylistHref: id => `/pulse/playlist/${id}` },
  }, process.env.ZYPO_PULSE_BEFORE);
  const track = (title, sid) => ({ tracks: [{ sid, title }] });
  await fixture(t, async ({ render, tick, text, click }) => {
    const switchTo = async value => { query = value; await render(Search); await tick(); };
    await switchTo('first');
    await act(async () => requests[0].resolve(track('First track', 1)));
    assert.match(text(), /First track/);
    await switchTo('slow');
    assert.doesNotMatch(text(), /First track/);
    await switchTo('broken');
    assert.deepEqual(requests.map(r => r.args[0]), ['first', 'slow', 'broken']);
    await act(async () => requests[2].reject(new Error('network offline')));
    await act(async () => requests[1].resolve(track('Late track', 2)));
    assert.match(text(), /Retry network/);
    assert.doesNotMatch(text(), /First track|Late track/);
    await click('Retry network');
    assert.equal(requests[3].args[0], 'broken');
    await act(async () => requests[3].resolve(track('Retried track', 3)));
    assert.match(text(), /Retried track/);
    await switchTo('cached');
    await act(async () => requests[4].reject(new Error('still offline')));
    assert.match(text(), /Cached track/);
    assert.doesNotMatch(text(), /Retry network/);
  });
});

test('late scroll and error from a chat jump do not reach the next dialog', async () => {
  const source = readFileSync(process.env.ZYPO_MESSAGES_BEFORE ?? repo('app/messages/messages-content.tsx'), 'utf8');
  const seek = source.slice(source.indexOf('  const seekToMessage = '), source.indexOf('  const clearDialogUnreadLocally = '));
  assert.ok(seek.includes('await AncialAPI.getDialog'));
  const compiled = ts.transpileModule(seek, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const { requests, request } = requestQueue();
  const session = { current: 1 };
  const toasts = [];
  const jumps = [];
  const scheduled = [];
  const state = {
    AncialAPI: { getDialog: request },
    console: { error: noop },
    currentDialogHashRef: { current: '' },
    currentDialogIdRef: { current: 5 },
    currentDialogMetaRef: { current: null },
    currentForeignUserRef: { current: null },
    currentMessageCacheKeyRef: { current: '' },
    dialogSessionRef: session,
    getEarliestMessageId: messages => Math.min(...messages.map(message => message.id)),
    getMessageId: message => message.id,
    hasMoreMessagesRef: { current: true },
    lang: null,
    loadingOlder: false,
    messages: [{ id: 100 }],
    mergeMessages: (messages, older) => [...messages, ...older],
    scrollToLoadedMessage: id => { jumps.push(id); return false; },
    setLoadingOlder: noop,
    setMessages: noop,
    setTimeout: callback => scheduled.push(callback),
    showNote: toast => toasts.push(toast),
    sortMessages: messages => messages,
  };
  const jump = new Function(...Object.keys(state), compiled + '\nreturn seekToMessage;')(...Object.values(state));
  let pending = jump(42);
  requests[0].resolve({ messages: [{ id: 42 }] });
  await pending;
  assert.equal(scheduled.length, 1);
  session.current++;
  scheduled[0]();
  assert.deepEqual(jumps, [42]);
  pending = jump(35);
  session.current++;
  requests[1].reject(new Error('old chat network error'));
  await pending;
  assert.deepEqual(toasts, []);
});
