'use client';

import React, { memo, useMemo, useRef, useState } from 'react';
import ZippyEmptyState from '../../components/zippy-empty-state';
import YandexRtb, { YANDEX_RTB_ENABLED } from '../../components/yandex-rtb';
import AccountName from '../../components/account-name';
import AppImage from '../../components/app-image';
import { PresenceCoverBadge } from '../../components/presence-activity';
import { useDragScroll } from '../../hooks/useDragScroll';
import { listFilterTabClass } from '../../lib/list-filter-tab';
import { isPresenceOnline, usePresences } from '../../lib/presence';
import { formatRelativeTime } from '../../lib/time';
import { useDialogDraftPreviews } from '../lib/use-dialog-draft-previews';
import { DesktopChatCreateButton, isChatCreateVisibleAtScroll, MobileChatCreateButton } from './chat-create-button';
import DialogSwipeRow, { MutedBell } from './dialog-swipe-row';
import {
  cn,
  decodeText,
  EMPTY_DIALOGS_IMAGE,
  FALLBACK_AVATAR,
  formatDialogPreview,
  getDialogPreviewStatusIconName,
  Icon,
  isOnline,
  normalizeAssetUrl,
  normalizeHash,
  normalizeText,
  toNumber,
  type DialogListItem,
  type LangMap,
} from '../lib/messages-shared';

function getDialogCounterpartId(dialog: DialogListItem, myId: number) {
  const creatorId = toNumber(dialog.creator_id);
  return creatorId === myId ? toNumber(dialog.recipient_id) : creatorId;
}

interface DialogsSidebarProps {
  dialogs: DialogListItem[];
  dialogsLoading: boolean;
  dialogsError: string;
  routeHash: string;
  paramsHash: string;
  currentUserId: number;
  isAuthenticated: boolean;
  isClient: boolean;
  isDesktop: boolean;
  isPulsePlayerActive: boolean;
  lang: LangMap;
  onOpenDialog: (dialogHash: string) => void;
  onUpdateDialogPref: (dialog: DialogListItem, action: 'mute' | 'unmute' | 'pin' | 'unpin') => void;
  onRetryLoadDialogs: () => void;
  onOpenCreateGroup: () => void;
}

function DialogsSidebar({
  dialogs,
  dialogsLoading,
  dialogsError,
  routeHash,
  paramsHash,
  currentUserId,
  isAuthenticated,
  isClient,
  isDesktop,
  isPulsePlayerActive,
  lang,
  onOpenDialog,
  onUpdateDialogPref,
  onRetryLoadDialogs,
  onOpenCreateGroup,
}: DialogsSidebarProps) {
  const [dialogSearchQuery, setDialogSearchQuery] = useState('');
  const [dialogFilter, setDialogFilter] = useState<'all' | 'unread' | 'direct' | 'group'>('all');
  const filterTabsRef = useDragScroll({ speed: 2 });
  const [isDesktopPlusVisible, setIsDesktopPlusVisible] = useState(true);
  const lastDialogsScrollTopRef = useRef(0);

  const unreadDialogsCount = useMemo(
    () => dialogs.filter((dialog) => Number(dialog.unread_count ?? dialog.unread ?? 0) > 0).length,
    [dialogs],
  );

  const filteredDialogs = useMemo(() => {
    const byTab = dialogs.filter((dialog) => {
      if (dialogFilter === 'unread') {
        return Number(dialog.unread_count ?? dialog.unread ?? 0) > 0;
      }
      if (dialogFilter === 'direct') {
        return dialog.type !== 'group';
      }
      if (dialogFilter === 'group') {
        return dialog.type === 'group';
      }
      return true;
    });

    if (!dialogSearchQuery.trim()) return byTab;
    const q = dialogSearchQuery.toLowerCase().trim();
    return byTab.filter((dialog) => {
      const saved = currentUserId > 0 && Number(dialog.creator_id) === currentUserId && Number(dialog.recipient_id) === currentUserId;
      const dialogName = (saved ? (lang?.saved_messages || 'Избранное') : decodeText(dialog.Uname) || '').toLowerCase();
      const username = (dialog.username || '').toLowerCase();
      const title = (dialog.title || '').toLowerCase();
      const msg = (dialog.Mmessage || '').toLowerCase();
      return dialogName.includes(q) || username.includes(q) || title.includes(q) || msg.includes(q);
    });
  }, [dialogs, dialogFilter, dialogSearchQuery, currentUserId, lang]);

  // Декодирование HTML выполняется только для видимого списка диалогов, не на каждый ввод в чате.
  const previews = useMemo(
    () => (isClient ? filteredDialogs.map((dialog) => formatDialogPreview(dialog.Mmessage, lang)) : []),
    [filteredDialogs, isClient, lang],
  );

  const counterpartIds = useMemo(
    () => dialogs
      .filter((dialog) => dialog.type !== 'group')
      .map((dialog) => getDialogCounterpartId(dialog, currentUserId)),
    [dialogs, currentUserId],
  );
  const dialogPresences = usePresences(counterpartIds);
  const dialogDraftPreviews = useDialogDraftPreviews(isAuthenticated);

  const handleDialogsScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (!isDesktop) return;
    const top = Math.max(0, event.currentTarget.scrollTop);
    const before = lastDialogsScrollTopRef.current;
    lastDialogsScrollTopRef.current = top;
    setIsDesktopPlusVisible((visible) => isChatCreateVisibleAtScroll(top, before, visible));
  };

  return (
    <div
      id="dialogs-pane"
      className="flex h-full w-full max-w-3xl flex-col transition-[max-width,padding] ease-[ease] duration-300 lg:max-w-sm lg:flex-none lg:py-3"
    >
      <div className="flex flex-col h-full w-full lg:glass-panel lg:[--glass-blur:16px] lg:shadow lg:rounded-3xl lg:overflow-hidden lg:border lg:border-zinc-600/30 relative">
        <span className="w-full px-3 pb-0 pt-3 text-3xl font-extralight lg:hidden">
          {lang?.chats || 'Чаты'}
        </span>

        <div
          id="dialog-list-container"
          onScroll={handleDialogsScroll}
          className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto"
        >
          <div className="z-[30] px-3 pt-3 pb-0 md:pb-3 lg:pb-0 sticky top-0 bg-gradient-to-b from-black via-black/90 to-transparent">
            <div className="glass-input [--glass-sat:2] flex items-center justify-center border border-zinc-600/30 rounded-full w-full p-1 h-12 z-[11]">
              <input
                className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
                aria-label={lang?.search_chats_placeholder || 'Поиск диалогов'}
                placeholder={lang?.search_chats_placeholder || 'Поиск диалогов...'}
                type="text"
                value={dialogSearchQuery}
                onChange={(e) => setDialogSearchQuery(e.target.value)}
              />
              <span aria-hidden="true" className="shrink-0 w-10 h-10 flex items-center justify-center">
                <Icon name="IC-search" className="inline w-8 h-8 fill-white" />
              </span>
            </div>
            <div
              ref={filterTabsRef}
              className="drag-scroll no-scrollbar -mx-3 mt-3 flex items-center gap-3 overflow-x-auto px-3"
            >
              {(
                [
                  { id: 'all', label: lang?.chats_filter_all || 'Все', count: 0 },
                  { id: 'unread', label: lang?.chats_filter_unread || 'Непрочитанные', count: unreadDialogsCount },
                  { id: 'direct', label: lang?.chats_filter_direct || 'Личные', count: 0 },
                  { id: 'group', label: lang?.chats_filter_groups || 'Группы', count: 0 },
                ] as const
              ).map((tabItem) => {
                const isActive = dialogFilter === tabItem.id;
                return (
                  <button
                    key={tabItem.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setDialogFilter(tabItem.id)}
                    className={listFilterTabClass(isActive, 'compact')}
                  >
                    <span>{tabItem.label}</span>
                    {tabItem.count > 0 ? (
                      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-purple-500 px-1 text-xs font-medium tabular-nums leading-none text-white">
                        {tabItem.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:bg-zinc-900 md:rounded-3xl md:border md:border-zinc-600/30 md:overflow-hidden lg:overflow-visible lg:bg-transparent lg:rounded-none lg:border-0 lg:border-transparent relative flex min-h-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1 flex-col">
              {dialogsLoading && dialogs.length === 0 ? (
                <div className="flex flex-col w-full">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 w-full animate-pulse">
                      <div className="h-16 w-16 shrink-0 rounded-full bg-zinc-800 shadow" />
                      <div className="flex min-w-0 flex-1 flex-col gap-2 justify-center">
                        <div className="h-4 w-1/2 rounded-full bg-zinc-800" />
                        <div className="h-3 w-3/4 rounded-full bg-zinc-800" />
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2 justify-center">
                        <div className="h-3 w-10 rounded-full bg-zinc-800" />
                        <div className="h-5 w-5 rounded-full bg-zinc-800" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : dialogsError && dialogs.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-3 py-6 text-center">
                  <AppImage
                    skeleton={false}
                    width={160}
                    height={160}
                    src="/img/status/sponge.webp"
                    alt=""
                    className="mb-3 h-40 w-40 object-contain"
                  />
                  <span className="text-lg text-zinc-200">
                    {lang?.connection_lost || 'Связь потеряна!'}
                  </span>
                  <span className="text-zinc-400">
                    {lang?.refresh_page || 'Попробуйте обновить страницу'}
                  </span>
                  <span className="mt-1 text-xs text-zinc-500">{dialogsError}</span>
                  <button
                    type="button"
                    onClick={onRetryLoadDialogs}
                    className="mt-3 rounded-full border border-zinc-600/30 bg-purple-500 px-4 py-2 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95"
                  >
                    {lang?.try_again || 'Попробовать ещё'}
                  </button>
                </div>
              ) : dialogs.length === 0 ? (
                <ZippyEmptyState
                  image={EMPTY_DIALOGS_IMAGE}
                  title={lang?.emptycomments || 'Пока ничего нет'}
                  description={lang?.emptymessagesdesc || 'Здесь появятся ваши диалоги'}
                  className="flex-1"
                />
              ) : (
                <>
                  {filteredDialogs.length === 0 ? (
                    <ZippyEmptyState
                      image={EMPTY_DIALOGS_IMAGE}
                      title={dialogSearchQuery.trim() ? (lang?.search_not_found || 'Ничего не найдено') : (lang?.chats_filter_empty || 'В этой категории пока пусто')}
                      description={dialogSearchQuery.trim() ? (lang?.try_another_search || 'Попробуйте изменить поисковый запрос') : undefined}
                      className="flex-1"
                    />
                  ) : (
                    filteredDialogs.map((dialog, index) => {
                      const dialogHash = normalizeHash(dialog.hash);
                      const active = dialogHash === routeHash;
                      const preview = previews[index] ?? '';
                      const isSaved = currentUserId > 0 && Number(dialog.creator_id) === currentUserId && Number(dialog.recipient_id) === currentUserId;
                      const dialogName = isSaved ? (lang?.saved_messages || 'Избранное') : decodeText(dialog.Uname);
                      const previewStatusIcon = getDialogPreviewStatusIconName(dialog.Mstatus);
                      const isMyLastMessage = Boolean(
                        dialog.Mmessage?.startsWith(lang?.you || 'Вы:') ||
                        dialog.Mmessage?.startsWith('Вы:') ||
                        dialog.Mmessage?.startsWith('You:')
                      );
                      const unreadCount = Number(dialog.unread_count || 0);
                      const counterpartPresence = dialog.type === 'group' || isSaved
                        ? undefined
                        : dialogPresences[getDialogCounterpartId(dialog, currentUserId)];

                      return (
                        <React.Fragment key={dialogHash || String(dialog.id)}>
                          {YANDEX_RTB_ENABLED && (index + 1) % 6 === 0 && (
                            <div className="">
                              <YandexRtb className="w-full rounded-3xl" />
                            </div>
                          )}
                          <DialogSwipeRow
                            labels={{
                              mute: lang?.dialog_mute || 'Без звука',
                              pin: lang?.dialog_pin || 'Закрепить',
                              unmute: lang?.dialog_unmute || 'Включить звук',
                              unpin: lang?.dialog_unpin || 'Открепить',
                            }}
                            muted={Boolean(dialog.muted)}
                            onMute={isSaved ? undefined : () => onUpdateDialogPref(dialog, dialog.muted ? 'unmute' : 'mute')}
                            onPin={() => onUpdateDialogPref(dialog, dialog.pinned_at ? 'unpin' : 'pin')}
                            pinned={Boolean(dialog.pinned_at)}
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDialog(dialogHash)}
                              className={cn(
                                'w-full cursor-pointer flex items-center gap-3 p-3 text-left duration-300 hover:bg-zinc-800 active:scale-95 active:rounded-3xl',
                                active && 'bg-zinc-800/90',
                              )}
                            >
                              <div className="relative shrink-0">
                                {isSaved ? (
                                  <span className="flex h-16 w-16 items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500/20 shadow">
                                    <Icon name="IC-bookmark-filled" className="h-7 w-7 fill-purple-300" />
                                  </span>
                                ) : (
                                  <AppImage
                                    width={64}
                                    height={64}
                                    fallbackSrc={FALLBACK_AVATAR}
                                    className={cn(
                                      'h-16 w-16 rounded-full object-cover shadow',
                                      (isPresenceOnline(counterpartPresence) || isOnline(dialog.Ulastonline)) && 'ring-2 ring-lime-500',
                                    )}
                                    src={normalizeAssetUrl(dialog.Uimg, FALLBACK_AVATAR)}
                                    alt={dialogName || 'Dialog avatar'}
                                  />
                                )}
                                <PresenceCoverBadge presence={counterpartPresence} className="absolute bottom-0 left-0" />
                                {dialog.type === 'group' && dialog.community_img ? (
                                  <AppImage
                                    width={24}
                                    height={24}
                                    fallbackSrc={FALLBACK_AVATAR}
                                    className="absolute bottom-0 right-0 h-6 w-6 rounded-full border border-zinc-900 bg-zinc-900 object-cover shadow"
                                    src={normalizeAssetUrl(dialog.community_img, FALLBACK_AVATAR)}
                                    alt={dialog.community_name || ''}
                                  />
                                ) : null}
                              </div>

                              <div className="flex min-w-0 flex-1 flex-col">
                                <AccountName
                                  as="span"
                                  user={{
                                    name: dialogName,
                                    verify: isSaved ? 0 : dialog.Uverify,
                                    badges: isSaved ? undefined : dialog.Ubadges,
                                  }}
                                  nameClassName="text-base font-medium text-zinc-100 lg:text-lg"
                                  className="truncate flex"
                                />
                                <span className="truncate text-sm text-zinc-300 lg:text-base">
                                  {dialogDraftPreviews[String(dialog.id)] ? (
                                    <>
                                      <span className="text-purple-400">{lang?.draft_label || 'Черновик:'}</span>{' '}
                                      {dialogDraftPreviews[String(dialog.id)]}
                                    </>
                                  ) : (
                                    preview || (isSaved ? (lang?.saved_messages_empty || 'Сохраните на память') : (lang?.write_message || 'Напишите сообщение'))
                                  )}
                                </span>
                              </div>

                              <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-zinc-400 lg:text-sm">
                                <span className="flex items-center gap-1.5">
                                  {dialog.muted && !isSaved ? <MutedBell className="h-4 w-4" /> : null}
                                  {dialog.pinned_at ? <Icon name="IC-pin" className="h-4 w-4 fill-zinc-400" /> : null}
                                  {formatRelativeTime(dialog.Mtime, lang, normalizeText(dialog.Mtime))}
                                </span>
                                {isMyLastMessage ? (
                                  <Icon
                                    name={previewStatusIcon}
                                    className={cn(
                                      'h-5 w-5',
                                      String(dialog.Mstatus ?? '0') === '0'
                                        ? 'fill-white'
                                        : 'fill-purple-500',
                                    )}
                                  />
                                ) : unreadCount > 0 ? (
                                  <span className={cn('flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold text-white shadow', dialog.muted ? 'bg-zinc-600' : 'bg-purple-500')}>
                                    {unreadCount > 99 ? '99+' : unreadCount}
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          </DialogSwipeRow>
                        </React.Fragment>
                      );
                    })
                  )}

                  {filteredDialogs.length > 0 ? (
                    <div className={cn('lg:pb-20', isPulsePlayerActive ? 'pb-56' : 'pb-36')} />
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>

        <DesktopChatCreateButton
          visible={isDesktopPlusVisible}
          label={lang?.create_group || 'Создать групповой чат'}
          onClick={onOpenCreateGroup}
        />
        {!routeHash && !paramsHash && (
          <MobileChatCreateButton
            playerActive={isPulsePlayerActive}
            label={lang?.create_group || 'Создать групповой чат'}
            onClick={onOpenCreateGroup}
          />
        )}
      </div>
    </div>
  );
}

export default memo(DialogsSidebar);
