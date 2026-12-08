'use client';

import React, { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';
import Icon from './svg-icon';

export interface ButtonLoadingContentProps {
  /** Показывать состояние загрузки вместо основного контента. */
  loading?: boolean;
  /** Показывать состояние успеха вместо основного контента. */
  success?: boolean;
  /** Текст рядом со спиннером. Если не передан — отображается только спиннер. */
  loadingText?: ReactNode;
  /** Текст рядом с галочкой при успехе. */
  successText?: ReactNode;
  /** Дополнительные классы для иконки спиннера. */
  spinnerClassName?: string;
  children: ReactNode;
}

/**
 * Плавная смена содержимого кнопки (обычный текст ↔ спиннер загрузки ↔ успех).
 * Учитывает настройку «Анимации → Плавное раскрытие».
 */
export function ButtonLoadingContent({
  loading = false,
  success = false,
  loadingText,
  successText,
  spinnerClassName,
  children,
}: ButtonLoadingContentProps) {
  const animate = useAppearanceMotion().expand;

  return (
    <AnimatePresence mode="wait" initial={false}>
      {loading ? (
        <motion.span
          key="loading"
          initial={animate ? { opacity: 0, y: 6 } : false}
          animate={{ opacity: 1, y: 0 }}
          exit={animate ? { opacity: 0, y: -6 } : undefined}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="inline-flex items-center justify-center gap-3"
        >
          <Icon name="IC-loader" className={cn('w-5 h-5 animate-spin fill-current shrink-0', spinnerClassName)} />
          {loadingText ? <span>{loadingText}</span> : null}
        </motion.span>
      ) : success ? (
        <motion.span
          key="success"
          initial={animate ? { opacity: 0, y: 6 } : false}
          animate={{ opacity: 1, y: 0 }}
          exit={animate ? { opacity: 0, y: -6 } : undefined}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="inline-flex items-center justify-center gap-3"
        >
          <Icon name="IC-check" className="w-5 h-5 fill-current shrink-0" />
          {successText ? <span>{successText}</span> : null}
        </motion.span>
      ) : (
        <motion.span
          key="idle"
          initial={animate ? { opacity: 0, y: 6 } : false}
          animate={{ opacity: 1, y: 0 }}
          exit={animate ? { opacity: 0, y: -6 } : undefined}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="inline-flex items-center justify-center gap-3"
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export interface LoadingButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Показывать анимированный спиннер загрузки и блокировать повторный клик. */
  loading?: boolean;
  /** Показывать состояние успеха вместо основного контента. */
  success?: boolean;
  /** Подпись во время загрузки (по умолчанию — только спиннер). */
  loadingText?: ReactNode;
  /** Подпись в состоянии успеха. */
  successText?: ReactNode;
  /** Дополнительные классы для иконки спиннера. */
  spinnerClassName?: string;
}

/**
 * Универсальная кнопка с плавной анимацией состояния загрузки и успеха.
 * Принимает любые классы оформления, сохраняя стандартное поведение `<button>`.
 */
export const LoadingButton = forwardRef<HTMLButtonElement, LoadingButtonProps>(
  ({ loading = false, success = false, loadingText, successText, spinnerClassName, disabled, className, type = 'button', children, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn('overflow-hidden', className, success && 'bg-emerald-600 hover:bg-emerald-600')}
      {...props}
    >
      <ButtonLoadingContent loading={loading} success={success} loadingText={loadingText} successText={successText} spinnerClassName={spinnerClassName}>
        {children}
      </ButtonLoadingContent>
    </button>
  ),
);

LoadingButton.displayName = 'LoadingButton';
