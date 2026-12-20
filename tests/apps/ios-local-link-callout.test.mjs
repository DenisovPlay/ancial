import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const source = readFileSync(new URL('../../ios/App/App/AppDelegate.swift', import.meta.url), 'utf8');
const script = source.match(/let noLocalLinkCallout = """([\s\S]+?)"""/)?.[1];
const markup = `
  <a id="category" href="/apps/category/races/"><span id="label">Гонки</span></a>
  <a id="relative" href="game/1">Game</a>
  <a id="absolute" href="capacitor://localhost/apps/">Apps</a>
  <a id="external" href="https://example.com/">External</a>
  <a id="protocol-relative" href="//example.com/">External</a>
  <a id="mail" href="mailto:info@example.com">Mail</a>
  <input id="search"><p id="text">Selectable text</p>
`;

test('iOS callout filter styles only local app links and their hit targets', () => {
  assert.ok(script);
  const app = new JSDOM(markup, { url: 'capacitor://localhost/apps/', runScripts: 'outside-only' });
  const web = new JSDOM(markup, { url: 'https://zypo.cc/apps/', runScripts: 'outside-only' });
  try {
    app.window.eval(script);
    const style = app.window.document.querySelector('style');
    assert.match(style.textContent, /\{ -webkit-touch-callout: none; \}/);
    const selector = style.textContent.split(' {')[0];
    assert.deepEqual([...app.window.document.querySelectorAll(selector)].map(node => node.id),
      ['category', 'label', 'relative', 'absolute']);
    web.window.eval(script);
    assert.equal(web.window.document.querySelector('style'), null);
  } finally {
    app.window.close();
    web.window.close();
  }
});
