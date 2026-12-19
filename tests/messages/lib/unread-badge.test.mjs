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
