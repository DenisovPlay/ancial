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
  const notes = [];
  const calls = [];
  const navigations = [];
  const row = { id: 8, app_id: 3, can_revise: true, status: 'approved', title: 'Hoops', genre: 'adventures', description: 'Sport', launch_url: 'https://example.com/', cover_media_id: 91, cover: '/cover.webp' };
  const auth = { useAuth: () => ({ lang: { creator_games_cover: 'Cover', creator_games_submit: 'New' } }) };
  const images = { default: props => h('img', props) };
  const empty = () => null;
  const categories = [{ slug: 'adventures', label: 'Приключения' }, { slug: 'races', label: 'Гонки' }];
  const mocks = {
    '../../lib/use-preview-url': await import('../../app/lib/use-preview-url.ts'),
    '@/app/components/app-link': { default: props => h('a', props) },
    'next/navigation': { useRouter: () => ({ replace: path => navigations.push(path) }), useSearchParams: () => new URLSearchParams(window.location.search) },
    '../../context/AuthContext': auth, '../../../context/AuthContext': auth,
    '../../components/svg-icon': { default: empty }, '../../components/app-image': images,
    '../../components/error-state': { default: empty }, '../../../components/error-state': { default: empty },
    '../../components/skeletons': { SkeletonRows: empty }, '../../../components/skeletons': { SkeletonFields: empty },
    '../../../components/loading-button': { LoadingButton: ({ children }) => h('button', { type: 'submit' }, children) },
    '../../../context/NotificationContext': { useNotification: () => ({ showNote: note => notes.push(note) }) },
    '../../../lib/api-v2': { getApiMessage: String }, '../../../lib/upload': { uploadImageDetailed: () => assert.fail('an existing cover is reused') },
    '../../../apps/app-categories': { APP_CATEGORIES: categories, appCategoryLabel: c => c.label, getAppCategory: slug => categories.find(c => c.slug === slug) },
    '../../../components/select-dropdown': { default: ({ id, label, value, onChange, options, required, placeholder, disabled }) =>
      h('div', { id, 'aria-label': label, 'data-value': value, 'aria-required': String(required), 'data-placeholder': placeholder },
        options.map(option => h('button', { key: option.value, disabled, type: 'button', onClick: () => onChange(option.value) }, option.label))) },
    '../../account-form-style': { settingsPill: '-mt-3', settingsLabel: 'relative z-20', creatorCompactFormGrid: 'gap-x-3 gap-y-0.5' },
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
    for (const path of ['new?edit=8']) {
      assert.ok(el.querySelector(`a[href="/creators/games/${path}"]`));
    }
    for (const path of ['new', 'achievements', 'developer']) {
      assert.equal(el.querySelector(`a[href="/creators/games/${path}"]`), null);
    }
    const Form = component('new/game-submission', mocks).default;
    dom.window.history.pushState(null, '', '/creators/games/new');
    await render(Form);
    assert.equal(el.querySelectorAll('form').length, 1);
    assert.equal(el.querySelector('select'), null);
    const genre = el.querySelector('#creator-game-genre');
    assert.equal(genre.dataset.value, '');
    assert.equal(genre.dataset.placeholder, 'Не выбрано');
    assert.equal(genre.getAttribute('aria-required'), 'true');
    await act(() => el.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })));
    assert.equal(notes.at(-1).content, 'Выберите категорию игры');
    assert.deepEqual(sent, []);
    const picker = el.querySelector('input[type=file]');
    assert.equal(picker.required, true);
    assert.ok(picker.classList.contains('opacity-0'));
    assert.equal(el.querySelector('[name=title]').parentElement.className, '-mt-3');
    const fields = el.querySelector('[name=title]').closest('label').parentElement;
    assert.ok(fields.classList.contains('gap-x-3'));
    assert.ok(fields.classList.contains('gap-y-0.5'));
    assert.ok(fields.querySelector('[name=description]').classList.contains('-mt-3'));
    Object.defineProperty(picker, 'files', { value: [new Blob(['sample'], { type: 'image/png' })] });
    await act(() => picker.dispatchEvent(new dom.window.Event('change', { bubbles: true })));
    assert.match(el.querySelector('img').src, /^blob:/);
    dom.window.history.pushState(null, '', '/creators/games/new?edit=8');
    await render(Form);
    assert.deepEqual(calls, [undefined, 9]);
    assert.equal(el.querySelector('input[type=file]').required, false);
    assert.equal(el.querySelector('[name=title]').value, 'Hoops');
    assert.equal(el.querySelector('img').getAttribute('src'), '/cover.webp');
    assert.equal(el.querySelector('#creator-game-genre').dataset.value, 'adventures');
    await act(() => el.querySelector('#creator-game-genre button:nth-child(2)').click());
    await act(async () => { el.querySelector('form').requestSubmit(); });
    assert.deepEqual(sent, [{ action: 'submit', app_id: 3, title: 'Hoops', description: 'Sport', genre: 'races', launch_url: 'https://example.com/', cover_media_id: 91 }]);
    assert.deepEqual(navigations, ['/creators/games']);
  } finally {
    await act(() => root.unmount());
    dom.window.close();
    Object.assign(globalThis, old);
  }
});
