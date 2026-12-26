import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const runtime = createRequire(import.meta.url);
const noop = () => null;
const plainButton = ({ children, loading, disabled, ...props }) => React.createElement('button', { ...props, disabled: disabled || loading }, children);
const mocks = {
  'context/AuthContext': { useAuth: () => ({ lang: {}, isAuthenticated: true, user: { id: 1 } }) },
  'context/NotificationContext': { useNotification: () => ({ showNote: noop }) },
  'components/brand-loader': { default: noop },
  'components/error-state': { default: noop },
  'components/loading-button': { LoadingButton: plainButton },
  'components/modal': { default: ({ children }) => React.createElement('div', { role: 'dialog' }, children) },
  'components/select-dropdown': { default: ({ value, onChange, options, ariaLabel }) => React.createElement('select', { value, 'aria-label': ariaLabel, onChange: (e) => onChange(e.target.value) }, (options || []).map((o) => React.createElement('option', { key: o.value, value: o.value }, o.label))) },
  'components/svg-icon': { default: noop },
  'components/app-image': { default: ({ src, alt, className }) => React.createElement('img', { src, alt, className }) },
  'components/app-link': { default: ({ href, children }) => React.createElement('a', { href }, children) },
  'hooks/useDragScroll': { useDragScroll: () => React.createRef() },
  'lib/cache': { cache: { get: () => null, set: noop, remove: noop } },
  'lib/cn': { cn: (...parts) => parts.filter(Boolean).join(' ') },
  'lib/list-filter-tab': { listFilterTabClass: () => '' },
  'lib/notifications/clean-preview': { cleanNotificationPreview: value => value || null },
};

function component(relative, api) {
  const path = new URL(relative, import.meta.url);
  const directory = new URL('.', path);
  const base = new URL('../../app/', import.meta.url).pathname;
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => {
    if (!name.startsWith('.')) return runtime(name);
    const key = new URL(name, directory).pathname.slice(base.length);
    if (key === 'lib/api-v2') return { AncialAPI: api };
    if (key === 'feed/feed-snapshot') return { clearFeedSnapshots: noop };
    const mock = mocks[key] ?? mocks[`components/${key.split('/').at(-1)}`];
    assert.ok(mock, key);
    return mock;
  });
  return exports;
}

async function domTest(run) {
  const dom = new JSDOM('<div id="root"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const element = document.getElementById('root');
  const root = createRoot(element);
  try {
    await run({ element, render: node => act(async () => root.render(node)) });
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
}

const button = (element, label) => [...element.querySelectorAll('button')].find((item) => item.textContent === label);

test('assigning a saved post supports multiple folders and returns the server bookmark state', async () => domTest(async ({ element, render }) => {
  const requests = [];
  const synced = [];
  const { BookmarkFoldersModal } = component('../../app/components/bookmark-folders.tsx', {
    bookmarkFolders: async () => ({ folders: [{ id: 1, name: 'Work', count: 3 }, { id: 2, name: 'Later', count: 0 }], selected: [1] }),
    changeBookmarkFolders: async (body) => {
      requests.push(body);
      return { bookmarked: true, bookmarked_amount: 4 };
    },
  });
  await render(React.createElement(BookmarkFoldersModal, { postId: 42, onClose: noop, onAssigned: result => synced.push(result) }));
  const checks = [...element.querySelectorAll('input[type="checkbox"]')];
  assert.deepEqual(checks.map((check) => check.checked), [true, false]);
  await act(async () => checks[1].click());
  await act(async () => button(element, 'Готово').click());
  assert.deepEqual(requests, [{ action: 'assign', post_id: 42, folder_ids: [1, 2], expected_folder_ids: [1] }]);
  assert.deepEqual(synced, [{ bookmarked: true, bookmarked_amount: 4 }]);
}));

test('series editor sends its reordered chapters with the revision and reader progress is stored via the API', async () => domTest(async ({ element, render }) => {
  const requests = [];
  const chapters = [{ id: 21, title: 'First', excerpt: null }, { id: 22, title: 'Second', excerpt: null }, { id: 23, title: 'Third', excerpt: null }];
  let series = { id: 7, title: 'Public series', description: '', revision: 2, chapters, read: [21], last_read: 21 };
  const { default: PostSeriesPanel } = component('../../app/feed/post/[id]/post-series.tsx', {
    postSeries: async ({ action }) => action === 'editor'
      ? { series, choices: [{ id: series.id, title: series.title }], current_series_id: series.id }
      : action === 'candidates' ? { posts: [], next_before: null } : { series },
    changePostSeries: async (request) => {
      requests.push(request);
      if (request.action === 'read') return { read: true, last_read: request.post_id };
      series = { ...series, chapters: request.post_ids.map(id => chapters.find(chapter => chapter.id === id)) };
      return { id: series.id };
    },
  });
  await render(React.createElement(PostSeriesPanel, { post: chapters[1], canEdit: true }));
  assert.equal(element.querySelector('a[href="/feed/post/23"]').getAttribute('href'), '/feed/post/23');
  await act(async () => button(element, 'Отметить прочитанным').click());
  assert.ok(button(element, 'Отметить непрочитанным'));
  await act(async () => element.querySelector('[aria-label="Управление серией"]').click());
  const dialog = element.querySelector('[role="dialog"]');
  const up = dialog.querySelectorAll('[aria-label="Переместить выше"]');
  await act(async () => up[2].click());
  await act(async () => button(dialog, 'Сохранить').click());
  assert.deepEqual(requests, [
    { action: 'read', post_id: 22, series_id: 7, read: true },
    { action: 'save', post_id: 22, series_id: 7, revision: 2, title: 'Public series', description: '', post_ids: [21, 23, 22] },
  ]);
}));
