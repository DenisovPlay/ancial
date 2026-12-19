type AttachmentUpload = { uploading: boolean; error?: boolean; uploadedMediaId?: number };

/** An upload without a confirmed media ID must never be silently omitted when sending. */
export function hasUnreadyChatAttachments(attachments: readonly AttachmentUpload[]) {
  return attachments.some(attachment =>
    attachment.uploading || attachment.error || !(Number(attachment.uploadedMediaId) > 0)
  );
}
