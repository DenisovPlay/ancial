'use client';

import { useCallback, useRef, useState } from 'react';

import { AncialAPI } from '../lib/api-v2';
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

/**
 * Список комментариев поста: постраничная загрузка (как лента), сортировка, догрузка по скроллу.
 * Один хук на модалку комментариев (лента/профиль/группа) и страницу поста.
 */
export function useComments<T extends { id: Id }>(onError?: (error: unknown) => void) {
  const [comments, setComments] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [sort, setSortState] = useState<CommentSort>(DEFAULT_COMMENT_SORT);
  const [revealTarget, setRevealTarget] = useState<CommentReveal | null>(null);

  /** Раскрыть ветку rootId и прокрутить к focusId. */
  const reveal = useCallback((rootId: Id, focusId: Id) => {
    setRevealTarget({ rootId, focusId, nonce: Date.now() });
  }, []);

  const postIdRef = useRef<Id | null>(null);
  const sortRef = useRef<CommentSort>(DEFAULT_COMMENT_SORT);
  const countRef = useRef(0);
  const busyRef = useRef(false);
  const hasMoreRef = useRef(false);
  const requestRef = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const apply = useCallback((list: T[], more: boolean) => {
    countRef.current = list.length;
    hasMoreRef.current = more;
    setComments(list);
    setHasMore(more);
  }, []);

  /** Первая страница (или, при keepLoaded, столько же, сколько уже показано — после отправки комментария). */
  const load = useCallback(async (postId: Id, options?: { keepLoaded?: boolean; sort?: CommentSort }) => {
    const requestId = ++requestRef.current;
    if (options?.sort) {
      sortRef.current = options.sort;
      setSortState(options.sort);
    }
    if (postIdRef.current !== postId) {
      postIdRef.current = postId;
    }
    const limit = options?.keepLoaded
      ? Math.min(MAX_RELOAD, Math.max(COMMENTS_PAGE_SIZE, countRef.current + 1))
      : COMMENTS_PAGE_SIZE;

    busyRef.current = true;
    if (!options?.keepLoaded) setIsLoading(true);
    try {
      const list = await AncialAPI.getComments<T[]>(postId, limit, sortRef.current, 0);
      if (requestId !== requestRef.current) return;
      const items = Array.isArray(list) ? list : [];
      apply(items, items.length >= limit);
    } catch (error) {
      if (requestId !== requestRef.current) return;
      apply([], false);
      onErrorRef.current?.(error);
    } finally {
      if (requestId === requestRef.current) {
        busyRef.current = false;
        setIsLoading(false);
      }
    }
  }, [apply]);

  const loadMore = useCallback(async () => {
    const postId = postIdRef.current;
    if (postId === null || busyRef.current || !hasMoreRef.current) return;
    const requestId = ++requestRef.current;
    busyRef.current = true;
    setIsLoadingMore(true);
    try {
      const list = await AncialAPI.getComments<T[]>(postId, COMMENTS_PAGE_SIZE, sortRef.current, countRef.current);
      if (requestId !== requestRef.current) return;
      const items = Array.isArray(list) ? list : [];
      setComments((current) => {
        const seen = new Set(current.map((item) => String(item.id)));
        const next = [...current, ...items.filter((item) => !seen.has(String(item.id)))];
        countRef.current = next.length;
        return next;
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
  }, []);

  const changeSort = useCallback((next: CommentSort) => {
    if (next === sortRef.current) return;
    const postId = postIdRef.current;
    sortRef.current = next;
    setSortState(next);
    if (postId !== null) void load(postId, { sort: next });
  }, [load]);

  /** Подменить список целиком (например, подгрузка 200 комментариев для перехода по ссылке из уведомления). */
  const replaceAll = useCallback((list: T[], more = false) => {
    requestRef.current += 1;
    busyRef.current = false;
    apply(list, more);
  }, [apply]);

  const removeById = useCallback((id: Id) => {
    setComments((current) => {
      const next = current.filter((item) => String(item.id) !== String(id));
      countRef.current = next.length;
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    requestRef.current += 1;
    busyRef.current = false;
    postIdRef.current = null;
    sortRef.current = DEFAULT_COMMENT_SORT;
    setSortState(DEFAULT_COMMENT_SORT);
    setIsLoading(false);
    setIsLoadingMore(false);
    setRevealTarget(null);
    apply([], false);
  }, [apply]);

  return { comments, changeSort, hasMore, isLoading, isLoadingMore, load, loadMore, removeById, replaceAll, reset, reveal, revealTarget, setComments, sort };
}
