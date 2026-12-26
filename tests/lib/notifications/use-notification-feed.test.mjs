import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const source = readFileSync(new URL('../../../app/lib/notifications/use-notification-feed.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

test('clearing during the initial request displays an empty feed and ignores the stale page', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const page = Promise.withResolvers();
  const modules = {
    react: React,
    '../api-v2': { AncialAPI: { getNotificationsPage: () => page.promise, clearNotifications: async () => {} } },
    '../cache.ts': { cache: { get: () => null, set: () => {}, remove: () => {} } },
    '../global-ws': { globalWS: { addDialogListener: () => {}, removeDialogListener: () => {} } },
    './kinds': { matchesFilter: () => true },
  };
  const hooks = {};
  new Function('exports', 'require', compiled)(hooks, name => modules[name]);
  let feed;
  function Probe() {
    feed = hooks.useNotificationFeed('all', true);
    return null;
  }
  const root = createRoot(document.getElementById('root'));
  try {
    await act(() => root.render(React.createElement(Probe)));
    assert.equal(feed.isLoading, true);
    await act(() => feed.clearAll());
    assert.equal(feed.isLoading, false);
    await act(async () => page.resolve({ notifications: [{ id: 1 }], has_more: true, next_before_id: 1 }));
    assert.deepEqual(feed.items, []);
    assert.equal(feed.hasMore, false);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
