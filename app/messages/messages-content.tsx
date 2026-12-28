'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { AnimatePresence, m } from 'framer-motion';
import { TypingBubble } from './components/typing-bubble';
import { useIsClient } from '../lib/use-is-client';
import { useChatWindow } from './lib/use-chat-window';
import { linkedCommunityPath } from './lib/group-info-actions';
import ChatComposer, { type AttachedChatImage, type ChatComposerHandle } from './components/chat-composer';
import DialogsSidebar from './components/dialogs-sidebar';
import ChatCelebrationOverlay, { type ActiveChatCelebration } from './components/chat-celebration-overlay';
import { detectChatCelebration } from './lib/celebration-effects';
import { hasUnreadyChatAttachments } from './lib/chat-attachment-state';
import { quotedMessageAuthorId, resolveReplyAuthorLabel } from './lib/reply-author';
import { markDialogRead } from './lib/dialog-unread';
import { allocateChatSendIdentity, confirmedChatSendTokens, readChatOutbox, visibleChatOutbox, writeChatOutbox, type QueuedChatSend } from './lib/chat-outbox';

import Modal from '../components/modal';
import { useAuth } from '../context/AuthContext';
import { useAppearanceMotion } from '../lib/use-appearance';
import { useNotification } from '../context/NotificationContext';
import { usePulsePlayer } from '../context/PulsePlayerContext';
import { setMiniPlayerSlot } from '../pulse/player/mini-player-slot';
import MarqueeText from '../components/marquee-text';
import { useUserBlockAction } from '../lib/user-blocks';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { deleteUploadedImage, uploadImage, uploadImageDetailed } from '../lib/upload';
import { extractImagesFromClipboard, readClipboardImages } from '../lib/clipboard-image';
import { cache } from '../lib/cache.ts';
import { globalWS } from '../lib/global-ws';
import { getPresenceText, usePresence } from '../lib/presence';
import type { ChatWallpaperPreview } from './components/chat-wallpaper-picker';
import {
  ChatWallpaperLayer,
  encodeWallpaperPresetUrl,
  parseWallpaperPresetUrl,
  writeChatWallpaperPreset,
  type ChatWallpaperPresetId,
} from './lib/chat-wallpapers';
import { CALL_MESSAGE_TYPE, parseCallToken } from '../lib/call-message';
import CallRecordBubble from './components/call-record-bubble';
import MessageBubble from './components/message-bubble';
import { useStickers } from '../hooks/use-stickers';
import { isSingleSticker } from '../lib/stickers-service';
import { resolveCommunityChatAccess, resolveSlowModeRemaining } from './lib/community-chat-access';
import {
  applyCachedDialogs,
  buildDialogImageSlides,
  buildTimelineItems,
  cn,
  decodeHtml,
  escapeHtml,
  type DialogByHashResponse,
  type DialogListItem,
  type DialogListResponse,
  type DialogMessage,
  type DialogMessagesResponse,
  type DialogMeta,
  type DialogUser,
  DIALOGS_CACHE_KEY,
  DIALOGS_REFRESH_INTERVAL_MS,
  FALLBACK_AVATAR,
  FALLBACK_WELCOME_IMAGE,
  getCachedUserInfo,
  getDialogMembersCache,
  writeGroupMembersCache,
  getDialogTitle,
  getDialogsCache,
  getEarliestMessageId,
  getEditableMessageText,
  getLatestMessageId,
  getMessageCacheKey,
  getMessageId,
  getPayloadMessageId,
  getPayloadMessageText,
  getSevenTvStickerTokenData,
  Icon,
  isRealMessageId,
  mapDialogListItemToUser,
  mergeDialogUser,
  mergeMessages,
  MESSAGE_PAGE_SIZE,
  normalizeAssetUrl,
  normalizeHash,
  normalizeText,
  applyReactionUpdate,
  parseReactions,
  readMessageCache,
  readMessageCacheByHash,
  resolvePresenceLastOnline,
  seedSevenTvStickerCache,
  type SevenTvSticker,
  sortMessages,
  stripHtml,
  toNumber,
  writeDialogsCache,
  writeMessageCache,
  type WsPayload,
  type WsPayloadData,
} from './lib/messages-shared';
import AppImage from '../components/app-image';
import { apiUrl } from '../lib/api-url';
import BrandLoader from '../components/brand-loader';
import { SkeletonBubbles } from '../components/skeletons';
import ErrorState from '../components/error-state';

const ImageViewerModal = dynamic(() => import('../components/image-viewer-modal'), { ssr: false });
const CreateGroupModal = dynamic(() => import('./components/create-group-modal'), { ssr: false });
const DirectChatInfoModal = dynamic(() => import('./components/direct-chat-info-modal'), { ssr: false });
const GroupInfoModal = dynamic(() => import('./components/group-info-modal'), { ssr: false });
const ForwardMessageModal = dynamic(() => import('./components/forward-message-modal'), { ssr: false });
/** Обёртка ответа API: сервер может вернуть объект напрямую или в поле data. */
type ApiEnvelope<T> = T & { data?: T | null };

/** Список диалогов с опциональным агрегированным счётчиком непрочитанных. */
type DialogsPayload = DialogListResponse & { unread_count?: number };

declare global {
  interface Window {
    /** ID активного диалога для глобального WS (читается в lib/global-ws.ts). */
    __activeDialogId?: number;
    /** Хэш активного диалога для глобального WS (читается в lib/global-ws.ts). */
    __activeDialogHash?: string;
  }
}

/** Запись активного диалога для глобального WS — через функцию, чтобы не мутировать window напрямую из компонента. */
const setActiveDialogGlobals = (dialogId: number, dialogHash: string) => {
  if (typeof window === 'undefined') return;
  window.__activeDialogId = dialogId;
  window.__activeDialogHash = dialogHash;
};

const DESKTOP_MQ = '(min-width: 1024px)';
const subscribeDesktopMq = (cb: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia(DESKTOP_MQ);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
const getDesktopMqSnapshot = () =>
  typeof window !== 'undefined' && window.matchMedia(DESKTOP_MQ).matches;
const getDesktopMqServer = () => true;

/** Оценка высоты пузыря для content-visibility: замер из окна рендера, иначе прежние 64px. */
function chatRowSizeStyle(height: number | undefined): React.CSSProperties | undefined {
  return height === undefined ? undefined : ({ '--chat-row-size': `${height}px` } as React.CSSProperties);
}

export default function MessagesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const chatTransitionAnimated = useAppearanceMotion().nav;
  const isDesktop = useSyncExternalStore(subscribeDesktopMq, getDesktopMqSnapshot, getDesktopMqServer);
  const { showNote } = useNotification();
  const { currentSongId, currentTrackObj, isPlaying, togglePlay } = usePulsePlayer();
  // Плеер скрывается только когда открыт конкретный диалог (/messages/HASH).
  // На странице /messages без чата плеер виден — кнопка "+" тоже поднимается.
  const isPulsePlayerActive = Boolean((currentSongId || currentTrackObj) && !pathname.startsWith('/messages/'));

  // Next.js useParams in a layout might not see child segment params.
  // So we extract it from the pathname directly.
  const isInvitePage = pathname.startsWith('/messages/invite');
  const pathParts = pathname.split('/').filter(Boolean);
  const hashFromPath = isInvitePage ? '' : (pathParts[1] || '');
  const paramsHash = normalizeHash(hashFromPath);

  const [routeHash, setRouteHash] = useState(paramsHash);

  useEffect(() => {
    // URL → стейт: источник правды здесь, альтернативы без каскада нет.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRouteHash(paramsHash);
  }, [paramsHash]);
  const currentUserId = toNumber(user?.id);
  const authUserImage = normalizeAssetUrl(user?.img, FALLBACK_AVATAR);

  const [dialogs, setDialogs] = useState<DialogListItem[]>([]);
  const dialogsSnapshotRef = useRef<DialogListItem[]>([]);
  useEffect(() => {
    dialogsSnapshotRef.current = dialogs;
  }, [dialogs]);
  const [dialogsLoading, setDialogsLoading] = useState(true);
  const [dialogsError, setDialogsError] = useState('');
  const [selectedDialog, setSelectedDialog] = useState<DialogMeta | null>(null);
  const [foreignUser, setForeignUser] = useState<DialogUser | null>(null);
  const [blockedDialog, setBlockedDialog] = useState(false);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [messages, setMessages] = useState<DialogMessage[]>([]);
  const [celebrationEffect, setCelebrationEffect] = useState<ActiveChatCelebration | null>(null);
  const lastCelebrationAtRef = useRef(0);
  const celebrationSeqRef = useRef(0);
  const triggerCelebration = useCallback((rawText: string | null | undefined) => {
    const kind = detectChatCelebration(rawText);
    if (!kind) return;
    const now = Date.now();
    if (now - lastCelebrationAtRef.current < 4000) return;
    lastCelebrationAtRef.current = now;
    celebrationSeqRef.current += 1;
    setCelebrationEffect({ id: celebrationSeqRef.current, kind });
  }, []);
  const handleCelebrationDone = useCallback(() => {
    setCelebrationEffect(null);
  }, []);
  const [outbox, setOutbox] = useState<Record<string, QueuedChatSend>>({});
  const [outboxUserId, setOutboxUserId] = useState(0);
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      let saved: Record<string, QueuedChatSend> = {};
      try { saved = readChatOutbox(window.sessionStorage, currentUserId); } catch { /* storage unavailable */ }
      setOutbox((entries) => ({ ...saved, ...entries }));
      setOutboxUserId(currentUserId);
    });
    return () => { active = false; };
  }, [currentUserId]);
  useEffect(() => {
    if (!currentUserId || currentUserId !== outboxUserId) return;
    try { writeChatOutbox(window.sessionStorage, currentUserId, outbox); } catch { /* storage unavailable */ }
  }, [currentUserId, outboxUserId, outbox]);
  const sendingTokens = useRef(new Set<string>());
  const lastLocalSendId = useRef(0);

  const messagesRef = useRef<DialogMessage[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadingNewer, setLoadingNewer] = useState(false);
  const hasMoreMessagesRef = useRef(true);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [createGroupModalOpen, setCreateGroupModalOpen] = useState(false);
  const [groupInfoModalOpen, setGroupInfoModalOpen] = useState(false);
  const [directInfoMounted, setDirectInfoMounted] = useState(false);
  const [groupInfoMounted, setGroupInfoMounted] = useState(false);
  const [createGroupMounted, setCreateGroupMounted] = useState(false);
  if (settingsModalOpen && !directInfoMounted) setDirectInfoMounted(true);
  if (groupInfoModalOpen && !groupInfoMounted) setGroupInfoMounted(true);
  if (createGroupModalOpen && !createGroupMounted) setCreateGroupMounted(true);
  const isChatInfoOpen = settingsModalOpen || groupInfoModalOpen;
  const [voiceRoomParticipantCount, setVoiceRoomParticipantCount] = useState(0);
  const [deleteDialogModalOpen, setDeleteDialogModalOpen] = useState(false);
  const [editMessageModalOpen, setEditMessageModalOpen] = useState(false);
  const editingMessageRef = useRef<DialogMessage | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [forwardingMessage, setForwardingMessage] = useState<DialogMessage | null>(null);
  const savedDialogEnsuredRef = useRef(false);
  const [attachedImages, setAttachedImages] = useState<AttachedChatImage[]>([]);
  const hasUploadingAttachments = attachedImages.some((attachment) => attachment.uploading);
  const hasUnreadyAttachments = hasUnreadyChatAttachments(attachedImages);
  const [isDraggingOverChat, setIsDraggingOverChat] = useState(false);
  const [uploadingDialogBackground, setUploadingDialogBackground] = useState(false);
  const [wallpaperPreview, setWallpaperPreview] = useState<ChatWallpaperPreview | null>(null);
  const [dialogWallpaperPreset, setDialogWallpaperPreset] = useState<ChatWallpaperPresetId | null>(null);
  const [activeDialogImageKey, setActiveDialogImageKey] = useState<string | null>(null);
  // Тик для перерисовки меток дней в полночь; Date.now() здесь — только начальное значение,
  // реальное обновление приходит из таймера ниже.
  const [dayLabelTick, setDayLabelTick] = useState(() => Date.now());

  // Карта стикеров: code → url — для клиентского рендера :code:
  const { packs: stickerPacks } = useStickers('messages');
  const stickerMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const pack of stickerPacks) {
      for (const sticker of pack.stickers) {
        if (sticker.code && (sticker.image_url_avif ?? sticker.image_url)) {
          map.set(sticker.code, sticker.image_url_avif ?? sticker.image_url);
        }
      }
    }
    return map;
  }, [stickerPacks]);
  const [slowModeNow, setSlowModeNow] = useState(() => Date.now());

  const [hasActiveCall, setHasActiveCall] = useState(false);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [replyingTo, setReplyingTo] = useState<DialogMessage | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [composerHeight, setComposerHeight] = useState(60);
  const activeCallTimeoutRef = useRef<number | null>(null);

  // Закреплённые — наверх (свежее закрепление выше), остальные в прежнем порядке. Порядок считаем здесь, а не только на сервере:
  // новые сообщения и обновления по сокету двигают диалоги в состоянии, и закреплённые не должны от этого уезжать вниз.
  const orderedDialogs = useMemo(() => {
    const pinned = dialogs.filter((dialog) => dialog.pinned_at);
    if (pinned.length === 0) return dialogs;
    pinned.sort((a, b) => (b.pinned_at ?? 0) - (a.pinned_at ?? 0));
    return [...pinned, ...dialogs.filter((dialog) => !dialog.pinned_at)];
  }, [dialogs]);

  const isClient = useIsClient();

  const dialogsInFlightRef = useRef(false);
  const dialogsLastFetchAtRef = useRef(0);
  const dialogSessionRef = useRef(0);
  const messageScrollRef = useRef<HTMLDivElement | null>(null);
  // Лента развёрнута column-reverse: низ с последними сообщениями — это scrollTop 0, вверх — в минус.
  // Низ и подгрузку истории держит браузер; позднее изменение высоты строки страхует окно чата.
  const scrollToLatest = (behavior: ScrollBehavior = 'auto') => {
    messageScrollRef.current?.scrollTo({ top: 0, behavior });
  };

  // Шапка чата парит над лентой, а её высота живая (мини-плеер Pulse появляется и уходит),
  // поэтому верхний отступ ленты берём из реального размера шапки, а не из магических чисел.
  const observeChatHeader = useCallback((header: HTMLDivElement | null) => {
    if (!header) return;
    const observer = new ResizeObserver(() => {
      // Нижний p-2 шапки (8px) + 4px = отступ 12px до первого сообщения.
      messageScrollRef.current?.style.setProperty('padding-top', `${header.offsetHeight + 4}px`);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const composerRef = useRef<ChatComposerHandle | null>(null);
  const composerPaneRef = useRef<HTMLDivElement | null>(null);
  const msgScrollTouchYRef = useRef<{ x: number; y: number; axis: 'x' | 'y' | null } | null>(null);
  const wsRefreshTimerRef = useRef<number | null>(null);
  const currentDialogMetaRef = useRef<DialogMeta | null>(null);
  const currentDialogIdRef = useRef(0);
  const currentDialogHashRef = useRef('');
  const currentForeignUserRef = useRef<DialogUser | null>(null);
  const currentForeignUserIdRef = useRef(0);
  const currentMessageCacheKeyRef = useRef('');
  const cancelledMessageIdsRef = useRef<Set<number>>(new Set());
  const pendingReactionTimersRef = useRef<Map<number, number>>(new Map());
  const pendingReactionValuesRef = useRef<Map<number, string>>(new Map());
  const pendingReactionUntilRef = useRef<Map<number, number>>(new Map());
  useEffect(() => {
    const timers = pendingReactionTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const confirmedSendTokens = useMemo(
    () => confirmedChatSendTokens(messages, currentUserId, toNumber(selectedDialog?.id)),
    [messages, currentUserId, selectedDialog?.id],
  );
  const timelineItems = useMemo(() => {
    const local = visibleChatOutbox(outbox, currentUserId, toNumber(selectedDialog?.id), confirmedSendTokens);
    return buildTimelineItems(local.length ? [...messages, ...local.map(entry => ({
      ...entry.optimistic,
      sendFailed: entry.phase === 'failed',
    }))] : messages, lang);
  }, [confirmedSendTokens, currentUserId, lang, messages, outbox, selectedDialog?.id]);

  useEffect(() => {
    // A server echo can arrive even when the response to SendMessage is lost.
    if (!confirmedSendTokens.size) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setOutbox((entries) => {
        const tokens = Object.keys(entries).filter(token => confirmedSendTokens.has(token));
        if (!tokens.length) return entries;
        const next = { ...entries };
        for (const token of tokens) delete next[token];
        return next;
      });
    });
    return () => { active = false; };
  }, [confirmedSendTokens]);
  const timelineRowIds = useMemo(
    () => timelineItems.map((item) => (item.kind === 'separator' ? `sep:${item.dayKey}` : `msg:${getMessageId(item.message)}`)),
    [timelineItems],
  );
  // Длинная история: в DOM — ~150 строк вокруг видимой области, дальние — пустышки той же высоты.
  const chatWindow = useChatWindow(timelineRowIds, routeHash);
  const { observeScroller } = chatWindow;
  const attachMessageScroller = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    messageScrollRef.current = element;
    const stopObserving = observeScroller(element);
    return () => {
      stopObserving();
      if (messageScrollRef.current === element) messageScrollRef.current = null;
    };
  }, [observeScroller]);
  const dialogImageSlides = useMemo(() => buildDialogImageSlides(messages), [messages]);
  const activeDialogImageIndex = useMemo(() => {
    return activeDialogImageKey
      ? dialogImageSlides.findIndex((image) => image.key === activeDialogImageKey)
      : -1;
  }, [activeDialogImageKey, dialogImageSlides]);
  const resolvedActiveDialogImageIndex = activeDialogImageIndex >= 0 ? activeDialogImageIndex : null;
  void dayLabelTick;

  const dialogListItem = dialogs.find((dialog) => normalizeHash(dialog.hash) === routeHash) ?? null;
  const fallbackForeignUser = mapDialogListItemToUser(dialogListItem);
  const effectiveForeignUser = mergeDialogUser(fallbackForeignUser, foreignUser);
  const isGroupDialog = selectedDialog?.type === 'group' || dialogListItem?.type === 'group';
  const groupMembers = isGroupDialog ? selectedDialog?.members : undefined;
  const groupMembersById = useMemo(() => {
    const members = new Map<number, NonNullable<typeof groupMembers>[number]>();
    for (const member of groupMembers ?? []) {
      const id = Number(member.id);
      if (!Number.isNaN(id) && !members.has(id)) members.set(id, member);
    }
    return members;
  }, [groupMembers]);
  const groupReplySendersByMessageId = useMemo(() => {
    const senders = new Map<number, DialogMessage['sender_id']>();
    if (isGroupDialog) {
      for (const message of messages) {
        const id = getMessageId(message);
        if (id > 0) senders.set(id, message.sender_id);
      }
    }
    return senders;
  }, [isGroupDialog, messages]);

  const getReplyAuthorLabel = (author: DialogMessage['sender_id'], inComposer = false) => {
    const id = Number(author);
    const member = isGroupDialog && id > 0 ? groupMembersById.get(id) : null;
    return resolveReplyAuthorLabel({
      author,
      self: currentUserId,
      isGroup: isGroupDialog,
      member,
      getCachedMember: getCachedUserInfo,
      directUser: effectiveForeignUser,
      labels: {
        own: inComposer ? (lang?.yourself || 'себе') : (lang?.you || 'Вы'),
        participant: lang?.group_participant || 'Участник',
        direct: inComposer
          ? (lang?.interlocutor_dative || lang?.interlocutor?.toLowerCase() || 'собеседнику')
          : (lang?.interlocutor || 'Собеседник'),
      },
    });
  };

  const groupVoiceEnabled = isGroupDialog && !['0', 'false', 'off', 'no'].includes(
    String(selectedDialog?.voice_enabled ?? dialogListItem?.voice_enabled ?? 1).toLowerCase(),
  );
  const communityChatAccess = useMemo(() => resolveCommunityChatAccess({
    activeMute: Boolean(selectedDialog?.active_mute),
    communityId: selectedDialog?.community_id,
    legacyCanManageInvites: Boolean(selectedDialog?.can_manage_invites),
    legacyRole: selectedDialog?.my_role,
    permissions: selectedDialog?.community_permissions,
    readOnly: ['1', 'true', 'yes', 'on'].includes(String(selectedDialog?.read_only ?? false).toLowerCase()),
  }), [selectedDialog]);
  const slowModeSeconds = toNumber(selectedDialog?.slow_mode_seconds);
  const latestOwnMessageAtMs = useMemo(() => messages.reduce((latest, message) => {
    if (toNumber(message.sender_id) !== currentUserId || message.isSending) return latest;
    const rawDate = message.created_at || message.createdAt || message.datetime || message.date;
    if (!rawDate) return latest;
    const parsed = Date.parse(String(rawDate).replace(' ', 'T'));
    return Number.isFinite(parsed) ? Math.max(latest, parsed) : latest;
  }, 0) || null, [currentUserId, messages]);
  const slowModeRemaining = communityChatAccess.canDeleteAnyMessage ? 0 : resolveSlowModeRemaining({
    lastMessageAtMs: latestOwnMessageAtMs,
    nowMs: slowModeNow,
    slowModeSeconds,
  });
  const canUseComposer = communityChatAccess.canSendMessages && slowModeRemaining === 0;
  const canSubmitComposer = Boolean(selectedDialog) && canUseComposer && !hasUnreadyAttachments;
  const composerPlaceholder = selectedDialog?.active_mute
    ? (lang?.community_chat_muted || 'Вы временно не можете писать')
    : !communityChatAccess.canSendMessages
      ? (lang?.community_chat_read_only || 'Канал доступен только для чтения')
      : slowModeRemaining > 0
        ? `${lang?.community_chat_slow_mode || 'Следующее сообщение через'} ${slowModeRemaining}с`
        : (lang?.write_message || 'Напишите сообщение');

  // Секундный тик — только пока идёт отсчёт: вне кулдауна он впустую перерисовывал бы весь чат.
  useEffect(() => {
    if (slowModeSeconds <= 0 || communityChatAccess.canDeleteAnyMessage || !latestOwnMessageAtMs) return;
    const cooldownEndsAt = latestOwnMessageAtMs + slowModeSeconds * 1000;
    if (Date.now() >= cooldownEndsAt) return;
    let timer = 0;
    const tick = () => {
      const now = Date.now();
      setSlowModeNow(now);
      if (now >= cooldownEndsAt) window.clearInterval(timer);
    };
    // Первый тик сразу: «сейчас» могло застыть с прошлого отсчёта, пока таймер стоял.
    const kick = window.setTimeout(tick, 0);
    timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(timer);
    };
  }, [communityChatAccess.canDeleteAnyMessage, latestOwnMessageAtMs, slowModeSeconds]);
  const handleVoiceRoomSignal = useCallback((raw?: unknown) => {
    const envelope = (raw || {}) as {
      data?: { kind?: string; participants?: unknown[] };
      dialog_id?: number | string;
    };
    if (Number(envelope.dialog_id || 0) !== currentDialogIdRef.current) return;
    const signal = envelope.data || (raw as { kind?: string; participants?: unknown[] });
    if (signal.kind === 'status' || signal.kind === 'snapshot') {
      setVoiceRoomParticipantCount(Array.isArray(signal.participants) ? signal.participants.length : 0);
    }
  }, [setVoiceRoomParticipantCount]);
  const communityPath = linkedCommunityPath(selectedDialog ? selectedDialog.community_link : dialogListItem?.community_link);
  const groupMembersCount = selectedDialog?.members?.length || Number(selectedDialog?.members_count) || Number(dialogListItem?.members_count) || 0;

  const isSavedDialog = !isGroupDialog && currentUserId > 0 && (
    Number(effectiveForeignUser?.id) === currentUserId
    || (Number(dialogListItem?.creator_id) === currentUserId && Number(dialogListItem?.recipient_id) === currentUserId)
  );
  const isForeignBanned = !isGroupDialog && !isSavedDialog && (
    Boolean(selectedDialog?.foreign_banned)
    || (foreignUser?.active !== undefined && foreignUser?.active !== null && Number(foreignUser.active) === 0)
  );
  const isChatBlocked = blockedDialog || isForeignBanned;
  const canStartDirectCall = !isGroupDialog && !isChatBlocked && !isSavedDialog && currentUserId > 0
    && (dialogListItem !== null || toNumber(effectiveForeignUser?.id) > 0);
  const dialogTitle = isSavedDialog ? (lang?.saved_messages || 'Избранное') : isGroupDialog
    ? (selectedDialog?.title || dialogListItem?.title || (lang?.group_chat || 'Групповой чат'))
    : getDialogTitle(effectiveForeignUser);

  const dialogAvatarUrl = isGroupDialog
    ? normalizeAssetUrl(selectedDialog?.avatar || dialogListItem?.avatar, FALLBACK_AVATAR)
    : normalizeAssetUrl(effectiveForeignUser?.img, FALLBACK_AVATAR);

  const rawBg =
    selectedDialog?.img ||
    selectedDialog?.bg ||
    selectedDialog?.background ||
    selectedDialog?.image_url ||
    dialogListItem?.img ||
    dialogListItem?.bg ||
    dialogListItem?.background;

  const rawDialogBackgroundUrl = normalizeAssetUrl(rawBg, '');
  const dbWallpaperPreset = parseWallpaperPresetUrl(rawDialogBackgroundUrl);
  const dialogBackgroundUrl = dbWallpaperPreset ? '' : rawDialogBackgroundUrl;
  const effectiveWallpaperPreset = dialogBackgroundUrl
    ? null
    : (dbWallpaperPreset ?? dialogWallpaperPreset);
  const selectedDialogId = toNumber(selectedDialog?.id);
  // Черновик сообщения хранится внутри изолированного ChatComposer, превью черновиков — в DialogsSidebar.
  // Статус собеседника с учётом его настроек приватности: «Слушает…», «В сети», «Был(а) в сети N назад».
  const foreignUserPresence = usePresence(isGroupDialog ? 0 : effectiveForeignUser?.id);

  const [typingUsers, setTypingUsers] = useState<Record<number, { name?: string; until: number }>>({});
  const lastTypingSentRef = useRef<number>(0);

  const getGroupMembersCountText = (count: number) => {
    if (count === 1) return `${count} ${lang?.group_members_1 || 'участник'}`;
    if (count > 1 && count < 5) return `${count} ${lang?.group_members_2_4 || 'участника'}`;
    return `${count} ${lang?.group_members_5 || 'участников'}`;
  };

  // Вычищаем просроченных typing-юзеров (TTL истёк): один таймер до ближайшего истечения
  // вместо опроса каждые 500мс. Новое событие «печатает» меняет typingUsers — таймер переставится.
  useEffect(() => {
    const entries = Object.values(typingUsers);
    if (entries.length === 0) return;
    const nearestUntil = Math.min(...entries.map((entry) => entry.until));
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        const expired = Object.keys(prev).filter((id) => prev[Number(id)].until <= now);
        if (expired.length === 0) return prev;
        const next = { ...prev };
        expired.forEach((id) => delete next[Number(id)]);
        return next;
      });
    }, Math.max(50, nearestUntil - Date.now() + 20));
    return () => window.clearTimeout(timer);
  }, [typingUsers]);

  // Date.now() в рендере запрещён линтером: typing-юзеры вычищаются таймером выше,
  // а «текущее время» для фильтра берём из тика dayLabelTick (обновляется таймерами).
  const activeTypingUserIds = Object.keys(typingUsers).filter(
    (idStr) => typingUsers[Number(idStr)]?.until > dayLabelTick
  );

  let typingLabel = '';
  if (activeTypingUserIds.length > 0) {
    if (isGroupDialog) {
      const names = activeTypingUserIds.map((uidStr) => {
        const uid = Number(uidStr);
        const u = typingUsers[uid];
        if (u?.name) return u.name;
        const member = selectedDialog?.members?.find((m) => Number(m.id) === uid);
        return member?.fname || getCachedUserInfo(uid)?.fname || (lang?.group_participant || 'Участник');
      });
      typingLabel = `${names.join(', ')} ${names.length > 1 ? (lang?.typing_plural || 'печатают...') : (lang?.typing || 'печатает...')}`;
    } else {
      typingLabel = lang?.typing || 'печатает...';
    }
  }

  const dialogStatusLabel = isSavedDialog ? (lang?.saved_messages_description || 'Заметки и файлы для себя') : isGroupDialog
    ? (groupMembersCount > 0 ? getGroupMembersCountText(groupMembersCount) : (lang?.group_chat || 'Групповой чат'))
    : blockedDialog
      ? (lang?.unknown || 'неизвестно')
      : dialogLoading || messagesLoading || loadingNewer
        ? lang?.['updating...'] || 'Обновление...'
        : getPresenceText(foreignUserPresence, lang);

  useEffect(() => {
    if (!activeDialogImageKey) return;

    const hasActiveImage = dialogImageSlides.some((image) => image.key === activeDialogImageKey);
    if (!hasActiveImage) {
      // Ключ не найден в слайдах — терминальный сброс выбора, сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveDialogImageKey(null);
    }
  }, [activeDialogImageKey, dialogImageSlides]);

  useEffect(() => {
    if (!composerPaneRef.current) return;
    const updateHeight = () => {
      if (composerPaneRef.current) {
        setComposerHeight(composerPaneRef.current.offsetHeight);
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(composerPaneRef.current);
    return () => observer.disconnect();
  }, [selectedDialog]);

  useEffect(() => {
    let timer: number | undefined;
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        0,
      );

      const delay = Math.max(250, nextMidnight.getTime() - now.getTime() + 400);

      timer = window.setTimeout(() => {
        setDayLabelTick(Date.now());
        scheduleMidnightRefresh();
      }, delay);

    };

    scheduleMidnightRefresh();
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    currentDialogMetaRef.current = selectedDialog;
    const activeId = toNumber(selectedDialog?.id);
    currentDialogIdRef.current = activeId;
    currentDialogHashRef.current = normalizeHash(selectedDialog?.hash);
    currentForeignUserRef.current = foreignUser;
    currentForeignUserIdRef.current = toNumber(foreignUser?.id);
    currentMessageCacheKeyRef.current = currentDialogIdRef.current
      ? getMessageCacheKey(currentUserId, currentDialogIdRef.current)
      : '';

    if (typeof window !== 'undefined') {
      window.__activeDialogId = activeId;
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.__activeDialogId = 0;
      }
    };
  }, [currentUserId, foreignUser, selectedDialog]);

  useEffect(() => {
    if (authLoading) return;

    if (!isAuthenticated) {
      router.push(`/login?backurl=${encodeURIComponent(pathname)}`);
    }
  }, [authLoading, isAuthenticated, pathname, router]);

  const savedMobileListScrollYRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const isOpen = Boolean(routeHash);
    document.documentElement.classList.toggle('messages-dialog-open', isOpen);
    document.body.classList.toggle('messages-dialog-open-body', isOpen);

    // При закрытии диалога на телефоне возвращаем прокрутку списка чатов, если браузер успел её сдвинуть.
    if (!isOpen && savedMobileListScrollYRef.current !== null && !isDesktop) {
      const targetY = savedMobileListScrollYRef.current;
      savedMobileListScrollYRef.current = null;
      if (Math.abs((window.scrollY || 0) - targetY) > 1) {
        window.scrollTo(0, targetY);
      }
    }

    return () => {
      document.documentElement.classList.remove('messages-dialog-open');
      document.body.classList.remove('messages-dialog-open-body');
    };
  }, [isDesktop, routeHash]);

  const notify = ({
    content,
    time = 3,
    type = 'info',
  }: {
    content: React.ReactNode;
    time?: number;
    type?: 'error' | 'info' | 'success';
  }) => {
    showNote({
      content,
      time,
      type,
    });
  };

  const teardownWs = () => {
    const dialogId = currentDialogIdRef.current;
    const foreignUserId = currentForeignUserIdRef.current;

    if (dialogId > 0) {
      globalWS.unsubscribeDialog(dialogId);
    }

    if (foreignUserId > 0) {
      globalWS.removePresenceListener(foreignUserId, handlePresenceUpdate);
    }
    globalWS.removeGlobalPresenceListener(handlePresenceUpdate);

    globalWS.removeDialogListener('message:new', handleWsMessageNew);
    globalWS.removeDialogListener('message:deleted', handleWsMessageDeleted);
    globalWS.removeDialogListener('message:edited', handleWsMessageEdited);
    globalWS.removeDialogListener('message:reaction', handleWsMessageReaction);
    globalWS.removeDialogListener('message:read', handleWsMessageRead);
    globalWS.removeDialogListener('user:typing', handleWsTyping);
    globalWS.removeDialogListener('typing', handleWsTyping);
    globalWS.removeDialogListener('call:signal', handleWsCallSignal);
    globalWS.removeDialogListener('voice:signal', handleVoiceRoomSignal);

    if (wsRefreshTimerRef.current !== null) {
      window.clearTimeout(wsRefreshTimerRef.current);
      wsRefreshTimerRef.current = null;
    }
  };

  const resetDialogState = () => {
    teardownWs();
    setSelectedDialog(null);
    currentDialogMetaRef.current = null;
    setForeignUser(null);
    currentForeignUserRef.current = null;
    setBlockedDialog(false);
    setDialogLoading(false);
    setDialogError('');
    setMessages([]);
    setCelebrationEffect(null);
    setMessagesLoading(false);
    setVoiceRoomParticipantCount(0);
    setLoadingOlder(false);
    setLoadingNewer(false);
    hasMoreMessagesRef.current = true;
    composerRef.current?.clear();
    setSettingsModalOpen(false);
    setGroupInfoModalOpen(false);
    setDialogWallpaperPreset(null);
    setDeleteDialogModalOpen(false);
    setEditMessageModalOpen(false);
    editingMessageRef.current = null;
    setEditingValue('');
    setActiveDialogImageKey(null);
    setActiveDialogImageKey(null);
    setHasActiveCall(false);
    if (activeCallTimeoutRef.current !== null) {
      window.clearTimeout(activeCallTimeoutRef.current);
      activeCallTimeoutRef.current = null;
    }
  };

  const loadDialogs = async ({ force = false }: { force?: boolean } = {}) => {
    if (!isAuthenticated) return;

    const dialogCache = getDialogsCache();
    if (!force && dialogCache) {
      const cachedDialogs = applyCachedDialogs(dialogCache.dialogs);
      dialogsSnapshotRef.current = cachedDialogs;
      setDialogs(cachedDialogs);
      setDialogsLoading(false);
    }

    if (dialogsInFlightRef.current) return;
    if (!force && dialogsLastFetchAtRef.current && Date.now() - dialogsLastFetchAtRef.current < 5000) {
      return;
    }

    dialogsInFlightRef.current = true;
    dialogsLastFetchAtRef.current = Date.now();

    try {
      const result = await AncialAPI.getDialogList<ApiEnvelope<DialogsPayload>>();
      const rawData = result as ApiEnvelope<DialogsPayload>;
      const payload = rawData?.data ?? rawData;
      let rawNext = Array.isArray(payload?.dialogs) ? payload.dialogs : (Array.isArray(payload) ? payload : []);
      const hasSaved = rawNext.some((dialog: DialogListItem) => Number(dialog.creator_id) === currentUserId && Number(dialog.recipient_id) === currentUserId);
      if (hasSaved) {
        savedDialogEnsuredRef.current = true;
      } else if (currentUserId && !savedDialogEnsuredRef.current) {
        savedDialogEnsuredRef.current = true;
        try {
          await AncialAPI.createDialog(currentUserId);
          const refreshed = await AncialAPI.getDialogList<DialogsPayload>();
          rawNext = Array.isArray(refreshed.dialogs) ? refreshed.dialogs : rawNext;
        } catch (error) {
          console.error('Failed to create saved messages', error);
        }
      }
      const activeId = currentDialogIdRef.current;
      const activeHash = currentDialogHashRef.current;

      const nextDialogs = rawNext.map((d: DialogListItem) => {
        const isCurrent = (activeId > 0 && Number(d.id) === activeId) ||
          (activeHash && normalizeHash(d.hash) === activeHash);
        if (isCurrent) {
          return {
            ...d,
            unread_count: 0,
            unread: 0,
            status: 1,
          };
        }
        return d;
      });

      dialogsSnapshotRef.current = nextDialogs;
      setDialogs(nextDialogs);
      setDialogsError('');
      setDialogsLoading(false);
      writeDialogsCache(nextDialogs);

      if (typeof payload?.unread_count === 'number') {
        const activeUnreadCount = rawNext.reduce((acc: number, d: DialogListItem) => {
          const isCurrent = (activeId > 0 && Number(d.id) === activeId) ||
            (activeHash && normalizeHash(d.hash) === activeHash);
          if (isCurrent) {
            return acc;
          }
          return acc + Number(d.unread_count || 0);
        }, 0);

        window.dispatchEvent(
          new CustomEvent('ancial:unread_update', {
            detail: { type: 'messages_set', count: activeUnreadCount }
          })
        );
      }
    } catch (error) {
      console.error('Failed to load dialogs', error);

      if (!dialogCache?.dialogs?.length && !dialogs.length) {
        setDialogsError(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.connection_lost || 'Связь потеряна'));
        setDialogsLoading(false);
      }
    } finally {
      dialogsInFlightRef.current = false;
    }
  };

  // Перезагружает только метаданные текущего диалога (title, avatar, members)
  // без перезагрузки сообщений. Используется после GroupInfoModal-действий.
  const reloadCurrentDialogMeta = async () => {
    const hash = currentDialogHashRef.current;
    if (!hash) return;
    try {
      const result = await AncialAPI.getDialogByHash<ApiEnvelope<DialogByHashResponse>>(hash);
      const raw = result as ApiEnvelope<DialogByHashResponse>;
      const payload = raw.data ?? raw;
      const dialogMetaRaw = payload.dialog ?? null;
      if (!dialogMetaRaw?.id) return;
      const serverImg = dialogMetaRaw.img || dialogMetaRaw.bg || '';
      const dialogMeta = {
        ...dialogMetaRaw,
        active_mute: payload.active_mute ?? null,
        community_permissions: payload.community_permissions ?? null,
        img: normalizeAssetUrl(serverImg, ''),
      };
      setSelectedDialog(dialogMeta);
      currentDialogMetaRef.current = dialogMeta;
    } catch {
      // Тихая ошибка — не ломаем UX
    }
  };

  const persistMessages = ({
    foreignUserValue,
    dialogMetaValue,
    keepSide,
    nextMessages,
  }: {
    foreignUserValue?: DialogUser | null;
    dialogMetaValue?: DialogMeta | null;
    keepSide: 'newest' | 'oldest';
    nextMessages: DialogMessage[];
  }) => {
    const dialogId = currentDialogIdRef.current;
    const dialogHash = currentDialogHashRef.current;
    const cacheKey = currentMessageCacheKeyRef.current;
    if (!dialogId || !dialogHash || !cacheKey) return;

    writeMessageCache({
      cacheKey,
      dialogHash,
      dialogId,
      foreignUser: foreignUserValue ?? currentForeignUserRef.current ?? foreignUser,
      dialogMeta: dialogMetaValue ?? currentDialogMetaRef.current ?? selectedDialog,
      keepSide,
      messages: nextMessages,
      userId: currentUserId,
    });
  };

  const loadMessagesInitial = async (session: number, preserveScroll = false) => {
    const dialogId = currentDialogIdRef.current;
    const dialogHash = currentDialogHashRef.current;
    const cacheKey = currentMessageCacheKeyRef.current;

    if (!dialogId || !dialogHash || !cacheKey) return;

    setMessagesLoading(true);

    const cached = readMessageCache(cacheKey);
    const cachedMessages = cached?.messages ? sortMessages(cached.messages) : [];
    const lastCachedId = getLatestMessageId(cachedMessages);

    if (cachedMessages.length) {
      if (!preserveScroll) scrollToLatest();
      setMessages(cachedMessages);
      if (cached?.foreignUser) {
        const nextForeignUser = mergeDialogUser(currentForeignUserRef.current, cached.foreignUser);
        currentForeignUserRef.current = nextForeignUser;
        setForeignUser(nextForeignUser);
      }
    } else {
      if (!preserveScroll) scrollToLatest();
      setMessages([]);
    }

    try {
      const result = await AncialAPI.getDialog<DialogMessagesResponse>(dialogId, undefined, MESSAGE_PAGE_SIZE);

      if (session !== dialogSessionRef.current) return;

      const nextMessages = Array.isArray(result) ? result : Array.isArray(result.messages) ? result.messages : [];
      const newForeignUser = result.foreignUser;

      const freshMessages = sortMessages(nextMessages);
      const mergedMessages = mergeMessages(cachedMessages, freshMessages);
      const nextForeignUser = mergeDialogUser(currentForeignUserRef.current, newForeignUser);

      if (nextForeignUser) {
        currentForeignUserRef.current = nextForeignUser;
        setForeignUser(nextForeignUser);
      }

      setMessages(mergedMessages);
      hasMoreMessagesRef.current = getEarliestMessageId(mergedMessages) > 1;
      persistMessages({
        foreignUserValue: nextForeignUser,
        keepSide: 'newest',
        nextMessages: mergedMessages,
      });

      if (!preserveScroll) scrollToLatest();

      if (lastCachedId > getLatestMessageId(freshMessages)) {
        void loadMessagesNewer(session);
      }
    } catch (error) {
      console.error('Failed to load messages', error);

      if (!cachedMessages.length) {
        setDialogError(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.failed_to_load_dialog || 'Не удалось загрузить диалог'));
      }
    } finally {
      if (session === dialogSessionRef.current) {
        setMessagesLoading(false);
      }
    }
  };

  const loadMessagesNewer = async (session = dialogSessionRef.current) => {
    const dialogId = currentDialogIdRef.current;
    const cacheKey = currentMessageCacheKeyRef.current;

    if (!dialogId || !cacheKey || loadingNewer) return;

    setLoadingNewer(true);

    const cached = readMessageCache(cacheKey);
    const cachedMsgs = cached?.messages ? sortMessages(cached.messages) : [];
    const memoryMsgs = messagesRef.current.length ? sortMessages(messagesRef.current) : [];
    const currentMessages = memoryMsgs.length && cachedMsgs.length
      ? mergeMessages(cachedMsgs, memoryMsgs)
      : (memoryMsgs.length ? memoryMsgs : cachedMsgs);
    const latestId = getLatestMessageId(currentMessages);
    // Внизу ленты (scrollTop около 0) новые сообщения останутся в поле зрения сами.
    const stickToBottom = Math.abs(messageScrollRef.current?.scrollTop ?? 0) < 180;

    try {
      const result = await AncialAPI.getDialog<DialogMessagesResponse>(
        dialogId,
        undefined,
        latestId ? 200 : MESSAGE_PAGE_SIZE,
        latestId
      );

      if (session !== dialogSessionRef.current) return;

      const nextMessages = Array.isArray(result) ? result : Array.isArray(result.messages) ? result.messages : [];
      const newForeignUser = result.foreignUser;

      const newerMessages = sortMessages(nextMessages);
      if (!newerMessages.length) return;

      const mergedMessages = mergeMessages(currentMessages, newerMessages);
      const nextForeignUser = mergeDialogUser(currentForeignUserRef.current, newForeignUser);
      setMessages(mergedMessages);

      if (latestId > 0) {
        for (let i = newerMessages.length - 1; i >= 0; i -= 1) {
          const incoming = newerMessages[i];
          if (toNumber(incoming.sender_id) === currentUserId) continue;
          if (incoming.message) {
            triggerCelebration(incoming.message);
            break;
          }
        }
      }

      if (nextForeignUser) {
        currentForeignUserRef.current = nextForeignUser;
        setForeignUser(nextForeignUser);
      }

      persistMessages({
        foreignUserValue: nextForeignUser,
        keepSide: 'newest',
        nextMessages: mergedMessages,
      });

      if (!stickToBottom) {
        setUnreadCount((prev) => prev + newerMessages.length);
      }
    } catch (error) {
      console.error('Failed to load newer messages', error);
    } finally {
      if (session === dialogSessionRef.current) {
        setLoadingNewer(false);
      }
    }
  };

  const loadMessagesOlder = async (session = dialogSessionRef.current) => {
    const dialogId = currentDialogIdRef.current;
    const cacheKey = currentMessageCacheKeyRef.current;

    if (!dialogId || !cacheKey || loadingOlder || !hasMoreMessagesRef.current) return;

    const cached = readMessageCache(cacheKey);
    const cachedMsgs = cached?.messages ? sortMessages(cached.messages) : [];
    const memoryMsgs = messagesRef.current.length ? sortMessages(messagesRef.current) : [];
    const currentMessages = memoryMsgs.length && cachedMsgs.length
      ? mergeMessages(cachedMsgs, memoryMsgs)
      : (memoryMsgs.length ? memoryMsgs : cachedMsgs);
    const earliestId = getEarliestMessageId(currentMessages);

    if (!earliestId || earliestId <= 1) {
      hasMoreMessagesRef.current = false;
      return;
    }

    setLoadingOlder(true);

    try {
      const result = await AncialAPI.getDialog<DialogMessagesResponse>(
        dialogId,
        undefined,
        MESSAGE_PAGE_SIZE,
        undefined,
        earliestId
      );

      if (session !== dialogSessionRef.current) return;

      const nextMessages = Array.isArray(result) ? result : Array.isArray(result.messages) ? result.messages : [];
      const newForeignUser = result.foreignUser;

      const olderMessages = sortMessages(nextMessages);
      if (!olderMessages.length) {
        hasMoreMessagesRef.current = false;
        return;
      }

      const mergedMessages = mergeMessages(currentMessages, olderMessages);
      const nextForeignUser = mergeDialogUser(currentForeignUserRef.current, newForeignUser);
      setMessages(mergedMessages);
      currentForeignUserRef.current = nextForeignUser;
      setForeignUser(nextForeignUser);
      persistMessages({
        foreignUserValue: nextForeignUser,
        keepSide: 'oldest',
        nextMessages: mergedMessages,
      });
      hasMoreMessagesRef.current = getEarliestMessageId(mergedMessages) > 1;
    } catch (error) {
      console.error('Failed to load older messages', error);
    } finally {
      if (session === dialogSessionRef.current) {
        setLoadingOlder(false);
      }
    }
  };

  /**
   * Прокрутка к сообщению с подсветкой. Если оно в ленте, но вне окна рендера (пустышка) —
   * сначала переносим окно к нему и ждём отрисовки. false — сообщения в ленте нет.
   */
  const scrollToLoadedMessage = (replyToId: string | number) => {
    const session = dialogSessionRef.current;
    const targetId = `msg-${replyToId}`;
    const highlight = (el: HTMLElement) => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const row = el.closest<HTMLElement>('[data-chat-row]') ?? el;
      row.classList.remove('chat-row-highlight');
      // Перезапуск CSS-анимации при повторном клике на тот же ответ.
      void row.offsetWidth;
      row.classList.add('chat-row-highlight');
      const prevTimer = Number(row.dataset.highlightTimer || 0);
      if (prevTimer) window.clearTimeout(prevTimer);
      const timerId = window.setTimeout(() => {
        row.classList.remove('chat-row-highlight');
        delete row.dataset.highlightTimer;
      }, 1650);
      row.dataset.highlightTimer = String(timerId);
    };
    const el = document.getElementById(targetId);
    if (el) {
      highlight(el);
      return true;
    }
    if (!chatWindow.reveal(`msg:${replyToId}`)) return false;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (session !== dialogSessionRef.current) return;
        const revealed = document.getElementById(targetId);
        if (revealed) highlight(revealed);
      });
    });
    return true;
  };

  const seekToMessage = async (replyToId: string | number) => {
    if (scrollToLoadedMessage(replyToId)) return;

    if (!currentDialogIdRef.current) return;
    if (loadingOlder) {
      showNote({ content: lang?.chat_source_message_wait || 'История чата загружается. Повторите переход через несколько секунд', type: 'info', time: 5 });
      return;
    }

    setLoadingOlder(true);
    let found = false;
    let currentEarliestId = getEarliestMessageId(messages);
    let currentMessages = messages;
    let newForeignUser: DialogUser | null = null;

    const session = dialogSessionRef.current;
    try {
    for (let batch = 0; batch < 10 && session === dialogSessionRef.current; batch++) {
      if (!currentEarliestId || currentEarliestId <= 1) break;

      const result = await AncialAPI.getDialog<DialogMessagesResponse>(
        currentDialogIdRef.current,
        undefined,
        200,
        undefined,
        currentEarliestId
      );

      if (session !== dialogSessionRef.current) return;

      const nextMessages = Array.isArray(result) ? result : Array.isArray(result.messages) ? result.messages : [];
      if (result && !Array.isArray(result) && result.foreignUser) {
        newForeignUser = result.foreignUser as DialogUser;
      }

      if (!nextMessages.length) break;

      const olderMessages = sortMessages(nextMessages);
      currentMessages = mergeMessages(currentMessages, olderMessages);
      const nextEarliestId = getEarliestMessageId(currentMessages);
      if (nextEarliestId >= currentEarliestId) break;
      currentEarliestId = nextEarliestId;

      if (currentMessages.some(m => getMessageId(m) == replyToId)) {
        found = true;
        break;
      }
      if (currentEarliestId <= Number(replyToId)) break;
    }

    if (currentMessages.length > messages.length) {
      if (newForeignUser) {
        const nextForeignUser = mergeDialogUser(currentForeignUserRef.current, newForeignUser);
        currentForeignUserRef.current = nextForeignUser;
        setForeignUser(nextForeignUser);
      }

      setMessages(currentMessages);

      const cacheKey = currentMessageCacheKeyRef.current;
      if (cacheKey) {
        writeMessageCache({
          cacheKey,
          dialogHash: currentDialogHashRef.current || '',
          dialogId: currentDialogIdRef.current,
          foreignUser: currentForeignUserRef.current,
          dialogMeta: currentDialogMetaRef.current,
          keepSide: 'oldest',
          messages: currentMessages,
        });
      }
      hasMoreMessagesRef.current = currentEarliestId > 1;
    }

    if (found) {
      setTimeout(() => {
        if (session === dialogSessionRef.current) scrollToLoadedMessage(replyToId);
      }, 100);
    } else if (session === dialogSessionRef.current) {
      showNote({ content: lang?.chat_source_message_not_found || 'Не удалось найти сообщение в истории чата', type: 'info', time: 5 });
    }
    } catch (error) {
      if (session !== dialogSessionRef.current) return;
      console.error('Failed to find message', error);
      showNote({ content: lang?.failed_to_load_dialog || 'Не удалось загрузить диалог', type: 'error', time: 5 });
    } finally {
      if (session === dialogSessionRef.current) setLoadingOlder(false);
    }
  };

  const clearDialogUnreadLocally = (targetIdOrHash: number | string) => {
    const target = typeof targetIdOrHash === 'number' ? targetIdOrHash : normalizeHash(targetIdOrHash);
    if (!target) return;
    const matches = (dialog: DialogListItem) => typeof target === 'number'
      ? Number(dialog.id) === target
      : normalizeHash(dialog.hash) === target;
    const updated = markDialogRead(dialogsSnapshotRef.current, matches);
    if (updated.unread === 0) return;

    // Mark synchronously before announcing the delta: opening the same chat twice must not subtract twice.
    dialogsSnapshotRef.current = updated.dialogs;
    setDialogs((current) => markDialogRead(current, matches).dialogs);
    writeDialogsCache(updated.dialogs);
    window.dispatchEvent(new CustomEvent('ancial:unread_update', {
      detail: { type: 'messages', delta: -updated.unread },
    }));
  };

  const loadDialogByHash = async (hash: string, session: number) => {
    if (session !== dialogSessionRef.current) return;

    const normalizedHash = normalizeHash(hash);
    clearDialogUnreadLocally(normalizedHash);
    setDialogError('');
    hasMoreMessagesRef.current = true;
    setLoadingOlder(false);
    setLoadingNewer(false);

    const dialogFromList = dialogs.find((d) => normalizeHash(d.hash) === normalizedHash);
    let cached = readMessageCacheByHash(currentUserId, normalizedHash);
    if (!cached && dialogFromList?.id) {
      cached = readMessageCache(getMessageCacheKey(currentUserId, toNumber(dialogFromList.id)));
    }

    const rawImg = cached?.dialogMeta?.img || cached?.dialogMeta?.bg || dialogFromList?.bg || dialogFromList?.img || '';
    let cachedMembers = cached?.dialogMeta?.members;
    const targetDialogId = toNumber(cached?.dialogMeta?.id || dialogFromList?.id);
    if (!cachedMembers || !cachedMembers.length) {
      if (targetDialogId > 0) {
        cachedMembers = getDialogMembersCache(targetDialogId) ?? undefined;
      }
    }

    const cachedDialogMeta: DialogMeta | null = (cached?.dialogMeta || dialogFromList) ? ({
      id: cached?.dialogMeta?.id || dialogFromList?.id,
      hash: cached?.dialogMeta?.hash || dialogFromList?.hash || normalizedHash,
      img: normalizeAssetUrl(rawImg, ''),
      members: cachedMembers,
      blocked: Boolean(cached?.dialogMeta?.blocked ?? dialogFromList?.blocked),
    }) : null;

    const cachedForeignUser: DialogUser | null = cached?.foreignUser || mapDialogListItemToUser(dialogFromList);

    if (session !== dialogSessionRef.current) return;

    const hasCachedDialog = Boolean(cachedDialogMeta && cachedForeignUser);
    if (hasCachedDialog && cachedDialogMeta && cachedForeignUser) {
      setSelectedDialog(cachedDialogMeta);
      currentDialogMetaRef.current = cachedDialogMeta;
      setForeignUser(cachedForeignUser);
      currentForeignUserRef.current = cachedForeignUser;
      currentDialogIdRef.current = toNumber(cachedDialogMeta.id);
      currentDialogHashRef.current = normalizedHash;
      currentForeignUserIdRef.current = toNumber(cachedForeignUser?.id);
      currentMessageCacheKeyRef.current = getMessageCacheKey(currentUserId, currentDialogIdRef.current);
      setBlockedDialog(Boolean(
        cachedDialogMeta.blocked
        || cachedDialogMeta.foreign_banned
        || (cachedForeignUser?.active !== undefined && cachedForeignUser?.active !== null && Number(cachedForeignUser.active) === 0),
      ));

      const cachedMsgs = cached?.messages ? sortMessages(cached.messages) : [];
      // Always set messages (even empty) to immediately clear the previous dialog's messages
      setMessages(cachedMsgs);
      scrollToLatest();
      setDialogLoading(false);
    } else {
      setDialogLoading(true);
      setBlockedDialog(false);
      setSelectedDialog(null);
      currentDialogMetaRef.current = null;
      setForeignUser(null);
      setMessages([]);
    }

    try {
      const result = await AncialAPI.getDialogByHash<ApiEnvelope<DialogByHashResponse>>(hash);

      if (session !== dialogSessionRef.current) return;

      const raw = result as ApiEnvelope<DialogByHashResponse>;
      const payload = raw.data ?? raw;
      const dialogMetaRaw = payload.dialog ?? null;

      if (!dialogMetaRaw?.id) {
        throw new Error(payload.error ?? (lang?.dialog_not_found || 'Диалог не найден'));
      }

      if (Array.isArray(dialogMetaRaw.members) && dialogMetaRaw.members.length > 0) {
        writeGroupMembersCache(toNumber(dialogMetaRaw.id), dialogMetaRaw.members);
      }

      const serverImg = dialogMetaRaw.img || dialogMetaRaw.bg || cachedDialogMeta?.img || '';
      const dialogMeta: DialogMeta = {
        ...dialogMetaRaw,
        active_mute: payload.active_mute ?? null,
        community_permissions: payload.community_permissions ?? null,
        img: normalizeAssetUrl(serverImg, ''),
      };

      const nextForeignUser = mergeDialogUser(currentForeignUserRef.current, payload.foreignUser);

      setSelectedDialog(dialogMeta);
      currentDialogMetaRef.current = dialogMeta;
      setForeignUser(nextForeignUser);
      currentForeignUserRef.current = nextForeignUser;

      setBlockedDialog(Boolean(
        dialogMeta?.blocked
        || dialogMeta?.foreign_banned
        || (nextForeignUser?.active !== undefined && nextForeignUser?.active !== null && Number(nextForeignUser.active) === 0),
      ));

      currentDialogIdRef.current = toNumber(dialogMeta.id);
      currentDialogHashRef.current = normalizeHash(dialogMeta.hash ?? hash);
      currentForeignUserIdRef.current = toNumber(nextForeignUser?.id);
      currentMessageCacheKeyRef.current = currentDialogIdRef.current
        ? getMessageCacheKey(currentUserId, currentDialogIdRef.current)
        : '';

      await loadMessagesInitial(session);
    } catch (error) {
      console.error('Failed to load dialog by hash', error);

      if (session !== dialogSessionRef.current) return;
      if (hasCachedDialog) return;

      setDialogError(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.failed_to_open_dialog || 'Не удалось открыть диалог'));
      router.replace('/messages');
    } finally {
      if (session === dialogSessionRef.current) {
        setDialogLoading(false);
      }
    }
  };


  const handlePresenceUpdate = (userId: number, payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const currentForeignUserId = currentForeignUserIdRef.current;
    if (currentForeignUserId > 0 && userId !== currentForeignUserId) return;

    const nextLastOnline = resolvePresenceLastOnline(payload as WsPayload);
    if (nextLastOnline === null) return;

    if (currentForeignUserId === 0) {
      currentForeignUserIdRef.current = userId;
      globalWS.subscribePresence([userId]);
    }

    setForeignUser((currentForeignUser) => {
      if (!currentForeignUser) {
        return currentForeignUser;
      }

      const knownUserId = toNumber(currentForeignUser.id);
      if (knownUserId > 0 && knownUserId !== userId) return currentForeignUser;

      return {
        ...currentForeignUser,
        id: knownUserId || userId,
        lastonlinetime: nextLastOnline,
      };
    });

    setDialogs((currentDialogs) => {
      const currentDialogHash = currentDialogHashRef.current;
      if (!currentDialogHash) {
        return currentDialogs;
      }

      return currentDialogs.map((dialog) =>
        normalizeHash(dialog.hash) === currentDialogHash
          ? {
            ...dialog,
            Ulastonline: nextLastOnline,
          }
          : dialog,
      );
    });
  };

  const handleWsMessageDeleted = (payload?: unknown) => {
    const messageId = getPayloadMessageId(payload);
    if (!messageId) return;

    setMessages((currentMessages) => {
      const nextMessages = currentMessages.filter((message) => getMessageId(message) !== messageId);
      persistMessages({
        keepSide: 'newest',
        nextMessages,
      });
      return nextMessages;
    });

    void loadDialogs({ force: true });
  };

  const handleWsMessageEdited = (payload?: unknown) => {
    const messageId = getPayloadMessageId(payload);
    const newText = getPayloadMessageText(payload);
    if (!messageId || !newText) return;

    setMessages((currentMessages) => {
      const nextMessages = currentMessages.map((message) =>
        getMessageId(message) === messageId
          ? {
            ...message,
            message: escapeHtml(newText),
          }
          : message,
      );

      // Не блокируем кадры анимации реакции синхронной сериализацией кэша в localStorage.
      window.setTimeout(() => {
        persistMessages({
          keepSide: 'newest',
          nextMessages,
        });
      }, 300);

      return nextMessages;
    });

    void loadDialogs({ force: true });
  };

  const sendTypingSignal = () => {
    const dialogId = currentDialogIdRef.current;
    if (!dialogId || !globalWS.isConnected()) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2000) return;
    lastTypingSentRef.current = now;

    globalWS.send({
      type: 'typing',
      dialog_id: dialogId,
      typing: true,
    });
  };

  const handleWsTyping = (payload?: unknown) => {
    const dataObj = ((payload as WsPayload)?.data ?? payload) as WsPayloadData;
    const typingUserId = toNumber(dataObj?.user_id ?? dataObj?.sender_id ?? (payload as WsPayload)?.user_id);
    const isTyping = dataObj?.typing !== false && (payload as WsPayload)?.typing !== false;

    if (!typingUserId || typingUserId === currentUserId) return;

    const userName = String(dataObj?.fname || dataObj?.name || '');

    setTypingUsers((prev) => {
      if (!isTyping) {
        const next = { ...prev };
        delete next[typingUserId];
        return next;
      }
      return {
        ...prev,
        [typingUserId]: { name: userName, until: Date.now() + 3500 },
      };
    });
  };

  const scheduleWsRefresh = () => {
    if (wsRefreshTimerRef.current !== null) return;

    wsRefreshTimerRef.current = window.setTimeout(() => {
      wsRefreshTimerRef.current = null;
      void loadMessagesNewer(dialogSessionRef.current);
      void loadDialogs({ force: true });
    }, 150);
  };

  const handleWsMessageNew = (payload?: unknown) => {
    const wsPayload = payload as WsPayload | undefined;
    const dataObj = wsPayload?.data as WsPayloadData | undefined;
    const senderId = toNumber(dataObj?.sender_id ?? dataObj?.user_id ?? wsPayload?.user_id);

    if (senderId && senderId !== currentUserId) {
      setTypingUsers((prev) => {
        if (prev[senderId]) {
          const next = { ...prev };
          delete next[senderId];
          return next;
        }
        return prev;
      });
    }

    scheduleWsRefresh();
  };

  /** Собеседник прочитал сообщения: дописываем его в read_by, не перезагружая чат. */
  const handleWsMessageRead = (payload?: unknown) => {
    const wsPayload = payload as WsPayload | undefined;
    const dataObj = (wsPayload?.data ?? wsPayload) as { reader_id?: number | string; message_ids?: Array<number | string> } | undefined;
    const readerId = toNumber(dataObj?.reader_id);
    const ids = new Set((dataObj?.message_ids ?? []).map((id) => String(id)));
    if (!readerId || readerId === currentUserId || !ids.size) return;
    setMessages((currentMessages) => {
      const nextMessages = currentMessages.map((msg) => {
        if (!ids.has(String(getMessageId(msg)))) return msg;
        const readBy = Array.isArray(msg.read_by) ? msg.read_by : [];
        if (readBy.some((id) => Number(id) === readerId)) return msg;
        return { ...msg, status: 1, read_by: [...readBy, readerId] };
      });
      persistMessages({ keepSide: 'newest', nextMessages });
      return nextMessages;
    });
    void loadDialogs({ force: true });
  };

  const handleWsMessageReaction = (payload?: unknown) => {
    const wsPayload = payload as WsPayload | undefined;
    const dataObj = (wsPayload?.data ?? wsPayload) as WsPayloadData;
    const msgId = getPayloadMessageId(payload);
    const reaction = String(dataObj?.reaction || wsPayload?.reaction || '');
    const action = String(dataObj?.action || wsPayload?.action || '');
    const reactedByStr = String(dataObj?.reacted_by ?? dataObj?.user_id ?? dataObj?.sender_id ?? wsPayload?.user_id ?? wsPayload?.reacted_by ?? 0);

    if (msgId && reaction && action) {
      // Игнорируем WS-эхо собственной реакции, пока локальная анимация ещё идёт (коммит в messages придёт по таймеру).
      if (reactedByStr === String(currentUserId) && (pendingReactionUntilRef.current.get(msgId) ?? 0) > Date.now()) {
        return;
      }
      setMessages((currentMessages) => {
        let changed = false;
        const nextMessages = currentMessages.map((msg) => {
          if (getMessageId(msg) !== msgId) return msg;
          const currentReactions = parseReactions(msg.reactions);
          let nextReactions = [...currentReactions];
          if (action === 'add' || action === 'create') {
            const existingIndex = nextReactions.findIndex((r) => r.userId === reactedByStr);
            if (existingIndex !== -1) {
              nextReactions.splice(existingIndex, 1);
            }
            nextReactions.push({ userId: reactedByStr, emoji: reaction });
          } else {
            nextReactions = nextReactions.filter(
              (r) => !(r.userId === reactedByStr && (r.emoji === reaction || !reaction)),
            );
          }
          const nextReactionsStr = nextReactions.map((r) => `${r.userId}:${r.emoji}`).join('|');
          if (nextReactionsStr === (msg.reactions || '')) return msg;
          changed = true;
          return {
            ...msg,
            reactions: nextReactionsStr,
          };
        });

        if (!changed) return currentMessages;

        window.setTimeout(() => {
          persistMessages({
            keepSide: 'newest',
            nextMessages,
          });
        }, 300);

        return nextMessages;
      });
      return;
    }

    void loadMessagesInitial(dialogSessionRef.current, true);
    void loadDialogs({ force: true });
  };

  const handleWsCallSignal = () => {
    setHasActiveCall(true);
    if (activeCallTimeoutRef.current !== null) {
      window.clearTimeout(activeCallTimeoutRef.current);
    }
    // Keep the "active call" indication alive for 10 seconds after the last signal
    activeCallTimeoutRef.current = window.setTimeout(() => {
      setHasActiveCall(false);
      activeCallTimeoutRef.current = null;
    }, 10000);
  };

  useEffect(() => {
    if (!isAuthenticated) return undefined;

    // Первичная загрузка диалогов: сеттлеры внутри loadDialogs после await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDialogs();

    // Новые сообщения в любых чатах приходят по WebSocket (global-ws → ancial:unread_update) —
    // по ним и обновляем список; пачку событий сводим в один запрос.
    let refreshTimer = 0;
    const refreshSoon = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => void loadDialogs({ force: true }), 400);
    };
    const handleUnread = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: string; delta?: number }>).detail;
      if (detail?.type === 'messages' && (detail.delta ?? 1) > 0) refreshSoon();
    };
    // Вернулись на вкладку или переподключились — могли что-то пропустить.
    const handleVisible = () => {
      if (!document.hidden) refreshSoon();
    };
    let wasConnected = globalWS.isConnected();
    const unsubscribeNet = globalWS.subscribeNetStatus(() => {
      const connected = globalWS.isConnected();
      if (connected && !wasConnected) refreshSoon();
      wasConnected = connected;
    });

    // Опрос — только страховка: соединения нет, а вкладка на экране.
    const timer = window.setInterval(() => {
      if (document.hidden || globalWS.isConnected()) return;
      void loadDialogs();
    }, DIALOGS_REFRESH_INTERVAL_MS);

    window.addEventListener('ancial:unread_update', handleUnread);
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(refreshTimer);
      unsubscribeNet();
      window.removeEventListener('ancial:unread_update', handleUnread);
      document.removeEventListener('visibilitychange', handleVisible);
    };
    // Polling should restart only when auth state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || authLoading) return;

    dialogSessionRef.current += 1;
    const session = dialogSessionRef.current;
    teardownWs();

    if (!routeHash) {
      // Нет активного диалога — терминальный сброс состояния, resetDialogState и есть источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      resetDialogState();
      return;
    }

    setSettingsModalOpen(false);
    setGroupInfoModalOpen(false);
    setDeleteDialogModalOpen(false);
    setEditMessageModalOpen(false);
    setDialogWallpaperPreset(null);
    void loadDialogByHash(routeHash, session);

    return () => {
      dialogSessionRef.current += 1;
      teardownWs();
    };
    // The dialog session is driven by auth/hash changes; helpers read current refs/state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, routeHash]);

  useEffect(() => {
    const dialogId = currentDialogIdRef.current;
    const dialogHash = currentDialogHashRef.current || routeHash;
    setActiveDialogGlobals(dialogId || 0, dialogHash || '');

    if (!isAuthenticated || !dialogId || blockedDialog) return undefined;

    globalWS.subscribeDialog(dialogId);
    globalWS.addDialogListener('message:new', handleWsMessageNew);
    globalWS.addDialogListener('message:deleted', handleWsMessageDeleted);
    globalWS.addDialogListener('message:edited', handleWsMessageEdited);
    globalWS.addDialogListener('message:reaction', handleWsMessageReaction);
    globalWS.addDialogListener('message:read', handleWsMessageRead);
    globalWS.addDialogListener('user:typing', handleWsTyping);
    globalWS.addDialogListener('typing', handleWsTyping);
    globalWS.addDialogListener('call:signal', handleWsCallSignal);
    globalWS.addDialogListener('voice:signal', handleVoiceRoomSignal);
    globalWS.addGlobalPresenceListener(handlePresenceUpdate);

    const foreignUserId = currentForeignUserIdRef.current;
    if (foreignUserId > 0) {
      globalWS.addPresenceListener(foreignUserId, handlePresenceUpdate);
      globalWS.subscribePresence([foreignUserId]);
    }

    return () => {
      setActiveDialogGlobals(0, '');
      teardownWs();
    };
    // WS subscriptions are keyed by dialog/user ids; handlers intentionally keep current state via refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockedDialog, isAuthenticated, selectedDialog?.id, foreignUser?.id, routeHash]);

  useEffect(() => {
    if (!routeHash || !selectedDialogId) return;
    // На телефонах и планшетах (сенсор без мыши) не открываем клавиатуру при входе в чат — только на ПК.
    if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;

    const frame = window.requestAnimationFrame(() => {
      composerRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [routeHash, selectedDialogId]);


  const handleDialogOpen = (hash: string) => {
    const normalizedHash = normalizeHash(hash);
    if (!normalizedHash || normalizedHash === routeHash) return;
    if (!isDesktop && !routeHash && typeof window !== 'undefined') {
      savedMobileListScrollYRef.current = window.scrollY || document.documentElement.scrollTop || 0;
    }
    setActiveDialogGlobals(currentDialogIdRef.current || 0, normalizedHash);
    clearDialogUnreadLocally(normalizedHash);
    setRouteHash(normalizedHash);
    window.history.pushState(null, '', `/messages/${encodeURIComponent(normalizedHash)}`);
  };

  const handleDialogClose = () => {
    setActiveDialogGlobals(0, '');
    setRouteHash('');
    window.history.pushState(null, '', '/messages');
  };

  const sendReaction = async (messageId: number, reaction: string, action: 'add' | 'delete') => {
    if (!communityChatAccess.canAddReactions) return;
    const currentMsg = messagesRef.current.find((msg) => getMessageId(msg) === messageId);
    const baseRaw = pendingReactionValuesRef.current.get(messageId) ?? currentMsg?.reactions ?? '';
    const { reactions: nextReactionsStr, targetAction } = applyReactionUpdate(baseRaw, currentUserId, reaction, action);
    pendingReactionValuesRef.current.set(messageId, nextReactionsStr);
    pendingReactionUntilRef.current.set(messageId, Date.now() + 450);

    // Пузырь уже обновился локально и крутит анимацию без ререндера всей страницы;
    // в общий стейт messages и localStorage коммитим сразу после завершения анимации.
    const prevTimer = pendingReactionTimersRef.current.get(messageId);
    if (prevTimer !== undefined) window.clearTimeout(prevTimer);
    pendingReactionTimersRef.current.set(
      messageId,
      window.setTimeout(() => {
        pendingReactionTimersRef.current.delete(messageId);
        const committed = pendingReactionValuesRef.current.get(messageId);
        pendingReactionValuesRef.current.delete(messageId);
        if (committed === undefined) return;
        setMessages((currentMessages) => {
          let changed = false;
          const nextMessages = currentMessages.map((msg) => {
            if (getMessageId(msg) !== messageId) return msg;
            if ((msg.reactions || '') === committed) return msg;
            changed = true;
            return { ...msg, reactions: committed };
          });
          if (!changed) return currentMessages;
          persistMessages({ keepSide: 'newest', nextMessages });
          return nextMessages;
        });
      }, 280),
    );

    try {
      await AncialAPI.messageAction('reaction', { msg_id: messageId, reaction, action: targetAction });
    } catch (error) {
      const pendingTimer = pendingReactionTimersRef.current.get(messageId);
      if (pendingTimer !== undefined) {
        window.clearTimeout(pendingTimer);
        pendingReactionTimersRef.current.delete(messageId);
      }
      pendingReactionValuesRef.current.delete(messageId);
      pendingReactionUntilRef.current.delete(messageId);
      console.error('Failed to update reaction', error);
      notify({
        content: lang?.somethingwrong || 'Произошла ошибка =(',
        type: 'error',
      });
      await loadMessagesInitial(dialogSessionRef.current, true);
    }
  };

  const handleMessageDelete = async (message: DialogMessage) => {
    const messageId = getMessageId(message);
    if (!messageId) return;

    const numericMessageId = Number(messageId);
    const token = message.client_token;
    if (message.isSending && token && outbox[token]) {
      if (sendingTokens.current.has(token)) cancelledMessageIdsRef.current.add(numericMessageId);
      setOutbox((entries) => {
        const next = { ...entries };
        delete next[token];
        return next;
      });
      return;
    }

    if (message.isSending || !isRealMessageId(numericMessageId)) {
      if (numericMessageId) {
        cancelledMessageIdsRef.current.add(numericMessageId);
      }
      setMessages((currentMessages) => {
        const nextMessages = currentMessages.filter((item) => Number(getMessageId(item)) !== numericMessageId);
        persistMessages({
          keepSide: 'newest',
          nextMessages,
        });
        return nextMessages;
      });
      notify({
        content: lang?.messagedeleted || 'Сообщение удалено',
        type: 'success',
      });
      return;
    }

    try {
      const response = await AncialAPI.messageAction<{ message?: string }>('delete', { msg_id: numericMessageId });
      const text = response.message || '';

      setMessages((currentMessages) => {
        const nextMessages = currentMessages.filter((item) => Number(getMessageId(item)) !== numericMessageId);
        persistMessages({
          keepSide: 'newest',
          nextMessages,
        });
        return nextMessages;
      });

      if (text) {
        notify({
          content: getApiMessage(text, lang, text),
          type: 'success',
        });
      }

      void loadDialogs({ force: true });
    } catch (error) {
      console.error('Failed to delete message', error);
      notify({
        content: lang?.somethingwrong || 'Произошла ошибка =(',
        type: 'error',
      });
    }
  };

  const handleMessageEditOpen = (message: DialogMessage) => {
    editingMessageRef.current = message;
    setEditingValue(getEditableMessageText(message));
    setEditMessageModalOpen(true);
  };

  // Колбэки пузырей — стабильные ссылки поверх свежих обработчиков: иначе memo(MessageBubble)
  // не срабатывал бы, и каждая буква в поле ввода перерисовывала бы всю ленту.
  const bubbleHandlersRef = useRef({ handleMessageDelete, handleMessageEditOpen, seekToMessage, sendReaction });
  useEffect(() => {
    bubbleHandlersRef.current = { handleMessageDelete, handleMessageEditOpen, seekToMessage, sendReaction };
  });
  const handleBubbleAddReaction = useCallback((messageId: number, reaction: string) => {
    void bubbleHandlersRef.current.sendReaction(messageId, reaction, 'add');
  }, []);
  const handleBubbleDeleteReaction = useCallback((messageId: number, reaction: string) => {
    void bubbleHandlersRef.current.sendReaction(messageId, reaction, 'delete');
  }, []);
  const handleBubbleReply = useCallback((message: DialogMessage) => {
    setReplyingTo(message);
    composerRef.current?.focus();
  }, [setReplyingTo]);
  const handleBubbleForward = useCallback((message: DialogMessage) => {
    setForwardingMessage(message);
  }, []);
  const handleBubbleDelete = useCallback((message: DialogMessage) => {
    void bubbleHandlersRef.current.handleMessageDelete(message);
  }, []);
  const handleBubbleEdit = useCallback((message: DialogMessage) => {
    bubbleHandlersRef.current.handleMessageEditOpen(message);
  }, []);
  const handleBubbleReplyClick = useCallback((replyToId: string | number) => {
    void bubbleHandlersRef.current.seekToMessage(replyToId);
  }, []);

  const handleMessageEditSave = async () => {
    const messageId = getMessageId(editingMessageRef.current ?? {});
    const nextValue = editingValue.trim();

    if (!messageId || !nextValue) {
      notify({
        content: lang?.enter_new_message || 'Введите новый текст сообщения',
        type: 'error',
      });
      return;
    }

    try {
      const response = await AncialAPI.messageAction<{ message?: string }>('edit', { msg_id: messageId, msg_data: nextValue });
      const text = response.message || '';

      setMessages((currentMessages) => {
        const nextMessages = currentMessages.map((message) =>
          getMessageId(message) === messageId
            ? {
              ...message,
              message: escapeHtml(nextValue),
            }
            : message,
        );

        persistMessages({
          keepSide: 'newest',
          nextMessages,
        });

        return nextMessages;
      });

      setEditMessageModalOpen(false);
      editingMessageRef.current = null;
      setEditingValue('');

      notify({
        content: getApiMessage(text, lang) || (lang?.edit_message || 'Сообщение обновлено'),
        type: 'success',
      });

      void loadDialogs({ force: true });
    } catch (error) {
      console.error('Failed to edit message', error);
      notify({
        content: lang?.somethingwrong || 'Произошла ошибка =(',
        type: 'error',
      });
    }
  };

  /** Закрепить/открепить или включить/выключить звук диалога (личная настройка). Сразу в списке, при ошибке — откат. */
  const updateDialogPref = async (dialog: DialogListItem, action: 'mute' | 'pin' | 'unmute' | 'unpin') => {
    const dialogId = toNumber(dialog.id);
    if (!dialogId) return;
    const applyPatch = (patch: Pick<DialogListItem, 'muted' | 'pinned_at'>) =>
      setDialogs((current) => current.map((item) => (toNumber(item.id) === dialogId ? { ...item, ...patch } : item)));
    const previous = { muted: Boolean(dialog.muted), pinned_at: dialog.pinned_at ?? null };
    // Новое закрепление сразу встаёт выше прочих закреплённых; точное время придёт в ответе сервера.
    applyPatch(action === 'pin' ? { pinned_at: Math.max(0, ...dialogs.map((item) => item.pinned_at ?? 0)) + 1 } : action === 'unpin' ? { pinned_at: null } : { muted: action === 'mute' });

    try {
      const result = await AncialAPI.dialogPrefs<{ muted?: boolean; pinned_at?: number | null }>(action, dialogId);
      applyPatch({ muted: Boolean(result?.muted), pinned_at: result?.pinned_at ?? null });
      cache.remove(DIALOGS_CACHE_KEY, { category: 'chats', subcategory: 'dialogs' });
    } catch (error) {
      applyPatch(previous);
      const code = error instanceof Error ? error.message : '';
      notify({
        content: code === 'pin_limit'
          ? (lang?.dialog_pin_limit || 'Можно закрепить не больше 5 чатов')
          : getApiMessage(code || null, lang, lang?.somethingwrong || 'Произошла ошибка =('),
        type: 'error',
      });
    }
  };

  const sidebarHandlersRef = useRef({ handleDialogOpen, updateDialogPref, loadDialogs });
  useEffect(() => {
    sidebarHandlersRef.current = { handleDialogOpen, updateDialogPref, loadDialogs };
  });
  const handleSidebarOpenDialog = useCallback((dialogHash: string) => {
    sidebarHandlersRef.current.handleDialogOpen(dialogHash);
  }, []);
  const handleSidebarUpdateDialogPref = useCallback((dialog: DialogListItem, action: 'mute' | 'unmute' | 'pin' | 'unpin') => {
    void sidebarHandlersRef.current.updateDialogPref(dialog, action);
  }, []);
  const handleSidebarRetryLoadDialogs = useCallback(() => {
    setDialogsError('');
    setDialogsLoading(true);
    void sidebarHandlersRef.current.loadDialogs({ force: true });
  }, []);
  const handleSidebarOpenCreateGroup = useCallback(() => {
    setCreateGroupModalOpen(true);
  }, []);

  const handleDialogDelete = async () => {
    const dialogId = currentDialogIdRef.current;
    if (!dialogId) return;

    try {
      const response = await AncialAPI.dialogAction<{ message?: string }>('delete', dialogId);
      const text = response.message || '';

      cache.remove(DIALOGS_CACHE_KEY, { category: 'chats', subcategory: 'dialogs' });

      setDeleteDialogModalOpen(false);
      handleDialogClose();
      await loadDialogs({ force: true });

      if (text) {
        notify({
          content: getApiMessage(text, lang, text),
          type: 'success',
        });
      }
    } catch (error) {
      console.error('Failed to delete dialog', error);
      notify({
        content: lang?.somethingwrong || 'Произошла ошибка =(',
        type: 'error',
      });
    }
  };

  const addFilesToAttachments = useCallback((files: FileList | File[]) => {
    const validImageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!validImageFiles.length) return;

    validImageFiles.forEach((file) => {
      const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      let previewUrl = '';
      try {
        previewUrl = URL.createObjectURL(file);
      } catch {
        // Fallback
      }

      const newAttachment: AttachedChatImage = {
        id,
        file,
        previewUrl,
        uploading: true,
      };

      setAttachedImages((prev) => [...prev, newAttachment]);

      uploadImageDetailed(file, {
        type: 'chat',
        targetType: 'dialog',
        targetId: currentDialogIdRef.current || undefined,
      })
        .then((result) => {
          if (!(Number(result.media_id) > 0)) throw new Error('Upload did not return a media ID');
          setAttachedImages((prev) =>
            prev.map((item) =>
              item.id === id
                ? { ...item, uploading: false, uploadedUrl: result.url, uploadedMediaId: result.media_id }
                : item
            )
          );
        })
        .catch((err) => {
          console.error('Failed to upload attached image', err);
          setAttachedImages((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, uploading: false, error: true } : item
            )
          );
        });
    });
  }, [setAttachedImages]);

  const removeAttachment = useCallback((id: string) => {
    setAttachedImages((prev) => {
      const item = prev.find((i) => i.id === id);
      if (item?.previewUrl && item.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(item.previewUrl);
      }
      if (item && (item.uploadedMediaId || item.uploadedUrl)) {
        void deleteUploadedImage({
          media_id: item.uploadedMediaId,
          url: item.uploadedUrl,
        });
      }
      return prev.filter((i) => i.id !== id);
    });
  }, [setAttachedImages]);

  const handleChatPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    // Синхронно проверяем наличие image-файлов в DataTransfer
    // (работает для файлов, перетащенных или скопированных в Chromium/Windows)
    const syncImageItems = Array.from(event.clipboardData?.items ?? []).filter(
      (it) => it.kind === 'file' && it.type.startsWith('image/')
    );
    const syncFileImages = Array.from(event.clipboardData?.files ?? []).filter(
      (f) => f.type.startsWith('image/')
    );

    if (syncImageItems.length > 0 || syncFileImages.length > 0) {
      // Есть синхронные файлы — блокируем paste-текст и клонируем сразу
      event.preventDefault();
      extractImagesFromClipboard(event).then((imageFiles) => {
        if (imageFiles.length > 0) {
          addFilesToAttachments(imageFiles);
        }
      });
      return;
    }

    // Синхронных файлов нет — пробуем Async Clipboard API.
    // Сюда попадают macOS-скриншоты (Cmd+Shift+4 → Cmd+V):
    // они видны только через navigator.clipboard.read(), а не через DataTransfer.
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.read === 'function'
    ) {
      navigator.clipboard
        .read()
        .then(async (items) => {
          const imageFiles = await readClipboardImages(items);
          if (imageFiles.length > 0) {
            addFilesToAttachments(imageFiles);
          }
        })
        .catch(() => {
          // Пользователь отказал или браузер не поддерживает — игнорируем
        });
    }
  };

  const handleChatDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setIsDraggingOverChat(true);
    }
  };

  const handleChatDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOverChat(false);
  };

  const handleChatDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOverChat(false);
    if (!canUseComposer || !e.dataTransfer.files) return;
    addFilesToAttachments(e.dataTransfer.files);
  };

  const handleMessageImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!canUseComposer || !event.target.files) {
      event.target.value = '';
      return;
    }
    addFilesToAttachments(event.target.files);
    event.target.value = '';
  };

  const handleDialogWallpaperPresetChange = async (presetId: ChatWallpaperPresetId | null) => {
    const dialogId = currentDialogIdRef.current;
    const dialogKey = normalizeHash(currentDialogHashRef.current || routeHash);
    const encoded = encodeWallpaperPresetUrl(presetId);

    setDialogWallpaperPreset(presetId);
    writeChatWallpaperPreset(dialogKey, presetId);

    if (dialogKey) {
      setSelectedDialog((currentDialog) =>
        currentDialog
          ? { ...currentDialog, img: encoded, bg: encoded, background: encoded }
          : currentDialog,
      );
      setDialogs((prevDialogs) =>
        prevDialogs.map((d) =>
          normalizeHash(d.hash) === dialogKey
            ? { ...d, img: encoded, bg: encoded, background: encoded }
            : d
        )
      );
    }

    if (!dialogId || !dialogKey) return;

    try {
      const result = await AncialAPI.updateDialogBackground<{ image_url?: string }>(dialogId, encoded);
      const nextBackground = encoded === '' ? '' : (result?.image_url ?? encoded);

      setSelectedDialog((currentDialog) =>
        currentDialog
          ? { ...currentDialog, img: nextBackground, bg: nextBackground, background: nextBackground }
          : currentDialog,
      );
      setDialogs((prevDialogs) =>
        prevDialogs.map((d) =>
          normalizeHash(d.hash) === dialogKey
            ? { ...d, img: nextBackground, bg: nextBackground, background: nextBackground }
            : d
        )
      );
      notify({
        content: lang?.backgroundupdated || 'Фон обновлён',
        type: 'success',
      });
    } catch (error) {
      console.error('Failed to save dialog wallpaper preset', error);
      notify({
        content: getApiMessage(
          error instanceof Error && error.message ? error.message : null,
          lang,
          lang?.somethingwrong || 'Произошла ошибка =('
        ),
        type: 'error',
      });
    }
  };

  const handleDialogBackgroundUploadFile = async (file: File) => {
    const dialogId = currentDialogIdRef.current;
    const dialogHash = normalizeHash(currentDialogHashRef.current || routeHash);
    if (!file || !dialogId) return;

    setUploadingDialogBackground(true);
    notify({
      content: lang?.['loading...'] || 'Загрузка...',
      time: 5,
      type: 'info',
    });

    try {
      const imageUrl = await uploadImage(file);

      const result = await AncialAPI.updateDialogBackground<{ image_url?: string }>(dialogId, imageUrl);
      const nextBackground = result?.image_url || imageUrl;

      setDialogWallpaperPreset(null);
      writeChatWallpaperPreset(dialogHash, null);

      setSelectedDialog((currentDialog) =>
        currentDialog
          ? {
            ...currentDialog,
            img: nextBackground,
            bg: nextBackground,
            background: nextBackground,
          }
          : currentDialog,
      );

      setDialogs((prevDialogs) =>
        prevDialogs.map((d) =>
          normalizeHash(d.hash) === dialogHash
            ? { ...d, img: nextBackground, bg: nextBackground, background: nextBackground }
            : d
        )
      );

      notify({
        content: lang?.backgroundupdated || 'Фон обновлён',
        type: 'success',
      });
    } catch (error) {
      console.error('Failed to update dialog background', error);
      notify({
        content: getApiMessage(
          error instanceof Error && error.message ? error.message : null,
          lang,
          lang?.somethingwrong || 'Произошла ошибка =('
        ),
        type: 'error',
      });
    } finally {
      setUploadingDialogBackground(false);
    }
  };

  const handleDialogBackgroundClear = async () => {
    const dialogId = currentDialogIdRef.current;
    const dialogHash = normalizeHash(currentDialogHashRef.current || routeHash);
    setDialogWallpaperPreset(null);
    writeChatWallpaperPreset(dialogHash, null);
    if (!dialogId || !dialogHash || !rawDialogBackgroundUrl) return;

    try {
      await AncialAPI.updateDialogBackground(dialogId, '');

      setSelectedDialog((currentDialog) =>
        currentDialog
          ? {
            ...currentDialog,
            img: '',
            bg: '',
            background: '',
          }
          : currentDialog,
      );

      setDialogs((prevDialogs) =>
        prevDialogs.map((d) =>
          normalizeHash(d.hash) === dialogHash ? { ...d, img: '', bg: '', background: '' } : d
        )
      );
    } catch (error) {
      console.error('Failed to clear dialog background', error);
      notify({
        content: lang?.somethingwrong || 'Произошла ошибка =(',
        type: 'error',
      });
    }
  };

  const handleMessageSend = (rawText: string): boolean => {
    if (!canUseComposer) return false;

    const dialogId = currentDialogIdRef.current;
    const nextValue = rawText.trim();

    if (!dialogId) return false;

    if (!nextValue && attachedImages.length === 0) {
      notify({
        content:
          lang?.empty_message_warning || 'Ну хоть что-нибудь написали. Вот зачем так делать?',
        type: 'info',
      });
      return false;
    }

    if (hasUnreadyAttachments) return false;

    const currentAttached = [...attachedImages];
    const currentReplyingTo = replyingTo;
    const { id: tempId, token, timestamp } = allocateChatSendIdentity(lastLocalSendId.current);
    lastLocalSendId.current = tempId;
    const mediaIds = currentAttached.map(att => att.uploadedMediaId!);
    const optimisticAttachments = currentAttached.map(att => ({
      media_id: att.uploadedMediaId!,
      url: att.uploadedUrl || `/api/V2/media/Image.php?id=${att.uploadedMediaId}`,
    }));

    const optimisticMsg: DialogMessage = {
      id: tempId,
      dialog_id: dialogId,
      sender_id: currentUserId,
      message: nextValue ? escapeHtml(nextValue) : '',
      date: timestamp,
      isSending: true,
      client_token: token,
      reply_to: currentReplyingTo ? currentReplyingTo.id : null,
      reply_author: currentReplyingTo ? currentReplyingTo.sender_id : null,
      reply_msg: currentReplyingTo ? currentReplyingTo.message : null,
      reply_type: currentReplyingTo ? currentReplyingTo.type : null,
      type: currentAttached.length > 0 && !nextValue ? 1 : 0,
      attachments: optimisticAttachments.length > 0 ? optimisticAttachments : null,
    };

    const entry: QueuedChatSend = {
      payload: {
        di_id: dialogId,
        // Сервер (SendMessage.php) сам прогоняет $_POST['message'] через htmlspecialchars(..., ENT_QUOTES) —
        // отправляем сырой текст, иначе кавычки/апострофы/амперсанды экранируются дважды (That&#039;s).
        message: nextValue || '',
        media_ids: mediaIds.length ? mediaIds : undefined,
        ...(currentReplyingTo ? { reply_to: Number(currentReplyingTo.id) } : {}),
        client_token: token,
      },
      optimistic: optimisticMsg,
      phase: 'sending',
    };

    // The upload is complete; the outbox can render the uploaded media without retaining local blobs.
    currentAttached.forEach(att => { if (att.previewUrl.startsWith('blob:')) URL.revokeObjectURL(att.previewUrl); });
    setAttachedImages([]);
    setReplyingTo(null);
    scrollToLatest();
    if (entry.payload.message) triggerCelebration(entry.payload.message);
    void transmitChatMessage(entry);
    return true;
  };

  const transmitChatMessage = async (entry: QueuedChatSend) => {
    const token = entry.payload.client_token;
    if (sendingTokens.current.has(token)) return;
    sendingTokens.current.add(token);
    setOutbox((entries) => ({ ...entries, [token]: { ...entry, phase: 'sending' } }));
    const tempId = Number(entry.optimistic.id);
    let sentId: number;
    try {
      const result = await AncialAPI.sendMessage<{ msg_id?: number; data?: { msg_id?: number } }>(entry.payload);
      sentId = Number(result?.msg_id || result?.data?.msg_id);
      if (!(sentId > 0)) throw new Error('Message response is missing its ID');
    } catch (error) {
      if (cancelledMessageIdsRef.current.has(tempId)) {
        cancelledMessageIdsRef.current.delete(tempId);
      } else {
        console.error('Failed to send message', error);
        setOutbox((entries) => entries[token]
          ? { ...entries, [token]: { ...entry, phase: 'failed' } }
          : entries);
      }
      return;
    } finally {
      sendingTokens.current.delete(token);
    }

    if (cancelledMessageIdsRef.current.delete(tempId)) {
      void AncialAPI.messageAction('delete', { msg_id: sentId }).catch((error: unknown) => console.error('Failed to cancel sent message', error));
      return;
    }
    setOutbox((entries) => {
      if (!entries[token]) return entries;
      const next = { ...entries };
      delete next[token];
      return next;
    });
    if (currentDialogIdRef.current === entry.payload.di_id) {
      setMessages((messages) => messages.some(message => Number(getMessageId(message)) === sentId)
        ? messages
        : [...messages, { ...entry.optimistic, id: sentId, status: 0, isSending: false }]);
      void loadMessagesNewer(dialogSessionRef.current);
    }
    void loadDialogs({ force: true });
  };

  const retryChatSend = (message: DialogMessage) => {
    const entry = message.client_token ? outbox[message.client_token] : undefined;
    if (!canUseComposer || !entry || entry.phase !== 'failed' ||
        entry.payload.di_id !== currentDialogIdRef.current || Number(entry.optimistic.sender_id) !== currentUserId) return;
    void transmitChatMessage(entry);
  };
  const retryChatSendRef = useRef(retryChatSend);
  useEffect(() => {
    retryChatSendRef.current = retryChatSend;
  });
  const handleBubbleRetrySend = useCallback((message: DialogMessage) => {
    retryChatSendRef.current(message);
  }, []);

  const enqueueSticker = (message: string, variant: 'native' | '7tv') => {
    const dialogId = currentDialogIdRef.current;
    if (!canUseComposer || !dialogId) return;
    const { id, token, timestamp } = allocateChatSendIdentity(lastLocalSendId.current);
    lastLocalSendId.current = id;
    const reply = replyingTo;
    const native = variant === 'native';

    const entry: QueuedChatSend = {
      payload: {
        di_id: dialogId,
        message: native ? '' : message,
        ...(native ? { sticker: message } : {}),
        ...(reply ? { reply_to: Number(reply.id) } : {}),
        client_token: token,
      },
      optimistic: {
        id,
        dialog_id: dialogId,
        sender_id: currentUserId,
        message,
        date: timestamp,
        isSending: true,
        client_token: token,
        reply_to: reply?.id ?? null,
        reply_author: reply?.sender_id ?? null,
        reply_msg: reply?.message ?? null,
        reply_type: reply?.type ?? null,
        type: native ? 1 : 0,
      },
      phase: 'sending',
    };

    composerRef.current?.closeStickers();
    setReplyingTo(null);
    scrollToLatest();
    if (entry.payload.message) triggerCelebration(entry.payload.message);
    void transmitChatMessage(entry);
  };

  const handleStickerSend = (stickerName: string) => {
    enqueueSticker(`:${stickerName}:`, 'native');
  };

  const handleSevenTvStickerSend = (sticker: SevenTvSticker) => {
    const name = normalizeText(sticker.name);
    if (!canUseComposer || !name || !sticker.id) return;
    seedSevenTvStickerCache([sticker]);
    enqueueSticker(`:7tv-${name}-${sticker.id}:`, '7tv');
  };

  const blockAction = useUserBlockAction();
  const unblockForeign = async () => {
    const id = toNumber(foreignUser?.id);
    if (!id || !(await blockAction('remove', id))) return;
    setBlockedDialog(false);
    setSelectedDialog((current) => (current ? { ...current, blocked: false, blocked_by_me: false } : current));
  };

  // Заблокировали (здесь, в другой вкладке или он вас) — чат сразу только для чтения.
  useEffect(() => {
    const apply = (userId: number, blocked: boolean, byMe: boolean) => {
      if (isGroupDialog || !userId || userId !== toNumber(currentForeignUserRef.current?.id)) return;
      setBlockedDialog(blocked);
      setSelectedDialog((current) => (current ? { ...current, blocked, blocked_by_me: blocked && byMe } : current));
    };
    const onLocal = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: number; state: string | null }>).detail;
      if (detail?.state === 'block') apply(detail.userId, true, true);
      else if (detail?.state === null) apply(detail.userId, false, false);
    };
    const onWs = (payload?: unknown) => {
      const data = (payload as { data?: { user_id?: number } } | undefined)?.data;
      apply(Number(data?.user_id) || 0, true, false);
    };
    window.addEventListener('ancial:user-block', onLocal);
    globalWS.addDialogListener('user:blocked', onWs);
    return () => {
      window.removeEventListener('ancial:user-block', onLocal);
      globalWS.removeDialogListener('user:blocked', onWs);
    };
  }, [isGroupDialog]);

  const handleStartCall = () => {
    if (!canStartDirectCall || !routeHash) return;
    if (isPlaying) togglePlay();
    router.push(`/call/${routeHash}`);
  };

  /**
   * ПКМ вне сообщения (пустое место, запись о звонке, дата) не открывает браузерное меню.
   * Сообщения сами открывают своё меню и гасят событие; ссылки, картинки и поля ввода оставляем с обычным.
   */
  const handleChatContextMenu = (event: React.MouseEvent<HTMLElement>) => {
    if (event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('a, img, button, input, textarea, [contenteditable="true"]')) return;
    event.preventDefault();
  };

  const handleMessagesScroll = () => {
    chatWindow.captureReadingAnchor();
    const scrollContainer = messageScrollRef.current;
    if (!scrollContainer) return;

    // column-reverse: scrollTop 0 — самый низ, при прокрутке вверх уходит в минус.
    const distanceFromLatest = Math.abs(scrollContainer.scrollTop);
    const distanceFromOldest = scrollContainer.scrollHeight - scrollContainer.clientHeight - distanceFromLatest;

    if (distanceFromOldest < 160 && hasMoreMessagesRef.current && !loadingOlder) {
      void loadMessagesOlder(dialogSessionRef.current);
    }

    const atBottom = distanceFromLatest < 150;
    setIsAtBottom(atBottom);
    if (atBottom) {
      setUnreadCount(0);
    }
  };

  if (isInvitePage) {
    return null;
  }

  if (authLoading || !isAuthenticated) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <BrandLoader size="lg" />
      </div>
    );
  }

  return (
    <>

      <AnimatePresence initial={false}>
        <m.div
          key={
            routeHash
              ? wallpaperPreview
                ? wallpaperPreview.customUrl
                  ? `custom:${wallpaperPreview.customUrl}`
                  : `preset:${wallpaperPreview.presetId ?? 'none'}`
                : dialogBackgroundUrl
                  ? `custom:${dialogBackgroundUrl}`
                  : `preset:${effectiveWallpaperPreset ?? 'none'}`
              : 'preset:none'
          }
          initial={chatTransitionAnimated ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={chatTransitionAnimated ? { duration: 0.35, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
          className="pointer-events-none fixed inset-0 z-0 hidden h-full w-full lg:block"
        >
          <ChatWallpaperLayer
            presetId={routeHash ? (wallpaperPreview ? wallpaperPreview.presetId : effectiveWallpaperPreset) : null}
            customImageUrl={routeHash ? (wallpaperPreview ? wallpaperPreview.customUrl : dialogBackgroundUrl) : null}
            className="h-full w-full"
          />
        </m.div>
      </AnimatePresence>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 hidden bg-black/50 transition-opacity duration-300 lg:block ${
          routeHash && isChatInfoOpen && !wallpaperPreview ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className="relative z-[1] flex lg:h-[100dvh] w-full items-center justify-center">
        <div
          className={cn(
            'messages-route flex h-full w-full items-center justify-center bg-center bg-cover',
            routeHash && 'no-mobile-nav-padding',
          )}
        >
          <div className="flex h-full w-full items-stretch justify-center">
            <DialogsSidebar
              dialogs={orderedDialogs}
              dialogsLoading={dialogsLoading}
              dialogsError={dialogsError}
              routeHash={routeHash}
              paramsHash={paramsHash}
              currentUserId={currentUserId}
              isAuthenticated={isAuthenticated}
              isClient={isClient}
              isDesktop={isDesktop}
              isPulsePlayerActive={isPulsePlayerActive}
              lang={lang}
              onOpenDialog={handleSidebarOpenDialog}
              onUpdateDialogPref={handleSidebarUpdateDialogPref}
              onRetryLoadDialogs={handleSidebarRetryLoadDialogs}
              onOpenCreateGroup={handleSidebarOpenCreateGroup}
            />

            <div
              id="dialog-pane"
              className="pointer-events-none fixed inset-0 z-[45] flex h-full w-full flex-col overflow-x-clip lg:pointer-events-auto lg:static lg:z-auto lg:min-w-0 lg:flex-1 lg:overflow-hidden"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {!routeHash ? (
                  <m.div
                    key="welcome-pane"
                    id="welcome-pane"
                    initial={chatTransitionAnimated && isDesktop ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    exit={chatTransitionAnimated && isDesktop ? { opacity: 0 } : { opacity: 0 }}
                    transition={chatTransitionAnimated ? { duration: 0.18, ease: 'easeOut' } : { duration: 0 }}
                    className="hidden h-full w-full flex-col items-center justify-center gap-3 p-3 text-center select-none lg:pointer-events-auto lg:flex lg:flex-row lg:text-left"
                  >
                    <AppImage skeleton={false}
                      width={256}
                      height={256}
                      src={FALLBACK_WELCOME_IMAGE}
                      alt=""
                      className="h-auto w-64 shrink-0 object-contain"
                    />
                    <div className="flex flex-col">
                      <span className="text-2xl font-bold text-white">
                        {lang?.welcometochats || 'Добро пожаловать в чаты'}
                      </span>
                      <span className="text-xl text-zinc-300">
                        {lang?.welcometochatsdesc || 'Выберите диалог слева, чтобы начать общение.'}
                      </span>
                    </div>
                  </m.div>
                ) : (
                  <m.div
                    key={`chat:${normalizeHash(routeHash)}`}
                    id="dialog-bg-old"
                    initial={
                      !chatTransitionAnimated
                        ? false
                        : isDesktop
                          ? { opacity: 0, y: 10 }
                          : { x: '100%', opacity: 0.9 }
                    }
                    animate={
                      isDesktop
                        ? { opacity: 1, y: 0 }
                        : { x: 0, opacity: 1 }
                    }
                    variants={{
                      leave: () => {
                        if (!chatTransitionAnimated) return { opacity: 0 };
                        if (isDesktop) return { opacity: 0, y: -6 };
                        // The iOS gesture already moved the chat via CSS translate. Animate only the remaining distance.
                        const pane = document.getElementById('dialog-bg-old');
                        const offset = Number.parseFloat(pane?.style.translate || '0');
                        return { x: pane && offset > 0 ? Math.max(0, pane.offsetWidth - offset) : '100%', opacity: 0.9 };
                      },
                    }}
                    exit="leave"
                    transition={
                      !chatTransitionAnimated
                        ? { duration: 0 }
                        : isDesktop
                          ? { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                          : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
                    }
                    onDragOver={handleChatDragOver}
                    onDragLeave={handleChatDragLeave}
                    onDrop={handleChatDrop}
                    className="pointer-events-auto relative flex h-full w-full flex-col overflow-x-clip bg-zinc-950 bg-cover bg-center lg:overflow-hidden lg:bg-transparent"
                  >
                    <ChatWallpaperLayer
                      presetId={effectiveWallpaperPreset}
                      customImageUrl={dialogBackgroundUrl}
                      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[100lvh] w-full lg:hidden"
                    />
                  <ChatCelebrationOverlay effect={celebrationEffect} onDone={handleCelebrationDone} />
                  {isDraggingOverChat && (
                    <div className="glass-panel [--glass-tint:var(--color-zinc-950)] [--glass-alpha:0.8] absolute inset-0 z-50 flex flex-col items-center justify-center border-2 border-dashed border-purple-500 rounded-3xl pointer-events-none p-3">
                      <Icon name="IC-image" className="w-16 h-16 fill-purple-400 mb-3" />
                      <span className="text-lg font-bold text-zinc-200">Перетащите изображения для прикрепления</span>
                    </div>
                  )}
                  <div className={`relative z-[10] flex h-full min-h-0 w-full flex-col transition-opacity duration-200 ${isChatInfoOpen ? 'pointer-events-none invisible opacity-0' : 'opacity-100'}`}>
                  <div ref={observeChatHeader} className="absolute inset-x-0 top-0 z-[20] flex flex-col bg-gradient-to-b from-black via-black/90 to-transparent lg:from-transparent lg:via-transparent p-2">
                    {/* z-10: плеер в шапке выезжает из-под этой строки, а меню аватарки ложится поверх плеера. */}
                    <div className="relative z-10 flex items-center justify-center">
                      <div className="flex w-23 shrink-0">
                        <button
                          type="button"
                          onClick={handleDialogClose}
                          aria-label={lang?.back || 'Назад'}
                          className="flex h-10 w-10 cursor-pointer items-center justify-start text-lg font-medium transition-transform ease-[ease] duration-300 hover:scale-95 lg:hidden"
                        >
                          <Icon name="IC-chevron-left" className="h-8 w-8 fill-white" />
                        </button>
                      </div>

                      <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (isGroupDialog) {
                              setGroupInfoModalOpen(true);
                            } else if (!blockedDialog) {
                              setSettingsModalOpen(true);
                            }
                          }}
                          className={cn(
                            'w-full min-w-0 max-w-full lg:w-auto lg:h-10 flex flex-col lg:flex-row lg:gap-3 lg:shadow lg:border lg:border-zinc-600/30 items-center justify-center px-2 text-center lg:glass-panel lg:[--glass-alpha:0.8] lg:[--glass-blur:16px] lg:[--glass-sat:2] lg:rounded-3xl lg:px-3 lg:py-1.5 duration-300',
                            (isGroupDialog || !blockedDialog) && 'cursor-pointer active:scale-95 hover:text-purple-300'
                          )}
                        >
                          <span className="max-w-full truncate text-base font-bold">
                            {dialogTitle || '...'}
                          </span>
                          <MarqueeText className="max-w-full text-xs text-zinc-300 lg:w-auto lg:max-w-60 lg:text-sm">{dialogStatusLabel}</MarqueeText>
                        </button>
                      </div>

                      <div className="flex w-23 shrink-0 items-center justify-end gap-3">
                        {canStartDirectCall && (
                          <button
                            id="call-button"
                            type="button"
                            onClick={handleStartCall}
                            aria-label={lang?.call || 'Позвонить'}
                            className={cn(
                              'lg:shadow flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full duration-300 active:scale-95',
                              hasActiveCall ? 'bg-lime-500 hover:bg-lime-400 animate-pulse' : 'lg:glass-panel lg:[--glass-alpha:0.8] lg:[--glass-blur:16px] lg:[--glass-sat:2] lg:border lg:border-zinc-600/30 hover:bg-zinc-700'
                            )}
                          >
                            <Icon name="IC-call" className="h-7 w-7 fill-white" />
                          </button>
                        )}

                        {groupVoiceEnabled && communityChatAccess.canConnectVoice && (
                          <button
                            id="group-voice-button"
                            type="button"
                            onClick={() => {
                              const dialogHash = normalizeHash(selectedDialog?.hash || routeHash);
                              if (!dialogHash) return;
                              const returnPath = `/messages/${dialogHash}`;
                              if (isPlaying) togglePlay();
                              router.push(`/call/group/${encodeURIComponent(dialogHash)}?return=${encodeURIComponent(returnPath)}`);
                            }}
                            aria-label={lang?.voice_room_title || 'Голосовая комната'}
                            className={cn(
                              'relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full duration-300 active:scale-95 lg:border lg:border-zinc-600/30 lg:shadow',
                              voiceRoomParticipantCount > 0
                                ? 'bg-green-600 hover:bg-green-500'
                                : 'lg:glass-panel lg:[--glass-alpha:0.8] lg:[--glass-blur:16px] lg:[--glass-sat:2] hover:bg-zinc-700',
                            )}
                          >
                            <Icon name="IC-call" className="h-7 w-7 fill-white" />
                            {voiceRoomParticipantCount > 0 && (
                              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-black bg-purple-600 px-1 text-[10px] font-bold text-white">
                                {voiceRoomParticipantCount}
                              </span>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (isGroupDialog) {
                              setGroupInfoModalOpen(true);
                            } else if (!blockedDialog) {
                              setSettingsModalOpen(true);
                            }
                          }}
                          aria-label={lang?.chat_info || 'Информация'}
                          className={cn(
                            'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full p-0 shadow duration-300',
                            (isGroupDialog || !blockedDialog) && 'cursor-pointer active:scale-95 hover:opacity-85',
                          )}
                        >
                          {isSavedDialog ? (
                            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500/20">
                              <Icon name="IC-bookmark-filled" className="h-5 w-5 fill-purple-300" />
                            </span>
                          ) : (
                            <AppImage
                              width={40}
                              height={40}
                              id="dialog-avatar"
                              src={dialogAvatarUrl}
                              alt={dialogTitle || 'Dialog avatar'}
                              className="lg:shadow h-10 w-10 rounded-full object-cover"
                            />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Сюда PulsePlayerContext порталит мини-плеер, пока открыт чат. */}
                    <div ref={setMiniPlayerSlot} data-pulse-mini-slot />
                  </div>

                  <div
                    ref={attachMessageScroller}
                    id="msg-scroll"
                    onScroll={handleMessagesScroll}
                    onTouchStart={(event) => {
                      const touch = event.touches[0];
                      msgScrollTouchYRef.current = touch
                        ? { x: touch.clientX, y: touch.clientY, axis: null }
                        : null;
                    }}
                    onTouchMove={(event) => {
                      const start = msgScrollTouchYRef.current;
                      const touch = event.touches[0];
                      if (!start || !touch) return;
                      const dx = Math.abs(touch.clientX - start.x);
                      const dy = Math.abs(touch.clientY - start.y);
                      if (!start.axis) {
                        if (dx < 6 && dy < 6) return;
                        // Горизонтальный жест — свайп для ответа, клавиатуру не закрываем.
                        start.axis = dx >= dy ? 'x' : 'y';
                      }
                      if (start.axis === 'y' && dy > 10) {
                        msgScrollTouchYRef.current = null;
                        composerRef.current?.blur();
                      }
                    }}
                    onTouchEnd={() => {
                      msgScrollTouchYRef.current = null;
                    }}
                    onTouchCancel={() => {
                      msgScrollTouchYRef.current = null;
                    }}
                    onContextMenu={handleChatContextMenu}
                    className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-y-contain px-3 pt-18"
                  >
                    {dialogLoading && !selectedDialog ? (
                      <div className="flex h-full min-h-[50vh] flex-col justify-end pb-3"><SkeletonBubbles /></div>
                    ) : dialogError && !messages.length ? (
                      <div className="flex h-full min-h-[50vh] items-center justify-center">
                        <ErrorState variant="inline" title={dialogError} />
                      </div>
                    ) : (
                      <div id="msgbox" className="flex min-h-full shrink-0 flex-col">
                        <div
                          className="mt-auto transition-[padding-bottom] duration-200"
                          style={{ paddingBottom: `${composerHeight + (replyingTo ? 54 : 12)}px` }}
                        >
                          {loadingOlder ? (
                            <SkeletonBubbles count={2} className="mb-3" />
                          ) : null}

                          {timelineItems.map((item, index) =>
                            item.kind === 'separator' ? (
                              <div key={`sep:${item.dayKey}`} className="relative z-10 my-3 flex w-full justify-center">
                                <span className="glass-panel [--glass-alpha:0.9] rounded-full border border-zinc-600/40 px-3.5 py-1 text-xs font-semibold text-zinc-200 shadow-lg">
                                  {item.label}
                                </span>
                              </div>
                            ) : (
                              (() => {
                                const rowId = timelineRowIds[index];
                                const placeholderHeight = chatWindow.getPlaceholderHeight(index, rowId);
                                // Обёртка без отступов: mb-2 пузыря схлопывается сквозь неё, раскладка прежняя.
                                // Вне окна рендера — пустышка той же высоты с тем же отступом.
                                if (placeholderHeight !== undefined) return (
                                  <div
                                    key={`${rowId}:placeholder`}
                                    ref={chatWindow.observeRow}
                                    data-chat-row={rowId}
                                    data-chat-placeholder="true"
                                    className="mb-2"
                                    style={{ height: placeholderHeight }}
                                  />
                                );

                                const senderId = Number(item.message.sender_id);
                                let senderMember = isGroupDialog
                                  ? groupMembersById.get(senderId)
                                  : null;

                                if (isGroupDialog && !senderMember && senderId > 0) {
                                  const cachedUser = getCachedUserInfo(senderId);
                                  if (cachedUser) {
                                    senderMember = cachedUser;
                                  }
                                }

                                const groupSenderName = isGroupDialog
                                  ? (senderMember
                                    ? ((senderMember.name || `${senderMember.fname || ''} ${senderMember.lname || ''}`.trim() || senderMember.username || (lang?.group_participant || 'Участник')))
                                    : (lang?.group_participant || 'Участник'))
                                  : undefined;

                                const groupSenderAvatarUrl = isGroupDialog
                                  ? (senderMember?.img || FALLBACK_AVATAR)
                                  : undefined;

                                const nextItem = timelineItems[index + 1];
                                const isNextFromSameSender = nextItem && nextItem.kind !== 'separator' && Number(nextItem.message.sender_id) === senderId;
                                const hideAvatar = isGroupDialog && isNextFromSameSender;

                                const prevItem = timelineItems[index - 1];
                                const isPrevFromSameSender = prevItem && prevItem.kind !== 'separator' && Number(prevItem.message.sender_id) === senderId;
                                const hideName = isGroupDialog && isPrevFromSameSender;

                                const callRecord = String(item.message.type ?? '') === String(CALL_MESSAGE_TYPE) ? parseCallToken(item.message.message) : null;
                                return (
                                  <div
                                    key={rowId}
                                    ref={chatWindow.observeRow}
                                    data-chat-row={rowId}
                                    style={chatRowSizeStyle(chatWindow.getKnownHeight(rowId))}
                                  >
                                  {callRecord ? (
                                    <CallRecordBubble
                                      currentUserId={currentUserId}
                                      lang={lang}
                                      message={item.message}
                                      record={callRecord}
                                    />
                                  ) : (
                                  <MessageBubble
                                    authUserImage={authUserImage}
                                    currentUserId={currentUserId}
                                    foreignUser={foreignUser}
                                    lang={lang}
                                    message={item.message}
                                    canAddReactions={communityChatAccess.canAddReactions}
                                    canDeleteAnyMessage={communityChatAccess.canDeleteAnyMessage}
                                    isGroupChat={isGroupDialog}
                                    senderName={groupSenderName}
                                    senderAvatarUrl={groupSenderAvatarUrl}
                                    hideAvatar={hideAvatar}
                                    hideName={hideName}
                                    members={selectedDialog?.members}
                                    onAddReaction={handleBubbleAddReaction}
                                    onReply={handleBubbleReply}
                                    onForward={handleBubbleForward}
                                    onDeleteMessage={handleBubbleDelete}
                                    onDeleteReaction={handleBubbleDeleteReaction}
                                    onEditMessage={handleBubbleEdit}
                                    onOpenImage={setActiveDialogImageKey}
                                    onReplyClick={handleBubbleReplyClick}
                                    replyAuthorLabel={item.message.reply_to ? getReplyAuthorLabel(
                                      quotedMessageAuthorId(
                                        item.message.reply_author,
                                        groupReplySendersByMessageId.get(Number(item.message.reply_to)),
                                      ),
                                    ) : undefined}
                                    onRetrySend={handleBubbleRetrySend}
                                  />
                                  )}
                                  </div>
                                );
                              })()
                            ),
                          )}


                          {/* Typing bubble — под списком сообщений */}
                          <AnimatePresence>
                            {activeTypingUserIds.length > 0 && (() => {
                              const typingUsersList = isGroupDialog
                                ? activeTypingUserIds.map((id) => {
                                  const typingMember = selectedDialog?.members?.find(
                                    (m) => Number(m.id) === Number(id)
                                  );
                                  return {
                                    id: String(id),
                                    url: typingMember?.img || FALLBACK_AVATAR
                                  };
                                })
                                : [];
                              return (
                                <TypingBubble
                                  isGroup={isGroupDialog}
                                  typingUsersList={typingUsersList}
                                />
                              );
                            })()}
                          </AnimatePresence>

                          {!dialogLoading && !messages.length ? (
                            <div className="flex min-h-[50vh] items-center justify-center">
                              <span className="glass-panel [--glass-alpha:0.7] [--glass-sat:2] rounded-full border border-zinc-600/30 px-4 py-2 text-sm text-zinc-300 shadow">
                                {lang?.write_message || 'Напишите первое сообщение'}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToLatest('smooth')}
                    style={{ bottom: `${composerHeight + (replyingTo ? 54 : 12)}px` }}
                    className={cn(
                      "glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.7] [--glass-blur:16px] [--glass-sat:2] cursor-pointer absolute right-3 z-10 flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:0.7] active:scale-95 duration-300 transition-[background-color,scale,opacity,translate,bottom]",
                      !isAtBottom ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10 pointer-events-none"
                    )}
                  >
                    <Icon name="IC-chevron-down" className="h-6 w-6 fill-white" fill="currentColor" />
                    {unreadCount > 0 && (
                      <div className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-purple-500 px-1 text-xs font-bold text-white shadow">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </div>
                    )}
                  </button>

                  <div
                    style={{ bottom: `${composerHeight + 4}px` }}
                    className={cn(
                      "glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.7] [--glass-blur:8px] [--glass-sat:2] absolute inset-x-3 z-10 flex items-center justify-between rounded-3xl border-x border-t border-zinc-600/30 p-1 shadow-lg transition-[bottom,opacity,translate,transform] duration-300",
                      replyingTo ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10 pointer-events-none"
                    )}
                  >
                    <div className="flex flex-col min-w-0 pr-1 rounded-full border-l-2 border-purple-500 pl-2">
                      <span className="text-xs font-semibold text-purple-400">{lang?.reply_to || 'Ответ'} {replyingTo ? getReplyAuthorLabel(replyingTo.sender_id, true) : ''}</span>
                      <span className="text-sm text-zinc-300 truncate max-w-[200px] sm:max-w-xs md:max-w-md -mt-1">
                        {replyingTo?.type == 1 ? (lang?.image_sticker || 'Картинка/стикер') : (getSevenTvStickerTokenData(replyingTo?.message) || isSingleSticker(replyingTo?.message) ? (lang?.image_sticker || 'Картинка/стикер') : decodeHtml(stripHtml(replyingTo?.message)) || (lang?.message || 'Сообщение'))}
                      </span>
                    </div>
                    <button type="button" onClick={() => setReplyingTo(null)} aria-label={lang?.comment_reply_cancel || 'Отменить ответ'} disabled={!replyingTo} className="shrink-0 p-1 rounded-full hover:bg-zinc-700/50 text-zinc-400 cursor-pointer active:scale-95 transition-[background-color,scale,transform] ease-[ease] duration-300">
                      <Icon name="IC-close-material" className="w-5 h-5 fill-current" />
                    </button>
                  </div>

                  {isChatBlocked ? (
                    <div
                      id="blocked-pane"
                      className="absolute bottom-0 inset-x-0 z-20 flex items-center justify-center gap-1.5 p-3 pt-0"
                    >
                      <div className="flex items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900/90 p-3 text-zinc-300 shadow">
                        <Icon name="IC-block" className="h-5 w-5 shrink-0 fill-zinc-400" />
                        <span>
                          {isForeignBanned
                            ? (lang?.chat_user_banned || 'Пользователь заблокирован, написать ему не получится')
                            : (lang?.chat_blocked || 'Переписка недоступна')}
                        </span>
                        {!isForeignBanned && selectedDialog?.blocked_by_me && foreignUser?.id ? (
                          <button
                            type="button"
                            onClick={() => void unblockForeign()}
                            className="shrink-0 cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-700 px-3 py-1 text-sm transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/70 active:scale-95"
                          >
                            {lang?.unblock_user || 'Разблокировать'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <ChatComposer
                      ref={composerRef}
                      paneRef={composerPaneRef}
                      selectedDialogId={selectedDialogId}
                      hasSelectedDialog={Boolean(selectedDialog)}
                      isAuthenticated={isAuthenticated}
                      canUseComposer={canUseComposer}
                      canSubmitComposer={canSubmitComposer}
                      hasUploadingAttachments={hasUploadingAttachments}
                      placeholder={composerPlaceholder}
                      attachedImages={attachedImages}
                      lang={lang}
                      onSend={handleMessageSend}
                      onTyping={sendTypingSignal}
                      onPaste={handleChatPaste}
                      onImageSelect={handleMessageImageSelect}
                      onRemoveAttachment={removeAttachment}
                      onSendNativeSticker={(stickerName) => { void handleStickerSend(stickerName); }}
                      onSendSevenTvSticker={(sticker) => { void handleSevenTvStickerSend(sticker); }}
                    />
                  )}
                  </div>

                  {!isGroupDialog && directInfoMounted && (selectedDialog || dialogListItem || settingsModalOpen) ? (
                    <DirectChatInfoModal
                      about={foreignUser?.desk}
                      avatar={dialogAvatarUrl}
                      background={{
                        onApplyPreset: handleDialogWallpaperPresetChange,
                        onClearAll: () => { void handleDialogBackgroundClear(); },
                        onPreviewChange: setWallpaperPreview,
                        onUploadFile: handleDialogBackgroundUploadFile,
                        presetId: effectiveWallpaperPreset,
                        uploading: uploadingDialogBackground,
                        url: dialogBackgroundUrl,
                      }}
                      badges={effectiveForeignUser?.badges}
                      callActive={hasActiveCall}
                      dialogId={toNumber(selectedDialog?.id ?? dialogListItem?.id)}
                      isOpen={settingsModalOpen}
                      isSaved={isSavedDialog}
                      muted={Boolean(dialogListItem?.muted)}
                      name={dialogTitle}
                      onClose={() => setSettingsModalOpen(false)}
                      onDelete={() => setDeleteDialogModalOpen(true)}
                      onOpenProfile={!isSavedDialog && normalizeText(effectiveForeignUser?.username) ? () => router.push(`/@${normalizeText(effectiveForeignUser?.username)}`) : undefined}
                      onSearchSelect={(id) => { void seekToMessage(id); }}
                      onStartCall={handleStartCall}
                      onToggleMute={() => { if (dialogListItem) void updateDialogPref(dialogListItem, dialogListItem.muted ? 'unmute' : 'mute'); }}
                      statusLabel={dialogStatusLabel}
                      username={effectiveForeignUser?.username}
                      verify={effectiveForeignUser?.verify}
                    />
                  ) : null}

                  {groupInfoMounted && (selectedDialog?.type === 'group' || (isGroupDialog && (dialogListItem || groupInfoModalOpen))) && (
                    <GroupInfoModal
                      isOpen={groupInfoModalOpen}
                      onClose={() => setGroupInfoModalOpen(false)}
                      onSearchSelect={(id) => { void seekToMessage(id); }}
                      dialogId={toNumber(selectedDialog?.id ?? dialogListItem?.id)}
                      muted={Boolean(dialogListItem?.muted)}
                      onToggleMute={() => { if (dialogListItem) void updateDialogPref(dialogListItem, dialogListItem.muted ? 'unmute' : 'mute'); }}
                      title={selectedDialog?.title || dialogTitle || 'Групповой чат'}
                      avatar={selectedDialog?.avatar || dialogAvatarUrl || ''}
                      background={dialogBackgroundUrl}
                      backgroundPresetId={effectiveWallpaperPreset}
                      onBackgroundPresetChange={handleDialogWallpaperPresetChange}
                      onBackgroundPreviewChange={setWallpaperPreview}
                      inviteCode={selectedDialog?.invite_code || ''}
                      canManageInvites={
                        selectedDialog?.can_manage_invites === true
                        || selectedDialog?.can_manage_invites === 1
                        || selectedDialog?.can_manage_invites === '1'
                        || selectedDialog?.can_manage_invites === 'true'
                      }
                      myRole={(selectedDialog?.my_role as 'owner' | 'admin' | 'member' | undefined) || 'member'}
                      members={selectedDialog?.members || []}
                      visibility={selectedDialog?.visibility}
                      joinPolicy={selectedDialog?.join_policy}
                      communityId={selectedDialog?.community_id}
                      onOpenCommunity={communityPath ? () => {
                        setGroupInfoModalOpen(false);
                        router.push(communityPath);
                      } : undefined}
                      description={selectedDialog?.description}
                      voiceEnabled={selectedDialog?.voice_enabled}
                      communityPermissions={selectedDialog?.community_permissions}
                      onGroupUpdated={(partial) => {
                        if (partial?.background !== undefined) {
                          const nextBackground = partial.background;
                          setSelectedDialog((current) => current ? {
                            ...current,
                            img: nextBackground,
                            bg: nextBackground,
                            background: nextBackground,
                          } : current);
                          setDialogs((current) => current.map((dialog) =>
                            normalizeHash(dialog.hash) === currentDialogHashRef.current
                              ? { ...dialog, img: nextBackground, bg: nextBackground, background: nextBackground }
                              : dialog
                          ));
                        }
                        void reloadCurrentDialogMeta();
                        void loadDialogs({ force: true });
                        void loadMessagesNewer(dialogSessionRef.current);
                      }}
                      onLeave={() => {
                        setGroupInfoModalOpen(false);
                        resetDialogState();
                        router.replace('/messages');
                        void loadDialogs({ force: true });
                      }}
                    />
                  )}
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {resolvedActiveDialogImageIndex !== null && (
        <ImageViewerModal
          activeImageIndex={resolvedActiveDialogImageIndex}
          images={dialogImageSlides}
          isOpen={resolvedActiveDialogImageIndex !== null}
          onClose={() => {
            setActiveDialogImageKey(null);
          }}
          onNext={() => {
            if (resolvedActiveDialogImageIndex === null || dialogImageSlides.length < 2) {
              return;
            }

            const nextIndex = (resolvedActiveDialogImageIndex + 1) % dialogImageSlides.length;
            setActiveDialogImageKey(dialogImageSlides[nextIndex]?.key ?? null);
          }}
          onPrev={() => {
            if (resolvedActiveDialogImageIndex === null || dialogImageSlides.length < 2) {
              return;
            }

            const nextIndex =
              (resolvedActiveDialogImageIndex - 1 + dialogImageSlides.length) % dialogImageSlides.length;
            setActiveDialogImageKey(dialogImageSlides[nextIndex]?.key ?? null);
          }}
        />
      )}

      <ForwardMessageModal
        isOpen={Boolean(forwardingMessage)}
        dialogs={orderedDialogs}
        currentUserId={currentUserId}
        onClose={() => setForwardingMessage(null)}
        onForwardTo={async (targetId) => {
          const messageId = getMessageId(forwardingMessage ?? {});
          if (!messageId || !targetId) return;
          try {
            await AncialAPI.sendMessage({ di_id: targetId, forward_id: Number(messageId) });
            setForwardingMessage(null);
            showNote({ content: lang?.forward_sent || 'Сообщение переслано', type: 'success', time: 3 });
            void loadDialogs({ force: true });
            if (targetId === currentDialogIdRef.current) void loadMessagesNewer();
          } catch (error: unknown) {
            console.error('Failed to forward message', error);
            showNote({ content: getApiMessage(error instanceof Error ? error.message : null, lang, lang?.somethingwrong || 'Произошла ошибка'), type: 'error', time: 5 });
          }
        }}
      />

      <Modal
        isOpen={deleteDialogModalOpen}
        onClose={() => setDeleteDialogModalOpen(false)}
        title={lang?.dialogdelete || 'Удалить диалог'}
      >
        <div className="flex flex-col gap-3">
          <h2 className="text-zinc-200">
            {lang?.durwdialogdelete || 'Вы действительно хотите удалить этот диалог?'}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                void handleDialogDelete();
              }}
              className="cursor-pointer rounded-3xl border border-zinc-600/30 bg-red-500 px-3 py-2 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-red-600 active:scale-95"
            >
              {lang?.durwdialogdeleteYES || 'Удалить'}
            </button>
            <button
              type="button"
              onClick={() => setDeleteDialogModalOpen(false)}
              className="cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-700 px-3 py-2 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800 active:scale-95"
            >
              {lang?.durwdialogdeleteNO || 'Отмена'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={editMessageModalOpen}
        onClose={() => setEditMessageModalOpen(false)}
        title={lang?.edit_message || 'Редактировать сообщение'}
      >
        <div className="flex flex-col gap-3">
          <textarea
            rows={3}
            value={editingValue}
            onChange={(event) => setEditingValue(event.target.value)}
            placeholder={lang?.enter_new_message || 'Введите новый текст'}
            className="focus:outline-0 focus:ring-0 min-h-[80px] max-h-40 w-full resize-none rounded-3xl border border-zinc-600/30 bg-zinc-800 p-3 text-zinc-100 placeholder-zinc-500"
          />
          <button
            type="button"
            onClick={() => {
              void handleMessageEditSave();
            }}
            className="cursor-pointer w-full rounded-full border border-zinc-600/30 bg-purple-500 px-4 py-2 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95"
          >
            {lang?.edit || 'Сохранить'}
          </button>
        </div>
      </Modal>

      {createGroupMounted ? (
        <CreateGroupModal
          isOpen={createGroupModalOpen}
          onClose={() => setCreateGroupModalOpen(false)}
          onGroupCreated={(groupData) => {
            setRouteHash(groupData.hash);
            router.push(`/messages/${groupData.hash}`);
            void loadDialogs({ force: true });
          }}
        />
      ) : null}
    </>
  );
}
