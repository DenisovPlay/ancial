'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';

let activeNotFoundCount = 0;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return activeNotFoundCount > 0;
}

/** Регистрирует активную страницу 404, чтобы общие хедеры разделов не рендерились поверх неё. */
export function useRegisterNotFoundPage() {
  useLayoutEffect(() => {
    activeNotFoundCount += 1;
    notify();
    return () => {
      activeNotFoundCount = Math.max(0, activeNotFoundCount - 1);
      notify();
    };
  }, []);
}

/** Возвращает true, пока в дереве смонтирована страница `app/not-found.tsx`. */
export function useIsNotFoundPage(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
