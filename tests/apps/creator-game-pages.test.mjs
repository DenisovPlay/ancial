import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
function component(file, deps) {
  const source = readFileSync(new URL(`../../app/creators/games/${file}.tsx`, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const result = {};
  new Function('exports', 'require', compiled.outputText)(result, name => deps[name] ?? requireModule(name));
  return result;
}

test('Creator games: independent list, new cover preview and revision from older owner pages', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://zypo.cc/creators/games' });
  const globals = { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true, FormData: dom.window.FormData, File: dom.window.File };
  const old = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const el = document.getElementById('root');
  const root = createRoot(el);
  const render = View => act(async () => { root.render(h(View)); });
  const sent = [];
  const calls = [];
  const navigations = [];
  const row = { id: 8, app_id: 3, can_revise: true, status: 'approved', title: 'Hoops', genre: 'adventures', description: 'Sport', launch_url: 'https://example.com/', cover_media_id: 91, cover: '/cover.webp' };
  const auth = { useAuth: () => ({ lang: { creator_games_cover: 'Cover', creator_games_submit: 'New' } }) };
  const images = { default: props => h('img', props) };
  const empty = () => null;
  const mocks = {
    'next/link': { default: props => h('a', props) },
    'next/navigation': { useRouter: () => ({ replace: path => navigations.push(path) }), useSearchParams: () => new URLSearchParams(window.location.search) },
    '../../context/AuthContext': auth, '../../../context/AuthContext': auth,
    '../../components/svg-icon': { default: empty }, '../../components/app-image': images,
    '../../components/error-state': { default: empty }, '../../../components/error-state': { default: empty },
    '../../components/skeletons': { SkeletonRows: empty }, '../../../components/skeletons': { SkeletonFields: empty },
    '../../../components/loading-button': { LoadingButton: ({ children }) => h('button', { type: 'submit' }, children) },
    '../../../context/NotificationContext': { useNotification: () => ({ showNote: empty }) },
    '../../../lib/api-v2': { getApiMessage: String }, '../../../lib/upload': { uploadImageDetailed: () => assert.fail('an existing cover is reused') },
    '../../../apps/app-categories': { APP_CATEGORIES: [{ slug: 'adventures' }], appCategoryLabel: c => c.slug },
    '../../account-form-style': { settingsPill: '-mt-2', settingsLabel: 'relative z-20' },
    '../creator-games-api': { creatorGamesApi: {
      list: async cursor => { calls.push(cursor); return { submissions: [row] }; },
      change: async payload => { sent.push(payload); },
    } },
  };
  mocks['../../creator-games-api'] = mocks['../creator-games-api'];
  mocks['../game-image-picker'] = component('game-image-picker', mocks);
  try {
    await render(component('creator-games-content', mocks).default);
    assert.equal(el.querySelector('form'), null);
    assert.ok(el.querySelector('#creator-game-8'));
    for (const path of ['new', 'new?edit=8']) {
      assert.ok(el.querySelector(`a[href="/creators/games/${path}"]`));
    }
    for (const path of ['achievements', 'developer']) {
      assert.equal(el.querySelector(`a[href="/creators/games/${path}"]`), null);
    }
    const Form = component('new/game-submission', mocks).default;
    dom.window.history.pushState(null, '', '/creators/games/new');
    await render(Form);
    assert.equal(el.querySelectorAll('form').length, 1);
    const picker = el.querySelector('input[type=file]');
    assert.equal(picker.required, true);
    assert.ok(picker.classList.contains('opacity-0'));
    assert.equal(el.querySelector('[name=title]').parentElement.className, '-mt-2');
    Object.defineProperty(picker, 'files', { value: [new Blob(['sample'], { type: 'image/png' })] });
    await act(() => picker.dispatchEvent(new dom.window.Event('change', { bubbles: true })));
    assert.match(el.querySelector('img').src, /^blob:/);
    dom.window.history.pushState(null, '', '/creators/games/new?edit=8');
    await render(Form);
    assert.deepEqual(calls, [undefined, 9]);
    assert.equal(el.querySelector('input[type=file]').required, false);
    assert.equal(el.querySelector('[name=title]').value, 'Hoops');
    assert.equal(el.querySelector('img').getAttribute('src'), '/cover.webp');
    await act(async () => { el.querySelector('form').requestSubmit(); });
    assert.deepEqual(sent, [{ action: 'submit', app_id: 3, title: 'Hoops', description: 'Sport', genre: 'adventures', launch_url: 'https://example.com/', cover_media_id: 91 }]);
    assert.deepEqual(navigations, ['/creators/games']);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, old);
  }
});
