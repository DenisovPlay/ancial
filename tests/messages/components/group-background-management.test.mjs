import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const modalSource = readFileSync(new URL('../../../app/messages/components/group-info-modal.tsx', import.meta.url), 'utf8');
const messagesSource = readFileSync(new URL('../../../app/messages/messages-content.tsx', import.meta.url), 'utf8');

assert.match(modalSource, /background\?: string/, 'group modal must receive the current shared background');
assert.match(modalSource, /canManageChannel \? \[\{[^\n]+key: 'background'/, 'only authorized users must see the background section');
assert.match(modalSource, /view === 'background' && canManageChannel \? \(\s*<ChatWallpaperPicker/, 'the new wallpaper picker must remain permission-gated');
assert.match(modalSource, /onUploadCustomFile=\{handleBackgroundFileUpload\}/, 'the picker must wire custom upload');
assert.match(modalSource, /onClearAll=\{handleBackgroundClear\}/, 'the picker must wire clear');
assert.match(modalSource, /AncialAPI\.updateDialogBackground<[^\n]+\(dialogId, uploadedUrl\)/, 'an accepted upload must persist on the active dialog');
assert.match(modalSource, /AncialAPI\.updateDialogBackground\(dialogId, ''\)/, 'clear must persist on the active dialog');
assert.match(modalSource, /onGroupUpdated\(\{ background: nextBackground \}\)/, 'upload must report the new shared background');
assert.match(modalSource, /onGroupUpdated\(\{ background: '' \}\)/, 'clear must report an empty shared background');
assert.match(messagesSource, /background=\{dialogBackgroundUrl\}/, 'messages page must pass the active background');
assert.match(messagesSource, /partial\?\.background/, 'messages page must apply background updates immediately');

console.log('group background management: ok');
