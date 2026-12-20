import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);

test('donation presets display rubles below the crystal amount', () => {
  const source = readFileSync(new URL('../../app/wallet/components/donate-modal.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  const stubs = {
    '../../components/modal': { default: ({ children }) => children },
    '../../context/AuthContext': { useAuth: () => ({ lang: {} }) },
    '../../lib/api-v2': { AncialAPI: {} },
    '../../components/account-name': { default: () => null },
    '../../components/app-image': { default: () => null },
    '../../components/svg-icon': { default: ({ name }) => createElement('i', { 'data-icon': name }) },
    '../../components/loading-button': { LoadingButton: ({ children }) => createElement('button', null, children) },
  };
  new Function('exports', 'require', outputText)(exports, (name) => stubs[name] ?? requireModule(name));
  const html = renderToStaticMarkup(createElement(exports.DonateModal, { isOpen: true, onClose() {} }));
  const { window } = new JSDOM(html);
  try {
    const presets = [...window.document.querySelectorAll('[data-icon="IC-anci"]')]
      .map((icon) => icon.parentElement)
      .filter((label) => label.nextElementSibling)
      .map((label) => [label.textContent.trim(), label.nextElementSibling.textContent]);
    assert.deepEqual(presets, [['10', '10 ₽'], ['50', '50 ₽'], ['500', '500 ₽'], ['1000', '1000 ₽']]);
  } finally {
    window.close();
  }
});
