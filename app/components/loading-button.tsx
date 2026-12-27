'use client';

import React, { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, m } from 'framer-motion';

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
  /** Скрыть спиннер, если в кнопке есть постоянная иконка. */
  showLoadingSpinner?: boolean;
  children: ReactNode;
}

const DISPLAY_CLASS_RE = /(?:^|\s)(?:[a-z0-9-]+:)*(?:flex|inline-flex|grid|inline-grid|block|inline-block|hidden)(?:\s|$)/;
const ICON_SIZE_CLASS_RE = /(?:^|\s)(?:[a-z0-9-]+:)*(?:w-|h-|size-)/;
const CONTENT_LAYER_CLASS = 'col-start-1 row-start-1 inline-flex items-center justify-center gap-3';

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
  showLoadingSpinner = true,
  children,
}: ButtonLoadingContentProps) {
  const animate = useAppearanceMotion().expand;
  const hasSpinnerSize = typeof spinnerClassName === 'string' && ICON_SIZE_CLASS_RE.test(spinnerClassName);

  return (
    <span className="inline-grid items-center justify-items-center">
      {/* Распорка нулевой ширины держит высоту строки 1lh во всех состояниях (включая спиннер без текста)
          и во время перекрёстного перехода слоёв — кнопка никогда не прыгает по высоте. */}
      <span aria-hidden="true" className="col-start-1 row-start-1 w-0 overflow-hidden select-none">
        {'\u200B'}
      </span>
      <AnimatePresence initial={false}>
        {loading ? (
          <m.span
            key="loading"
            initial={animate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={animate ? { opacity: 0, y: -6 } : undefined}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className={CONTENT_LAYER_CLASS}
          >
            {showLoadingSpinner ? (
              <Icon
                name="IC-loader"
                className={cn(
                  'animate-spin fill-current shrink-0',
                  !hasSpinnerSize && 'h-[1.25em] w-[1.25em]',
                  spinnerClassName,
                )}
              />
            ) : null}
            {loadingText ? <span>{loadingText}</span> : null}
          </m.span>
        ) : success ? (
          <m.span
            key="success"
            initial={animate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={animate ? { opacity: 0, y: -6 } : undefined}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className={CONTENT_LAYER_CLASS}
          >
            <Icon name="IC-check" className="h-[1.25em] w-[1.25em] fill-current shrink-0" />
            {successText ? <span>{successText}</span> : null}
          </m.span>
        ) : (
          <m.span
            key="idle"
            initial={animate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={animate ? { opacity: 0, y: -6 } : undefined}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className={CONTENT_LAYER_CLASS}
          >
            {children}
          </m.span>
        )}
      </AnimatePresence>
    </span>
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
  ({ loading = false, success = false, loadingText, successText, spinnerClassName, disabled, className, type = 'button', children, ...props }, ref) => {
    const hasDisplay = typeof className === 'string' && DISPLAY_CLASS_RE.test(className);
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          !hasDisplay && 'inline-flex items-center justify-center',
          'overflow-hidden',
          className,
          success && 'bg-emerald-600 hover:bg-emerald-600',
        )}
        {...props}
      >
        <ButtonLoadingContent loading={loading} success={success} loadingText={loadingText} successText={successText} spinnerClassName={spinnerClassName}>
          {children}
        </ButtonLoadingContent>
      </button>
    );
  },
);

LoadingButton.displayName = 'LoadingButton';
