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
