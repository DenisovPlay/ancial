import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { markDialogRead } from '../../../app/messages/lib/dialog-unread.ts';

function loadSlice(file, start, end, name, state) {
  const source = readFileSync(file, 'utf8');
  const index = source.indexOf(start);
  assert.ok(index >= 0);
  const code = ts.transpileModule(source.slice(index, source.indexOf(end, index)), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function(...Object.keys(state), code + '\nreturn ' + name + ';')(...Object.values(state));
}

test('opening two unread dialogs updates the real navigation handler once per dialog', () => {
  let dialogs = [{ id: 1, hash: 'left', unread_count: 3 }, { id: 2, hash: 'right', unread: 2 }];
  const dialogsSnapshotRef = { current: dialogs };
  let badge = 5;
  const events = [];
  const noop = () => {};
  const navigation = loadSlice(new URL('../../../app/components/navigation.tsx', import.meta.url),
    '    const handleCustomUnread = ', "    window.addEventListener('ancial:unread_update'", 'handleCustomUnread', {
      setUnreadMessages: next => { badge = typeof next === 'function' ? next(badge) : next; },
      setUnreadNotifications: noop,
    });
  const clear = loadSlice(process.env.ZYPO_UNREAD_BEFORE ?? new URL('../../../app/messages/messages-content.tsx', import.meta.url),
    '  const clearDialogUnreadLocally = ', '  const loadDialogByHash = ', 'clearDialogUnreadLocally', {
      setDialogs: setter => {
        setter(dialogs); // StrictMode can invoke a pure updater more than once
        dialogs = setter(dialogs);
      },
      dialogsSnapshotRef,
      markDialogRead,
      writeDialogsCache: noop,
      normalizeHash: value => String(value ?? '').toLowerCase(),
      window: { dispatchEvent(event) { events.push(event.detail); navigation(event); } },
      CustomEvent: class { constructor(_name, { detail }) { this.detail = detail; } },
    });
  clear('left');
  assert.equal(badge, 2);
  clear(1);
  assert.equal(badge, 2);
  assert.equal(events.length, 1);
  navigation({ detail: { type: 'messages', delta: 1 } });
  clear('right');
  assert.equal(badge, 1, 'preserve a new WebSocket increment');
  assert.equal(events.length, 2);
});

test('navigation requests only unread counters and accepts responses from older servers', async () => {
  const apiFile = new URL('../../../app/lib/api-v2.ts', import.meta.url);
  const navigationFile = new URL('../../../app/components/navigation.tsx', import.meta.url);
  const calls = [];
  const responses = {};
  const AncialAPI = {
    requestRaw: async endpoint => {
      calls.push(endpoint);
      if (responses[endpoint] instanceof Error) throw responses[endpoint];
      return responses[endpoint];
    },
  };
  for (const method of ['getDialogUnreadResponse', 'getNotificationUnreadResponse']) {
    const source = readFileSync(apiFile, 'utf8');
    const start = source.indexOf(`  static async ${method}<`);
    assert.ok(start >= 0);
    const end = source.indexOf('\n  }\n', start);
    const classSource = 'class Client {\n' + source.slice(start, end + 4) + '\n}';
    const { outputText } = ts.transpileModule(classSource, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    });
    const Client = new Function(outputText + '\nreturn Client;')();
    AncialAPI[method] = Client[method];
  }
  let messages = 0;
  let notifications = 0;
  const fetchCounts = loadSlice(
    navigationFile,
    '    const fetchUnreadCounts = ',
    '    void fetchUnreadCounts();',
    'fetchUnreadCounts',
    {
      AncialAPI,
      setUnreadMessages: count => { messages = count; },
      setUnreadNotifications: count => { notifications = count; },
    },
  );
  const pair = [
    '/messages/GetDialogList.php?count_only=1',
    '/user/Notifications.php?count_only=1&limit=1',
  ];

  responses[pair[0]] = { success: true, data: { unread_count: 12 } };
  responses[pair[1]] = { success: true, data: { unread_count: 8 } };
  await fetchCounts();
  assert.deepEqual(calls.splice(0), pair);
  assert.deepEqual([messages, notifications], [12, 8]);

  responses[pair[0]] = { success: true, data: { dialogs: [{ unread_count: '4' }, { unread_count: 2 }] } };
  responses[pair[1]] = { success: true, data: { notifications: [{ id: 27 }], unread_count: 25 } };
  await fetchCounts();
  assert.deepEqual(calls.splice(0), pair, 'old servers do not trigger a second request');
  assert.deepEqual([messages, notifications], [6, 25]);

  responses[pair[0]] = new Error('offline');
  responses[pair[1]] = { success: true, data: { unread_count: 0 } };
  await fetchCounts();
  assert.deepEqual([messages, notifications], [6, 0], 'one failed request does not clear a badge or lose the other result');
});
