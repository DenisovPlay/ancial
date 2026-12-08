'use client';

import { motion } from 'framer-motion';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type Ref,
} from 'react';
import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';
import Icon from './svg-icon';

export interface PasswordEyeButtonProps {
  shown: boolean;
  onToggle: () => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Кнопка переключения видимости пароля: сам глаз остаётся на месте,
 * анимируется только диагональное перечёркивание.
 */
export function PasswordEyeButton({
  shown,
  onToggle,
  ariaLabel,
  className,
}: PasswordEyeButtonProps) {
  const animated = useAppearanceMotion().nav;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel || (shown ? 'Hide password' : 'Show password')}
      className={cn(
        'cursor-pointer shrink-0 flex items-center justify-center duration-300 active:scale-95 rounded-full text-zinc-400',
        className,
      )}
    >
      <span className="relative inline-flex items-center justify-center w-6 h-6">
        <Icon name="IC-auth-eye" className="w-6 h-6 fill-white" />
        <svg viewBox="0 0 48 48" aria-hidden="true" className="pointer-events-none absolute inset-0 w-6 h-6">
          <motion.line
            x1="6"
            y1="6"
            x2="42"
            y2="42"
            stroke="white"
            strokeWidth="4.5"
            strokeLinecap="round"
            initial={false}
            animate={{
              pathLength: shown ? 1 : 0,
              opacity: shown ? 1 : 0,
            }}
            transition={
              animated
                ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                : { duration: 0 }
            }
          />
        </svg>
      </span>
    </button>
  );
}

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  /** Контролируемое состояние видимости (например, для пары полей на регистрации). */
  shown?: boolean;
  onShownChange?: (shown: boolean) => void;
  /** Показывать ли кнопку-глазик внутри поля (по умолчанию true). */
  showToggle?: boolean;
  toggleClassName?: string;
  wrapperClassName?: string;
}

/**
 * Поле пароля с посимвольной волновой анимацией при показе/скрытии
 * и анимированным перечёркиванием иконки глаза.
 */
export function PasswordInput({
  value,
  onChange,
  inputRef,
  shown: controlledShown,
  onShownChange,
  showToggle = true,
  toggleClassName,
  wrapperClassName,
  className,
  disabled,
  style,
  ...rest
}: PasswordInputProps) {
  const animated = useAppearanceMotion().nav;
  const [internalShown, setInternalShown] = useState(false);
  const isControlled = controlledShown !== undefined;
  const shown = isControlled ? controlledShown : internalShown;

  const [animatingTo, setAnimatingTo] = useState<boolean | null>(null);
  const [revealedCount, setRevealedCount] = useState<number>(0);

  const prevShownRef = useRef(shown);
  const intervalRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const chars = useMemo(() => Array.from(value), [value]);

  const stopWave = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  };

  const startWave = (nextShown: boolean) => {
    stopWave();
    const len = Array.from(value).length;
    if (!animated || len === 0 || len > 64) {
      setAnimatingTo(null);
      return;
    }

    let current = nextShown ? 0 : len;
    const target = nextShown ? len : 0;
    setAnimatingTo(nextShown);
    setRevealedCount(current);

    const stepMs = Math.min(34, Math.max(12, Math.floor(320 / len)));
    intervalRef.current = window.setInterval(() => {
      current += nextShown ? 1 : -1;
      setRevealedCount(current);

      if (current === target) {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        finishTimerRef.current = window.setTimeout(() => {
          setAnimatingTo(null);
          finishTimerRef.current = null;
        }, 150);
      }
    }, stepMs);
  };

  useLayoutEffect(() => {
    if (prevShownRef.current !== shown) {
      prevShownRef.current = shown;
      startWave(shown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- реагируем только на переключение shown
  }, [shown]);

  useEffect(() => {
    return () => stopWave();
  }, []);

  const handleToggle = () => {
    if (disabled) return;
    const next = !shown;
    if (!isControlled) {
      prevShownRef.current = next;
      setInternalShown(next);
      startWave(next);
    }
    onShownChange?.(next);
  };

  const isWaveActive = animatingTo !== null && chars.length > 0;

  return (
    <div className={cn('relative flex items-center w-full min-w-0', wrapperClassName)}>
      <div className="relative flex-1 min-w-0">
        <input
          {...rest}
          ref={inputRef}
          type={shown ? 'text' : 'password'}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            if (isWaveActive) {
              stopWave();
              setAnimatingTo(null);
            }
            onChange(e.target.value);
          }}
          style={isWaveActive ? { ...style, color: 'transparent', WebkitTextFillColor: 'transparent', caretColor: '#ffffff' } : style}
          className={cn(
            'w-full bg-transparent focus:ring-0 focus:outline-0 focus:border-0',
            className,
            isWaveActive && 'selection:bg-transparent',
          )}
        />

        {isWaveActive && (
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre select-none text-white',
              className,
            )}
          >
            {chars.map((ch, idx) => {
              const isCharShown = idx < revealedCount;
              return (
                <motion.span
                  key={`${idx}-${isCharShown ? 'c' : 'd'}`}
                  initial={{
                    opacity: 0.45,
                    y: isCharShown ? 3 : -3,
                    scale: 0.72,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                  }}
                  transition={{
                    duration: 0.13,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="inline-block"
                >
                  {isCharShown ? ch : '•'}
                </motion.span>
              );
            })}
          </div>
        )}
      </div>

      {showToggle && (
        <PasswordEyeButton
          shown={shown}
          onToggle={handleToggle}
          className={toggleClassName}
        />
      )}
    </div>
  );
}

export default PasswordInput;
