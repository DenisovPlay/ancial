type AuthorId = number | string | null | undefined;

type ReplyAuthor = {
  name?: string | null;
  fname?: string | null;
  lname?: string | null;
  username?: string | null;
};

type ReplyAuthorLabels = {
  own: string;
  participant: string;
  direct: string;
};

function positiveId(value: AuthorId) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function quotedMessageAuthorId(
  replyAuthor: AuthorId,
  originalSender: AuthorId,
) {
  return positiveId(originalSender) || positiveId(replyAuthor);
}

function authorName(author: ReplyAuthor | null | undefined) {
  return author?.name?.trim()
    || [author?.fname?.trim(), author?.lname?.trim()].filter(Boolean).join(' ')
    || author?.username?.trim()
    || '';
}

export function resolveReplyAuthorLabel({
  author,
  self,
  isGroup,
  member,
  getCachedMember,
  directUser,
  labels,
}: {
  author: AuthorId;
  self: AuthorId;
  isGroup: boolean;
  member?: ReplyAuthor | null;
  getCachedMember?: (id: number) => ReplyAuthor | null;
  directUser?: ReplyAuthor | null;
  labels: ReplyAuthorLabels;
}) {
  const id = positiveId(author);
  if (id && id === positiveId(self)) return labels.own;

  // A group's synthetic foreign user can carry the chat title, never a sender name.
  if (isGroup) return id ? authorName(member) || authorName(getCachedMember?.(id)) || labels.participant : labels.participant;

  return directUser?.fname?.trim() || labels.direct;
}
