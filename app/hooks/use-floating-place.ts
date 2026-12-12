'use client';

import { useCallback, useLayoutEffect, useState, type RefObject } from 'react';

export interface FloatingPlace {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
}

/**
 * Позиция выпадающего слоя относительно якоря (fixed, в портале): не обрезается модалкой или
 * прокруткой. Раскрывается вниз, а если снизу тесно и сверху больше места — вверх.
 */
export function useFloatingPlace(anchorRef: RefObject<HTMLElement | null>, open: boolean, opts?: { width?: number; room?: number; align?: 'start' | 'end' }) {
  const [place, setPlace] = useState<FloatingPlace | null>(null);

  const measure = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gutter = 12;
    const gap = 12;
    const width = Math.min(opts?.width ?? rect.width, window.innerWidth - gutter * 2);
    const desired = opts?.align === 'end' ? rect.right - width : rect.left;
    const left = Math.max(gutter, Math.min(desired, window.innerWidth - gutter - width));
    // На телефонах внизу плавающая навигация (и мини-плеер) — список не должен на неё залезать.
    // Нижняя навигация и мини-плеер (он висит над навигацией, не у самого края экрана).
    const bottomBars = Array.from(document.querySelectorAll<HTMLElement>('[data-app-nav="mobile"] > *, [data-bottom-bar] > *'))
      .map((node) => node.getBoundingClientRect())
      .filter((box) => box.height > 0 && box.top > window.innerHeight / 2)
      .reduce((top, box) => Math.min(top, box.top), window.innerHeight);
    const bottomEdge = window.innerWidth < 1024 ? Math.min(window.innerHeight, bottomBars) : window.innerHeight;
    const below = bottomEdge - rect.bottom - gap - gutter;
    const above = rect.top - gap - gutter;
    const room = opts?.room ?? 320;
    const next: FloatingPlace = below >= room || below >= above
      ? { left, top: rect.bottom + gap, width, maxHeight: Math.max(120, below) }
      : { left, bottom: window.innerHeight - rect.top + gap, width, maxHeight: Math.max(160, above) };
    // Тот же результат — без нового объекта (иначе лишние перерисовки на каждом событии прокрутки).
    setPlace((prev) => (prev && prev.left === next.left && prev.top === next.top && prev.bottom === next.bottom
      && prev.width === next.width && prev.maxHeight === next.maxHeight ? prev : next));
  }, [anchorRef, opts?.width, opts?.room, opts?.align]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    measure();
    // Прокрутка внутри самого слоя (список годов, пунктов) позицию якоря не меняет — её не слушаем.
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-dropdown-menu="true"]')) return;
      measure();
    };
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', onScroll, true);
    const observer = typeof ResizeObserver !== 'undefined' && anchorRef.current ? new ResizeObserver(measure) : null;
    if (observer && anchorRef.current) observer.observe(anchorRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll, true);
      observer?.disconnect();
    };
  }, [open, measure, anchorRef]);

  return place;
}
