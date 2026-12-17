import assert from 'node:assert/strict';
import test from 'node:test';
import { readGameAchievements } from '../../app/apps/game-achievements-model.ts';
import { getMessageGameIds, safeGamePreviewCover, stripLoadedGamePreviewLinks } from '../../app/apps/game-preview-model.ts';

test('chat recognizes at most two complete canonical ZYNT URLs, deduplicated', () => {
  assert.deepEqual(getMessageGameIds('https://zypo.cc/apps/game/42\nhttps://zypo.cc/apps/game/42/ https://zypo.cc/apps/game/43 https://zypo.cc/apps/game/44'), [42, 43]);
  assert.deepEqual(getMessageGameIds('[url|https://zypo.cc/apps/game/42|Play]<br>https://zypo.cc/apps/game/43'), [42, 43]);
  assert.deepEqual(getMessageGameIds('https://lookalike.test/apps/game/42 https://zypo.cc.lookalike.test/apps/game/42 https://lookalike.test/?u=https://zypo.cc/apps/game/42 https://zypo.cc/apps/game/42?q=x https://zypo.cc/apps/game/01 https://zypo.cc/apps/game/9007199254740992 https://zypo.cc/apps/game/42/more'), []);
});

test('preview media is first-party only', () => {
  assert.equal(safeGamePreviewCover('/image.php?id=431'), '/image.php?id=431');
  assert.equal(safeGamePreviewCover('https://backend.ru.zypo.cc/uploads/example.jpg'), 'https://backend.ru.zypo.cc/uploads/example.jpg');
  assert.equal(safeGamePreviewCover('https://unrelated.test/cover.png'), null);
  assert.equal(safeGamePreviewCover('//unrelated.test/cover.png'), null);
  assert.equal(safeGamePreviewCover('/redirect?link=https://unrelated.test/cover.png'), null);
  assert.equal(safeGamePreviewCover('https://example.com@zypo.cc/img/example.png'), null);
});

test('a loaded game card replaces only its bare chat URL', () => {
  const bare = '<a href="/apps/game/42" data-internal="1">https://zypo.cc/apps/game/42</a>';
  const custom = '<a href="/apps/game/42" data-internal="1">Try this</a>';
  const other = '<a href="/apps/game/43" data-internal="1">https://zypo.cc/apps/game/43</a>';
  assert.equal(stripLoadedGamePreviewLinks(bare, []), bare);
  assert.equal(stripLoadedGamePreviewLinks(`${bare}<br>&nbsp;`, [42]), '');
  assert.equal(stripLoadedGamePreviewLinks(`${bare} Hello ${custom} ${other}`, [42]), ` Hello ${custom} ${other}`);
});

test('profile achievements retain only display fields and valid game ids', () => {
  const valid = { app_id: 42, game_title: 'Snake', game_cover: '/img/snake.png', key: 'win', title: 'First win', description: '<b>nice</b>', save: { gold: 9 }, user_id: 3 };
  assert.deepEqual(readGameAchievements([valid, valid, { ...valid, app_id: '0' }, { ...valid, title: null }]), [
    { appId: 42, gameTitle: 'Snake', gameCover: '/img/snake.png', key: 'win', title: 'First win', description: '<b>nice</b>' },
  ]);
  assert.deepEqual(readGameAchievements(null), []);
});
