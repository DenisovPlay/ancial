import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../../../app/messages/components/group-info-modal.tsx', import.meta.url),
  'utf8',
);

assert.match(
  source,
  /canManageInvites/,
  'invite controls must depend on the invite permission returned by the backend',
);
assert.match(
  source,
  /access\.canManageInvites && Boolean/,
  'cached invite codes must stay hidden unless the backend explicitly grants permission',
);
assert.match(
  source,
  /\{canManageInvites && !showInviteBelow \? \(/,
  'the invite action must not render for members without invite permission',
);
assert.match(
  source,
  /!showLeaveTile \? <button[\s\S]{0,200}onClick=\{handleLeaveGroup\}[\s\S]{0,200}bg-red-500\/15/,
  'when Leave is not a tile, it must remain a full-width red button',
);
assert.match(
  source,
  /lang\?\.settings \|\| 'Настройки'/,
  'the settings action must use the concise localized label',
);
assert.match(source, /\.\.\.mediaSections/, 'media sections must be included in the group info screen');
assert.doesNotMatch(source, /initialCommunityId\s*\?\s*\[\]\s*:\s*mediaSections/, 'community chats must not hide media sections');

console.log('group info modal layout: ok');
