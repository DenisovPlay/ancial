'use client';

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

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
 * При передаче getPanel прокрутка обновляет top/bottom/left напрямую в DOM без React-ререндера,
 * чтобы меню не «отставало» и не плавало как желе за якорем.
 */
export function useFloatingPlace(
  anchorRef: RefObject<HTMLElement | null>,
  open: boolean,
  opts?: { width?: number; minWidth?: number; room?: number; align?: 'start' | 'end'; getPanel?: () => HTMLElement | null },
) {
  const { width: optWidth, minWidth: optMinWidth, room: optRoom, align: optAlign, getPanel } = opts ?? {};
  const [place, setPlace] = useState<FloatingPlace | null>(null);
  const placeRef = useRef<FloatingPlace | null>(null);
  const getPanelRef = useRef(getPanel);

  useLayoutEffect(() => {
    getPanelRef.current = getPanel;
  });

  const compute = useCallback((): FloatingPlace | null => {
    const el = anchorRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const gutter = 12;
    const gap = 12;
    const rawWidth = optMinWidth ? Math.max(optWidth ?? rect.width, optMinWidth) : (optWidth ?? rect.width);
    const width = Math.min(rawWidth, window.innerWidth - gutter * 2);
    const desired = optAlign === 'end' ? rect.right - width : rect.left;
    const left = Math.max(gutter, Math.min(desired, window.innerWidth - gutter - width));
    // На телефонах внизу плавающая навигация (и мини-плеер) — список не должен на неё залезать.
    const bottomBars = window.innerWidth >= 1024 ? window.innerHeight : Array.from(document.querySelectorAll<HTMLElement>('[data-app-nav="mobile"] > *, [data-bottom-bar] > *'))
      .map((node) => node.getBoundingClientRect())
      .filter((box) => box.height > 0 && box.top > window.innerHeight / 2)
      .reduce((top, box) => Math.min(top, box.top), window.innerHeight);
    const bottomEdge = window.innerWidth < 1024 ? Math.min(window.innerHeight, bottomBars) : window.innerHeight;
    const below = bottomEdge - rect.bottom - gap - gutter;
    const above = rect.top - gap - gutter;
    const room = optRoom ?? 320;
    return below >= room || below >= above
      ? { left, top: rect.bottom + gap, width, maxHeight: Math.max(80, below) }
      : { left, bottom: window.innerHeight - rect.top + gap, width, maxHeight: Math.max(80, above) };
  }, [anchorRef, optWidth, optMinWidth, optRoom, optAlign]);

  const measure = useCallback(() => {
    const next = compute();
    if (!next) return;
    placeRef.current = next;
    // Тот же результат — без нового объекта (иначе лишние перерисовки на каждом событии прокрутки).
    setPlace((prev) => (prev && prev.left === next.left && prev.top === next.top && prev.bottom === next.bottom
      && prev.width === next.width && prev.maxHeight === next.maxHeight ? prev : next));
  }, [compute]);

  const syncDomOnScroll = useCallback(() => {
    const next = compute();
    if (!next) return;
    const panel = getPanelRef.current?.() ?? null;
    const prev = placeRef.current;
    const sameSide = prev && ((prev.top !== undefined) === (next.top !== undefined));
    if (panel && sameSide) {
      placeRef.current = next;
      panel.style.setProperty('left', `${next.left}px`);
      if (next.top !== undefined) {
        panel.style.setProperty('top', `${next.top}px`);
        panel.style.removeProperty('bottom');
      } else if (next.bottom !== undefined) {
        panel.style.setProperty('bottom', `${next.bottom}px`);
        panel.style.removeProperty('top');
      }
      return;
    }
    placeRef.current = next;
    setPlace(next);
  }, [compute]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    // Замер координат якоря до отрисовки (useLayoutEffect) — сеттлер здесь источник правды.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    measure();
    // Прокрутка внутри самого слоя (список годов, пунктов) позицию якоря не меняет — её не слушаем.
    const onScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-dropdown-menu="true"]')) return;
      syncDomOnScroll();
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
  }, [open, measure, syncDomOnScroll, anchorRef]);

  return place;
}
