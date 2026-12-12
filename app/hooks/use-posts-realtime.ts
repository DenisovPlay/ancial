'use client';

import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction, useLayoutEffect } from 'react';

import { useAuth } from '../context/AuthContext';
import { globalWS } from '../lib/global-ws';

interface RealtimePost {
  id: string | number;
  rating?: number | string | null;
  comments_count?: number | string | null;
}

interface PostEvent {
  action?: string;
  post_id?: number | string;
  actor_id?: number | string;
  rating?: number;
  parent_id?: number | null;
  deleted_count?: number;
}

function eventData(payload: unknown): PostEvent | null {
  const raw = payload as { data?: PostEvent } | undefined;
  const data = (raw?.data ?? payload) as PostEvent | undefined;
  return data && typeof data === 'object' ? data : null;
}

/**
 * Живые карточки постов: рейтинг, число комментариев и удаление поста обновляются
 * у всех, кто видит пост (лента, профиль, группа, страница поста). Свои действия
 * уже применены на месте — их события пропускаем.
 */
export function usePostsRealtime<T extends RealtimePost>(posts: T[], setPosts: Dispatch<SetStateAction<T[]>>) {
  const { user } = useAuth();
  const myIdRef = useRef(0);
  useLayoutEffect(() => {
    myIdRef.current = Number(user?.id || 0);
  }, [user?.id]);

  const idsKey = useMemo(
    () => Array.from(new Set(posts.map((post) => Number(post.id)).filter((id) => id > 0))).sort((a, b) => a - b).join(','),
    [posts],
  );

  // Подписки только на видимые посты: новые — подписать, ушедшие — отписать.
  const subscribedRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    const next = new Set(idsKey ? idsKey.split(',').map(Number) : []);
    const current = subscribedRef.current;
    next.forEach((id) => {
      if (!current.has(id)) globalWS.subscribePost(id);
    });
    current.forEach((id) => {
      if (!next.has(id)) globalWS.unsubscribePost(id);
    });
    subscribedRef.current = next;
  }, [idsKey]);

  useEffect(() => () => {
    subscribedRef.current.forEach((id) => globalWS.unsubscribePost(id));
    subscribedRef.current = new Set();
  }, []);

  useEffect(() => {
    const isForeign = (data: PostEvent) => {
      const postId = Number(data.post_id);
      if (!subscribedRef.current.has(postId)) return 0;
      const me = myIdRef.current;
      if (me && Number(data.actor_id) === me) return 0;
      return postId;
    };
    const patch = (postId: number, fn: (post: T) => T) => {
      setPosts((current) => current.map((post) => (Number(post.id) === postId ? fn(post) : post)));
    };

    const onComment = (payload?: unknown) => {
      const data = eventData(payload);
      const postId = data ? isForeign(data) : 0;
      if (!data || !postId) return;
      const delta = data.action === 'new' ? 1 : data.action === 'delete' ? -(Number(data.deleted_count) || 1) : 0;
      if (!delta) return;
      patch(postId, (post) => ({ ...post, comments_count: Math.max(0, (Number(post.comments_count) || 0) + delta) }));
    };

    const onPost = (payload?: unknown) => {
      const data = eventData(payload);
      const postId = data ? isForeign(data) : 0;
      if (!data || !postId) return;
      if (data.action === 'vote' && typeof data.rating === 'number') {
        const rating = data.rating;
        patch(postId, (post) => ({ ...post, rating }));
      } else if (data.action === 'delete') {
        setPosts((current) => current.filter((post) => Number(post.id) !== postId));
      }
    };

    globalWS.addDialogListener('comment:changed', onComment);
    globalWS.addDialogListener('post:changed', onPost);
    return () => {
      globalWS.removeDialogListener('comment:changed', onComment);
      globalWS.removeDialogListener('post:changed', onPost);
    };
  }, [setPosts]);
}
