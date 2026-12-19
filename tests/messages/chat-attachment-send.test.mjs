import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { hasUnreadyChatAttachments } from '../../app/messages/lib/chat-attachment-state.ts';

const filename = new URL('../../app/messages/messages-content.tsx', import.meta.url);

test('attachment upload must finish successfully and provide a positive media ID', () => {
  assert.equal(hasUnreadyChatAttachments([]), false);
  assert.equal(hasUnreadyChatAttachments([{ uploading: false, uploadedMediaId: 4 }]), false);
  for (const attachment of [
    { uploading: true },
    { uploading: false, error: true },
    { uploading: false },
    { uploading: false, uploadedMediaId: 0 },
  ]) {
    assert.equal(hasUnreadyChatAttachments([{ uploading: false, uploadedMediaId: 4 }, attachment]), true);
  }
});

test('pressing Enter or submitting with a failed photo retains the text and all attachments', async () => {
  const code = readFileSync(process.env.ZYPO_MESSAGES_BEFORE ?? filename, 'utf8');
  const source = code.slice(code.indexOf('  const handleMessageSend = '), code.indexOf('  const handleStickerSend = '));
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const attachments = [{ uploading: false, error: true }, { uploading: false, uploadedMediaId: 7 }];
  const calls = [];
  const noop = () => {};
  const state = {
    AncialAPI: { sendMessage: async () => { calls.push('request'); return { msg_id: 15 }; } },
    attachedImages: attachments,
    canUseComposer: true,
    cancelledMessageIdsRef: { current: new Set() },
    composerText: 'Text with two photos',
    currentDialogIdRef: { current: 2 },
    currentUserId: 1,
    dialogSessionRef: { current: 1 },
    escapeHtml: value => value,
    getMessageId: message => message.id,
    hasUnreadyAttachments: hasUnreadyChatAttachments(attachments),
    hasUploadingAttachments: false,
    loadDialogs: noop,
    loadMessagesNewer: noop,
    notify: noop,
    replyingTo: null,
    scrollToLatest: noop,
    setAttachedImages: () => { calls.push('attachments changed'); },
    setComposerText: () => { calls.push('text changed'); },
    setMessages: noop,
    setReplyingTo: noop,
  };
  // Unchecked older code uses preview URLs and sends only the attachment with a media ID.
  for (const attachment of attachments) attachment.previewUrl = '';
  const submit = new Function(...Object.keys(state), compiled + '\nreturn handleMessageSend;')(...Object.values(state));
  await submit();
  assert.deepEqual(calls, []);
});
