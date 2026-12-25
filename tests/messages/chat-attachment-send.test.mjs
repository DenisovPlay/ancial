import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { hasUnreadyChatAttachments } from '../../app/messages/lib/chat-attachment-state.ts';

const filename = new URL('../../app/messages/messages-content.tsx', import.meta.url);
const composerFilename = new URL('../../app/messages/components/chat-composer.tsx', import.meta.url);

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
  const source = code.slice(code.indexOf('  const handleMessageSend = '), code.indexOf('  const transmitChatMessage = '));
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
    transmitChatMessage: () => { calls.push('request'); },
  };
  // Unchecked older code uses preview URLs and sends only the attachment with a media ID.
  for (const attachment of attachments) attachment.previewUrl = '';
  const submit = new Function(...Object.keys(state), compiled + '\nreturn handleMessageSend;')(...Object.values(state));
  const sent = await submit('Text with two photos');
  assert.equal(sent, false);
  assert.deepEqual(calls, []);
});

test('desktop Enter queues a ready photo without text through the same send routine as the button', async () => {
  const code = readFileSync(filename, 'utf8');
  const composerCode = readFileSync(composerFilename, 'utf8');
  const keyDown = composerCode.slice(composerCode.indexOf('onKeyDown={(event) => {'), composerCode.indexOf('aria-label={lang?.message ||', composerCode.indexOf('onKeyDown={(event) => {'))).trim();
  const sendRoutine = code.slice(code.indexOf('  const handleMessageSend = '), code.indexOf('  const transmitChatMessage = '));
  const canSubmit = code.match(/const canSubmitComposer = [^;]+;/)[0];
  const compile = ts.transpileModule(`${canSubmit}
${sendRoutine}
const submitCurrent = (event) => { event?.preventDefault(); if (handleMessageSend(composerText)) setComposerText(''); };
const onKeyDown = ${keyDown.slice('onKeyDown={'.length, -1)};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const ready = { uploading: false, uploadedMediaId: 62, uploadedUrl: '/63.webp', previewUrl: '' };

  async function press({ attachments = [ready], text = '', key = 'Enter', shiftKey = false, composing = false, mobile = false, allowed = true, dialog = true } = {}) {
    const requests = [];
    let prevented = false;
    const noop = () => {};
    const state = {
      selectedDialog: dialog ? { id: 2 } : null,
      attachedImages: attachments,
      canUseComposer: allowed,
      composerText: text,
      currentDialogIdRef: { current: dialog ? 2 : 0 },
      currentUserId: 1,
      hasUnreadyAttachments: hasUnreadyChatAttachments(attachments),
      allocateChatSendIdentity: () => ({ id: 1700000000000, token: 'test-token', timestamp: '2026-12-20' }),
      lastLocalSendId: { current: 0 },
      escapeHtml: value => value,
      notify: noop,
      replyingTo: null,
      scrollToLatest: noop,
      setAttachedImages: noop,
      setComposerText: noop,
      setReplyingTo: noop,
      transmitChatMessage: async entry => requests.push(entry),
      window: { matchMedia: () => ({ matches: mobile }) },
    };
    const handleKey = new Function(...Object.keys(state), compile + '\nreturn onKeyDown;')(...Object.values(state));
    await handleKey({ key, shiftKey, nativeEvent: { isComposing: composing }, preventDefault: () => { prevented = true; } });
    return { requests, prevented };
  }

  const { requests, prevented } = await press();
  assert.equal(prevented, true);
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].payload, { di_id: 2, message: '', media_ids: [62], client_token: 'test-token' });
  assert.equal(requests[0].optimistic.type, 1);
  for (const nonSending of [
    { attachments: [] },
    { attachments: [{ ...ready, uploading: true }] },
    { attachments: [{ ...ready, error: true }], text: 'Retain this text' },
    { allowed: false },
    { dialog: false },
  ]) assert.deepEqual(await press(nonSending), { requests: [], prevented: true });
  for (const keepNewline of [{ mobile: true }, { shiftKey: true }, { composing: true }, { key: 'Tab' }]) {
    assert.deepEqual(await press(keepNewline), { requests: [], prevented: false });
  }
  assert.match(composerCode, /type="submit"\s+disabled=\{!canSubmitComposer\}/);
});
