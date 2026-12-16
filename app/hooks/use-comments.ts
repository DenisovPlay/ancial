'use client';

import { useCallback, useEffect, useRef, useState, useLayoutEffect, type SetStateAction } from 'react';

import { useAuth } from '../context/AuthContext';
import { AncialAPI } from '../lib/api-v2';
import { globalWS } from '../lib/global-ws';
import { DEFAULT_COMMENT_SORT, type CommentSort } from '../components/comment-sort-select';

export const COMMENTS_PAGE_SIZE = 20;
const MAX_RELOAD = 200;

type Id = string | number;

/** Какую ветку раскрыть и к какому ответу прокрутить (после ответа или по ссылке из уведомления). */
export interface CommentReveal {
  rootId: Id;
  focusId: Id;
  nonce: number;
}

/** Событие комментария: с сервера (WebSocket) или локальное из карточки (patch / refresh). */
export interface CommentEventDetail {
  action: 'new' | 'edit' | 'delete' | 'like' | 'pin' | 'patch' | 'refresh';
  post_id: number;
  id: number | string;
  parent_id?: number | null;
  actor_id?: number;
  likes_count?: number;
  rating?: number | null;
  deleted_count?: number;
  /** Локальные события карточки (не с сервера). */
  local?: boolean;
  patch?: Record<string, unknown>;
}

/** Имя window-события, по которому карточки и список обмениваются изменениями. */
export const COMMENT_EVENT = 'ancial:comment';

export function emitCommentEvent(detail: CommentEventDetail) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<CommentEventDetail>(COMMENT_EVENT, { detail }));
}

interface ListComment {
  id: Id;
  rating?: number | null;
  parent_id?: number | null;
  replies_count?: number | null;
  is_pinned?: boolean | number | string | null;
  pending?: boolean;
}

export interface CreateCommentMedia {
  mediaId?: number;
  mediaUrl?: string;
}

interface UseCommentsOptions {
  /** Изменение общего числа комментариев от чужих действий (realtime). */
  onCountDelta?: (delta: number) => void;
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

/** Новый корневой комментарий — сразу после закреплённого (если он есть), иначе первым. */
function insertTop<T extends ListComment>(list: T[], item: T) {
  const pinned = list[0]?.is_pinned === true || list[0]?.is_pinned === 1 || list[0]?.is_pinned === '1';
  return pinned ? [list[0], item, ...list.slice(1)] : [item, ...list];
}

/**
 * Список комментариев поста: постраничная загрузка, сортировка, догрузка по скроллу,
 * мгновенная отправка (optimistic), удаление с учётом ветки, обновления в реальном времени.
 * Один хук на модалку комментариев (лента/профиль/группа) и страницу поста.
 */
export function useComments<T extends ListComment>(onError?: (error: unknown) => void, options?: UseCommentsOptions) {
  const { user } = useAuth();
  const [comments, setRenderedComments] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [sort, setSortState] = useState<CommentSort>(DEFAULT_COMMENT_SORT);
  const [revealTarget, setRevealTarget] = useState<CommentReveal | null>(null);
  const [activePostId, setActivePostId] = useState<number | null>(null);

  const postIdRef = useRef<Id | null>(null);
  const sortRef = useRef<CommentSort>(DEFAULT_COMMENT_SORT);
  const commentsRef = useRef(comments);
  const busyRef = useRef(false);
  const hasMoreRef = useRef(false);
  const requestRef = useRef(0);
  const onErrorRef = useRef(onError);
  const optionsRef = useRef(options);
  const userRef = useRef(user);
  useLayoutEffect(() => {
    onErrorRef.current = onError;
    optionsRef.current = options;
    userRef.current = user;
  });

  /** Смещение для следующей страницы доступно сразу, даже до коммита React. */
  const update = useCallback((action: SetStateAction<T[]>) => {
    const next = typeof action === 'function' ? action(commentsRef.current) : action;
    commentsRef.current = next;
    setRenderedComments(next);
  }, []);

  const apply = useCallback((list: T[], more: boolean) => {
    hasMoreRef.current = more;
    update(list);
    setHasMore(more);
  }, [update]);

  /** Раскрыть ветку rootId и прокрутить к focusId. */
  const reveal = useCallback((rootId: Id, focusId: Id) => {
    setRevealTarget({ rootId, focusId, nonce: Date.now() });
  }, []);

  /** Первая страница (или, при keepLoaded, столько же, сколько уже показано — тихое обновление). */
  const load = useCallback(async (postId: Id, loadOptions?: { keepLoaded?: boolean; sort?: CommentSort }) => {
    const requestId = ++requestRef.current;
    if (loadOptions?.sort) {
      sortRef.current = loadOptions.sort;
      setSortState(loadOptions.sort);
    }
    postIdRef.current = postId;
    setActivePostId(Number(postId) || null);
    const limit = loadOptions?.keepLoaded
      ? Math.min(MAX_RELOAD, Math.max(COMMENTS_PAGE_SIZE, commentsRef.current.length))
      : COMMENTS_PAGE_SIZE;

    busyRef.current = true;
    if (!loadOptions?.keepLoaded) setIsLoading(true);
    try {
      const list = await AncialAPI.getComments<T[]>(postId, limit, sortRef.current, 0);
      if (requestId !== requestRef.current) return;
      const items = Array.isArray(list) ? list : [];
      apply(items, items.length >= limit);
    } catch (error) {
      if (requestId !== requestRef.current) return;
      if (!loadOptions?.keepLoaded) apply([], false);
      onErrorRef.current?.(error);
    } finally {
      if (requestId === requestRef.current) {
        busyRef.current = false;
        setIsLoading(false);
      }
    }
  }, [apply]);

  const refresh = useCallback(() => {
    if (postIdRef.current !== null) void load(postIdRef.current, { keepLoaded: true });
  }, [load]);

  const loadMore = useCallback(async () => {
    const postId = postIdRef.current;
    if (postId === null || busyRef.current || !hasMoreRef.current) return;
    const requestId = ++requestRef.current;
    busyRef.current = true;
    setIsLoadingMore(true);
    try {
      const list = await AncialAPI.getComments<T[]>(postId, COMMENTS_PAGE_SIZE, sortRef.current, commentsRef.current.length);
      if (requestId !== requestRef.current) return;
      const items = Array.isArray(list) ? list : [];
      update((current) => {
        const seen = new Set(current.map((item) => String(item.id)));
        return [...current, ...items.filter((item) => !seen.has(String(item.id)))];
      });
      hasMoreRef.current = items.length >= COMMENTS_PAGE_SIZE;
      setHasMore(hasMoreRef.current);
    } catch (error) {
      if (requestId !== requestRef.current) return;
      hasMoreRef.current = false;
      setHasMore(false);
      onErrorRef.current?.(error);
    } finally {
      if (requestId === requestRef.current) {
        busyRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [update]);

  const changeSort = useCallback((next: CommentSort) => {
    if (next === sortRef.current) return;
    sortRef.current = next;
    setSortState(next);
    if (postIdRef.current !== null) void load(postIdRef.current, { sort: next });
  }, [load]);

  /** Подменить список целиком (подгрузка 200 комментариев для перехода по ссылке из уведомления). */
  const replaceAll = useCallback((list: T[], more = false) => {
    requestRef.current += 1;
    busyRef.current = false;
    apply(list, more);
  }, [apply]);

  const changeRepliesCount = useCallback((rootId: Id, delta: number) => {
    update((current) => current.map((item) => (String(item.id) === String(rootId)
      ? { ...item, replies_count: Math.max(0, (Number(item.replies_count) || 0) + delta) }
      : item)));
  }, [update]);

  /** Убрать удалённый комментарий: корневой — из списка, ответ — уменьшить счётчик ветки. */
  const applyDeleted = useCallback((id: Id, parentId: Id | null | undefined) => {
    if (parentId) changeRepliesCount(parentId, -1);
    else update((current) => current.filter((item) => String(item.id) !== String(id)));
  }, [changeRepliesCount, update]);

  /**
   * Отправка. Корневой комментарий появляется сразу (серым), затем заменяется серверным;
   * при ошибке убирается. Ответ — ветка раскрывается и прокручивается к нему.
   */
  const create = useCallback(async (postId: Id, content: string, replyTo: T | null, media?: CreateCommentMedia) => {
    let tempId: string | null = null;
    if (!replyTo) {
      tempId = `temp-${Date.now()}`;
      const me = userRef.current;
      const name = `${me?.fname ?? ''} ${me?.lname ?? ''}`.trim() || me?.username || '';
      const temp = {
        id: tempId,
        post_id: Number(postId),
        content: escapeHtml(content),
        date: new Date().toISOString(),
        img: media?.mediaUrl ?? null,
        user: { img: me?.img ?? '', name, username: me?.username ?? '', is_verified: me?.verify },
        is_own_comment: true,
        parent_id: null,
        replies_count: 0,
        likes_count: 0,
        pending: true,
      } as unknown as T;
      const sortNow = sortRef.current;
      if (sortNow === 'old') {
        if (!hasMoreRef.current) update((current) => [...current, temp]);
      } else {
        update((current) => insertTop(current, temp));
      }
    }

    try {
      const result = await AncialAPI.createComment<{ id: number; parent_id: number | null; comment?: T | null }>(
        postId, content, replyTo?.id ?? null, { id: media?.mediaId, url: media?.mediaUrl },
      );
      if (tempId) {
        update((current) => current.map((item) => (String(item.id) === tempId
          ? (result.comment ?? ({ ...item, id: result.id, pending: false } as T))
          : item)));
      } else if (result.parent_id) {
        changeRepliesCount(result.parent_id, 1);
        reveal(result.parent_id, result.id);
      }
      return result;
    } catch (error) {
      if (tempId) update((current) => current.filter((item) => String(item.id) !== tempId));
      throw error;
    }
  }, [changeRepliesCount, reveal, update]);

  /** Удаление. Возвращает, сколько комментариев удалено (корень + его ответы). */
  const remove = useCallback(async (comment: T) => {
    const result = await AncialAPI.deleteComment<{ deleted_count?: number; parent_id?: number | null }>(comment.id);
    applyDeleted(comment.id, comment.parent_id ?? null);
    return Math.max(1, Number(result?.deleted_count) || 1);
  }, [applyDeleted]);

  const reset = useCallback(() => {
    requestRef.current += 1;
    busyRef.current = false;
    postIdRef.current = null;
    sortRef.current = DEFAULT_COMMENT_SORT;
    setSortState(DEFAULT_COMMENT_SORT);
    setIsLoading(false);
    setIsLoadingMore(false);
    setRevealTarget(null);
    setActivePostId(null);
    apply([], false);
  }, [apply]);

  // Локальные события карточек: patch (лайк/правка корневого) и refresh (закрепление).
  useEffect(() => {
    if (activePostId === null) return undefined;
    const onLocal = (event: Event) => {
      const detail = (event as CustomEvent<CommentEventDetail>).detail;
      if (!detail?.local || Number(detail.post_id) !== activePostId) return;
      if (detail.action === 'refresh') {
        refresh();
      } else if (detail.action === 'patch' && detail.patch) {
        const patch = detail.patch;
        update((current) => current.map((item) => (String(item.id) === String(detail.id) ? { ...item, ...patch } : item)));
      }
    };
    window.addEventListener(COMMENT_EVENT, onLocal);
    return () => window.removeEventListener(COMMENT_EVENT, onLocal);
  }, [activePostId, refresh, update]);

  // Realtime: события комментариев открытого поста от других пользователей.
  useEffect(() => {
    if (!activePostId) return undefined;
    const postId = activePostId;
    globalWS.subscribePost(postId);

    const onRemote = (payload?: unknown) => {
      const raw = payload as { data?: CommentEventDetail } | undefined;
      const data = (raw?.data ?? payload) as CommentEventDetail | undefined;
      if (!data || Number(data.post_id) !== postId) return;
      const myId = Number(userRef.current?.id || 0);
      if (myId && Number(data.actor_id) === myId) return; // свои действия уже применены
      emitCommentEvent({ ...data, local: false });

      const countDelta = optionsRef.current?.onCountDelta;
      switch (data.action) {
        case 'new':
          countDelta?.(1);
          if (data.parent_id) {
            changeRepliesCount(data.parent_id, 1);
            return;
          }
          if (sortRef.current !== 'new' && !(sortRef.current === 'old' && !hasMoreRef.current)) return;
          void AncialAPI.getComment<T>(data.id).then((item) => {
            if (!item) return;
            update((current) => {
              if (current.some((c) => String(c.id) === String(item.id))) return current;
              return sortRef.current === 'old' ? [...current, item] : insertTop(current, item);
            });
          }).catch(() => undefined);
          return;
        case 'edit':
          if (data.parent_id) return; // ответы обновляет карточка ветки
          void AncialAPI.getComment<T>(data.id).then((item) => {
            if (item) update((current) => current.map((c) => (String(c.id) === String(item.id) ? item : c)));
          }).catch(() => undefined);
          return;
        case 'delete':
          countDelta?.(-(Number(data.deleted_count) || 1));
          applyDeleted(data.id, data.parent_id ?? null);
          return;
        case 'like':
          if (data.parent_id) return;
          update((current) => current.map((c) => (String(c.id) === String(data.id) ? { ...c, likes_count: data.likes_count ?? 0, rating: data.rating ?? c.rating } : c)));
          return;
        case 'pin':
          refresh();
          return;
        default:
          return;
      }
    };

    globalWS.addDialogListener('comment:changed', onRemote);
    return () => {
      globalWS.removeDialogListener('comment:changed', onRemote);
      globalWS.unsubscribePost(postId);
    };
  }, [activePostId, applyDeleted, changeRepliesCount, refresh, update]);

  return {
    comments,
    changeSort,
    create,
    hasMore,
    isLoading,
    isLoadingMore,
    load,
    loadMore,
    refresh,
    remove,
    replaceAll,
    reset,
    reveal,
    revealTarget,
    setComments: update,
    sort,
  };
}
