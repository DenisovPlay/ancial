import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

import { loopWavePickOffset, matchesWavePick, WAVE_PICKS, wavePickPrefs } from '../../../app/pulse/wave/wave-picks.ts';
import { DEFAULT_WAVE } from '../../../app/pulse/wave/wave-utils.ts';

const requireModule = createRequire(import.meta.url);
const load = (file, mocks) => {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {};
  new Function('exports', 'require', compiled)(exports, key => mocks[key] ?? requireModule(key));
  return exports;
};
const cn = { cn: (...classes) => classes.filter(Boolean).join(' ') };
const icons = load('../../../app/pulse/wave/wave-pick-icons.tsx', { '../../lib/cn': cn });
const { default: WavePickReel } = load('../../../app/pulse/wave/wave-pick-reel.tsx', {
  '../../lib/cn': cn,
  '../../hooks/useDragScroll': { useDragScroll: () => React.useRef(null) },
  './wave-picks': { loopWavePickOffset, WAVE_PICKS, matchesWavePick },
  './wave-pick-icons': icons,
});

test('the supplied artwork and three-color palette cover exactly the 24 Wave picks', () => {
  assert.equal(WAVE_PICKS.length, 24);
  assert.deepEqual(
    Object.keys(icons.WAVE_PICK_ICONS).sort(),
    WAVE_PICKS.map(pick => `${pick.kind}:${pick.value}`).sort(),
  );
  for (const { color, light, dark, outline, filled } of Object.values(icons.WAVE_PICK_ICONS)) {
    for (const tone of [color, light, dark]) assert.match(tone, /^#[0-9A-F]{6}$/);
    assert.ok(outline.props.children);
    assert.ok(filled.props.children);
  }
});

test('reel copies share exact filters and switch only selected icons to filled', () => {
  const wave = wavePickPrefs(DEFAULT_WAVE, WAVE_PICKS.find(pick => pick.value === 'Russian Rap'));
  const html = renderToStaticMarkup(React.createElement(WavePickReel, {
    wave,
    busy: false,
    onPick() {},
    title: 'Wave',
    pickName: pick => pick.value,
  }));
  const dom = new JSDOM(html);
  try {
    const { document } = dom.window;
    const gradients = [...document.querySelectorAll('linearGradient')];
    assert.equal(gradients.length, 24);
    assert.equal(new Set(gradients.map(gradient => gradient.id)).size, 24);
    assert.equal(document.querySelectorAll('script, foreignObject, image').length, 0);
    const filters = [...document.querySelectorAll('filter')];
    assert.equal(filters.length, 2);
    const [filledFx, outlineFx] = filters;
    const offsets = filter => [...filter.querySelectorAll('feOffset')].map(node => [
      node.getAttribute('in'), node.getAttribute('dx'), node.getAttribute('dy'),
    ]);
    assert.deepEqual(offsets(filledFx), [
      ['SourceGraphic', '-11', '-4'], ['SourceGraphic', '-6', '-2'],
      ['SourceGraphic', '-2.5', '-0.8'], ['SourceAlpha', '-2', '-1.5'],
    ]);
    assert.deepEqual(offsets(outlineFx), [['SourceGraphic', '-5', '-2']]);
    assert.equal(filledFx.querySelector('feFlood').getAttribute('flood-opacity'), '0.55');
    assert.equal(filledFx.querySelector('feMergeNode:last-child').getAttribute('in'), 'rimLight');
    assert.equal(document.querySelectorAll('[aria-pressed="true"]').length, 3);
    for (const button of document.querySelectorAll('button')) {
      const [outline, filled] = button.querySelectorAll('svg');
      const selected = button.getAttribute('aria-pressed') === 'true';
      assert.equal(outline.classList.contains('opacity-0'), selected);
      assert.equal(filled.classList.contains('opacity-0'), !selected);
      const outlineGroup = outline.querySelector('g');
      const filledGroup = filled.querySelector('g');
      assert.equal(outlineGroup.getAttribute('fill'), 'none');
      assert.equal(outlineGroup.getAttribute('filter'), `url(#${outlineFx.id})`);
      assert.equal(filledGroup.getAttribute('filter'), `url(#${filledFx.id})`);
      const gradient = document.getElementById(filledGroup.getAttribute('fill').slice(5, -1));
      assert.equal(gradient.querySelectorAll('stop')[1].getAttribute('stop-color'), outlineGroup.getAttribute('stroke'));
    }
    assert.equal(document.querySelectorAll('button[tabindex="-1"]').length, 48);
  } finally {
    dom.window.close();
  }
});
