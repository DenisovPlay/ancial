import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const runtime = createRequire(import.meta.url);

function loadComponent(filename, modules) {
  const source = readFileSync(new URL(`../../../app/messages/components/${filename}.tsx`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => modules[name] ?? runtime(name));
  return exports;
}

test('chat photos, links and repeated tracks each open the originating message', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.getElementById('root');
  const root = createRoot(container);
  const opened = [];
  const played = [];
  const previews = [];
  const noop = () => null;
  const shared = {
    '../../context/AuthContext': { useAuth: () => ({ lang: { chat_open_source_message: 'Go to message', chat_open_photo: 'Open photo' } }) },
    '../../components/svg-icon': { default: noop },
    '../../lib/cn': { cn: (...parts) => parts.filter(Boolean).join(' ') },
  };
  const source = loadComponent('chat-source-button', shared);
  const trackList = loadComponent('chat-track-list', {
    ...shared,
    'next/navigation': { useRouter: () => ({}) },
    '../../context/PulsePlayerContext': { usePulsePlayer: () => ({ playTrack: id => played.push(id) }) },
    '../../lib/user-geo': { useUserCountry: () => '' },
    '../../pulse/pulse-components': { PulseTrackRow: ({ onPlayTrack, track }) => React.createElement('button', { onClick: () => onPlayTrack(track) }, 'Play track') },
    '../../pulse/use-pulse-track-actions': { usePulseTrackActions: () => ({}) },
    '../lib/use-track-by-id': { useTrackById: id => ({ track: { sid: id } }) },
    './chat-source-button': source,
  });
  const { DialogMediaPane } = loadComponent('chat-info-parts', {
    ...shared,
    '../../components/zippy-empty-state': { default: noop },
    '../../components/app-image': { default: noop },
    '../../components/app-link': { default: props => React.createElement('a', props) },
    '../../components/error-state': { default: noop },
    '../../components/image-viewer-modal': { default: ({ isOpen, activeImageIndex, onNext, renderImageAction }) => {
      if (!isOpen) return null;
      previews.push(activeImageIndex);
      return React.createElement('div', null,
        React.createElement('button', { onClick: onNext }, 'Next photo'),
        renderImageAction?.(activeImageIndex),
      );
    } },
    '../../hooks/use-load-more-observer': { useLoadMoreObserver: noop },
    '../../lib/api-url': { apiUrl: path => path },
    '../../lib/internal-link': { toInternalPath: () => null },
    '../../lib/time': { formatRelativeTime: () => '' },
    '../../lib/use-appearance': { useAppearanceMotion: () => ({ nav: false }) },
    '../lib/messages-shared': { normalizeAssetUrl: path => path },
    './chat-source-button': source,
    './chat-track-list': trackList,
  });
  const page = items => ({ loaded: true, items });
  const media = { loadMore: noop, state: {
    media: page([{ message_id: 101, url: '/photo.webp' }, { message_id: 102, url: '/next.webp' }]),
    links: page([{ message_id: 202, url: 'https://example.com/' }]),
    tracks: page([{ message_id: 303, track_id: 12 }, { message_id: 404, track_id: 12 }]),
  } };
  const render = kind => act(() => root.render(React.createElement(DialogMediaPane, { key: kind, kind, isOpen: true, media, onOpenMessage: id => opened.push(id) })));
  const sourceButtons = () => Array.from(container.querySelectorAll('button[aria-label="Go to message"]'));

  try {
    await render('media');
    assert.equal(sourceButtons().length, 0);
    await act(() => container.querySelector('[aria-label="Open photo"]').click());
    assert.deepEqual(previews, [0]);
    assert.deepEqual(opened, []);
    await act(() => container.querySelector('button:not([aria-label])').click());
    assert.deepEqual(previews, [0, 1]);
    await act(() => sourceButtons()[0].click());
    assert.equal(sourceButtons().length, 0);

    await render('links');
    assert.equal(container.querySelector('a').getAttribute('href'), '/redirect?link=https%3A%2F%2Fexample.com%2F');
    assert.equal(container.querySelector('a button'), null);
    await act(() => sourceButtons()[0].click());

    await render('tracks');
    assert.equal(sourceButtons().length, 2);
    await act(() => container.querySelector('button:not([aria-label])').click());
    assert.deepEqual(played, [12]);
    for (const button of sourceButtons()) await act(() => button.click());
    assert.deepEqual(opened, [102, 202, 303, 404]);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
