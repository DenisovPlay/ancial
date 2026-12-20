import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

// Mount both real forms with only the route, data and unrelated components stubbed out.
function loadEditor(kind) {
  const file = new URL(`../../app/creators/pulse/edit-${kind}/page.tsx`, import.meta.url);
  const requireFromPage = createRequire(file);
  const empty = () => null;
  const stubs = {
    'next/navigation': { useSearchParams: () => new URLSearchParams('id=1'), useRouter: () => ({}) },
    '@/app/components/app-link': { default: 'a' },
    '../../../lib/api-v2': { AncialAPI: { pulseManagement: async () => [] } },
    '../use-cover-upload': { useCoverUpload: () => ({ url: '', uploading: false, setUrl: empty }) },
    '../../../lib/upload': {},
    '../../../context/AuthContext': { useAuth: () => ({ isAuthenticated: true, lang: { albumartist: 'Artist' } }) },
    '../../../context/NotificationContext': { useNotification: () => ({}) },
    '../../../pulse/pulse-constants': { PULSE_GENRES: [], PULSE_MOODS: [], PULSE_TRACK_LANGUAGES: [] },
    '../pulse-artist-link-picker': { PulseArtistLinkPicker: empty },
    '../../../components/app-image': { default: empty },
    '../../../components/svg-icon': { default: empty },
    '../../../components/brand-loader': { default: empty },
    '../../../components/loading-button': { LoadingButton: empty },
  };
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const mod = {};
  new Function('exports', 'require', outputText)(mod, name => stubs[name] ?? requireFromPage(name));
  return mod.default;
}

test('the visible track and album captions name the native controls, including translated labels', async () => {
  const { window } = new JSDOM('<main></main>');
  const previous = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(window.document.querySelector('main'));
  try {
    for (const [kind, captions] of Object.entries({
      track: ['Название трека *', 'Artist *', 'Жанр', 'Настроение', 'Язык трека', '18+', 'Статус'],
      album: ['Название альбома *', 'Artist *', 'Описание', 'Жанр'],
    })) {
      await act(async () => root.render(createElement(loadEditor(kind))));
      const controls = Array.from(window.document.querySelectorAll('form input:not([type=file]), form select'));
      assert.deepEqual(controls.map(control => control.labels[0]?.textContent.trim()), captions, kind);
      for (const control of controls) {
        assert.equal(control.labels[0].control, control);
        assert.equal(control.labels[0].tabIndex, -1);
        assert.equal(control.tabIndex, 0);
      }
    }
  } finally {
    await act(async () => root.unmount());
    window.close();
    Object.assign(globalThis, previous);
  }
});
