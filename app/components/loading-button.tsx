'use client';

import React, { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';
import Icon from './svg-icon';

export interface ButtonLoadingContentProps {
  /** Показывать состояние загрузки вместо основного контента. */
  loading?: boolean;
  /** Текст рядом со спиннером. Если не передан — отображается только спиннер. */
  loadingText?: ReactNode;
  /** Дополнительные классы для иконки спиннера. */
  spinnerClassName?: string;
  children: ReactNode;
}

/**
 * Плавная смена содержимого кнопки (обычный текст ↔ спиннер загрузки).
 * Учитывает настройку «Анимации → Плавное раскрытие».
 */
export function ButtonLoadingContent({
  loading = false,
  loadingText,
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
  /** Подпись во время загрузки (по умолчанию — только спиннер). */
  loadingText?: ReactNode;
  /** Дополнительные классы для иконки спиннера. */
  spinnerClassName?: string;
}

/**
 * Универсальная кнопка с плавной анимацией состояния загрузки.
 * Принимает любые классы оформления, сохраняя стандартное поведение `<button>`.
 */
export const LoadingButton = forwardRef<HTMLButtonElement, LoadingButtonProps>(
  ({ loading = false, loadingText, spinnerClassName, disabled, className, type = 'button', children, ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn('overflow-hidden', className)}
      {...props}
    >
      <ButtonLoadingContent loading={loading} loadingText={loadingText} spinnerClassName={spinnerClassName}>
        {children}
      </ButtonLoadingContent>
    </button>
  ),
);

LoadingButton.displayName = 'LoadingButton';
