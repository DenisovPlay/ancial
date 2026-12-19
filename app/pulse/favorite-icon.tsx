'use client';

import { useSyncExternalStore } from 'react';
import Icon from '../components/svg-icon';

const pending = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

type FavoriteKind = 'track' | 'playlist';

const requestKey = (id: string, kind: FavoriteKind) => `${kind}:${id}`;

export function beginFavoriteRequest(id: string, kind: FavoriteKind = 'track') {
  const key = requestKey(id, kind);
  if (!id || pending.has(key)) return false;
  pending.add(key);
  emit();
  return true;
}

export function endFavoriteRequest(id: string, kind: FavoriteKind = 'track') {
  if (pending.delete(requestKey(id, kind))) emit();
}

export function useFavoritePending(id: number | string, kind: FavoriteKind = 'track') {
  return useSyncExternalStore(subscribe, () => pending.has(requestKey(String(id), kind)), () => false);
}

type FavoriteIconStyle = { liked: boolean; size: string; likedClassName?: string };

export function FavoriteIcon({ trackId, ...style }: FavoriteIconStyle & { trackId: number | string }) {
  const busy = useFavoritePending(trackId);
  return <FavoriteStateIcon busy={busy} {...style} />;
}

export function FavoriteStateIcon({ busy, liked, size, likedClassName = 'fill-white' }: FavoriteIconStyle & { busy: boolean }) {
  const state = busy ? 'loading' : liked ? 'liked' : 'unliked';
  return (
    <span className={`relative inline-block shrink-0 ${size}`} aria-hidden="true">
      {(['unliked', 'loading', 'liked'] as const).map((item) => (
        <span key={item} className={`absolute inset-0 transition-[opacity,transform] duration-300 ease-out motion-reduce:transform-none ${state === item ? 'scale-100 opacity-100' : 'scale-90 opacity-0'}`}>
          <Icon name={item === 'loading' ? 'IC-spinner-ring' : item === 'liked' ? 'IC-heart-filled' : 'IC-heart'} className={`h-full w-full ${item === 'loading' ? 'animate-spin fill-white motion-reduce:animate-none' : item === 'liked' ? likedClassName : 'fill-white'}`} />
        </span>
      ))}
    </span>
  );
}
