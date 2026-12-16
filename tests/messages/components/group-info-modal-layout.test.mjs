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
const leaveButton = source.match(/!showLeaveTile \? (<button[^>]+>)/)?.[1];
assert.ok(leaveButton, 'when Leave is not a tile, a separate button must render');
assert.match(leaveButton, /type="button"/);
assert.match(leaveButton, /onClick=\{handleLeaveGroup\}/);
assert.match(leaveButton, /disabled=\{loadingAction\}/);
assert.match(leaveButton, /\bw-full\b/, 'the separate Leave action must stay full width');
assert.match(leaveButton, /\[--glass-tint:var\(--color-red-500\)\]/, 'the Leave action must keep its destructive styling using the shared glass tokens');
assert.match(
  source,
  /lang\?\.settings \|\| 'Настройки'/,
  'the settings action must use the concise localized label',
);
const directSource = readFileSync(new URL('../../../app/messages/components/direct-chat-info-modal.tsx', import.meta.url), 'utf8');
const searchTile = /<ActionTile label=\{lang\?\.chat_search_action \|\| 'Поиск'\} onClick=\{\(\) => setView\('search'\)\}>\s*<Icon name="IC-search"/;
assert.match(source, searchTile, 'group search must be a primary tile and open the existing search view');
assert.match(directSource, searchTile, 'the group search action must match the direct-chat tile');
assert.doesNotMatch(source, /key: 'search'/, 'the section list must not duplicate the search action');
assert.match(source, /view === 'search'[\s\S]*?<DialogSearch/, 'the search tile must continue to open message search');
assert.match(source, /\.\.\.mediaSections/, 'media sections must be included in the group info screen');
assert.doesNotMatch(source, /initialCommunityId\s*\?\s*\[\]\s*:\s*mediaSections/, 'community chats must not hide media sections');

console.log('group info modal layout: ok');
