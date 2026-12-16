import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const messagesSource = readFileSync(new URL('../../../app/messages/messages-content.tsx', import.meta.url), 'utf8');
const groupInfoSource = readFileSync(new URL('../../../app/messages/components/group-info-modal.tsx', import.meta.url), 'utf8');
const sharedSource = readFileSync(new URL('../../../app/messages/lib/messages-shared.tsx', import.meta.url), 'utf8');

assert.match(sharedSource, /community_link\?: string \| null/, 'dialog metadata must type the community handle');
assert.match(messagesSource, /linkedCommunityPath\(selectedDialog \? selectedDialog\.community_link : dialogListItem\?\.community_link\)/, 'the chat must read the linked community from its metadata');
assert.match(messagesSource, /onOpenCommunity=\{communityPath \? \(\) => \{\s*setGroupInfoModalOpen\(false\);\s*router\.push\(communityPath\);\s*\} : undefined\}/, 'the action must navigate to a linked community and leave group info');
assert.match(groupInfoSource, /onOpenCommunity \? \[\{[^\n]+key: 'community', label: lang\?\.open_community/, 'group info must show a localized action only when navigation is available');
assert.match(groupInfoSource, /if \(key === 'community'\) onOpenCommunity\?\.\(\);/, 'selecting the community row must invoke its navigation');

console.log('community dialog menu: ok');
