import assert from 'node:assert/strict';
import test from 'node:test';
import { groupInfoActions, linkedCommunityPath } from '../../../app/messages/lib/group-info-actions.ts';

test('all permission combinations give exactly three available main actions', () => {
  for (const canManageChannel of [false, true]) {
    for (const canManageInvites of [false, true]) {
      for (const canManageJoinRequests of [false, true]) {
        for (const isChatAdmin of [false, true]) {
          const input = { canManageChannel, canManageInvites, canManageJoinRequests, isChatAdmin };
          const result = groupInfoActions(input);
          const count = 1 + Number(canManageChannel) + Number(result.canOpenSettings)
            + Number(canManageInvites && !result.showInviteBelow)
            + Number(result.showMembersTile) + Number(result.showLeaveTile);
          assert.equal(count, 3, JSON.stringify(input));
          assert.ok(!result.showInviteBelow || canManageInvites);
        }
      }
    }
  }
});

test('admin sees edit, settings and sound, with invite below', () => {
  assert.deepEqual(groupInfoActions({ canManageChannel: true, canManageInvites: true, canManageJoinRequests: true, isChatAdmin: true }), {
    canOpenSettings: true, showInviteBelow: true, showLeaveTile: false, showMembersTile: false,
  });
});

test('member without privileges sees sound, members and leave', () => {
  assert.deepEqual(groupInfoActions({ canManageChannel: false, canManageInvites: false, canManageJoinRequests: false, isChatAdmin: false }), {
    canOpenSettings: false, showInviteBelow: false, showLeaveTile: true, showMembersTile: true,
  });
});

test('linked community navigation stays on one internal route segment', () => {
  assert.equal(linkedCommunityPath('  night-sky  '), '/group/night-sky');
  assert.equal(linkedCommunityPath('some/group?#'), '/group/some%2Fgroup%3F%23');
  assert.equal(linkedCommunityPath('сообщество'), '/group/%D1%81%D0%BE%D0%BE%D0%B1%D1%89%D0%B5%D1%81%D1%82%D0%B2%D0%BE');
  for (const handle of [null, undefined, ' ', '.', '..']) assert.equal(linkedCommunityPath(handle), null);
});
