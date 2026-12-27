'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSanitizedHtml } from '../../lib/use-sanitized-html';
import { useAppearanceMotion } from '../../lib/use-appearance';
import { SITE_DOMAIN } from '../../config';
import dynamic from 'next/dynamic';
import { m, AnimatePresence } from 'framer-motion';
import { useCopyToClipboard } from '../../hooks/use-copy-to-clipboard';
import { useMentionNavigation } from '../../hooks/use-mention-navigation';
import { useNotification } from '../../context/NotificationContext';
import { Dropdown, DropdownItem } from '../../components/navigation';
import {
  buildSevenTvStickerProxyUrl,
  cn,
  decodeHtml,
  DialogMessage,
  DialogUser,
  GroupMember,
  extractMessageImages,
  FALLBACK_AVATAR,
  formatMessageTime,
  getCachedUserInfo,
  getDialogImageKey,
  getMessageBodyHtmlWithoutImages,
  getMessageId,
  getMessageStatusIconName,
  getSevenTvStickerCacheKey,
  getSevenTvStickerTokenData,
  Icon,
  isMessageMenuIgnoredTarget,
  LangMap,
  normalizeAssetUrl,
  parseMessageLinks,
  applyReactionUpdate,
  parseReactions,
  renderNativeStickersInHtml,
  resolveSevenTvStickerByName,
  sevenTvStickerCache,
  SevenTvSticker,
  stripHtml,
  toNumber,
} from '../lib/messages-shared';
import { isSingleSticker } from '../../lib/stickers-service';
import PostPreview from './post-preview';
import TrackPreview from './track-preview';
import { getMessageGameIds, stripLoadedGamePreviewLinks } from '../../apps/game-preview-model';
import MessageAttachments from './message-attachments';
import ChatImage from './chat-image';
import AppImage from '../../components/app-image';

const GamePreview = dynamic(() => import('./game-preview'), { ssr: false });

const REACTION_EASE = [0.22, 1, 0.36, 1] as const;
const REACTION_LAYOUT_TRANSITION = {
  layout: { duration: 0.25, ease: REACTION_EASE },
  opacity: { duration: 0.18, ease: REACTION_EASE },
  scale: { duration: 0.22, ease: REACTION_EASE },
};
const REACTION_EXIT_TRANSITION = { duration: 0.15, ease: REACTION_EASE };
const REACTION_NO_TRANSITION = { duration: 0 };

function SevenTvStickerMessage({
  stickerId,
  stickerName,
}: {
  stickerId?: string;
  stickerName: string;
}) {
  const directStickerUrl = buildSevenTvStickerProxyUrl(stickerId ?? '');
  const cacheKey = getSevenTvStickerCacheKey(stickerName);
  const cachedSticker = cacheKey ? sevenTvStickerCache.get(cacheKey) : undefined;
  const [resolvedState, setResolvedState] = useState<{
    key: string;
    sticker: SevenTvSticker | null;
  } | null>(() => (
    cacheKey && cachedSticker !== undefined
      ? { key: cacheKey, sticker: cachedSticker }
      : null
  ));
  const resolvedSticker = cachedSticker !== undefined
    ? cachedSticker
    : resolvedState?.key === cacheKey
      ? resolvedState.sticker
      : null;

  useEffect(() => {
    let cancelled = false;

    if (!cacheKey || directStickerUrl) {
      return undefined;
    }

    if (cachedSticker !== undefined) {
      return undefined;
    }

    void resolveSevenTvStickerByName(stickerName).then((nextResolvedSticker) => {
      if (cancelled) return;
      setResolvedState({
        key: cacheKey,
        sticker: nextResolvedSticker,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, cachedSticker, directStickerUrl, stickerName]);

  if (directStickerUrl || resolvedSticker?.url) {
    return (
      <div
        className="pointer-events-none select-none overflow-hidden rounded-3xl"
        // data-sticker — маркер для меню сообщения: правый клик / удержание по стикеру
        // открывает наше меню вместо браузерного (см. isMessageMenuIgnoredTarget).
        data-sticker={`7tv-${stickerName}`}
        style={{ WebkitTouchCallout: 'none' } as React.CSSProperties}
      >
        <ChatImage
          src={directStickerUrl || resolvedSticker?.url || ''}
          alt={resolvedSticker?.name || stickerName}
          draggable={false}
          fit="contain"
          maxHeight={192}
          className="rounded-3xl"
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-24 min-w-24 items-center justify-center rounded-2xl bg-zinc-900/70 px-3 py-2 text-center text-sm text-zinc-300 shadow">
      7TV: {stickerName}
    </div>
  );
}

/** Рендерит HTML сообщения через dangerouslySetInnerHTML и перехватывает
 *  клики по mention-ссылкам (@user / $group) для SPA-навигации без перезагрузки. */
const MentionSafeHtml = memo(function MentionSafeHtml({ html }: { html: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useMentionNavigation(ref);
  // Стабильный объект: иначе каждый рендер пузыря перезаписывал бы innerHTML (перезапуск GIF/стикеров).
  const htmlProps = useSanitizedHtml(html, true, 'navigation');
  return (
    <span
      ref={ref}
      data-message-text=""
      className="block min-w-0 max-w-full whitespace-pre-wrap [overflow-wrap:anywhere]"
      dangerouslySetInnerHTML={htmlProps}
    />
  );
});


/**
 * Блокировка прокрутки ленты и страницы, пока открыто меню сообщения. Со счётчиком: исходные стили запоминает
 * только первая блокировка, возвращает последняя — иначе при двух подряд открытиях «исходным» становилось
 * заблокированное состояние, и лента переставала скроллиться после закрытия меню.
 */
let chatScrollLocks = 0;
let chatScrollSaved: { bodyOverflow: string; bodyUserSelect: string; el: HTMLElement | null; htmlOverflow: string; overflow: string; touchAction: string } | null = null;

function lockChatScroll() {
  chatScrollLocks += 1;
  if (chatScrollLocks > 1) return;
  const el = document.getElementById('msg-scroll');
  chatScrollSaved = {
    bodyOverflow: document.body.style.overflow,
    bodyUserSelect: document.body.style.userSelect,
    el,
    htmlOverflow: document.documentElement.style.overflow,
    overflow: el?.style.overflow ?? '',
    touchAction: el?.style.touchAction ?? '',
  };
  if (el) {
    el.style.overflow = 'hidden';
    el.style.touchAction = 'none';
  }
  document.body.style.overflow = 'hidden';
  document.body.style.userSelect = 'none';
  document.documentElement.style.overflow = 'hidden';
}

function unlockChatScroll() {
  chatScrollLocks = Math.max(0, chatScrollLocks - 1);
  if (chatScrollLocks > 0 || !chatScrollSaved) return;
  const saved = chatScrollSaved;
  chatScrollSaved = null;
  if (saved.el) {
    saved.el.style.overflow = saved.overflow;
    saved.el.style.touchAction = saved.touchAction;
  }
  document.body.style.overflow = saved.bodyOverflow;
  document.body.style.userSelect = saved.bodyUserSelect;
  document.documentElement.style.overflow = saved.htmlOverflow;
}

const noLinks: ReadonlySet<never> = new Set<never>();
function updatePreview<T>(current: ReadonlySet<T>, id: T, available = true): ReadonlySet<T> {
  if (current.has(id) === available) return current;
  const next = new Set(current);
  if (available) next.add(id);
  else next.delete(id);
  return next.size ? next : noLinks;
}

function MessageBubble({
  authUserImage,
  currentUserId,
  foreignUser,
  lang,
  message,
  canAddReactions,
  canDeleteAnyMessage,
  onAddReaction,
  onReply,
  onForward,
  onDeleteMessage,
  onDeleteReaction,
  onEditMessage,
  onOpenImage,
  onReplyClick,
  replyAuthorLabel,
  onRetrySend,
  senderName,
  senderAvatarUrl,
  hideAvatar,
  hideName,
  members,
  isGroupChat,
  stickerMap,
  bubbleMaxWidthClass,
}: {
  authUserImage: string;
  currentUserId: number;
  foreignUser: DialogUser | null;
  lang: LangMap;
  message: DialogMessage;
  canAddReactions: boolean;
  canDeleteAnyMessage: boolean;
  onAddReaction: (messageId: number, reaction: string) => void;
  onReply: (message: DialogMessage) => void;
  onForward?: (message: DialogMessage) => void;
  onDeleteMessage: (message: DialogMessage) => void;
  onDeleteReaction: (messageId: number, reaction: string) => void;
  onEditMessage: (message: DialogMessage) => void;
  onOpenImage: (imageKey: string) => void;
  onReplyClick: (replyToId: string | number) => void;
  replyAuthorLabel?: string;
  onRetrySend?: (message: DialogMessage) => void;
  senderName?: string;
  senderAvatarUrl?: string;
  hideAvatar?: boolean | null;
  hideName?: boolean | null;
  members?: GroupMember[] | Array<{ id: number; fname?: string; lname?: string; name?: string; img?: string }> | null;
  isGroupChat?: boolean;
  stickerMap?: Map<string, string>;
  bubbleMaxWidthClass?: string;
  key?: React.Key;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const [pendingReactions, setPendingReactions] = useState<{ base: string; value: string } | null>(null);
  const menuLayerTimerRef = useRef<number | null>(null);
  const [transformY, setTransformY] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);
  // Свайп влево — ответить. Нативные pointer-события вместо framer drag: пока сообщение не трогают,
  // на нём нет ни подписок, ни обработчиков жестов (в длинном чате их были бы сотни).
  const swipeRowRef = useRef<HTMLDivElement>(null);
  const replyIconRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ id: number; x: number; y: number; axis: 'x' | 'y' | null; dx: number } | null>(null);
  const swipedRef = useRef(false);
  const mouseDownPosRef = useRef<{ x: number; y: number } | null>(null);
  // Нажатие пришло на само сообщение: клик-вне у Dropdown (слушатель на document) не должен закрывать меню.
  const pressInsideRef = useRef(false);
  const cvResetRef = useRef(0);
  const { showNote } = useNotification();
  const smooth = useAppearanceMotion().expand;
  const copyToClipboard = useCopyToClipboard();

  const handleCopyText = useCallback(() => {
    const rawText = message.message || '';
    const cleanText = decodeHtml(stripHtml(rawText)).trim();
    if (cleanText && typeof navigator !== 'undefined' && navigator.clipboard) {
      void copyToClipboard(cleanText);
      showNote({
        content: lang?.copied || 'Скопировано',
        type: 'success',
        time: 2,
      });
    }
    setMenuOpen(false);
  }, [message.message, lang, showNote, copyToClipboard]);

  const messageId = getMessageId(message);
  const isOwn = toNumber(message.sender_id) === currentUserId;
  const isTextMessage = String(message.type ?? '0') === '0';
  const hasAttachments = message.attachments && message.attachments.length > 0;
  const messageImages = useMemo(() => extractMessageImages(message.message), [message.message]);
  const hasAnyImages = hasAttachments || messageImages.length > 0;
  const messageBodyRaw = useMemo(() => (
    messageImages.length
      ? getMessageBodyHtmlWithoutImages(message.message)
      : String(message.message ?? '')
  ), [message.message, messageImages.length]);

  const domain = SITE_DOMAIN;

  const postIds = useMemo(() => {
    const postRegex = new RegExp(`https?://${domain}/(?:feed/)?post/(\\d+)`, 'gi');
    const ids = new Set<string>();
    let match;
    while ((match = postRegex.exec(messageBodyRaw)) !== null) ids.add(match[1]);
    return Array.from(ids);
  }, [messageBodyRaw, domain]);

  const trackIds = useMemo(() => {
    const trackRegex = new RegExp(`https?://${domain}/pulse/(?:playlist/[a-zA-Z0-9_-]+\\?track=|track/)([a-zA-Z0-9_-]+)`, 'gi');
    const ids = new Set<string>();
    let match;
    while ((match = trackRegex.exec(messageBodyRaw)) !== null) ids.add(match[1]);
    return Array.from(ids);
  }, [messageBodyRaw, domain]);

  const gameIds = useMemo(() => getMessageGameIds(messageBodyRaw), [messageBodyRaw]);

  const [loadedPosts, setLoadedPosts] = useState<ReadonlySet<string>>(noLinks);
  const [loadedTracks, setLoadedTracks] = useState<ReadonlySet<string>>(noLinks);
  const [loadedGames, setLoadedGames] = useState<ReadonlySet<number>>(noLinks);

  // Разбор ссылок, стикеров и вырезание превью — только при смене текста или догрузке превью.
  const messageBodyHtml = useMemo(() => {
    let html = parseMessageLinks(messageBodyRaw)
      .replaceAll('/includes/img/anlite/stickers/webp/', '/img/stickers/webp/')
      .replaceAll('?id=NEW', '');

    // Клиентский рендер нативных стикеров (:code: → <img>)
    html = renderNativeStickersInHtml(html, stickerMap);

    const escapedDomain = domain.replace(/\./g, '\\.');
    loadedPosts.forEach((id) => {
      const pattern = new RegExp(`<a href="[^"]*".*?>https?://${escapedDomain}/(?:feed/)?post/${id}</a>\\s*`, 'gi');
      html = html.replace(pattern, '');
    });
    loadedTracks.forEach((id) => {
      const trackRegex1 = new RegExp(`<a href="[^"]*".*?>https?://${escapedDomain}/pulse/playlist/\\d+\\?track=${id}</a>\\s*`, 'gi');
      const trackRegex2 = new RegExp(`<a href="[^"]*".*?>https?://${escapedDomain}/pulse/track/${id}</a>\\s*`, 'gi');
      html = html.replace(trackRegex1, '');
      html = html.replace(trackRegex2, '');
    });
    return loadedGames.size ? stripLoadedGamePreviewLinks(html, [...loadedGames]) : html;
  }, [domain, loadedGames, loadedPosts, loadedTracks, messageBodyRaw, stickerMap]);

  const sevenTvStickerTokenData = useMemo(
    () => (hasAnyImages ? null : getSevenTvStickerTokenData(messageBodyRaw)),
    [hasAnyImages, messageBodyRaw],
  );
  const sevenTvStickerName = sevenTvStickerTokenData?.name ?? '';
  const sevenTvStickerId = sevenTvStickerTokenData?.id ?? '';
  const isNativeSingleSticker = useMemo(
    () => !hasAnyImages && !sevenTvStickerName && isSingleSticker(messageBodyRaw),
    [hasAnyImages, messageBodyRaw, sevenTvStickerName],
  );
  const isStickerOnlyMessage = Boolean(sevenTvStickerName) || isNativeSingleSticker;
  const hasMessageText = !sevenTvStickerName && Boolean(messageBodyHtml.trim());
  const canTranslateMessage = !isOwn && isTextMessage && !isStickerOnlyMessage;
  const canEditMessage = isOwn && isTextMessage && !isStickerOnlyMessage;
  const baseReactions = message.reactions || '';
  const effectiveReactionsRaw = pendingReactions && pendingReactions.base === baseReactions
    ? pendingReactions.value
    : baseReactions;
  const reactions = useMemo(() => parseReactions(effectiveReactionsRaw), [effectiveReactionsRaw]);
  const triggerReaction = useCallback((emoji: string, action: 'add' | 'delete') => {
    const { reactions: nextReactions } = applyReactionUpdate(effectiveReactionsRaw, currentUserId, emoji, action);
    setPendingReactions({ base: baseReactions, value: nextReactions });
    if (action === 'delete') onDeleteReaction(messageId, emoji);
    else onAddReaction(messageId, emoji);
  }, [baseReactions, currentUserId, effectiveReactionsRaw, messageId, onAddReaction, onDeleteReaction]);
  // Одинаковые реакции — одной кнопкой: до 3 аватаров, эмодзи и число, если людей больше.
  const reactionGroups = useMemo(() => {
    const map = new Map<string, string[]>();
    reactions.forEach((reaction) => {
      const list = map.get(reaction.emoji) ?? [];
      if (!list.includes(String(reaction.userId))) list.push(String(reaction.userId));
      map.set(reaction.emoji, list);
    });
    // Своя реакция — первым аватаром в группе.
    return Array.from(map, ([emoji, users]) => ({
      emoji,
      users: users.includes(String(currentUserId)) ? [String(currentUserId), ...users.filter((id) => id !== String(currentUserId))] : users,
    }));
  }, [reactions, currentUserId]);
  // Ключ для layoutDependency: Framer Motion запускает GPU FLIP только при изменении реакций.
  const reactionSignature = useMemo(
    () => reactionGroups
      .map((group) => `${group.emoji}:${group.users.slice(0, 3).join(',')}:${group.users.length > 3 ? group.users.length : ''}`)
      .join('|'),
    [reactionGroups],
  );
  const reactionMotionTransition = smooth ? REACTION_LAYOUT_TRANSITION : REACTION_NO_TRANSITION;

  // Аватарки участников — одной картой, а не поиском по списку на каждую реакцию.
  const memberImageById = useMemo(() => {
    const map = new Map<string, string>();
    members?.forEach((member) => {
      if (member.img) map.set(String(member.id), member.img);
    });
    return map;
  }, [members]);
  const reactionAvatar = (userId: string) => {
    let img = '';
    if (userId === String(currentUserId)) {
      img = authUserImage || '';
    } else {
      img = memberImageById.get(userId)
        || getCachedUserInfo(userId)?.img
        || (foreignUser && String(foreignUser.id) === userId ? foreignUser.img || '' : '');
    }
    return normalizeAssetUrl(img, FALLBACK_AVATAR);
  };
  const timeLabel = formatMessageTime(message);
  const statusIcon = getMessageStatusIconName(message.status);
  const readReceiptReaders = useMemo(() => {
    if (!isOwn || !isGroupChat) return [];

    const readerIds = Array.isArray(message.read_by) ? message.read_by : [];
    const seen = new Set<string>();
    const readers: Array<{ id: string; img: string }> = [];

    for (const rawReaderId of readerIds) {
      const readerId = String(rawReaderId).trim();
      if (!readerId || seen.has(readerId) || toNumber(readerId) === currentUserId) {
        continue;
      }

      seen.add(readerId);
      const matchedMember = members?.find((member) => String(member.id) === readerId);
      const cachedUser = matchedMember ? null : getCachedUserInfo(readerId);
      const readerImage = matchedMember?.img || cachedUser?.img || '';

      readers.push({
        id: readerId,
        img: normalizeAssetUrl(readerImage, FALLBACK_AVATAR),
      });
    }

    return readers;
  }, [currentUserId, isGroupChat, isOwn, members, message.read_by]);
  const translator = typeof window !== 'undefined'
    ? (window as Window & { translate?: (targetId: string) => void }).translate
    : undefined;

  useEffect(() => {
    if (menuOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const dropdownHeight = 350;
      const minTopSpace = dropdownHeight + 12;

      let newY = 0;
      if (rect.top < minTopSpace) {
        newY = minTopSpace - rect.top;
      }

      // Preserves the original inline component behavior after extraction.
      setTransformY(newY);
      if (menuLayerTimerRef.current !== null) {
        window.clearTimeout(menuLayerTimerRef.current);
        menuLayerTimerRef.current = null;
      }
      setMenuClosing(true);
    } else {
      // Preserves the original inline component behavior after extraction.
      setTransformY(0);
      if (menuClosing) {
        if (menuLayerTimerRef.current !== null) {
          window.clearTimeout(menuLayerTimerRef.current);
        }
        // Держим z-[50] и отключаем cv-auto, пока сообщение долетает назад (duration-300).
        menuLayerTimerRef.current = window.setTimeout(() => {
          setMenuClosing(false);
          menuLayerTimerRef.current = null;
        }, 320);
      }
    }
  }, [menuOpen, menuClosing]);

  useEffect(() => {
    return () => {
      if (menuLayerTimerRef.current !== null) {
        window.clearTimeout(menuLayerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const stopLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startLongPress = () => {
    stopLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      setMenuOpen(true);
    }, 500);
  };

  const blocks: Array<{ type: 'reply' | 'post' | 'track' | 'game' | 'attachments' | 'main'; id: string }> = [];
  if (message.reply_to) {
    blocks.push({ type: 'reply', id: 'reply' });
  }
  postIds.forEach((id) => blocks.push({ type: 'post', id }));
  trackIds.forEach((id) => blocks.push({ type: 'track', id }));
  gameIds.forEach((id) => blocks.push({ type: 'game', id: String(id) }));
  if (hasAnyImages) {
    blocks.push({ type: 'attachments', id: 'attachments' });
  }
  if (hasMessageText || isStickerOnlyMessage || (!hasAnyImages && postIds.length === 0 && trackIds.length === 0 && gameIds.length === 0)) {
    blocks.push({ type: 'main', id: 'main' });
  }

  useEffect(() => {
    if (!menuOpen) return;

    // Снимаем любое активное выделение текста, чтобы избежать случайного drag-select
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }

    lockChatScroll();

    let active = true;
    const handleWheelOrTouch = (e: Event) => {
      if (!active) return;
      // Разрешаем скролл внутри меню, если оно само имеет прокрутку
      if (e.target instanceof Node && containerRef.current?.contains(e.target)) {
        return;
      }
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    window.addEventListener('wheel', handleWheelOrTouch, { passive: false });
    window.addEventListener('touchmove', handleWheelOrTouch, { passive: false });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      active = false;
      unlockChatScroll();

      window.removeEventListener('wheel', handleWheelOrTouch);
      window.removeEventListener('touchmove', handleWheelOrTouch);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  /** Смещение сообщения и вид иконки ответа — прямо в DOM, без перерисовок React. */
  const paintSwipe = (offset: number, animate: boolean) => {
    const row = swipeRowRef.current;
    const icon = replyIconRef.current;
    // cv-auto обрезает отрисовку по рамке сообщения (на 12px от края экрана) — на время свайпа отключаем.
    // Возвращаем только после анимации возврата, иначе пузырь обрезается на полпути.
    const container = containerRef.current;
    window.clearTimeout(cvResetRef.current);
    if (container) {
      if (!animate || offset !== 0) {
        if (container.style.contentVisibility !== 'visible') {
          container.style.contentVisibility = 'visible';
        }
      } else {
        cvResetRef.current = window.setTimeout(() => {
          container.style.contentVisibility = '';
          if (row) {
            row.style.transform = '';
            row.style.willChange = '';
          }
          if (icon) {
            icon.style.willChange = '';
          }
        }, 320);
      }
    }
    const progress = Math.min(1, Math.max(0, -offset / 50));
    const transition = animate ? 'transform 300ms cubic-bezier(0.2, 0, 0, 1), opacity 300ms ease-out' : 'none';
    if (row) {
      row.style.willChange = 'transform';
      row.style.transition = transition;
      row.style.transform = `translate3d(${offset}px, 0, 0)`;
    }
    if (icon) {
      icon.style.willChange = 'transform, opacity';
      icon.style.transition = transition;
      icon.style.opacity = String(progress);
      icon.style.transform = `translate3d(${20 - 20 * progress}px, 0, 0) scale(${0.5 + 0.5 * progress})`;
    }
  };

  /** Capture срабатывает раньше слушателя Dropdown на document; флаг живёт до конца текущего события. */
  const markPressInside = (event: React.SyntheticEvent) => {
    // Только нажатие на сам пузырь: контейнер тянется на всю ширину ленты, пустое место рядом с ним — это «вне».
    if (!(event.target instanceof Element) || !event.target.closest('[data-message-bubble]')) return;
    pressInsideRef.current = true;
    window.setTimeout(() => { pressInsideRef.current = false; }, 0);
  };

  /** Сбрасывает незавершённый свайп: меню или потеря pointerup не должны оставлять сообщение «зажатым». */
  const cancelSwipe = () => {
    const swipe = swipeRef.current;
    if (!swipe) return;
    swipeRef.current = null;
    if (swipe.axis === 'x') paintSwipe(0, true);
  };

  const handleSwipeStart = (event: React.PointerEvent<HTMLDivElement>) => {
    // Мышью — только левая кнопка без Ctrl (Ctrl+клик на Mac — это ПКМ и открывает меню).
    if (menuOpen) return;
    if (event.pointerType === 'mouse') {
      if (event.button !== 0 || event.ctrlKey) return;
      // На ПК выделение текста сообщения не должно запускать свайп-ответ.
      if (event.target instanceof Element && event.target.closest('[data-message-text]')) return;
    }
    swipeRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null, dx: 0 };
  };

  const handleSwipeMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.id !== event.pointerId) return;
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      cancelSwipe();
      return;
    }
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (!swipe.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      // Направление фиксируем по первому заметному движению: вертикаль — это прокрутка чата.
      swipe.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (swipe.axis === 'x') {
        stopLongPress();
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    }
    if (swipe.axis !== 'x') return;
    swipe.dx = dx;
    // Вправо не двигается, влево — с сопротивлением (как было: elastic 0.3).
    paintSwipe(Math.min(0, dx) * 0.3, false);
  };

  const handleSwipeEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    swipeRef.current = null;
    if (!swipe || swipe.id !== event.pointerId || swipe.axis !== 'x') return;
    // Клик, если он есть, приходит сразу после pointerup — дальше флаг не нужен.
    swipedRef.current = true;
    window.setTimeout(() => {
      swipedRef.current = false;
    }, 0);
    if (event.type === 'pointerup' && swipe.dx < -50) {
      onReply(message);
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate(50);
      }
    }
    paintSwipe(0, true);
  };

  // Меню перехватывает pointerup, поэтому при его открытии свайп сбрасываем.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- cancelSwipe работает только с ref'ами и DOM
  useEffect(() => {
    if (menuOpen) cancelSwipe();
  }, [menuOpen]);

  return (
    <>
      <AnimatePresence>
        {menuOpen ? (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.2 }}
            className="glass-overlay [--glass-tint:var(--color-black)] [--glass-alpha:0.6] [--glass-blur:16px] fixed inset-0 z-[40] select-none touch-none overscroll-none"
            onClick={() => setMenuOpen(false)}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenuOpen(false);
            }}
          />
        ) : null}
      </AnimatePresence>
      <div
        ref={containerRef}
        // Пока открыто контекстное меню или сообщение долетает назад — держим z-[50] без content-visibility.
        className={cn('relative mb-2 transition-transform duration-300 ease-out', (menuOpen || menuClosing) ? 'z-[50]' : 'cv-auto [--cv-size:var(--chat-row-size,64px)]')}
        style={(menuOpen || menuClosing || transformY) ? { transform: `translateY(${transformY}px)` } : undefined}
        onContextMenu={(event) => {
          cancelSwipe();
          if (isMessageMenuIgnoredTarget(event.target)) return;
          // Браузерное меню не показываем никогда: оно обрывает последовательность касаний (pointercancel без touchend),
          // и лента после него перестаёт скроллиться. Выбранное сообщение остаётся открытым, а не открывается заново.
          event.preventDefault();
          if (!menuOpen) setMenuOpen(true);
        }}
        onMouseDownCapture={markPressInside}
        onTouchStartCapture={markPressInside}
        onMouseDown={(event) => {
          // Меню уже открыто: нажатие на сообщение не запускает долгое нажатие заново, иначе оно «отлетает» и «прилетает».
          if (menuOpen) return;
          if (event.button !== 0) return;
          if (isMessageMenuIgnoredTarget(event.target)) return;
          mouseDownPosRef.current = { x: event.clientX, y: event.clientY };
          startLongPress();
        }}
        onMouseMove={(event) => {
          const origin = mouseDownPosRef.current;
          if (!origin) return;
          if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 5) {
            mouseDownPosRef.current = null;
            stopLongPress();
          }
        }}
        onMouseLeave={() => {
          mouseDownPosRef.current = null;
          stopLongPress();
        }}
        onMouseUp={() => {
          mouseDownPosRef.current = null;
          stopLongPress();
        }}
        onTouchEnd={stopLongPress}
        onTouchMove={stopLongPress}
        onTouchStart={(event) => {
          if (menuOpen) return;
          if (isMessageMenuIgnoredTarget(event.target)) return;
          startLongPress();
        }}
      >
        <div
          ref={replyIconRef}
          style={{ opacity: 0, transform: 'translate3d(20px, 0, 0) scale(0.5)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.7] [--glass-blur:8px] [--glass-sat:2] absolute right-0 top-1/2 z-0 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-600/30 text-zinc-200 pointer-events-none"
        >
          <Icon name="IC-reply" className="h-4 w-4 fill-current" />
        </div>

        <div
          ref={swipeRowRef}
          style={{ userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'pan-y', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          className={cn('flex w-full relative z-10', isOwn ? 'justify-end' : 'justify-start')}
          onPointerDown={handleSwipeStart}
          onPointerMove={handleSwipeMove}
          onPointerUp={handleSwipeEnd}
          onPointerCancel={handleSwipeEnd}
          onClickCapture={(event) => {
            // Клик, которым закончился свайп, не должен открывать картинку или ссылку.
            if (!swipedRef.current) return;
            swipedRef.current = false;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <div className={cn("relative flex w-full min-w-0 gap-2 items-end", isOwn ? "justify-end" : "justify-start")}>
            {!isOwn && senderAvatarUrl ? (
              <AppImage
                width={28}
                height={28}
                fallbackSrc={FALLBACK_AVATAR}
                src={normalizeAssetUrl(senderAvatarUrl, FALLBACK_AVATAR)}
                alt={senderName || ''}
                className={cn("w-7 h-7 rounded-full object-cover shrink-0 mb-1 border border-zinc-600/30 shadow", hideAvatar && "invisible")}
              />
            ) : null}
            <div className={cn("relative flex flex-col min-w-0", bubbleMaxWidthClass || "max-w-[85%] lg:max-w-[min(85%,40vw,36rem)]", isOwn ? "items-end" : "items-start")}>
              <Dropdown
                open={menuOpen}
                onOpenChange={(open) => {
                  if (!open && pressInsideRef.current) return;
                  setMenuOpen(open);
                }}
                renderTrigger={false}
                position="top"
                align={isOwn ? 'end' : 'start'}
                width="auto"
                wrapperClassName="pointer-events-none absolute left-0 right-0 top-0 z-30 h-0"
                menuClassName="pointer-events-auto w-fit /overflow-hidden rounded-2xl bg-zinc-900/85"
              >
                {readReceiptReaders.length > 0 ? (
                  <div
                    // Внутри меню, первой строкой: панель меню обрезает всё, что за её краями (раньше блок выносили наверх -mt и он пропадал).
                    className="flex w-full items-center gap-2 rounded-2xl border border-zinc-700/40 bg-zinc-800/60 px-2 py-1 text-[10px] text-zinc-200">
                    <span className="flex items-center -space-x-2">
                      {readReceiptReaders.slice(0, 4).map((reader, index) => (
                        <AppImage
                          width={28}
                          height={28}
                          key={reader.id}
                          src={reader.img}
                          alt=""
                          className={cn(
                            'h-7 w-7 rounded-full object-cover ring-2 ring-zinc-900',
                            index > 0 && '-ml-2',
                          )}
                        />
                      ))}
                      {readReceiptReaders.length > 4 ? (
                        <span className="relative z-10 -ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-zinc-700 px-1 text-[10px] font-semibold text-zinc-100 ring-2 ring-zinc-900">
                          +{readReceiptReaders.length - 4}
                        </span>
                      ) : null}
                    </span>
                    <span className="select-none whitespace-nowrap font-medium uppercase tracking-[0.18em] text-zinc-300">
                      {lang?.read_by || 'прочитали'}
                    </span>
                  </div>
                ) : null}

                {!message.isSending && canAddReactions && (
                  <div className="flex items-center justify-center gap-1 px-1.5 py-1 text-3xl">
                    {['😀', '👍', '😍', '💖', '😲', '🤬'].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          triggerReaction(emoji, 'add');
                        }}
                        className="cursor-pointer transition-transform ease-[ease] duration-300 hover:scale-125 active:scale-95"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {!message.isSending && (
                  <DropdownItem
                    icon="IC-reply"
                    className="h-8"
                    onClick={() => {
                      onReply(message);
                    }}
                  >
                    {lang?.reply || 'Ответить'}
                  </DropdownItem>
                )}

                {!message.isSending && onForward ? (
                  <DropdownItem icon="IC-forward" className="h-8" onClick={() => { setMenuOpen(false); onForward(message); }}>
                    {lang?.forward_message || 'Переслать'}
                  </DropdownItem>
                ) : null}

                {!message.isSending && hasMessageText ? (
                  <DropdownItem
                    icon="IC-copy-file"
                    className="h-8"
                    onClick={handleCopyText}
                  >
                    {lang?.copy || 'Копировать'}
                  </DropdownItem>
                ) : null}

                {!message.isSending && canTranslateMessage && typeof translator === 'function' ? (
                  <DropdownItem
                    icon="IC-globe"
                    className="h-8"
                    onClick={() => {
                      translator(`msg-body-${messageId}`);
                    }}
                  >
                    {lang?.translate || 'Перевести'}
                  </DropdownItem>
                ) : null}

                {isOwn || canDeleteAnyMessage ? (
                  <DropdownItem
                    icon="IC-times"
                    className="h-8"
                    onClick={() => {
                      onDeleteMessage(message);
                    }}
                  >
                    {lang?.delete || 'Удалить'}
                  </DropdownItem>
                ) : null}

                {!message.isSending && canEditMessage ? (
                  <DropdownItem
                    icon="IC-edit"
                    className="h-8"
                    onClick={() => {
                      onEditMessage(message);
                    }}
                  >
                    {lang?.edit || 'Редактировать'}
                  </DropdownItem>
                ) : null}
              </Dropdown>

              <div id={`msg-${messageId}`} data-message-bubble className={cn("flex w-full min-w-0 flex-col gap-1", isOwn ? "items-end" : "items-start")}>
                {message.forward_from ? <span className="max-w-full truncate text-xs text-purple-300">{lang?.forward_from || 'Переслано от'} {message.forward_from}</span> : null}
                {blocks.map((block, index) => {
                  const isLast = index === blocks.length - 1;

                  const isMainTextBubble = block.type === 'main' && !isStickerOnlyMessage;
                  const blockBg = isMainTextBubble
                    ? (isOwn ? 'bg-purple-700' : 'bg-zinc-900')
                    : '';

                  const blockRadius = isTextMessage && !(block.type === 'main' && isStickerOnlyMessage)
                    ? (isOwn && isLast ? 'rounded-br-lg' : (!isOwn && isLast ? 'rounded-bl-lg' : ''))
                    : '';

                  const blockPadding = isMainTextBubble ? 'p-1 rounded-2xl' : 'rounded-3xl';

                  const blockRadiusStyle: React.CSSProperties = isMainTextBubble
                    ? {
                        borderTopLeftRadius: 16,
                        borderTopRightRadius: 16,
                        borderBottomRightRadius: isTextMessage && isOwn && isLast ? 8 : 16,
                        borderBottomLeftRadius: isTextMessage && !isOwn && isLast ? 8 : 16,
                      }
                    : { borderRadius: 24 };

                  return (
                    <m.div
                      key={`${block.type}-${block.id}`}
                      layout={isLast && smooth}
                      layoutDependency={reactionSignature}
                      transition={reactionMotionTransition}
                      style={blockRadiusStyle}
                      className={cn(
                        'flex w-fit min-w-0 max-w-full flex-col text-left font-normal [overflow-wrap:anywhere] lg:text-lg',
                        blockPadding,
                        blockBg,
                        blockRadius
                      )}
                    >
                      {block.type === 'reply' && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onReplyClick(message.reply_to!);
                          }}
                          className={cn(
                            'flex w-fit min-w-0 max-w-full flex-col overflow-hidden text-left cursor-pointer border-l-2 border-purple-400 bg-zinc-900 rounded-3xl py-1 px-3 text-sm hover:bg-zinc-800 shadow active:scale-95 transition-[background-color,scale,transform] duration-300',
                            !isOwn && isTextMessage && !isStickerOnlyMessage && 'bg-zinc-800 hover:bg-zinc-700',
                          )}
                        >
                          <span className="block max-w-full truncate font-semibold text-purple-300 text-xs">
                            {replyAuthorLabel ?? (message.reply_author == currentUserId
                              ? (lang?.you || 'Вы')
                              : isGroupChat ? (lang?.group_participant || 'Участник') : (foreignUser?.fname || (lang?.interlocutor || 'Собеседник')))}
                          </span>
                          <span className="block max-w-full truncate text-zinc-200 opacity-90 -mt-0.5 text-xs">
                            {message.reply_type == 1
                              ? (lang?.image_sticker || 'Картинка/стикер')
                              : (getSevenTvStickerTokenData(message.reply_msg) || isSingleSticker(message.reply_msg)
                                ? (lang?.image_sticker || 'Картинка/стикер')
                                : (decodeHtml(stripHtml(message.reply_msg)).replace(/\s+/g, ' ').trim() || (lang?.message || 'Сообщение')))
                            }
                          </span>
                        </button>
                      )}

                      {block.type === 'post' && (
                        <PostPreview
                          postId={block.id}
                          onLoadSuccess={() => {
                            setLoadedPosts((prev) => updatePreview(prev, block.id));
                          }}
                        />
                      )}

                      {block.type === 'track' && (
                        <TrackPreview
                          trackId={block.id}
                          onLoadSuccess={() => {
                            setLoadedTracks((prev) => updatePreview(prev, block.id));
                          }}
                        />
                      )}

                      {block.type === 'game' && (
                        <GamePreview
                          gameId={Number(block.id)}
                          onAvailabilityChange={(available) => {
                            const id = Number(block.id);
                            setLoadedGames(prev => updatePreview(prev, id, available));
                          }}
                        />
                      )}

                      {block.type === 'attachments' && (
                        <m.div
                          layout={isLast && smooth ? 'position' : false}
                          layoutDependency={reactionSignature}
                          transition={reactionMotionTransition}
                          className="flex flex-col"
                        >
                          {!isOwn && senderName && !hideName && index === 0 && (
                            <span className="px-1 text-[10px] mb-1 font-bold text-purple-400 select-none">{senderName}</span>
                          )}
                          {hasAttachments ? (
                            <MessageAttachments
                              attachments={message.attachments!}
                              messageId={messageId}
                              onOpenImage={onOpenImage}
                            />
                          ) : messageImages.length ? (
                            <div
                              className={cn(
                                'flex flex-col gap-3',
                                messageImages.length > 1 && 'sm:grid sm:grid-cols-2',
                              )}
                            >
                              {messageImages.map((image, imageIndex) => (
                                !image.isViewerImage ? (
                                  <div
                                    key={getDialogImageKey(messageId, imageIndex)}
                                    className="overflow-hidden rounded-3xl"
                                  >
                                    <ChatImage
                                      src={image.src}
                                      alt={image.alt || `Sticker ${imageIndex + 1}`}
                                      fit={messageImages.length === 1 ? 'contain' : 'cover'}
                                      maxHeight={messageImages.length === 1 ? 384 : undefined}
                                      className={cn('rounded-3xl shadow', messageImages.length > 1 && 'h-48 w-full')}
                                    />
                                  </div>
                                ) : (
                                  <button
                                    key={getDialogImageKey(messageId, imageIndex)}
                                    type="button"
                                    onClick={() => {
                                      onOpenImage(getDialogImageKey(messageId, imageIndex));
                                    }}
                                    className="cursor-pointer overflow-hidden rounded-3xl transition-transform ease-[ease] duration-300 active:scale-95"
                                  >
                                    <ChatImage
                                      src={image.src}
                                      alt={image.alt || `Message image ${imageIndex + 1}`}
                                      fit={messageImages.length === 1 ? 'contain' : 'cover'}
                                      maxHeight={messageImages.length === 1 ? 384 : undefined}
                                      className={cn('rounded-3xl shadow', messageImages.length > 1 && 'h-48 w-full')}
                                    />
                                  </button>
                                )
                              ))}
                            </div>
                          ) : null}
                        </m.div>
                      )}

                      {block.type === 'main' && (
                        <m.div
                          id={`msg-body-${messageId}`}
                          layout={isLast && smooth ? 'position' : false}
                          layoutDependency={reactionSignature}
                          transition={reactionMotionTransition}
                          // На ПК текст выделяется всегда. На телефоне (pointer-coarse) — только когда сообщение уже выбрано
                          // (открыто меню): иначе долгое нажатие, которое открывает меню, выделяет случайный кусок текста.
                          className={cn('flex min-w-0 max-w-full flex-col gap-2 select-text cursor-text', !menuOpen && 'pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]')}
                        >
                          {!isOwn && senderName && !hideName && (!hasAnyImages || index === 0) && (
                            <span className="px-1 text-[10px] -mb-2 font-bold text-purple-400 select-none">{senderName}</span>
                          )}

                          {sevenTvStickerName ? (
                            <SevenTvStickerMessage stickerId={sevenTvStickerId} stickerName={sevenTvStickerName} />
                          ) : null}

                          {hasMessageText ? (
                            <MentionSafeHtml html={messageBodyHtml} />
                          ) : null}
                        </m.div>
                      )}

                      {/* Реакции всегда слева (вровень с текстом/медиа), время и статус — всегда справа. */}
                      {isLast ? (
                        <div className={cn("relative mt-1 flex w-full min-w-0 flex-wrap items-end justify-between gap-y-1.5 pr-1", !isMainTextBubble && "pb-1")}>
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <AnimatePresence initial={false} mode="popLayout">
                              {reactionGroups.map((group) => {
                                const mine = group.users.includes(String(currentUserId));
                                const shown = group.users.slice(0, 3);
                                return (
                                  <m.button
                                    key={group.emoji}
                                    layout={smooth}
                                    layoutDependency={reactionSignature}
                                    style={{ borderRadius: 9999 }}
                                    initial={smooth ? { opacity: 0, scale: 0.65 } : false}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={smooth ? { opacity: 0, scale: 0.65, transition: REACTION_EXIT_TRANSITION } : { opacity: 0 }}
                                    transition={reactionMotionTransition}
                                    type="button"
                                    disabled={!canAddReactions}
                                    onClick={() => {
                                      if (!canAddReactions) return;
                                      // Своя в группе — убрать; чужая — поставить такую же.
                                      triggerReaction(group.emoji, mine ? 'delete' : 'add');
                                    }}
                                    className={cn(
                                      'flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border shadow transition-[scale,background-color,border-color] duration-300',
                                      mine ? 'border-purple-400/50 bg-purple-500/40' : 'border-transparent bg-zinc-700/80',
                                      canAddReactions && 'cursor-pointer hover:scale-105 active:scale-95',
                                      canAddReactions && (mine ? 'hover:bg-purple-500/55' : 'hover:bg-zinc-600'),
                                    )}
                                  >
                                    <m.span
                                      layout={smooth ? 'position' : false}
                                      layoutDependency={reactionSignature}
                                      transition={reactionMotionTransition}
                                      className="flex -space-x-2"
                                    >
                                      {shown.map((userId) => (
                                        <AppImage
                                          key={userId}
                                          width={20}
                                          height={20}
                                          src={reactionAvatar(userId)}
                                          alt=""
                                          className="h-5 w-5 shrink-0 rounded-full object-cover shadow ring-1 ring-zinc-800"
                                        />
                                      ))}
                                    </m.span>
                                    <m.span
                                      layout={smooth ? 'position' : false}
                                      layoutDependency={reactionSignature}
                                      transition={reactionMotionTransition}
                                      className="px-1 text-sm text-zinc-200"
                                    >
                                      {group.emoji}
                                    </m.span>
                                    {group.users.length > 3 ? (
                                      <m.span
                                        layout={smooth ? 'position' : false}
                                        layoutDependency={reactionSignature}
                                        transition={reactionMotionTransition}
                                        className="pr-1.5 text-xs font-semibold text-zinc-200"
                                      >
                                        {group.users.length}
                                      </m.span>
                                    ) : null}
                                  </m.button>
                                );
                              })}
                            </AnimatePresence>
                          </div>

                          {message.sendFailed && onRetrySend ? (
                            <m.button
                              layout={smooth ? 'position' : false}
                              layoutDependency={reactionSignature}
                              transition={reactionMotionTransition}
                              type="button"
                              onClick={() => onRetrySend(message)}
                              data-tip={lang?.chat_send_unconfirmed || 'Отправка не подтверждена'}
                              className={cn("relative z-10 ml-auto flex shrink-0 cursor-pointer items-center text-[10px] text-rose-300 hover:underline", reactionGroups.length > 0 && "pl-1.5")}
                            >
                              {lang?.retry || 'Повторить'}
                            </m.button>
                          ) : message.isSending ? (
                            <m.span
                              layout={smooth ? 'position' : false}
                              layoutDependency={reactionSignature}
                              transition={reactionMotionTransition}
                              className={cn("relative z-10 ml-auto flex shrink-0 select-none items-center gap-1 whitespace-nowrap text-[10px]", reactionGroups.length > 0 && "pl-1.5")}
                            >
                              <Icon name="IC-loader" className="h-3 w-3 animate-spin fill-zinc-200" />
                            </m.span>
                          ) : (
                            <m.span
                              layout={smooth ? 'position' : false}
                              layoutDependency={reactionSignature}
                              transition={reactionMotionTransition}
                              className={cn("relative z-10 ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap", reactionGroups.length > 0 && "pl-1.5")}
                            >
                              {timeLabel ? (
                                <span
                                  className={cn(
                                    'shrink-0 select-none whitespace-nowrap text-[10px]',
                                    isOwn ? 'text-zinc-300' : 'text-zinc-400',
                                  )}
                                >
                                  {timeLabel}
                                </span>
                              ) : null}

                              {isOwn ? (
                                <Icon
                                  name={statusIcon}
                                  className={cn(
                                    // shrink-0: во flex-строке со временем иконку сжимало почти в точку.
                                    'h-4 w-4 shrink-0',
                                    statusIcon === 'IC-double-check' ? 'fill-purple-400' : 'fill-zinc-200',
                                  )}
                                />
                              ) : null}
                            </m.span>
                          )}
                        </div>
                      ) : null}
                    </m.div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * Пузыри не перерисовываются от чужих событий чата (набор текста, «печатает…», реакция на соседнее
 * сообщение): рендерится только то сообщение, чьи пропсы реально поменялись.
 */
export default memo(MessageBubble);
