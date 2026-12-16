import assert from 'node:assert/strict';
import test from 'node:test';
import { readGameAchievements } from '../../app/apps/game-achievements-model.ts';
import { gameMessagePlayHref, getMessageGameIds, safeGamePreviewCover } from '../../app/apps/game-preview-model.ts';

test('chat recognizes at most two complete canonical ZYNT URLs, deduplicated', () => {
  assert.deepEqual(getMessageGameIds('https://zypo.cc/apps/game/42\nhttps://zypo.cc/apps/game/42/ https://zypo.cc/apps/game/43 https://zypo.cc/apps/game/44'), [42, 43]);
  assert.deepEqual(getMessageGameIds('[url|https://zypo.cc/apps/game/42|Play]<br>https://zypo.cc/apps/game/43'), [42, 43]);
  assert.deepEqual(getMessageGameIds('https://lookalike.test/apps/game/42 https://zypo.cc.lookalike.test/apps/game/42 https://lookalike.test/?u=https://zypo.cc/apps/game/42 https://zypo.cc/apps/game/42?q=x https://zypo.cc/apps/game/01 https://zypo.cc/apps/game/9007199254740992 https://zypo.cc/apps/game/42/more'), []);
});

test('preview media is first-party only; Play links are only internal player routes', () => {
  assert.equal(safeGamePreviewCover('/image.php?id=431'), '/image.php?id=431');
  assert.equal(safeGamePreviewCover('https://backend.ru.zypo.cc/uploads/example.jpg'), 'https://backend.ru.zypo.cc/uploads/example.jpg');
  assert.equal(safeGamePreviewCover('https://unrelated.test/cover.png'), null);
  assert.equal(safeGamePreviewCover('//unrelated.test/cover.png'), null);
  assert.equal(safeGamePreviewCover('/redirect?link=https://unrelated.test/cover.png'), null);
  assert.equal(safeGamePreviewCover('https://example.com@zypo.cc/img/example.png'), null);
  assert.equal(gameMessagePlayHref('/apps/play/42'), '/apps/play/42');
  assert.equal(gameMessagePlayHref('/anui/apps/playoverlay?gm=hgl'), '/apps/overlay/hgl');
  assert.equal(gameMessagePlayHref('https://other.example.com/apps/play/42'), null);
  assert.equal(gameMessagePlayHref('/apps/game/42'), null);
  assert.equal(gameMessagePlayHref('/apps/play/42?q=1'), null);
});

test('profile achievements retain only display fields and valid game ids', () => {
  const valid = { app_id: 42, game_title: 'Snake', game_cover: '/img/snake.png', key: 'win', title: 'First win', description: '<b>nice</b>', save: { gold: 9 }, user_id: 3 };
  assert.deepEqual(readGameAchievements([valid, valid, { ...valid, app_id: '0' }, { ...valid, title: null }]), [
    { appId: 42, gameTitle: 'Snake', gameCover: '/img/snake.png', key: 'win', title: 'First win', description: '<b>nice</b>' },
  ]);
  assert.deepEqual(readGameAchievements(null), []);
});
