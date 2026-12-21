'use client';

import { animate, m, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';

import Icon from '../../components/svg-icon';
import { LIQUID_RANGE_SCALE_X, LIQUID_RANGE_SPRING, liquidRangeGlass, liquidRangePressedShadow } from '../../components/liquid-range-appearance';
import { cn } from '../../lib/cn';
import { useAppearanceMotion } from '../../lib/use-appearance';

const END_TOLERANCE = 6;
const THUMB_SIZE = 40;
const THUMB_GAP = 3;
const THUMB_INSET = THUMB_SIZE / 2 + THUMB_GAP;
const PRESSED_SCALE_Y = 1.1; // 44 px inside a 48 px rail, including its borders.

type SlideGesture = {
  id: number;
  left: number;
  width: number;
  grip: number;
  start: number;
  release: { left: number; right: number; top: number; bottom: number };
};

function sampleSwipe(drag: SlideGesture, x: number, y: number, inset: number) {
  const center = x - drag.grip - drag.left;
  const { left, right, top, bottom } = drag.release;
  const inside = x >= left && x <= right && y >= top && y <= bottom;
  const travelled = x - drag.start >= Math.max(12, (drag.width - THUMB_INSET * 2) / 2);
  return {
    progress: Math.max(0, Math.min(1, center / drag.width)),
    ready: inside && travelled && center >= drag.width - inset - END_TOLERANCE,
  };
}

export function CloseAccountSlider({ label, actionLabel, keyboardHint, confirmLabel, releaseLabel, loading, onConfirm }: {
  label: string;
  actionLabel: string;
  keyboardHint: string;
  confirmLabel: string;
  releaseLabel: string;
  loading: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  const hintId = useId();
  const track = useRef<HTMLDivElement>(null);
  const gesture = useRef<SlideGesture | null>(null);
  const committing = useRef(false);
  const [pressed, setPressed] = useState(false);
  const [armed, setArmed] = useState(false);
  const [ready, setReady] = useState(false);
  const reduce = useReducedMotion();
  const responsive = useAppearanceMotion().nav && !reduce;
  const progress = useMotionValue(0);
  const stretch = useMotionValue(0);
  const liquid = pressed && responsive && !loading;
  // The same interpolated stretch drives the thumb and the rail's edge bounds.
  const scaleX = useTransform(stretch, [0, 1], [1, LIQUID_RANGE_SCALE_X]);
  const scaleY = useTransform(stretch, [0, 1], [1, PRESSED_SCALE_Y]);
  const fillScaleY = useTransform(stretch, [0, 1], [0.9, 1]);
  const thumbInset = useTransform(scaleX, (scale) => THUMB_SIZE * scale / 2 + THUMB_GAP);
  const thumbLeft = useTransform(() => {
    const inset = thumbInset.get();
    return `clamp(${inset}px, ${progress.get() * 100}%, calc(100% - ${inset}px))`;
  });

  useEffect(() => {
    if (!responsive) {
      stretch.set(0);
      return;
    }
    const animation = animate(stretch, liquid ? 1 : 0, LIQUID_RANGE_SPRING);
    return () => animation.stop();
  }, [liquid, responsive, stretch]);

  const settle = (value: number) => {
    progress.stop();
    if (reduce) progress.set(value);
    else void animate(progress, value, { duration: 0.24, ease: [0.22, 1, 0.36, 1] });
  };

  useEffect(() => {
    if (!pressed) return;
    const cancelOnWindowBlur = () => {
      gesture.current = null;
      setPressed(false);
      setReady(false);
      progress.stop();
      progress.set(0);
    };
    window.addEventListener('blur', cancelOnWindowBlur);
    return () => window.removeEventListener('blur', cancelOnWindowBlur);
  }, [pressed, progress]);

  const reset = () => {
    gesture.current = null;
    setPressed(false);
    setReady(false);
    setArmed(false);
    if (!committing.current) settle(0);
  };

  const commit = async () => {
    if (committing.current || loading) return;
    committing.current = true;
    setArmed(false);
    settle(1);
    try {
      await onConfirm();
    } finally {
      committing.current = false;
      settle(0);
    }
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (loading || committing.current || gesture.current || !event.isPrimary || event.button !== 0) return;
    if (armed) {
      reset();
      return;
    }
    const node = track.current;
    if (!node || node.clientWidth <= THUMB_INSET * 2) return;
    const thumb = event.currentTarget.getBoundingClientRect();
    const center = (thumb.left + thumb.right) / 2;
    const rail = node.getBoundingClientRect();
    const dialog = node.closest('[role="dialog"]')?.getBoundingClientRect() ?? rail;
    const left = rail.left + node.clientLeft;
    // The thumb follows the horizontal gesture; normal cursor drift is allowed,
    // but a release on the backdrop must never confirm closing the account.
    const release = {
      left: dialog.left,
      right: dialog.right,
      top: Math.max(dialog.top, rail.top - rail.height / 2),
      bottom: Math.min(dialog.bottom, rail.bottom + rail.height / 2),
    };
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    progress.stop();
    progress.set((center - left) / node.clientWidth);
    setPressed(true);
    gesture.current = { id: event.pointerId, left, width: node.clientWidth, grip: event.clientX - center, start: event.clientX, release };
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = gesture.current;
    if (drag?.id !== event.pointerId) return;
    const sample = sampleSwipe(drag, event.clientX, event.clientY, thumbInset.get());
    progress.set(sample.progress);
    setReady(sample.ready);
  };

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = gesture.current;
    if (drag?.id !== event.pointerId) return;
    gesture.current = null;
    setPressed(false);
    setReady(false);
    if (sampleSwipe(drag, event.clientX, event.clientY, thumbInset.get()).ready) void commit();
    else settle(0);
  };

  const cancelDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.id === event.pointerId) reset();
  };

  return (
    <div ref={track} data-slide-ready={ready} className="relative isolate h-12 w-full overflow-hidden rounded-full border border-zinc-600/30 bg-red-600/25">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <m.div style={{ scaleX: progress, scaleY: fillScaleY }} className="absolute inset-0 origin-left rounded-full bg-red-600/45" />
      </div>
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-11 inset-y-0 flex items-center justify-center text-center text-sm leading-tight font-medium text-red-300">
        {armed ? confirmLabel : ready ? releaseLabel : label}
      </span>
      <span id={hintId} className="sr-only">{keyboardHint}</span>
      <span aria-live="polite" className="sr-only">{armed ? confirmLabel : ready ? releaseLabel : ''}</span>
      <m.div style={{ left: thumbLeft, width: THUMB_SIZE, height: THUMB_SIZE }} className="pointer-events-none absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
        <m.button
          type="button"
          disabled={loading}
          aria-busy={loading || undefined}
          aria-label={actionLabel}
          aria-describedby={hintId}
          onPointerDown={startDrag}
          onTouchStart={(event) => event.stopPropagation()}
          onTouchMove={(event) => event.stopPropagation()}
          onTouchEnd={(event) => event.stopPropagation()}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={cancelDrag}
          onLostPointerCapture={cancelDrag}
          onBlur={reset}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && (armed || gesture.current)) {
              event.stopPropagation();
              reset();
            } else if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
              event.preventDefault();
            }
          }}
          onClick={(event) => {
            if (event.detail !== 0 || gesture.current || committing.current || loading) return;
            if (armed) void commit();
            else {
              setArmed(true);
              settle(1);
            }
          }}
          style={{ scaleX, scaleY }}
          className={cn(
            liquidRangeGlass,
            'pointer-events-auto relative flex size-full touch-none select-none items-center justify-center overflow-hidden rounded-full transition-shadow duration-300 text-white focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/90 disabled:cursor-not-allowed',
            liquid ? liquidRangePressedShadow : 'shadow',
            pressed ? 'cursor-grabbing' : 'cursor-grab',
          )}
        >
          <span aria-hidden="true" className={cn('pointer-events-none absolute inset-0 rounded-full bg-red-600/75 transition-opacity duration-300', liquid && 'opacity-0')} />
          <Icon name={loading ? 'IC-loader' : 'IC-chevron-right'} className={cn('relative size-5 fill-current', loading ? 'animate-spin' : '-translate-x-0.5')} />
        </m.button>
      </m.div>
    </div>
  );
}
