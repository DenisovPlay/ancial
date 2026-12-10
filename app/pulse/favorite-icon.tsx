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

export function beginFavoriteRequest(id: string) {
  if (!id || pending.has(id)) return false;
  pending.add(id);
  emit();
  return true;
}

export function endFavoriteRequest(id: string) {
  pending.delete(id);
  emit();
}

export function FavoriteIcon({ trackId, liked, size, likedClassName = 'fill-white' }: {
  trackId: number | string;
  liked: boolean;
  size: string;
  likedClassName?: string;
}) {
  const busy = useSyncExternalStore(subscribe, () => pending.has(String(trackId)), () => false);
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
