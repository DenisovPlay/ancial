import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const messages = readFileSync(new URL('../../app/messages/messages-content.tsx', import.meta.url), 'utf8');
const callPage = readFileSync(new URL('../../app/call/[hash]/call-client.tsx', import.meta.url), 'utf8');

const eligibility = messages.match(/  const isSavedDialog = [\s\S]*?(?=  const dialogTitle)/)?.[0];
const startCall = messages.match(/  const handleStartCall = \(\) => \{[\s\S]*?\n  \};/)?.[0];
assert.ok(eligibility && startCall);
const chatState = new Function('state', `
  const { currentUserId, isGroupDialog, effectiveForeignUser, dialogListItem, blockedDialog,
    routeHash, isPlaying, router, togglePlay } = state;
  const toNumber = Number;
  ${eligibility}
  ${startCall}
  return { canStartDirectCall, handleStartCall };
`);

test('the chat header and action use the same call eligibility', () => {
  assert.match(messages, /\{canStartDirectCall && \(\s*<button\s+id="call-button"/);
  const actions = [];
  const base = {
    currentUserId: 7, isGroupDialog: false, effectiveForeignUser: null,
    dialogListItem: null, blockedDialog: false, routeHash: 'chat', isPlaying: true,
    router: { push: (url) => actions.push(url) }, togglePlay: () => actions.push('pause'),
  };
  for (const state of [
    {},
    { dialogListItem: { creator_id: '7', recipient_id: 7 } },
    { effectiveForeignUser: { id: '7' } },
    { effectiveForeignUser: { id: 8 }, blockedDialog: true },
    { effectiveForeignUser: { id: 8 }, isGroupDialog: true },
  ]) {
    const result = chatState({ ...base, ...state });
    assert.equal(result.canStartDirectCall, false);
    result.handleStartCall();
  }
  assert.deepEqual(actions, []);

  const normal = chatState({ ...base, dialogListItem: { creator_id: 7, recipient_id: 8 } });
  assert.equal(normal.canStartDirectCall, true);
  normal.handleStartCall();
  assert.deepEqual(actions, ['pause', '/call/chat']);
});

test('opening a saved-dialog call link returns to chat without requesting permissions', async () => {
  const loadDialog = callPage.match(/  const loadDialog = async \(\) => \{[\s\S]*?\n  \};/)?.[0];
  assert.ok(loadDialog);
  const run = new Function('resp', 'actions', `
    const hash = 'chat';
    const user = { id: 7 };
    const AncialAPI = { getDialogByHash: async () => resp };
    const router = { replace: (url) => actions.push(url) };
    const setDialogInfo = () => {};
    const setForeignUser = () => {};
    const setErrorMsg = (error) => actions.push(error);
    const setPermissionsModal = () => actions.push('permissions');
    const cUserIdRef = {}, fUserIdRef = {}, isPoliteRef = {};
    ${loadDialog.replace('getDialogByHash<CallDialogResponse>', 'getDialogByHash')}
    return loadDialog();
  `);

  for (const resp of [
    { dialog: {}, foreignUser: { id: '7' } },
    { dialog: { creator_id: 7, recipient_id: '7' }, foreignUser: null },
  ]) {
    const actions = [];
    await run(resp, actions);
    assert.deepEqual(actions, ['/messages/chat']);
  }

  const actions = [];
  await run({ dialog: { creator_id: 7, recipient_id: 8 }, foreignUser: { id: 8 } }, actions);
  assert.deepEqual(actions, ['permissions']);
});
