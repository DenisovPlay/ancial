import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldShowUncategorizedHeading } from '../../../../app/group/[link]/lib/community-presentation.ts';

const moderationSource = readFileSync(new URL('../../../../app/group/[link]/components/community-moderation.tsx', import.meta.url), 'utf8');
const managementSource = readFileSync(new URL('../../../../app/group/[link]/components/community-manage-modal.tsx', import.meta.url), 'utf8');
const groupPageSource = readFileSync(new URL('../../../../app/group/[link]/group-content.tsx', import.meta.url), 'utf8');
const channelShellSource = readFileSync(new URL('../../../../app/group/[link]/components/community-channel-shell.tsx', import.meta.url), 'utf8');

assert.match(moderationSource, /import \{ Dropdown, DropdownItem \}/, 'member actions must use the shared dropdown');
assert.match(moderationSource, /triggerIcon="IC-more"/, 'member actions need one compact more trigger');
assert.match(moderationSource, /community_member_actions/, 'the actions trigger needs a localized accessible label');
assert.doesNotMatch(moderationSource, /className="flex flex-wrap items-center gap-1\.5"/, 'moderation actions must not stay permanently expanded');

assert.match(managementSource, /visibleManagementTabs\(structure\.permissions\)/, 'navigation must show authorized management sections');
assert.match(managementSource, /const mainMenu = \([\s\S]*?tabs\.map\(\(tab\) => \(\s*<button[\s\S]*?type="button"[\s\S]*?onClick=\{\(\) => selectTab\(tab\)\}/, 'mobile management must use keyboard-reachable menu buttons');
assert.match(managementSource, /\{showSection \? sectionContent : mainMenu\}/, 'mobile management must open a section from the menu');
assert.match(managementSource, /onBack=\{handleBack\}/, 'the modal header must offer back navigation within the menu');

assert.equal(shouldShowUncategorizedHeading(0, 4), false, 'all-uncategorized channel lists need no redundant heading');
assert.equal(shouldShowUncategorizedHeading(2, 2), true, 'mixed channel lists need an uncategorized heading');
assert.equal(shouldShowUncategorizedHeading(2, 0), false, 'lists without uncategorized channels need no heading');

assert.match(groupPageSource, /flag\(groupData\.is_community_member\)/, 'role-only editors must see community channels');
assert.doesNotMatch(groupPageSource, /groupData\.public_chats\?\.length/, 'linked channels must not render in a duplicate public-chat block');
assert.doesNotMatch(
  groupPageSource,
  /<div className="flex flex-col md:flex-row gap-3 items-center shrink-0">\s*\{isAuthenticated/,
  'guest pages must not render an empty action wrapper',
);
assert.match(channelShellSource, /AncialAPI\.joinPublicChat/, 'community channels must join before navigation');
assert.match(channelShellSource, /result\.status === 'requested'/, 'request-only channels must stay on the community page');
assert.doesNotMatch(channelShellSource, /channel\.channel_type === 'voice'/, 'all channels must open messages');
assert.doesNotMatch(channelShellSource, /CommunityChannelView/, 'community pages must not duplicate the selected channel in a detail card');
assert.match(channelShellSource, /onSelect=\{openChannel\}/, 'compact channel rows must perform the existing join-and-open flow directly');
assert.match(managementSource, /width=\{isDesktop \? 'lg' : 'md'\}/, 'desktop management must use a wider shared modal workspace');
assert.match(managementSource, /import Modal from/, 'community management must use the shared modal shell');
assert.match(managementSource, /\{isDesktop \? \(\s*<>\s*<aside[\s\S]*?onClick=\{\(\) => selectTab\(tab\)\}/, 'desktop management must keep the navigation rail available');
assert.match(managementSource, /managementView/, 'management tools must open as internal workspaces');
assert.match(groupPageSource, /initialTab="community"/, 'edit must open unified management on community tab');
assert.match(groupPageSource, /<CommunityManageModal/, 'page must own unified management modal');
assert.doesNotMatch(groupPageSource, /isEditModalOpen/, 'legacy edit modal state must be removed');
assert.doesNotMatch(channelShellSource, /CommunityManageModal/, 'channel shell must not own management UI');
assert.doesNotMatch(channelShellSource, /community_channel_manage/, 'channel block must not render manage button');
assert.match(managementSource, /resolvedActiveTab === 'community'/, 'management modal must render only an authorized community settings tab');

console.log('community management UI: ok');
