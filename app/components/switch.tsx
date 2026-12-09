'use client';

import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';

export type SwitchTone = 'purple' | 'green' | 'cyan' | 'neutral';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  tone?: SwitchTone;
  offTone?: SwitchTone;
  className?: string;
}

// Дорожка 64×28 (рамка 1px), бегунок 34×20: зазор 3px со всех сторон. Ход: 62 − 3·2 − 34.
const MAX_X = 22;
const DRAG_THRESHOLD = 8;


const TONE_BG_CLASSES: Record<SwitchTone, string> = {
  purple: 'bg-purple-600/65',
  green: 'bg-lime-600/65',
  cyan: 'bg-cyan-500/65',
  neutral: 'bg-zinc-800/45',
};

/**
 * Унифицированный Liquid-переключатель в стиле меню и дропдаунов Zypo.
 * Поддерживает клик, клавиатуру и перетаскивание бегунка (drag-to-toggle).
 */
export function Switch({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled = false,
  tone = 'purple',
  offTone = 'neutral',
  className,
}: SwitchProps) {
  const responsive = useAppearanceMotion().nav;
  const thumbX = useMotionValue(checked ? MAX_X : 0);
  const onOpacity = useTransform(thumbX, [0, MAX_X], [0, 1]);
  const offOpacity = useTransform(thumbX, [0, MAX_X], [1, 0]);
  const [isPressed, setIsPressed] = useState(false);

  const animRef = useRef<ReturnType<typeof animate> | null>(null);
  const checkedRef = useRef(checked);
  const onChangeRef = useRef(onChange);
  const suppressClickRef = useRef(false);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    checkedRef.current = checked;
  }, [checked]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const animateThumbTo = (targetChecked: boolean) => {
    animRef.current?.stop();
    const targetX = targetChecked ? MAX_X : 0;
    animRef.current = animate(
      thumbX,
      targetX,
      responsive
        ? { type: 'spring', stiffness: 260, damping: 24, mass: 0.9 }
        : { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
    );
  };

  useEffect(() => {
    if (!isDraggingRef.current) {
      animateThumbTo(checked);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- синхронизируем только при внешнем изменении checked/responsive
  }, [checked, responsive]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0) return;
    animRef.current?.stop();
    setIsPressed(true);
    isDraggingRef.current = true;

    const pointerId = e.pointerId;
    const startClientX = e.clientX;
    const startThumbX = thumbX.get();
    let dragged = false;

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      isDraggingRef.current = false;
      setIsPressed(false);
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startClientX;
      if (Math.abs(dx) >= DRAG_THRESHOLD) {
        dragged = true;
      }
      if (dragged) {
        const nextX = Math.max(0, Math.min(MAX_X, startThumbX + dx));
        thumbX.set(nextX);
      }
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      cleanup();
      if (dragged) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        const nextChecked = thumbX.get() >= MAX_X / 2;
        if (nextChecked !== checkedRef.current) {
          onChangeRef.current(nextChecked);
        } else {
          animateThumbTo(checkedRef.current);
        }
      }
    };

    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== pointerId) return;
      cleanup();
      animateThumbTo(checkedRef.current);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!disabled) {
      onChange(!checked);
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label}
      disabled={disabled}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      className={cn(
        'relative inline-flex h-7 w-16 shrink-0 touch-none cursor-pointer items-center rounded-full border border-zinc-600/30 px-[3px] disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      {/* Статичный слой стекла без пересчёта переменных при переключении */}
      <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
        <span className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] absolute inset-0 rounded-full" />
        <motion.span
          style={{ opacity: offOpacity }}
          className={cn('absolute inset-0 rounded-full', TONE_BG_CLASSES[offTone])}
        />
        <motion.span
          style={{ opacity: onOpacity }}
          className={cn('absolute inset-0 rounded-full', TONE_BG_CLASSES[tone])}
        />
      </span>

      <motion.span
        style={{ x: thumbX }}
        // Зажатие: капсула раздувается за пределы дорожки и становится стеклом; форма та же (равный scale).
        animate={
          responsive && isPressed && !disabled
            ? { scale: 1.5 }
            : { scale: 1 }
        }
        transition={
          responsive
            ? { type: 'spring', stiffness: 300, damping: 22 }
            : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
        }
        // Обводка — ring (тень), а не border: прозрачный border оставлял по краю полоску стекла цвета дорожки.
        className={cn(
          'glass-panel [--glass-tint:var(--color-white)] [--glass-alpha:0.08] [--glass-blur:0.75px] [--glass-sat:3.2] [--glass-hue:18deg] pointer-events-none relative z-10 block h-5 w-[34px] overflow-hidden rounded-full transition-[box-shadow] duration-200 ease-out',
          isPressed && !disabled
            ? 'ring-1 ring-inset ring-zinc-400/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_4px_16px_rgba(0,0,0,0.35)]'
            : 'shadow'
        )}
      >
        <span
          className={cn(
            'pointer-events-none absolute inset-0 rounded-full bg-white/95 transition-opacity duration-200 ease-out',
            isPressed && !disabled ? 'opacity-0' : 'opacity-100',
          )}
        />
      </motion.span>
    </button>
  );
}

export default Switch;
