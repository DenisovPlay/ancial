import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { quotedMessageAuthorId, resolveReplyAuthorLabel } from '../../app/messages/lib/reply-author.ts';

const labels = { own: 'Вы', participant: 'Участник', direct: 'Собеседник' };
const group = { self: 9, isGroup: true, labels, directUser: { fname: 'Название группы' } };

test('group reply labels follow the quoted message, not the person sending the reply or the group title', () => {
  const messages = new Map([[101, 2], [102, 3]]);
  const members = new Map([
    [2, { fname: 'Аня', lname: 'Иванова' }],
    [3, { name: 'Макс' }],
  ]);
  for (const [replyTo, fallbackAuthor, expected] of [[101, 3, 'Аня Иванова'], [102, null, 'Макс']]) {
    const author = quotedMessageAuthorId(fallbackAuthor, messages.get(replyTo));
    assert.equal(resolveReplyAuthorLabel({ ...group, author, member: members.get(author) }), expected);
  }
});

test('a historical group reply uses the server sender ID, a cached name or a neutral fallback', () => {
  const author = quotedMessageAuthorId('7', undefined);
  assert.equal(author, 7);
  assert.equal(resolveReplyAuthorLabel({ ...group, author, member: { fname: ' ' }, getCachedMember: id => id === 7 ? { username: 'old-member' } : null }), 'old-member');
  assert.equal(resolveReplyAuthorLabel({ ...group, author }), 'Участник');
  assert.equal(resolveReplyAuthorLabel({ ...group, author: null }), 'Участник');
  assert.equal(resolveReplyAuthorLabel({ ...group, author: '9' }), 'Вы');
  assert.equal(resolveReplyAuthorLabel({ ...group, author: '9', labels: { ...labels, own: 'себе' } }), 'себе');
  assert.equal(resolveReplyAuthorLabel({ ...group, isGroup: false, author: 8, directUser: { fname: 'Оля' } }), 'Оля');
});

test('composer and persisted quote bubble use the shared author resolution', () => {
  const chat = readFileSync(new URL('../../app/messages/messages-content.tsx', import.meta.url), 'utf8');
  const bubble = readFileSync(new URL('../../app/messages/components/message-bubble.tsx', import.meta.url), 'utf8');
  assert.match(chat, /replyingTo \? getReplyAuthorLabel\(replyingTo\.sender_id, true\)/);
  assert.match(chat, /replyAuthorLabel=\{item\.message\.reply_to \? getReplyAuthorLabel\(\s*quotedMessageAuthorId\(\s*item\.message\.reply_author,\s*groupReplySendersByMessageId\.get\(Number\(item\.message\.reply_to\)\)/);
  assert.match(bubble, /<span className="block max-w-full truncate font-semibold text-purple-300 text-xs">\s*\{replyAuthorLabel \?\?/);
  assert.doesNotMatch(bubble, /max-w-\[min\(100%,/);
});
