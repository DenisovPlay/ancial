'use client';

import { useSyncExternalStore } from 'react';
import { nextMidnight } from './calendar';

function subscribe(notify: () => void) {
  let timer = 0;
  function sync() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = new Date();
    timer = window.setTimeout(sync, nextMidnight(now) - now.getTime() + 10);
    notify();
  }
  sync();
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('pageshow', sync);
    window.removeEventListener('focus', sync);
  };
}

function localMidnight() {
  return new Date().setHours(0, 0, 0, 0);
}

// SSR и статический экспорт не знают локальную дату устройства.
export function useHomeDay() {
  return useSyncExternalStore(subscribe, localMidnight, () => null);
}
