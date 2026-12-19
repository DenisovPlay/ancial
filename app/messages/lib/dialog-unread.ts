import type { DialogListItem } from './messages-shared';

export function markDialogRead(dialogs: DialogListItem[], matches: (dialog: DialogListItem) => boolean) {
  let unread = 0;
  const next = dialogs.map((dialog) => {
    if (!matches(dialog)) return dialog;
    const count = Number(dialog.unread_count ?? dialog.unread ?? 0);
    if (!(count > 0)) return dialog;
    unread += count;
    return { ...dialog, unread_count: 0, unread: 0, status: 1 };
  });
  return { dialogs: unread > 0 ? next : dialogs, unread };
}
