import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import ts from 'typescript';

const requireModule = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(
  readFileSync(new URL('../../app/apps/overlay/game-access.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ESNext } },
);
const h = React.createElement;

test('game consent shows two choices and sends only the requested and previously granted scopes', async () => {
  const { window } = new JSDOM('<div id="root"></div>');
  const globals = { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const root = createRoot(document.querySelector('#root'));
  const dismissed = [];
  const calls = [];
  const notes = [];
  let approve;
  let reject;
  const lang = {
    game_access_review: 'Разрешения игры', decline: 'Отклонить', allow: 'Разрешить',
    game_access_consent_intro: 'Игра запрашивает доступ',
    game_access_scope_player_id: 'Игровой ID',
    game_access_prompt_player_login: 'Вход на сервер игры',
    game_access_prompt_achievements: 'Запись достижений в профиль Zypo',
    game_access_save_failed: 'Не удалось сохранить',
  };
  const imports = {
    '../../context/AuthContext': { useAuth: () => ({ isAuthenticated: true, lang }) },
    '../../context/NotificationContext': { useNotification: () => ({ showNote: note => notes.push(note) }) },
    '../../lib/connected-services': { connectedServiceUrl: url => new URL(url) },
    '../../lib/api-v2': { AncialAPI: { authorizeGameAccess(...args) {
      calls.push(args);
      return new Promise((resolve, fail) => { approve = resolve; reject = fail; });
    } } },
    '../../components/loading-button': { LoadingButton: ({ loading, ...props }) => h('button', { ...props, disabled: loading }) },
    '../../components/modal': { default: props => h('section', { 'aria-label': props.title, role: 'dialog' }, props.children) },
    '../../components/svg-icon': { default: () => null },
  };
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => imports[name] ?? requireModule(name));
  const GameAccess = exports.default;
  const url = 'https://snake.example.invalid/';
  const render = existingScopes => act(() => root.render(h(GameAccess, {
    gameId: 5, gameTitle: 'Змейка', siteUrl: url, requestedScopes: ['achievements'],
    existingScopes, onDismiss: scopes => dismissed.push(scopes),
  })));
  const buttons = () => [...document.querySelectorAll('button')];

  try {
    await render([]);
    assert.deepEqual(buttons().map(x => x.textContent), ['Отклонить', 'Разрешить']);
    assert.equal(document.querySelector('input'), null);
    assert.deepEqual([...document.querySelectorAll('li')].map(x => x.textContent.trim().slice(1)),
      ['Игровой ID', 'Запись достижений в профиль Zypo']);
    await act(() => buttons()[0].click());
    assert.deepEqual(dismissed, [undefined]);
    assert.equal(calls.length, 0);

    await act(() => { buttons()[1].click(); buttons()[1].click(); });
    assert.deepEqual(calls, [[5, url, ['player_id', 'achievements']]]);
    assert.ok(buttons().every(button => button.disabled));
    await act(async () => { reject(new Error('network')); });
    assert.equal(notes.length, 1);
    assert.ok(buttons().every(button => !button.disabled));

    await render(['player_id', 'player_login']);
    await act(() => buttons()[1].click());
    assert.deepEqual(calls[1], [5, url, ['player_id', 'player_login', 'achievements']]);
    await act(async () => { approve({ scopes: ['player_id', 'player_login', 'achievements'] }); });
    assert.deepEqual(dismissed.at(-1), ['player_id', 'player_login', 'achievements']);
  } finally {
    await act(() => root.unmount());
    window.close();
    Object.assign(globalThis, previous);
  }
});
