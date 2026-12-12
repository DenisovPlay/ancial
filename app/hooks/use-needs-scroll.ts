'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Прокрутка у выпадающего списка — только когда пункты реально не помещаются.
 * Иначе микро-сдвиги пунктов (магнит, «желе», тень) дают лишние пиксели, и список
 * можно «оттащить» тачпадом или пальцем вбок и вниз.
 */
export function useNeedsScroll(ref: RefObject<HTMLElement | null>, deps: unknown[]) {
  const [needs, setNeeds] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => {
      // Запас 8px — больше любых микро-анимаций пунктов.
      setNeeds(el.scrollHeight - el.clientHeight > 8);
    };
    check();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return needs;
}
