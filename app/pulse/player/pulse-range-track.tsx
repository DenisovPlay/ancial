'use client';

import { m } from 'framer-motion';
import { useLayoutEffect, useRef, useState, type PointerEvent, type CSSProperties, type InputHTMLAttributes, type RefObject } from 'react';

import { useAppearanceMotion } from '../../lib/use-appearance';
import { cn } from './player-utils';

/**
 * Пишет долю заполнения в CSS-переменную обёртки — дорожка и ползунок читают её без React-рендеров.
 * smoothMs > 0 — дорожка доезжает до значения линейно за это время: так редкие (4 раза в секунду)
 * обновления при воспроизведении выглядят плавно без покадрового цикла. Перемотка, смена трека
 * и перетаскивание пишут без сглаживания — дорожка прыгает сразу.
 */
export function setRangeProgressVar(input: HTMLInputElement, smoothMs = 0) {
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 0;
  const value = Number(input.value) || 0;
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const wrapper = input.parentElement;
  if (!wrapper) return;
  wrapper.style.setProperty('--pulse-progress-ease', `${Math.max(0, Math.round(smoothMs))}ms`);
  wrapper.style.setProperty('--pulse-progress', `${Math.min(100, Math.max(0, percent))}%`);
}

type PulseRangeTrackProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style' | 'type' | 'onChange' | 'onPointerDown' | 'onPointerUp' | 'onPointerCancel' | 'onLostPointerCapture'> & {
  onPointerDown?: () => void;
  onPointerUp?: () => void;
  onPointerCancel?: () => void;
  onLostPointerCapture?: () => void;
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  progressPercent?: number;
  vertical?: boolean;
  onValueChange: (value: number) => void;
  onCommit?: (value: number) => void;
};

export function PulseRangeTrack({
  className, inputRef, onValueChange, onCommit, progressPercent, vertical = false,
  onPointerDown, onPointerUp, onPointerCancel, onLostPointerCapture, ...inputProps
}: PulseRangeTrackProps) {
  const ownInput = useRef<HTMLInputElement>(null);
  const control = inputRef ?? ownInput;
  const pointer = useRef<number | null>(null);
  const [pressed, setPressed] = useState(false);
  const responsive = useAppearanceMotion().nav;
  const { max, min, value, disabled } = inputProps;
  const liquid = pressed && !disabled && responsive;

  useLayoutEffect(() => {
    if (progressPercent !== undefined || !inputRef?.current || pointer.current !== null) return;
    setRangeProgressVar(inputRef.current);
  }, [max, min, inputRef, value, progressPercent]);

  // Координата пальца — единственный источник значения во время жеста.
  // Сам range ограничивает min/max и округляет к шагу, в том числе для отрицательных дБ.
  const preview = (event: PointerEvent<HTMLDivElement>) => {
    const input = control.current!;
    const rect = input.getBoundingClientRect();
    const ratio = vertical ? (rect.bottom - event.clientY) / rect.height : (event.clientX - rect.left) / rect.width;
    const start = Number(input.min);
    input.value = String(start + Math.max(0, Math.min(1, ratio)) * (Number(input.max) - start));
    setRangeProgressVar(input);
    return input.valueAsNumber;
  };

  const cancel = (event: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setPressed(false);
    if (event.type === 'pointercancel') onPointerCancel?.();
    else onLostPointerCapture?.();
  };

  return (
    <div
      className={cn('relative flex h-4 w-full items-center rounded-full group/range', disabled && 'pointer-events-none opacity-40', className)}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0 || disabled) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        control.current?.focus({ preventScroll: true });
        pointer.current = event.pointerId;
        setPressed(true);
        onPointerDown?.();
        onValueChange(preview(event));
      }}
      onPointerMove={(event) => {
        if (pointer.current === event.pointerId) onValueChange(preview(event));
      }}
      onPointerUp={(event) => {
        if (pointer.current !== event.pointerId) return;
        const finalValue = preview(event);
        pointer.current = null;
        setPressed(false);
        if (onCommit) onCommit(finalValue);
        else onValueChange(finalValue);
        onPointerUp?.();
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onTouchStart={(event) => event.stopPropagation()}
      onTouchEnd={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      style={{
        transition: '--pulse-progress var(--pulse-progress-ease, 0ms) linear',
        '--pulse-progress': progressPercent === undefined ? undefined : `${progressPercent}%`,
      } as CSSProperties}
    >
      <div className={cn('glass-panel [--glass-tint:var(--color-white)] [--glass-alpha:0.19] [--glass-blur:0px] pointer-events-none absolute inset-x-0 overflow-hidden rounded-full transition-[height] duration-300', liquid ? 'h-2.5' : 'h-1.5', progressPercent === undefined && 'pulse-seek-bar')}>
        <div
          className="h-full w-full rounded-full bg-white"
          style={{ transform: 'translateX(calc(var(--pulse-progress, 0%) - 100%))' }}
        />
      </div>
      {/* Во время жеста центр доходит до края. После отпускания возвращаем бегунок внутрь. */}
      <m.span
        initial={false}
        animate={{
          '--pulse-thumb-width': liquid ? '2.175rem' : '1.5rem',
          '--pulse-thumb-edge-freedom': pressed ? 1 : 0,
          scaleY: liquid ? 1.55 : 1,
        }}
        transition={{
          default: responsive ? { type: 'spring', stiffness: 300, damping: 22 } : { duration: 0 },
          '--pulse-thumb-edge-freedom': { duration: pressed || !responsive ? 0 : 0.18, ease: 'easeOut' },
        }}
        style={{
          '--pulse-thumb-width': '1.5rem',
          '--pulse-thumb-fit': 'min(100%, var(--pulse-thumb-width))',
          '--pulse-thumb-edge-freedom': 0,
          '--pulse-thumb-overhang': 'calc(var(--pulse-thumb-fit) / 2 * var(--pulse-thumb-edge-freedom))',
          width: 'var(--pulse-thumb-fit)',
          left: 'clamp(calc(0px - var(--pulse-thumb-overhang)), calc(var(--pulse-progress, 0%) - var(--pulse-thumb-fit) / 2), calc(100% - var(--pulse-thumb-fit) + var(--pulse-thumb-overhang)))',
          translate: '0 -50%',
        } as CSSProperties}
        className={cn(
          'glass-panel [--glass-tint:var(--color-white)] [--glass-alpha:0.08] [--glass-blur:0.75px] [--glass-sat:3.2] [--glass-hue:18deg] pointer-events-none absolute top-1/2 block h-3.5 overflow-hidden rounded-full transition-shadow duration-300',
          liquid ? 'ring-1 ring-inset ring-zinc-400/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_4px_16px_rgba(0,0,0,0.35)]' : 'shadow group-has-[:focus-visible]/range:shadow-[0_0_8px_rgba(255,255,255,0.5)]',
        )}
      >
        <span className={cn('absolute inset-0 rounded-full bg-white transition-opacity duration-300', liquid && 'opacity-0')} />
      </m.span>
      <input
        {...inputProps}
        ref={control}
        type="range"
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        onChange={(event) => {
          // Клавиатура и VoiceOver используют нативное изменение range.
          if (pointer.current !== null) return;
          setRangeProgressVar(event.currentTarget);
          (onCommit ?? onValueChange)(event.currentTarget.valueAsNumber);
        }}
        className={cn('pulse-seek-input absolute h-9 outline-none w-full touch-none cursor-pointer appearance-none bg-transparent', onCommit && 'pointer-events-none')}
      />
      {/* WebKit может прислать change после отпускания и затереть перемотку.
          Касания ловит отдельная область, range остаётся для клавиатуры и VoiceOver. */}
      {onCommit && <span aria-hidden="true" className="absolute inset-x-0 h-9 touch-none cursor-pointer" />}
    </div>
  );
}
