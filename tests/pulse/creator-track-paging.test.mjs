import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const runtime = createRequire(import.meta.url);
function load(path, mock) {
  const component = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const local = {exports: {}};
  new Function('module', 'exports', 'require', component)(local, local.exports, name => mock(name) ?? runtime(name));
  return local.exports;
}

test('Pulse track page requests bounded data, advances cursor, deduplicates and scopes stale replies', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const el = document.getElementById('root');
  const root = createRoot(el);
  let owner = 1;
  let resolveMore;
  const seen = [];
  const track = (id, name) => ({ id, name, status: 1 });
  const pulseManagement = async (target, action, input) => {
    seen.push([target, action, input]);
    if (input.before === '9') return new Promise(resolve => { resolveMore = resolve; });
    if (owner === 2) return { tracks: [track(100, 'Other scope')], next_before: null };
    return { tracks: [track(10,'Carried'),track(9,'Second')], next_before: 9 };
  };
  const helper = load('../../app/creators/pulse/creator-track-page.ts', name =>
    name.endsWith('/api-v2') ? { AncialAPI: { pulseManagement } } : null);
  const placeholder = { __esModule: true, default: () => null };
  const UI = load('../../app/creators/pulse/tracks/page.tsx', name => {
    if (name.endsWith('/creator-track-page')) return helper;
    if (name.endsWith('/api-v2')) return { AncialAPI: { pulseManagement }, getApiMessage: () => '' };
    if (name === '@/app/components/app-link') return { __esModule: true, default: 'a' };
    if (name.endsWith('AuthContext')) return { useAuth: () => ({ isAuthenticated: true, user: { id: owner }, lang: { more: 'More' } }) };
    if (name.endsWith('NotificationContext')) return { useNotification: () => ({ showNote: () => {} }) };
    if (name.endsWith('use-copy-to-clipboard')) return { useCopyToClipboard: () => () => {} };
    if (name.endsWith('pulse-components')) return { getPulseBackgroundColorByMood: () => '' };
    if (name.endsWith('api-url')) return { publicUrl: String };
    if (name.endsWith('/loading-button')) return { LoadingButton: ({ loading, ...props }) => React.createElement('button', { ...props, disabled: loading }) };
    if (name.includes('/components/')) return placeholder;
  }).default;
  const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 12)); });
  try {
    await act(async () => { root.render(React.createElement(UI)); }); await tick();
    assert.deepEqual(seen[0], ['track','list',{pagination:'cursor', visibility:'all', q:'', limit:'30'}]);
    const more = [...el.querySelectorAll('button')].find(button => button.textContent === 'More');
    await act(async () => more.click());
    assert.equal(seen[1][2].before, '9');
    assert.ok(more.disabled);
    await act(async () => resolveMore({ tracks: [track(9,'Duplicate'),track(8,'Appended')], next_before: 9 }));
    assert.match(el.textContent,/Appended/);
    assert.doesNotMatch(el.textContent,/Duplicate/);
    await act(async () => more.click());
    owner = 2;
    await act(async () => { root.render(React.createElement(UI)); }); await tick();
    await act(async () => resolveMore({ tracks: [track(7,'Stale')], next_before: null }));
    assert.match(el.textContent,/Other scope/);
    assert.doesNotMatch(el.textContent,/Stale|Appended/);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
