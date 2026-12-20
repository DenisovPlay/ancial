import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, imports) {
  const { outputText } = ts.transpileModule(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => imports[name] ?? require(name));
  return exports;
}

const model = load('app/pulse/playlist/playlist-model.ts', { '../../lib/convert': {} });
const { PulseCoverImage } = load('app/pulse/pulse-image.tsx', {
  '../lib/cn': { cn: (...xs) => xs.filter(Boolean).join(' ') },
  '../components/app-image': { __esModule: true, default: props => React.createElement('span', { 'data-src': props.src, 'data-fallback': props.fallbackSrc }) },
});

test('Daily playlist metadata does not borrow another built-in playlist artwork', () => {
  for (const id of [-11, -12, -13]) {
    assert.equal(model.getPulseBuiltinPlaylistMeta(id).img, null);
    assert.equal(model.getPulseBuiltinPlaylistCover(id), '');
  }
  assert.equal(model.getPulseBuiltinPlaylistCover(-1), '/img/pulse/cover/top.png');
  assert.equal(model.getPulseBuiltinPlaylistCover(-2), '/img/pulse/cover/new.png');
});

test('the daily shelf uses the track placeholder until a generated cover arrives, and on image error', () => {
  const cards = [-11, -12, -13].map((id, slot) => ({ id, slot: slot + 1, title_key: 'mix', count: 5, cover: null }));
  const row = load('app/pulse/daily/pulse-daily-row.tsx', {
    'next/navigation': { useRouter: () => ({ push() {} }) },
    '../../context/AuthContext': { useAuth: () => ({ isAuthenticated: true, lang: {}, user: { id: 1 } }) },
    '../../context/PulsePlayerContext': { usePulsePlayer: () => ({}) },
    '../../lib/api-v2': { AncialAPI: {} },
    '../pulse-cache': { readPulseJsonCache: () => cards },
    '../playlist/playlist-model': model,
    '../pulse-components': {
      PulsePlaylistTile: ({ card }) => React.createElement(PulseCoverImage, { alt: card.name, sizes: '128px', src: card.img }),
      PulseScrollSection: ({ children }) => children,
      PulseSectionTitle: () => null,
    },
  }).default;
  const render = () => renderToStaticMarkup(React.createElement(row));
  assert.equal((render().match(/data-src="\/img\/pulse\/track\.png"/g) || []).length, 3);
  cards[0].cover = '/api/V2/pulse/DailyCover.php?v=mix.webp';
  assert.match(render(), /data-src="\/api\/V2\/pulse\/DailyCover\.php\?v=mix\.webp" data-fallback="\/img\/pulse\/track\.png"/);
});
