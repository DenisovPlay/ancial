import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { readChatOutbox, writeChatOutbox } from '../../app/messages/lib/chat-outbox.ts';

const shared = readFileSync(new URL('../../app/messages/lib/messages-shared.tsx', import.meta.url), 'utf8');
const iconSource = shared.slice(
  shared.indexOf('export function getMessageStatusIconName'),
  shared.indexOf('export function getDialogPreviewStatusIconName'),
).replace('export function', 'function');
const getStatusIcon = new Function(
  ts.transpileModule(iconSource, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText +
  '\nreturn getMessageStatusIconName;',
)();

test('only an explicit read status displays two checks', () => {
  for (const unread of [undefined, null, 0, '0', '']) assert.equal(getStatusIcon(unread), 'IC-check');
  for (const read of [1, '1']) assert.equal(getStatusIcon(read), 'IC-double-check');
});

const token = 'test-token-for-chat-001';
const saved = {
  payload: { client_token: token, di_id: 6, message: 'Text', media_ids: [8] },
  optimistic: { id: 1000000000000, sender_id: 4, message: 'Text', client_token: token },
  phase: 'sending',
};

test('outbox reload keeps payload and photo ID, scoped to author, without automatically retrying', () => {
  const entries = new Map();
  const storage = {
    getItem: key => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key),
  };
  writeChatOutbox(storage, 4, { [token]: saved });
  assert.deepEqual(readChatOutbox(storage, 4), { [token]: { ...saved, phase: 'failed' } });
  assert.deepEqual(readChatOutbox(storage, 5), {});
  writeChatOutbox(storage, 4, {});
  assert.deepEqual(readChatOutbox(storage, 4), {});
});

test('lost response retains a send, a rapid repeated click shares its original token, and one ID is shown on acknowledgement', async () => {
  const tsx = readFileSync(new URL('../../app/messages/messages-content.tsx', import.meta.url), 'utf8');
  const source = tsx.slice(tsx.indexOf('  const transmitChatMessage = '), tsx.indexOf('  const retryChatSend = '));
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const requests = [];
  let outbox = {}, messages = [];
  const noop = () => {};
  const state = {
    AncialAPI: { sendMessage: payload => new Promise((resolve, reject) => requests.push({ payload, resolve, reject })) },
    cancelledMessageIdsRef: { current: new Set() },
    console: { error: noop },
    currentDialogIdRef: { current: 6 },
    dialogSessionRef: { current: 1 },
    getMessageId: message => message.id,
    loadDialogs: noop,
    loadMessagesNewer: noop,
    sendingTokens: { current: new Set() },
    setMessages: fn => { messages = fn(messages); },
    setOutbox: fn => { outbox = fn(outbox); },
  };
  const send = new Function(...Object.keys(state), compiled + '\nreturn transmitChatMessage;')(...Object.values(state));
  let first = send(saved);
  assert.equal(outbox[token].phase, 'sending');
  requests[0].reject(new Error('response lost after commit'));
  await first;
  assert.equal(outbox[token].phase, 'failed');
  assert.deepEqual(outbox[token].payload, saved.payload);
  const retry = send(outbox[token]);
  await send(outbox[token]);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].payload, requests[0].payload);
  requests[1].resolve({ msg_id: 42 });
  await retry;
  assert.deepEqual(Object.keys(outbox), []);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 42);
  assert.equal(messages[0].isSending, false);
  assert.equal(messages[0].status, 0, 'HTTP acknowledgement is delivery, not a read receipt');
  assert.equal(getStatusIcon(messages[0].status), 'IC-check');

  const laterSend = send({ ...saved, optimistic: { ...saved.optimistic, id: 1000000000001 } });
  // A read receipt / server echo can arrive before the HTTP acknowledgement.
  messages = [...messages, { id: 43, status: 1, read_by: [4, 5], client_token: token }];
  requests[2].resolve({ msg_id: 43 });
  await laterSend;
  assert.equal(messages.length, 2);
  assert.deepEqual(messages[1].read_by, [4, 5]);
  assert.equal(getStatusIcon(messages[1].status), 'IC-double-check');
});

test('explicit retries cannot fall through to an old backend that ignores client tokens', () => {
  const source = readFileSync(new URL('../../app/lib/api-v2.ts', import.meta.url), 'utf8');
  assert.match(source, /client_token \? '\/messages\/SendReliableMessage\.php' : '\/messages\/SendMessage\.php'/);
});

test('sticker echoes reconcile only their original token, never matching by name or contents', async () => {
  const { confirmedChatSendTokens, visibleChatOutbox } = await import('../../app/messages/lib/chat-outbox.ts');
  const send = (token, text, native = true) => ({
    payload: { client_token: token, di_id: 6, message: native ? '' : text, ...(native ? { sticker: text } : {}) },
    optimistic: { id: 1000000000000, sender_id: 4, dialog_id: 6, message: text, client_token: token, isSending: true },
    phase: 'sending',
  });
  const first = send('native-first-token', ':hi:');
  const second = send('native-second-token', ':hi2:');
  const repeat = send('native-repeat-token', ':hi:');
  const thirdParty = send('seven-first-token', ':7tv-hi-1a:', false);
  const entries = Object.fromEntries([first, second, repeat, thirdParty].map(entry => [entry.payload.client_token, entry]));
  const echoed = confirmedChatSendTokens([
    { id: 20, sender_id: 4, client_token: first.payload.client_token, message: ':hi:' },
    { id: 21, sender_id: 4, message: 'hi2' },
    { id: 22, sender_id: 4, dialog_id: 99, client_token: second.payload.client_token },
    { id: 23, sender_id: 5, client_token: repeat.payload.client_token },
    { id: 24, sender_id: 4, message: ':7tv-hi-1ab:' },
    thirdParty.optimistic,
  ], 4, 6);
  assert.deepEqual([...echoed], [first.payload.client_token]);
  assert.deepEqual(visibleChatOutbox(entries, 4, 6, echoed), [second, repeat, thirdParty]);
  assert.deepEqual(visibleChatOutbox(entries, 4, 7, echoed), []);

  const storage = { value: '', setItem(_, v) { this.value = v; }, getItem() { return this.value; } };
  writeChatOutbox(storage, 4, entries);
  const restored = readChatOutbox(storage, 4);
  assert.equal(restored[first.payload.client_token].payload.sticker, ':hi:');
  assert.equal(restored[thirdParty.payload.client_token].payload.message, ':7tv-hi-1a:');
  assert.equal(restored[first.payload.client_token].phase, 'failed');
});

test('both sticker pickers enter the same reliable queue and preserve the reply', () => {
  const tsx = readFileSync(new URL('../../app/messages/messages-content.tsx', import.meta.url), 'utf8');
  const source = tsx.slice(tsx.indexOf('  const enqueueSticker = '), tsx.indexOf('  const blockAction = '));
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const queued = [];
  const seeds = [];
  const state = {
    allocateChatSendIdentity: (last) => ({ id: last + 1, token: 'sticker-at-' + (last + 1), timestamp: 'timestamp' }),
    canUseComposer: true,
    currentDialogIdRef: { current: 6 },
    lastLocalSendId: { current: 1000000000000 },
    replyingTo: { id: '33', sender_id: 9, message: 'Original', type: 0 },
    currentUserId: 4,
    scrollToLatest: () => {},
    composerRef: { current: { focus: () => {}, clear: () => {}, closeStickers: () => {} } },
    setReplyingTo: () => {},
    triggerCelebration: () => {},
    seedSevenTvStickerCache: s => seeds.push(...s),
    transmitChatMessage: entry => queued.push(entry),
    normalizeText: name => name.trim(),
  };
  const { handleStickerSend, handleSevenTvStickerSend } = new Function(
    ...Object.keys(state), compiled + '\nreturn { handleStickerSend, handleSevenTvStickerSend };',
  )(...Object.values(state));
  handleStickerSend('hi');
  handleStickerSend('hi');
  handleSevenTvStickerSend({ name: 'Hi_7 ', id: '1abc' });
  assert.equal(seeds.length, 1);
  assert.deepEqual(queued.map(entry => entry.payload.sticker), [':hi:', ':hi:', undefined]);
  assert.deepEqual(queued.map(entry => entry.payload.message), ['', '', ':7tv-Hi_7-1abc:']);
  assert.deepEqual(queued.map(entry => entry.optimistic.type), [1, 1, 0]);
  assert.equal(new Set(queued.map(entry => entry.payload.client_token)).size, 3);
  for (const entry of queued) {
    assert.equal(entry.payload.reply_to, 33);
    assert.equal(entry.optimistic.reply_author, 9);
    assert.equal(entry.optimistic.client_token, entry.payload.client_token);
  }
});
