'use client';

import { handleEmailRequirement } from '../lib/email-confirmation';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { useRouter } from 'next/navigation';

import { useAuth } from '../context/AuthContext';
import { COMMENT_EVENT, emitCommentEvent, type CommentEventDetail, type CommentReveal } from '../hooks/use-comments';
import { AncialAPI } from '../lib/api-v2';
import { useIsUserHidden, useUserBlockAction } from '../lib/user-blocks';
import { cn } from '../lib/cn';
import { nextCommentVote } from '../lib/comment-rating';
import { isUnmodifiedPrimaryClick, localHtmlRouteHref } from '../lib/html-route-actions';
import { useSanitizedHtml } from '../lib/use-sanitized-html';
import { formatRelativeTime } from '../lib/time';
import AccountName from './account-name';
import AppImage from './app-image';
import CommentPhoto from './comment-photo';
import ImageViewerModal from './image-viewer-modal';
import { DropdownIconActions } from './dropdown-icon-actions';
import { Dropdown, DropdownItem } from './navigation';
import { parsePostContentToHtml } from './post-parser';
import Icon from './svg-icon';
import { VOTE_ROW_TEXT, VOTE_BUTTON, VOTE_ICON, VOTE_SCORE, VOTE_NEXT_ACTION } from './vote-control-layout';

export interface CommentCardData {
  content: string;
  date: string;
  id: string | number;
  post_id?: number;
  /** Фото комментария (URL) и его размеры. */
  img?: string | null;
  img_h?: number | null;
  img_w?: number | null;
  is_own_comment?: boolean | number | string | null;
  parent_id?: number | null;
  replies_count?: number | null;
  reply_to?: { id: number; name: string; preview: string; username: string } | null;
  likes_count?: number | null;
  rating?: number | null;
  my_vote?: number | null;
  is_liked?: boolean | number | string | null;
  edited?: boolean | number | string | null;
  is_pinned?: boolean | number | string | null;
  can_edit?: boolean | number | string | null;
  can_delete?: boolean | number | string | null;
  can_pin?: boolean | number | string | null;
  /** Исходный текст (только у своих) — для редактирования. */
  raw?: string | null;
  /** Ещё отправляется (optimistic). */
  pending?: boolean;
  user: {
    id?: number | string;
    img: string;
    is_verified?: boolean | number | string | null;
    name: string;
    username: string;
  };
}

function isTrue(value: boolean | number | string | null | undefined) {
  return value === true || value === 1 || value === '1' || value === 'true';
}

/** Сколько строк показываем, пока длинный комментарий свёрнут. */
const COLLAPSED_LINES = 6;
const REPLIES_PAGE_SIZE = 20;
const REPLIES_REQUEST_LIMIT = 200;

type DeleteResult = boolean | void | Promise<boolean | void>;

/**
 * Карточка комментария — одна на модалку комментариев и страницу поста.
 * Рейтинг, ответ и ветка — под текстом; действия модерации — в меню «⋯».
 */
export default function CommentCard<T extends CommentCardData>({
  comment,
  deleteLabel,
  onDelete,
  onLinkNavigate,
  reveal = null,
  nested = false,
  onNavigateToUser,
  onReply,
  onReport,
  replyLabel,
  reportLabel,
}: {
  comment: T;
  deleteLabel: string;
  onDelete: (comment: T) => DeleteResult;
  /** По умолчанию — router.push; модалка сначала закрывается. */
  onLinkNavigate?: (href: string) => void;
  /** Раскрыть ветку этого комментария и прокрутить к ответу (после ответа / по ссылке). */
  reveal?: CommentReveal | null;
  /** Ответ внутри ветки: компактнее, без своей ветки. */
  nested?: boolean;
  onNavigateToUser: (username: string) => void;
  onReply?: (comment: T) => void;
  onReport: (comment: T) => void;
  replyLabel: string;
  reportLabel: string;
}) {
  const router = useRouter();
  const { lang, isAuthenticated } = useAuth();
  const blockUser = useUserBlockAction();
  const authorHidden = useIsUserHidden(comment.user?.id);

  // Локальные изменения (лайк, правка) поверх данных из списка; сбрасываются, когда приходит новый объект.
  // Патч привязан к объекту comment: пришёл новый — старый патч просто перестаёт применяться (без эффекта).
  const [patchState, setPatchState] = useState<{ base: T; value: Partial<T> } | null>(null);
  const patch = patchState && patchState.base === comment ? patchState.value : null;
  const setPatch = useCallback((next: Partial<T> | null | ((current: Partial<T> | null) => Partial<T> | null)) => {
    setPatchState((state) => {
      const current = state && state.base === comment ? state.value : null;
      const value = typeof next === 'function' ? next(current) : next;
      return value ? { base: comment, value } : null;
    });
  }, [comment]);
  const c = useMemo(() => (patch ? ({ ...comment, ...patch } as T) : comment), [comment, patch]);
  const postId = Number(c.post_id) || 0;

  const contentRef = useRef<HTMLDivElement>(null);
  const commentHtml = useMemo(() => parsePostContentToHtml(c.content), [c.content]);
  const commentHtmlProps = useSanitizedHtml(commentHtml, true, 'navigation');
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const editRef = useRef<HTMLTextAreaElement | null>(null);

  // ---- Ветка ответов
  const repliesCount = Number(c.replies_count) || 0;
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replies, setReplies] = useState<T[]>([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [repliesHasMore, setRepliesHasMore] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const repliesCountRef = useRef(0);
  const repliesRequestRef = useRef(0);
  const pendingFocusRef = useRef<string | null>(null);
  useEffect(() => {
    repliesCountRef.current = replies.length;
  }, [replies.length]);

  useEffect(() => {
    if (!reveal || nested || String(reveal.rootId) !== String(comment.id)) return;
    pendingFocusRef.current = String(reveal.focusId);
    // Внешний сигнал «раскрыть ветку» (после ответа / переход по ссылке) — состояние меняется именно от него.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRepliesOpen(true);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReloadToken((value) => value + 1);
  }, [reveal, nested, comment.id]);

  /** Загрузка ветки: заново (столько же, сколько уже показано) или следующая страница. */
  const loadReplies = useCallback(async (more = false) => {
    const requestId = ++repliesRequestRef.current;
    setRepliesLoading(true);
    try {
      const loaded = repliesCountRef.current;
      const offset = more ? loaded : 0;
      const minimum = more ? REPLIES_PAGE_SIZE : Math.max(REPLIES_PAGE_SIZE, loaded);
      const focusId = !more ? pendingFocusRef.current : null;
      const items: T[] = [];
      let found = !focusId;
      let hasMore: boolean;
      // Ссылки из уведомлений могут вести к ответам далеко за первой страницей ветки.
      do {
        const limit = Math.min(REPLIES_REQUEST_LIMIT, Math.max(REPLIES_PAGE_SIZE, minimum - items.length));
        const result = await AncialAPI.getComments<T[]>(0, limit, 'old', offset + items.length, comment.id);
        if (requestId !== repliesRequestRef.current) return;
        const page = Array.isArray(result) ? result : [];
        items.push(...page);
        hasMore = page.length === limit;
        if (!found) found = page.some((item) => String(item.id) === focusId);
      } while (hasMore && (items.length < minimum || !found));
      setReplies((current) => {
        if (!more) return items;
        const seen = new Set(current.map((item) => String(item.id)));
        return [...current, ...items.filter((item) => !seen.has(String(item.id)))];
      });
      setRepliesHasMore(hasMore);
    } catch (error) {
      console.error('Failed to load replies', error);
    } finally {
      if (requestId === repliesRequestRef.current) setRepliesLoading(false);
    }
  }, [comment.id]);

  // Ветка открыта — грузим ответы; обновляем, когда изменилось их число (новый ответ / удаление).
  useEffect(() => {
    // Загрузка с сервера по открытию ветки: флаг «загружается» ставится синхронно внутри loadReplies.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (repliesOpen && !nested) void loadReplies(false);
  }, [repliesOpen, repliesCount, reloadToken, nested, loadReplies]);

  // Прокрутка и подсветка ответа, к которому нужно перейти.
  useEffect(() => {
    const focusId = pendingFocusRef.current;
    if (!focusId || !replies.some((reply) => String(reply.id) === focusId)) return;
    pendingFocusRef.current = null;
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`comment${focusId}`);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-purple-500');
      window.setTimeout(() => el.classList.remove('ring-2', 'ring-purple-500'), 2500);
    });
  }, [replies]);

  // Изменения ответов этой ветки: локальные (лайк/правка в карточке) и с сервера (realtime).
  useEffect(() => {
    if (nested || !repliesOpen) return undefined;
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<CommentEventDetail>).detail;
      if (!detail) return;
      if (detail.local && detail.action === 'patch' && detail.patch) {
        const p = detail.patch;
        setReplies((current) => current.map((r) => (String(r.id) === String(detail.id) ? { ...r, ...p } : r)));
        return;
      }
      if (detail.local || String(detail.parent_id) !== String(comment.id)) return;
      if (detail.action === 'like') {
        setReplies((current) => current.map((r) => (String(r.id) === String(detail.id) ? { ...r, likes_count: detail.likes_count ?? 0, rating: detail.rating ?? r.rating } : r)));
      } else if (detail.action === 'edit') {
        void AncialAPI.getComment<T>(detail.id).then((item) => {
          if (item) setReplies((current) => current.map((r) => (String(r.id) === String(item.id) ? item : r)));
        }).catch(() => undefined);
      }
    };
    window.addEventListener(COMMENT_EVENT, onEvent);
    return () => window.removeEventListener(COMMENT_EVENT, onEvent);
  }, [nested, repliesOpen, comment.id]);

  const linkNavigateRef = useRef(onLinkNavigate);
  useEffect(() => {
    linkNavigateRef.current = onLinkNavigate;
  }, [onLinkNavigate]);

  // Обрезка: свёрнутый блок ограничен COLLAPSED_LINES строками; если контент выше — «… Ещё».
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el || expanded) return undefined;
    const check = () => setOverflowing(el.scrollHeight - el.clientHeight > 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [commentHtmlProps, expanded, editing]);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return undefined;
    const handler = (event: MouseEvent) => {
      if (!isUnmodifiedPrimaryClick(event)) return;
      const href = localHtmlRouteHref(event.target);
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      (linkNavigateRef.current ?? router.push)(href);
    };
    el.addEventListener('click', handler);
    return () => el.removeEventListener('click', handler);
  }, [router, editing]);

  /** Применить изменение к карточке и сообщить списку/ветке (чтобы не потерялось при перерисовке). */
  const applyPatch = (next: Partial<T>) => {
    setPatch((current) => ({ ...(current ?? {}), ...next }));
    if (postId) emitCommentEvent({ action: 'patch', post_id: postId, id: c.id, local: true, patch: next as Record<string, unknown> });
  };

  const [optimisticVote, setOptimisticVote] = useState<{ id: T['id']; vote: number; rating: number } | null>(null);
  const voteLock = useRef(false);
  const supportsRating = c.rating != null;
  const previousVote = c.my_vote ?? (isTrue(c.is_liked) ? 1 : 0);
  const previousRating = c.rating ?? (Number(c.likes_count) || 0);
  const pendingVote = optimisticVote?.id === c.id ? optimisticVote : null;
  const voteComment = async (direction: 1 | -1) => {
    if (!isAuthenticated || c.pending || voteLock.current || (direction < 0 && !supportsRating)) return;
    const vote = nextCommentVote(previousVote, direction, supportsRating);
    if (vote === null) return;
    voteLock.current = true;
    setOptimisticVote({ id: c.id, vote, rating: previousRating + vote - previousVote });
    try {
      const result = await AncialAPI.likeComment(c.id, supportsRating ? vote : undefined);
      applyPatch({ is_liked: result.liked, likes_count: result.likes_count, rating: result.rating, my_vote: result.my_vote } as Partial<T>);
    } catch (error) {
      console.error('Comment rating failed', error);
    } finally {
      voteLock.current = false;
      setOptimisticVote(null);
    }
  };

  // ---- Редактирование
  const startEdit = () => {
    setEditValue(c.raw ?? '');
    setEditing(true);
  };
  // Фокус в поле правки — после того как оно отрисовалось.
  useEffect(() => {
    if (!editing) return;
    const el = editRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);
  const saveEdit = async () => {
    const text = editValue.trim();
    if (saving || (!text && !c.img)) return;
    setSaving(true);
    try {
      const updated = await AncialAPI.editComment<T>(c.id, text);
      if (updated) applyPatch({ content: updated.content, raw: updated.raw, edited: true } as Partial<T>);
      setEditing(false);
    } catch (error) {
      if (!handleEmailRequirement(error)) console.error('Edit comment failed', error);
    } finally {
      setSaving(false);
    }
  };
  useLayoutEffect(() => {
    const el = editRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [editValue, editing]);

  // ---- Закрепление
  const togglePin = async () => {
    try {
      await AncialAPI.pinComment(c.id);
      if (postId) emitCommentEvent({ action: 'refresh', post_id: postId, id: c.id, local: true });
    } catch (error) {
      console.error('Pin comment failed', error);
    }
  };

  const isOwn = isTrue(c.is_own_comment);
  const authorId = Number(c.user.id) || 0;
  const canBlockAuthor = isAuthenticated && !isOwn && authorId > 0;
  const pinned = !nested && isTrue(c.is_pinned);
  const actions = c.pending ? [] : [
    isTrue(c.can_edit) ? { key: 'edit', icon: 'IC-edit', label: lang?.comment_edit || 'Изменить', onClick: startEdit } : null,
    !nested && isTrue(c.can_pin)
      ? { key: 'pin', icon: 'IC-pin', label: pinned ? (lang?.comment_unpin || 'Открепить') : (lang?.comment_pin || 'Закрепить'), onClick: () => void togglePin() }
      : null,
    isOwn || isTrue(c.can_delete) ? { key: 'delete', icon: 'IC-times', label: deleteLabel, onClick: () => void onDelete(c) } : null,
    !isOwn ? { key: 'report', icon: 'IC-report', label: reportLabel, onClick: () => onReport(c) } : null,
    canBlockAuthor ? { key: 'ignore', icon: 'IC-eye-off', label: lang?.ignore_user || 'Игнорировать', onClick: () => void blockUser('ignore', authorId) } : null,
    canBlockAuthor ? { key: 'block', icon: 'IC-block', label: lang?.block_user || 'В чёрный список', onClick: () => void blockUser('block', authorId, c.user.name) } : null,
  ].filter((action) => action !== null);
  const moderation = actions.filter((action) => action.key === 'ignore' || action.key === 'block');
  const editingActions = actions.filter((action) => action.key === 'edit' || action.key === 'delete');

  const card = (
    <div
      id={`comment${c.id}`}
      className={cn(
        'flex w-full flex-col border border-zinc-600/30 duration-300',
        nested ? 'rounded-3xl bg-zinc-800/30 p-3' : 'rounded-3xl bg-zinc-800/50 p-3 shadow',
        c.pending && 'opacity-60',
      )}
    >
      {pinned ? (
        <div className="-mt-0.5 mb-2 flex items-center gap-1.5 text-xs font-semibold text-purple-300">
          <Icon name="IC-pin" className="h-3.5 w-3.5 fill-purple-300" />
          {lang?.comment_pinned || 'Закреплён'}
        </div>
      ) : null}

      <div className="flex min-w-0 items-center gap-3 text-sm font-medium text-zinc-200 lg:text-base">
        <button
          type="button"
          onClick={() => onNavigateToUser(c.user.username)}
          className="h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-3xl shadow transition-transform ease-[ease] duration-300 active:scale-95"
          aria-label={c.user.name}
        >
          <AppImage width={40} height={40} src={c.user.img} fallbackSrc="/img/placeholders/user.png" alt="" className="block h-full w-full object-cover" />
        </button>

        <div className="flex min-w-0 flex-grow flex-col">
          <button
            type="button"
            onClick={() => onNavigateToUser(c.user.username)}
            className="flex min-w-0 cursor-pointer items-center gap-1.5 text-left font-medium transition-colors ease-[ease] duration-300 hover:text-zinc-100"
          >
            <AccountName user={c.user} nameClassName="font-medium" />
          </button>
          <span className="text-xs text-zinc-300">
            {formatRelativeTime(c.date, lang, c.date)}
            {isTrue(c.edited) ? <span className="text-zinc-500"> · {lang?.comment_edited || 'изменено'}</span> : null}
          </span>
        </div>

        {actions.length === 1 ? (
          <button
            type="button"
            data-tip={actions[0].label}
            aria-label={actions[0].label}
            onClick={actions[0].onClick}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800/50 active:scale-95"
          >
            <Icon name={actions[0].icon} className="h-5 w-5 fill-white" />
          </button>
        ) : actions.length > 1 ? (
          <Dropdown
            triggerSize="sm"
            triggerIcon="IC-more"
            triggerAriaLabel="Comment actions"
            position="left"
            align="start"
            triggerClassName="hover:bg-zinc-800/50"
            menuClassName="-mt-8 min-w-44 rounded-2xl"
          >
            {actions.map((action) => {
              if (editingActions.length === 2 && (action.key === 'edit' || action.key === 'delete')) {
                return action.key === 'edit' ? (
                  <DropdownIconActions key="editing" actions={editingActions.map((entry) => ({ ...entry, danger: entry.key === 'delete' }))} />
                ) : null;
              }
              if (moderation.length === 2 && (action.key === 'ignore' || action.key === 'block')) return null;
              return (
                <DropdownItem key={action.key} onClick={action.onClick} icon={action.icon} className="p-1 text-sm" iconClassName="w-5 h-5">
                  {action.label}
                </DropdownItem>
              );
            })}
            {moderation.length === 2 ? (
              <DropdownIconActions actions={moderation} />
            ) : null}
          </Dropdown>
        ) : null}
      </div>

      {c.reply_to && !(nested && c.reply_to.id === c.parent_id) ? (
        <button
          type="button"
          onClick={() => document.getElementById(`comment${c.reply_to?.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          className="mt-3 flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-900/60 px-3 py-1.5 text-left transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-900 active:scale-[0.99]"
        >
          <Icon name="IC-reply" className="h-4 w-4 shrink-0 fill-purple-300" />
          <span className="max-w-[40%] shrink-0 truncate text-sm font-semibold text-purple-300">{c.reply_to.name}</span>
          {c.reply_to.preview ? <span className="min-w-0 truncate text-sm text-zinc-400">{c.reply_to.preview}</span> : null}
        </button>
      ) : null}

      {editing ? (
        <div className="mt-2 flex flex-col gap-2">
          <textarea
            ref={editRef}
            rows={1}
            value={editValue}
            onChange={(event) => setEditValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setEditing(false);
              } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
                event.preventDefault();
                void saveEdit();
              }
            }}
            className="w-full resize-none rounded-2xl border border-zinc-600/30 bg-zinc-900/60 px-3 py-2 leading-6 text-white focus:border-zinc-500 focus:outline-none focus:ring-0"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-700 px-3 py-1.5 text-sm text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-600 active:scale-95"
            >
              {lang?.comment_cancel || 'Отмена'}
            </button>
            <button
              type="button"
              disabled={saving || (!editValue.trim() && !c.img)}
              onClick={() => void saveEdit()}
              className="cursor-pointer rounded-full bg-purple-500 px-3 py-1.5 text-sm text-white transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {lang?.comment_save || 'Сохранить'}
            </button>
          </div>
        </div>
      ) : c.content?.trim() ? (
        <div
          ref={contentRef}
          className="-mb-1.5 mt-1.5 select-text whitespace-pre-wrap break-words text-base font-medium text-zinc-200 lg:text-lg"
          style={expanded ? undefined : {
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: COLLAPSED_LINES,
            overflow: 'hidden',
          }}
          dangerouslySetInnerHTML={commentHtmlProps}
        />
      ) : null}

      {!editing && (overflowing || expanded) ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 w-fit cursor-pointer text-sm font-semibold text-purple-300 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-purple-200 active:scale-95"
        >
          {expanded ? (lang?.less || 'Скрыть') : `… ${lang?.comment_more || 'Ещё'}`}
        </button>
      ) : null}

      {c.img ? (
        <>
          <CommentPhoto src={c.img} width={c.img_w} height={c.img_h} onOpen={() => setViewerOpen(true)} />
          <ImageViewerModal
            activeImageIndex={viewerOpen ? 0 : null}
            images={[{ url: c.img }]}
            isOpen={viewerOpen}
            onClose={() => setViewerOpen(false)}
            onNext={() => undefined}
            onPrev={() => undefined}
          />
        </>
      ) : null}

      {!c.pending ? (
        <div className={cn(VOTE_ROW_TEXT, 'mt-3 flex flex-wrap items-center gap-y-3')}>
          <div className="inline-flex items-center">
            {([1, 0, -1] as const).map((direction) => {
              const displayedRating = pendingVote?.rating ?? previousRating;
              if (direction === 0) return <span key={`rating-${displayedRating}`} className={cn(VOTE_SCORE, 'inline-block animate-micro-pop')}>{displayedRating}</span>;
              const unavailable = direction === -1 && !supportsRating;
              const label = direction === 1 ? (lang?.comment_upvote ?? 'Повысить рейтинг') : (lang?.comment_downvote ?? 'Понизить рейтинг');
              const unavailableReason = unavailable ? (lang?.comment_downvote_unavailable ?? 'Сервер пока не поддерживает голосование против') : undefined;
              const selected = (pendingVote?.vote ?? previousVote) === direction;
              return (
                <button
                  key={direction}
                  type="button"
                  aria-label={unavailableReason ? `${label}: ${unavailableReason}` : label}
                  aria-disabled={unavailable || undefined}
                  data-tip={unavailableReason}
                  aria-pressed={selected}
                  disabled={!isAuthenticated || Boolean(pendingVote)}
                  className={cn(
                    VOTE_BUTTON, 'group rounded-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-300',
                    unavailable ? 'cursor-not-allowed opacity-50' : 'enabled:cursor-pointer',
                  )}
                  onClick={unavailable ? undefined : () => void voteComment(direction)}
                >
                  <Icon
                    name={direction === 1 ? 'IC-vote-up' : 'IC-chevron-down'}
                    className={cn(VOTE_ICON, direction === 1
                      ? (selected ? 'fill-green-500 animate-vote-up' : 'fill-zinc-400 group-enabled:group-hover:fill-green-500')
                      : (selected ? 'fill-red-500 animate-vote-down' : unavailable ? 'fill-zinc-400' : 'fill-zinc-400 group-enabled:group-hover:fill-red-500'))}
                  />
                </button>
              );
            })}
          </div>
          {onReply ? (
            <button type="button" aria-label={replyLabel} data-tip={replyLabel} onClick={() => onReply(c)}
              className={cn(VOTE_BUTTON, VOTE_NEXT_ACTION, 'group cursor-pointer rounded-full hover:bg-zinc-700/60 focus-visible:bg-zinc-700/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-300')}>
              <Icon name="IC-reply" className={cn(VOTE_ICON, 'fill-zinc-400 group-hover:fill-zinc-100 group-focus-visible:fill-zinc-100')} />
            </button>
          ) : null}

          {!nested && repliesCount > 0 ? (
            <button
              type="button"
              onClick={() => setRepliesOpen((value) => !value)}
              aria-expanded={repliesOpen}
              aria-controls={`comment-replies-${c.id}`}
              className={cn(VOTE_NEXT_ACTION, 'flex cursor-pointer items-center gap-2 text-sm font-semibold text-purple-300 duration-300 hover:text-purple-200 active:scale-95')}
            >
              <span className="h-px w-6 bg-purple-300/50" />
              {repliesOpen
                ? (lang?.comment_hide_replies || 'Скрыть ответы')
                : `${lang?.comment_show_replies || 'Показать ответы'} (${repliesCount})`}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  if (nested) return card;

  if (authorHidden) return null;

  return (
    <div className="isolate flex w-full flex-col">
      {card}
      <AnimatePresence initial={false}>
        {repliesOpen ? (
          <m.div
            key="replies-branch"
            initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <div id={`comment-replies-${c.id}`} className="relative ml-3 flex min-w-0 flex-col gap-1.5 pl-3.5 pt-1.5">
              {/* Clip the part behind the translucent parent, including its rounded border. */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-3 bottom-0 left-0 -z-10 w-0.5 rounded-b-full bg-current opacity-25"
                style={{ maskImage: 'radial-gradient(circle calc(var(--radius-3xl) + 1px) at calc(var(--radius-3xl) - var(--spacing) * 3) calc(var(--spacing) * 3 - var(--radius-3xl)), transparent 99%, black 100%)' }}
              />
              {repliesLoading && replies.length === 0 ? (
                <div aria-hidden className="h-16 animate-pulse rounded-3xl bg-zinc-800/50" />
              ) : (
                replies.map((reply) => (
                  <CommentCard
                    key={reply.id}
                    nested
                    comment={reply}
                    deleteLabel={deleteLabel}
                    reportLabel={reportLabel}
                    replyLabel={replyLabel}
                    onDelete={async (target) => {
                      const result = await onDelete(target);
                      if (result !== false) setReplies((current) => current.filter((r) => String(r.id) !== String(target.id)));
                      return result;
                    }}
                    onLinkNavigate={onLinkNavigate}
                    onNavigateToUser={onNavigateToUser}
                    onReply={onReply}
                    onReport={onReport}
                  />
                ))
              )}
              {repliesHasMore && replies.length > 0 ? (
                <button
                  type="button"
                  disabled={repliesLoading}
                  onClick={() => void loadReplies(true)}
                  className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-purple-300 transition-[color,opacity,scale,transform] ease-[ease] duration-300 hover:text-purple-200 active:scale-95 disabled:opacity-60"
                >
                  <span className="h-px w-6 bg-purple-300/50" />
                  {lang?.comment_more_replies || 'Показать ещё ответы'}
                </button>
              ) : null}
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Плашка «Ответ для …» над полем ввода комментария. */
export function ReplyBar({ name, onCancel }: { name: string; onCancel: () => void }) {
  const { lang } = useAuth();
  return (
    <div className="mb-3 flex items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800 p-1.5">
      <span className="min-w-0 flex-1 truncate text-sm text-zinc-300">
        <span className="text-purple-300">{lang?.comment_replying_to || 'Ответ для'}</span> {name}
      </span>
      <button
        type="button"
        aria-label={lang?.comment_reply_cancel || 'Отменить ответ'}
        onClick={onCancel}
        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
      >
        <Icon name="IC-times" className="h-4 w-4 fill-zinc-300" />
      </button>
    </div>
  );
}
