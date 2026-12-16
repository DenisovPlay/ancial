import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const channelSource = readFileSync(new URL('../../../../app/group/[link]/components/community-channel-editor.tsx', import.meta.url), 'utf8');
const roleSource = readFileSync(new URL('../../../../app/group/[link]/components/community-role-editor.tsx', import.meta.url), 'utf8');
const ruLocale = readFileSync(new URL('../../../../app/locales/ru.ts', import.meta.url), 'utf8');
const enLocale = readFileSync(new URL('../../../../app/locales/en.ts', import.meta.url), 'utf8');

assert.match(channelSource, /grid-cols-3/, 'the overview must offer three compact channel actions');
assert.match(channelSource, /<Button[^>]+onClick=\{openCreate\}[^>]*>.*community_btn_channel/, 'the overview must create channels');
assert.match(channelSource, /onOpenView\('categories'\)/, 'the overview must open category management');
assert.match(channelSource, /onOpenView\('channel_permissions'\)/, 'the overview must open channel permissions');
assert.match(channelSource, /<button[^>]+onClick=\{\(\) => openEdit\(channel\)\}/, 'channel rows must open their editor');
assert.match(channelSource, /<IconButton icon="IC-trash" label=\{lang\?\.delete[^\n]+kind: 'channel'/, 'channel deletion needs a labeled control');
assert.match(channelSource, /placeholder=\{lang\?\.community_category_name\}/);
assert.match(channelSource, /disabled=\{!categoryName\.trim\(\)\} onClick=\{\(\) => void createCategory\(\)\}/, 'category creation must reject blank names');
assert.match(channelSource, /<Icon name="IC-plus"/);
assert.match(channelSource, /<IconButton icon="IC-trash" label=\{lang\?\.delete[^\n]+kind: 'category'/, 'category deletion needs a labeled control');
assert.match(channelSource, /<Select ariaLabel=\{lang\?\.community_select_channel[^\n]+setOverrideDialogId/, 'the permission editor must bind an accessible channel selector');
assert.match(channelSource, /<Select ariaLabel=\{lang\?\.community_select_role[^\n]+setOverrideRoleId/, 'the permission editor must bind an accessible role selector');

assert.match(roleSource, /<Button onClick=\{openCreate\}>\{lang\?\.community_create_role\}/, 'the overview must expose role creation');
assert.match(roleSource, /manageable \? \(\s*<button[^>]+onClick=\{\(\) => openEdit\(role\)\}/, 'only manageable roles open the editor');
assert.match(roleSource, /editingRole && !editingRole\.is_system/, 'the edit view must protect system roles');
assert.match(roleSource, /<Button variant="danger" onClick=\{\(\) => setPendingRoleId\(editingRole\.id\)\}/, 'the role edit view must offer deletion');
assert.match(roleSource, /<ConfirmDeleteModal[^\n]+onConfirm=\{confirmDeleteRole\}/, 'deletion must require confirmation');
assert.match(roleSource, /<TextInput label=\{lang\?\.community_role_name\}/);
assert.match(roleSource, /<input type="color" aria-label=\{lang\?\.community_role_color/);
assert.match(roleSource, /<label[^\n]+focus-within:ring-purple-400/, 'the visually hidden color input must have a visible focus marker');
assert.match(roleSource, /style=\{\{ backgroundColor: color \}\}/, 'the color picker must show the selected color');

assert.match(ruLocale, /"community_category_name": "Название категории"/);
assert.match(ruLocale, /"community_role_color": "Цвет роли"/);
assert.match(enLocale, /"community_category_name": "Category name"/);
assert.match(enLocale, /"community_role_color": "Role color"/);

console.log('community management controls: ok');
