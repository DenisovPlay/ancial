import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const { act, createElement: h } = React;
const directory = new URL('../../app/creators/pulse/', import.meta.url);

function load(file, stubs = {}) {
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  });
  const mod = {};
  new Function('exports', 'require', outputText)(mod, name => {
    if (name === 'react') return React;
    if (name === 'react/jsx-runtime') return jsx;
    if (name in stubs) return stubs[name];
    throw new Error('Missing fixture for ' + name);
  });
  return mod;
}

const image = (name) => 'https://cdn.example.test/' + name;
const coverOptions = { type: 'track_cover', targetType: 'track' };
const oldGlobals = () => ({
  window: globalThis.window,
  document: globalThis.document,
  IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT,
});
const repoLib = new URL('../../app/lib/', import.meta.url);

async function withFixture(run) {
  const { window } = new JSDOM('<main></main>');
  const prev = oldGlobals();
  const originalObjectUrl = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const revoked = [];
  let serial = 0;
  URL.createObjectURL = () => 'blob:preview-' + ++serial;
  URL.revokeObjectURL = url => revoked.push(url);
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(window.document.querySelector('main'));
  const requests = [];
  const errors = [];
  const pool = load(new URL('blob-url-cache.ts', repoLib));
  const previews = load(new URL('use-preview-url.ts', repoLib), { './blob-url-cache.ts': pool });
  const hook = load(new URL('use-cover-upload.ts', directory), {
    '../../lib/use-preview-url': previews,
    '../../lib/upload': {
      uploadImage: (file, options) => new Promise((resolve, reject) => requests.push({ file, options, resolve, reject })),
    },
  });
  try {
    await run({ window, root, requests, revoked, errors, hook });
  } finally {
    await act(async () => root.unmount());
    window.close();
    URL.createObjectURL = originalObjectUrl.create;
    URL.revokeObjectURL = originalObjectUrl.revoke;
    Object.assign(globalThis, prev);
  }
}

test('cover choices stay isolated, late responses cannot win, and an invalid result restores the last valid cover', async () => {
  await withFixture(async ({ root, requests, revoked, hook, errors }) => {
    let single, album;
    function Harness() {
      single = hook.useCoverUpload();
      album = hook.useCoverUpload();
      return null;
    }
    const onError = () => errors.push(true);
    await act(async () => root.render(h(Harness)));
    await act(async () => single.setUrl(image('original.webp')));
    await act(async () => { void single.upload(new Blob(['a']), coverOptions, onError); });
    assert.match(single.url, /^blob:/);
    assert.equal(single.forSubmit(), null);
    assert.equal(album.forSubmit(), '');
    await act(async () => { void single.upload(new Blob(['b']), coverOptions, onError); });
    await act(async () => { void album.upload(new Blob(['c']), coverOptions, onError); });
    await act(async () => requests[1].resolve(image('winner.webp')));
    assert.equal(single.forSubmit(), image('winner.webp'));
    assert.equal(album.forSubmit(), null);
    await act(async () => requests[0].resolve(image('stale.webp')));
    assert.equal(single.url, image('winner.webp'));
    await act(async () => requests[2].resolve('blob:bad-response'));
    assert.deepEqual(errors, [true]);
    assert.equal(album.forSubmit(), '');
    assert.deepEqual(revoked.sort(), ['blob:preview-1', 'blob:preview-2', 'blob:preview-3']);
  });
});

for (const { kind, fixture, operation, file } of [
  { kind: 'track', fixture: { id: 1, name: 'Track', uploaded_by: 5 }, operation: 'update', file: 'page.tsx' },
  { kind: 'album', fixture: { id: 1, name: 'Album', uploaded_by: 5, tracks: [] }, operation: 'update', file: 'page.tsx' },
  { kind: 'artist', fixture: { id: 1, name: 'Artist' }, operation: 'update', file: 'edit-artist-content.tsx' },
]) {
  test(kind + ' editor blocks submit during upload and preserves the old cover on failure', async () => {
    await withFixture(async ({ root, window, requests, errors, hook }) => {
      const saves = [];
      const empty = () => null;
      const old = image('existing.webp');
      const row = { ...fixture, img: old };
      const auth = { isAuthenticated: true, user: { id: 5 }, lang: {} };
      const showNote = v => errors.push(v.content);
      const stubs = {
        'next/navigation': { useSearchParams: () => new URLSearchParams('id=1'), useRouter: () => ({ push: () => {} }) },
        '@/app/components/app-link': 'a',
        '../../../lib/api-v2': { getApiMessage: () => 'error', AncialAPI: {
          pulseManagement: async (_kind, action, body) => {
            if (action === operation) {
              saves.push(body);
              throw new Error('fixture: keep the form open');
            }
            return action === 'list' ? [row] : {};
          },
        } },
        '../use-cover-upload': hook,
        '../../../context/AuthContext': { useAuth: () => auth },
        '../../../context/NotificationContext': { useNotification: () => ({ showNote }) },
        '../../../pulse/pulse-constants': { PULSE_GENRES: [], PULSE_MOODS: [], PULSE_TRACK_LANGUAGES: [] },
        '../pulse-artist-link-picker': { PulseArtistLinkPicker: empty },
        '../../../components/app-image': ({ src }) => h('img', { src }),
        '../../../components/svg-icon': empty,
        '../../../components/brand-loader': empty,
        '../../../components/round-check': empty,
        '../../../components/loading-button': {
          LoadingButton: ({ type, loading, children }) => h('button', { type, disabled: loading }, children),
        },
      };
      const loaded = load(new URL('edit-' + kind + '/' + file, directory), stubs);
      const Editor = loaded.default ?? loaded.EditArtistContent;
      await act(async () => root.render(h(Editor, { id: 1 })));
      const doc = window.document;
      const input = doc.querySelector('input[type=file]');
      const button = doc.querySelector('button[type=submit]');
      assert.equal(doc.querySelector('form img').getAttribute('src'), old);
      const submit = () => button.form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
      const choose = async () => {
        Object.defineProperty(input, 'files', { configurable: true, value: [new window.File(['png'], 'cover.png')] });
        await act(async () => input.dispatchEvent(new window.Event('change', { bubbles: true })));
      };
      await choose();
      assert.equal(button.disabled, true);
      assert.match(doc.querySelector('form img').getAttribute('src'), /^blob:/);
      await act(async () => submit());
      assert.equal(saves.length, 0);
      await act(async () => requests[0].reject(new Error('offline')));
      assert.equal(button.disabled, false);
      assert.equal(doc.querySelector('form img').getAttribute('src'), old);
      assert.equal(errors.length, 1);
      await act(async () => submit());
      assert.equal(saves[0].img, old);
      await choose();
      await act(async () => requests[1].resolve(image('uploaded.webp')));
      await act(async () => submit());
      assert.equal(saves[1].img, image('uploaded.webp'));
    });
  });
}

test('both release creation actions use only the confirmed URL and gate pending uploads', () => {
  const source = readFileSync(new URL('upload/upload-content.tsx', directory), 'utf8');
  for (const [mode, entity] of [['Single', 'track'], ['Album', 'album']]) {
    const start = source.indexOf('const handlePublish' + mode);
    const body = source.slice(start, source.indexOf('\n  };', start));
    assert.match(body, new RegExp('const img = ' + mode.toLowerCase() + 'Cover\\.forSubmit\\(\\);'));
    assert.match(body, /if \(img === null \|\| loading\) return;/);
    assert.match(body, new RegExp("pulseManagement\\('" + entity + "', 'create', \\{[\\s\\S]*?\\n        img,"));
  }
});
