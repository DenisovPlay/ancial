import assert from 'node:assert/strict';
import test from 'node:test';

import { detectChatCelebration } from '../../app/messages/lib/celebration-effects.ts';

test('detectChatCelebration matches all 6 celebration categories across RU/EN/BE', () => {
  assert.equal(detectChatCelebration('С днём рождения!'), 'balloons');
  assert.equal(detectChatCelebration('с др бро'), 'balloons');
  assert.equal(detectChatCelebration('Happy Birthday!!'), 'balloons');
  assert.equal(detectChatCelebration('З днём нараджэння!'), 'balloons');

  assert.equal(detectChatCelebration('С Новым годом!'), 'fireworks');
  assert.equal(detectChatCelebration('Merry Christmas'), 'fireworks');

  assert.equal(detectChatCelebration('С 8 марта!'), 'petals');
  assert.equal(detectChatCelebration('З 8 сакавіка'), 'petals');

  assert.equal(detectChatCelebration('Я тебя люблю'), 'hearts');
  assert.equal(detectChatCelebration('Love you!'), 'hearts');
  assert.equal(detectChatCelebration('Кахаю цябе'), 'hearts');

  assert.equal(detectChatCelebration('С годовщиной вас!'), 'sparkles');
  assert.equal(detectChatCelebration('С 9 мая!'), 'sparkles');

  assert.equal(detectChatCelebration('Поздравляю с успехом!'), 'confetti');
  assert.equal(detectChatCelebration('Congrats!'), 'confetti');
  assert.equal(detectChatCelebration('Віншую!'), 'confetti');
});

test('detectChatCelebration avoids false positives, long messages, and URLs', () => {
  assert.equal(detectChatCelebration('Видел дракона вчера'), null);
  assert.equal(detectChatCelebration('https://example.com/happy-birthday'), null);
  assert.equal(detectChatCelebration('С днём рождения ' + 'а'.repeat(210)), null);
  assert.equal(detectChatCelebration('Привет, как дела?'), null);
  assert.equal(detectChatCelebration(''), null);
});
