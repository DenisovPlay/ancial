'use client';

import { animate, m, useMotionValue } from 'framer-motion';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  className?: string;
}

export interface LiquidSegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  /** null, пока сохранённое значение ещё не прочитано. */
  value: T | null;
  onChange: (value: T) => void;
  ariaLabel?: string;
  className?: string;
  /** На всю ширину: сегменты делят её поровну. */
  fullWidth?: boolean;
  /** sm — ниже (h-8 вместо h-10). */
  size?: 'sm' | 'md';
}

interface SegmentRect {
  left: number;
  width: number;
}

const DRAG_THRESHOLD = 6;

/**
 * Сегментированный переключатель в стиле Apple Liquid Glass:
 * подложка плавно переезжает по клику или перетаскиванию пальцем/мышью,
 * при удержании поднимается над текстом (z-20) и становится стеклянной с лёгким блюром.
 */
export function LiquidSegmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  fullWidth = false,
  size = 'md',
}: LiquidSegmentedProps<T>) {
  const responsive = useAppearanceMotion().nav;
  const containerRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [rects, setRects] = useState<SegmentRect[]>([]);
  const [isPressed, setIsPressed] = useState(false);
  const [thumbReady, setThumbReady] = useState(false);
  const [dragHoverIndex, setDragHoverIndex] = useState<number | null>(null);

  const thumbX = useMotionValue(0);
  const thumbW = useMotionValue(0);
  const animXRef = useRef<ReturnType<typeof animate> | null>(null);
  const animWRef = useRef<ReturnType<typeof animate> | null>(null);
  const isDraggingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const valueRef = useRef(value);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const next = options.map((_, i) => {
      const btn = btnRefs.current[i];
      if (!btn) return { left: 0, width: 0 };
      return { left: btn.offsetLeft, width: btn.offsetWidth };
    });
    setRects((current) => current.length === next.length &&
      current.every((rect, i) => rect.left === next[i].left && rect.width === next[i].width)
      ? current
      : next);
  }, [options]);

  useLayoutEffect(() => {
    measure();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    for (const btn of btnRefs.current) {
      if (btn) ro.observe(btn);
    }
    return () => ro.disconnect();
  }, [measure]);

  // A stored preset may deliberately be absent from the offered options.
  const activeIndex = options.findIndex((opt) => opt.value === value);

  const animateToIndex = useCallback(
    (index: number, immediate = false) => {
      const target = rects[index];
      if (!target || target.width <= 0) return;
      animXRef.current?.stop();
      animWRef.current?.stop();

      if (immediate || !responsive) {
        thumbX.set(target.left);
        thumbW.set(target.width);
        // Only mount the moving layer after both motion values have been seeded.
        setThumbReady(true);
        if (thumbRef.current) {
          thumbRef.current.style.transform = `translateX(${target.left}px)`;
          thumbRef.current.style.width = `${target.width}px`;
        }
        return;
      }

      const spring = { type: 'spring' as const, stiffness: 360, damping: 28, mass: 0.85 };
      animXRef.current = animate(thumbX, target.left, spring);
      animWRef.current = animate(thumbW, target.width, spring);
    },
    [rects, responsive, thumbW, thumbX],
  );

  const positionedRef = useRef<{ index: number; rects: SegmentRect[] } | null>(null);
  useLayoutEffect(() => {
    if (activeIndex < 0) {
      positionedRef.current = null;
      return;
    }
    if (!rects[activeIndex]?.width || isDraggingRef.current) return;
    const previous = positionedRef.current;
    positionedRef.current = { index: activeIndex, rects };
    // First paint and geometry changes are layout, not a selection gesture.
    animateToIndex(activeIndex, !previous || previous.index === activeIndex || previous.rects !== rects);
  }, [activeIndex, rects, animateToIndex]);

  const findNearestIndex = (centerX: number, list: SegmentRect[]) => {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const c = r.left + r.width / 2;
      const d = Math.abs(centerX - c);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const interpolateWidthAtCenter = (centerX: number, list: SegmentRect[]) => {
    if (list.length === 0) return 0;
    if (list.length === 1) return list[0].width;
    const centers = list.map((r) => r.left + r.width / 2);
    if (centerX <= centers[0]) return list[0].width;
    if (centerX >= centers[centers.length - 1]) return list[list.length - 1].width;

    for (let i = 0; i < centers.length - 1; i++) {
      if (centerX >= centers[i] && centerX <= centers[i + 1]) {
        const t = (centerX - centers[i]) / Math.max(1, centers[i + 1] - centers[i]);
        return list[i].width + (list[i + 1].width - list[i].width) * t;
      }
    }
    return list[0].width;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || activeIndex < 0 || rects.length === 0) return;
    // Тянуть можно только саму подложку: нажатие на другой сегмент — обычный клик, без перетаскивания.
    const container = containerRef.current;
    if (container) {
      const pointerX = e.clientX - container.getBoundingClientRect().left;
      const left = thumbX.get();
      if (pointerX < left || pointerX > left + thumbW.get()) return;
    }
    animXRef.current?.stop();
    animWRef.current?.stop();
    isDraggingRef.current = true;
    setIsPressed(true);

    const pointerId = e.pointerId;
    const startClientX = e.clientX;
    const startX = thumbX.get();
    const startW = thumbW.get();
    const minLeft = rects[0].left;
    const lastRect = rects[rects.length - 1];
    const maxRight = lastRect.left + lastRect.width;
    let dragged = false;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      isDraggingRef.current = false;
      setIsPressed(false);
      setDragHoverIndex(null);
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startClientX;
      if (Math.abs(dx) >= DRAG_THRESHOLD) {
        dragged = true;
      }
      if (!dragged) return;

      const rawLeft = startX + dx;
      const approxCenter = rawLeft + startW / 2;
      const nextW = interpolateWidthAtCenter(approxCenter, rects);
      const clampedX = Math.max(minLeft, Math.min(maxRight - nextW, rawLeft));
      thumbX.set(clampedX);
      thumbW.set(nextW);
      setDragHoverIndex(findNearestIndex(clampedX + nextW / 2, rects));
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      const finalCenter = thumbX.get() + thumbW.get() / 2;
      const targetIdx = findNearestIndex(finalCenter, rects);
      cleanup();

      if (dragged) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        const nextVal = options[targetIdx]?.value;
        if (nextVal && nextVal !== valueRef.current) {
          onChangeRef.current(nextVal);
        } else {
          animateToIndex(targetIdx);
        }
      }
    };

    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      const currentIdx = Math.max(
        0,
        options.findIndex((opt) => opt.value === valueRef.current),
      );
      cleanup();
      animateToIndex(currentIdx);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const highlightedIndex = dragHoverIndex ?? activeIndex;
  const showThumb = thumbReady && rects.length === options.length && rects[activeIndex]?.width > 0;

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      className={cn(
        'relative touch-none select-none items-center rounded-full border border-zinc-600/30 bg-zinc-900/95 p-1',
        fullWidth ? 'flex w-full' : 'inline-flex w-fit shrink-0',
        className,
      )}
    >
      {/* Плавающая подложка: в покое под текстом, при нажатии/перетаскивании — стеклянная над текстом с лёгким блюром */}
      {showThumb && (
        <m.div
          ref={thumbRef}
          aria-hidden="true"
          initial={false}
          data-pressed={isPressed || undefined}
          style={{ x: thumbX, width: thumbW, left: 0 }}
          animate={
            responsive && isPressed
              ? { scale: 1.06, scaleY: 1.14 }
              : { scale: 1, scaleY: 1 }
          }
          transition={
            responsive
              ? { type: 'spring', stiffness: 320, damping: 24 }
              : { duration: 0.15 }
          }
          className={cn(
            'liquid-segmented-thumb glass-panel pointer-events-none absolute top-1 bottom-1 rounded-full border transition-[background-color,border-color,box-shadow] duration-200 ease-out',
            isPressed
              ? 'z-20 [--glass-tint:var(--color-white)] [--glass-alpha:0.08] [--glass-blur:0.75px] [--glass-sat:3.2] [--glass-hue-filter:hue-rotate(18deg)] border-zinc-400/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_4px_16px_rgba(0,0,0,0.35)]'
              : 'z-0 [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.95] [--glass-blur:0px] [--glass-sat:1] border-zinc-600/30',
          )}
        />
      )}

      {options.map((opt, idx) => {
        const isActive = idx === highlightedIndex;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            aria-label={opt.ariaLabel}
            aria-pressed={opt.value === value}
            onClick={() => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              onChange(opt.value);
            }}
            className={cn(
              'relative z-10 flex cursor-pointer items-center justify-center rounded-full transition-colors duration-200',
              size === 'sm' ? 'h-8' : 'h-10',
              fullWidth && 'min-w-0 flex-1',
              isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200',
              // Stable selection before hydration/measurement, never a zero-width thumb.
              isActive && !showThumb && 'bg-zinc-800/95',
              opt.className,
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export default LiquidSegmented;
