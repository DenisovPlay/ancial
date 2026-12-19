'use client';

import { useMemo, useState } from 'react';

import AppImage from '../../components/app-image';
import Modal from '../../components/modal';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/cn';
import {
  decodeText,
  FALLBACK_AVATAR,
  normalizeAssetUrl,
  toNumber,
  type DialogListItem,
} from '../lib/messages-shared';

interface ForwardMessageModalProps {
  isOpen: boolean;
  dialogs: DialogListItem[];
  currentUserId: number;
  onClose: () => void;
  onForwardTo: (targetDialogId: number) => Promise<void>;
}

export default function ForwardMessageModal({
  isOpen,
  dialogs,
  currentUserId,
  onClose,
  onForwardTo,
}: ForwardMessageModalProps) {
  const { lang } = useAuth();
  const [query, setQuery] = useState('');
  const [sendingDialogId, setSendingDialogId] = useState<number | null>(null);

  const isSavedDialog = (dialog: DialogListItem) =>
    currentUserId > 0 &&
    Number(dialog.creator_id) === currentUserId &&
    Number(dialog.recipient_id) === currentUserId;

  const filteredDialogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = dialogs.filter((dialog) => {
      if (!q) return true;
      const saved = isSavedDialog(dialog);
      const name = (saved ? (lang?.saved_messages || 'Избранное') : decodeText(dialog.Uname || dialog.title) || '').toLowerCase();
      const username = (dialog.username || '').toLowerCase();
      return name.includes(q) || username.includes(q);
    });

    // «Избранное» поднимаем на самый верх для быстрого доступа
    const savedList = list.filter((d) => isSavedDialog(d));
    const rest = list.filter((d) => !isSavedDialog(d));
    return [...savedList, ...rest];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogs, query, currentUserId, lang]);

  const handleClose = () => {
    if (sendingDialogId !== null) return;
    setQuery('');
    onClose();
  };

  const handleSelect = async (dialog: DialogListItem) => {
    const targetId = toNumber(dialog.id);
    if (!targetId || sendingDialogId !== null) return;
    setSendingDialogId(targetId);
    try {
      await onForwardTo(targetId);
      setQuery('');
    } finally {
      setSendingDialogId(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={lang?.forward_choose_chat || 'Переслать в чат'}
    >
      <div className="flex flex-col">
        {/* Поиск по диалогам поверх списка (список уходит под него при скролле) */}
        <div className="relative z-[30] -mx-3 px-3 pb-3">
          <div className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.9] [--glass-sat:2] flex h-12 w-full items-center justify-center rounded-full border border-zinc-600/30 p-1">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={lang?.search_chats_placeholder || 'Поиск диалогов...'}
              aria-label={lang?.search_chats_placeholder || 'Поиск диалогов'}
              className="w-full border-0 bg-transparent pl-3 text-white placeholder-zinc-500 focus:border-0 focus:outline-0 focus:ring-0"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={lang?.clear || 'Очистить'}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
              >
                <Icon name="IC-times" className="h-5 w-5 fill-zinc-300" />
              </button>
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                <Icon name="IC-search" className="h-7 w-7 fill-zinc-400" />
              </span>
            )}
          </div>
        </div>

        {/* Список диалогов */}
        <div className="-mx-3 -mt-12 -mb-3 flex max-h-80 flex-col overflow-y-auto px-3 pt-12 pb-3">
          {filteredDialogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 p-6 text-center text-zinc-400">
              <Icon name="IC-search" className="h-10 w-10 fill-zinc-600" />
              <span className="text-sm text-zinc-300">
                {lang?.search_not_found || 'Ничего не найдено'}
              </span>
            </div>
          ) : (
            filteredDialogs.map((dialog) => {
              const saved = isSavedDialog(dialog);
              const isGroup = dialog.type === 'group';
              const targetId = toNumber(dialog.id);
              const isSendingThis = sendingDialogId === targetId;
              const name = saved
                ? (lang?.saved_messages || 'Избранное')
                : decodeText(dialog.Uname || dialog.title) || (lang?.group_chat || 'Чат');
              const subtitle = saved
                ? (lang?.saved_messages_description || 'Заметки и файлы для себя')
                : isGroup
                  ? (lang?.group_chat || 'Групповой чат')
                  : dialog.username
                    ? `@${dialog.username}`
                    : '';

              return (
                <button
                  key={String(dialog.id)}
                  type="button"
                  disabled={sendingDialogId !== null}
                  onClick={() => void handleSelect(dialog)}
                  className={cn(
                    'group flex w-full shrink-0 cursor-pointer items-center justify-between gap-3 rounded-3xl p-3 text-left duration-300 hover:bg-zinc-800/70 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50',
                    isSendingThis && 'bg-zinc-800/80',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {saved ? (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500/20">
                        <Icon name="IC-bookmark-filled" className="h-6 w-6 fill-purple-300" />
                      </span>
                    ) : (
                      <AppImage
                        width={48}
                        height={48}
                        src={normalizeAssetUrl(dialog.Uimg, FALLBACK_AVATAR)}
                        fallbackSrc={FALLBACK_AVATAR}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-full border border-zinc-600/30 object-cover"
                      />
                    )}
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm font-medium text-white">{name}</span>
                      {subtitle ? (
                        <span className="truncate text-xs text-zinc-400">{subtitle}</span>
                      ) : null}
                    </div>
                  </div>

                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent text-zinc-500 transition-[background-color,border-color,color,opacity] ease-[ease] duration-300 group-hover:border-zinc-600/30 group-hover:bg-zinc-800 group-hover:text-white">
                    {isSendingThis ? (
                      <Icon name="IC-loader" className="h-5 w-5 animate-spin fill-purple-400" />
                    ) : (
                      <Icon name="IC-forward" className="h-5 w-5" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
