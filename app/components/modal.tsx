'use client';

import React, { useEffect, useId, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/cn';
import Icon from './svg-icon';

interface ModalProps {
  align?: 'responsive' | 'center';
  animation?: 'sheet' | 'fade';
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  /** Иконка слева и дополнительные строки под заголовком. */
  titleIcon?: React.ReactNode;
  titleDetails?: React.ReactNode;
  children: React.ReactNode;
  swipeable?: boolean;
  width?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  bodyClassName?: string;
  overlayClassName?: string;
  panelClassName?: string;
  showHeader?: boolean;
  /** Прокрутка начинается под шапкой, чтобы sticky-элементы могли использовать top-0. */
  headerInFlow?: boolean;
  unstyled?: boolean;
  closeLabel?: string;
  /** Показывает кружок-шеврон слева от заголовка (для вложенных шагов/табов внутри модалки). */
  onBack?: () => void;
  backLabel?: string;
  /** Элемент справа в заголовке, перед кнопкой закрытия (например, селектор сортировки). */
  headerAction?: React.ReactNode;
}

const MODAL_WIDTH_CLASSES = {
  sm: 'w-full sm:w-[500px]',
  md: 'w-full sm:w-[700px]',
  lg: 'w-full sm:w-[900px]',
  xl: 'w-full sm:w-[1180px]',
  full: 'w-full',
} as const;

// Общий счётчик блокировок: окна открываются стопкой, и прокрутка возвращается,
// только когда закрылось последнее. Раньше каждое окно запоминало overflow в момент
// открытия, и вложенное окно «возвращало» hidden — страница оставалась без скролла.
let bodyScrollLocks = 0;
let overflowBeforeLock = '';

function lockBodyScroll() {
  if (bodyScrollLocks === 0) {
    overflowBeforeLock = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  bodyScrollLocks += 1;
}

function unlockBodyScroll() {
  bodyScrollLocks = Math.max(0, bodyScrollLocks - 1);
  if (bodyScrollLocks === 0) document.body.style.overflow = overflowBeforeLock;
}

export default function Modal({
  align = 'responsive',
  animation = 'sheet',
  isOpen,
  onClose,
  title,
  titleIcon,
  titleDetails,
  children,
  swipeable = true,
  width = 'sm',
  bodyClassName,
  overlayClassName,
  panelClassName,
  showHeader = true,
  headerInFlow = false,
  unstyled = false,
  closeLabel = 'Close',
  onBack,
  backLabel = 'Back',
  headerAction,
}: ModalProps) {
  const [offsetY, setOffsetY] = useState(0);
  const offsetYRef = useRef(0);
  const [render, setRender] = useState(isOpen);
  const [visible, setVisible] = useState(false);
  const startY = useRef<number | null>(null);
  const startX = useRef<number | null>(null);
  const startTime = useRef<number>(0);
  const dragMode = useRef<'undecided' | 'drag' | 'scroll'>('undecided');
  const headerRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const backdropPointer = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const scrollLockedRef = useRef(false);
  const titleId = useId();
  // Плавная смена высоты тела: блок content меряется ResizeObserver'ом, высота тела анимируется CSS-переходом.
  // Тела с собственной flex/grid-раскладкой (bodyClassName) не трогаем — их высоту задаёт раскладка.
  // Не трогаем и модалки, чьё тело тянется по высоте родителя (h-full, фиксированная высота панели) и unstyled-окна
  // (просмотр фото и т.п.): их высоту задаёт раскладка, а не содержимое.
  const animateHeight = !unstyled
    && !/\b(flex|grid|h-full|h-screen|h-dvh|min-h-full)\b|(?:^|\s)!?(?:h|min-h)-\[/.test(bodyClassName ?? '')
    && !/(?:^|\s)!?(?:h|min-h)-/.test(panelClassName ?? '');
  const contentRef = useRef<HTMLDivElement | null>(null);
  const lastHeightRef = useRef<number | null>(null);
  const [bodyHeight, setBodyHeight] = useState<number | null>(null);
  const [heightReady, setHeightReady] = useState(false);
  const [heightBusy, setHeightBusy] = useState(false);

  // Блокировка прокрутки фона при открытом окне и управление анимацией
  useEffect(() => {
    if (typeof document === 'undefined') return;

    if (isOpen) {
      previouslyFocusedElementRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      if (!scrollLockedRef.current) {
        scrollLockedRef.current = true;
        lockBodyScroll();
      }

      const renderFrame = requestAnimationFrame(() => {
        setRender(true);
      });

      return () => {
        cancelAnimationFrame(renderFrame);
      };
    }

    if (scrollLockedRef.current) {
      scrollLockedRef.current = false;
      unlockBodyScroll();
    }
    previouslyFocusedElementRef.current?.focus({ preventScroll: true });

    const frame = requestAnimationFrame(() => {
      setVisible(false);
    });

    // Ждем окончания анимации (300ms) перед тем как убрать компонент из DOM
    const timer = setTimeout(() => {
      setRender(false);
      setOffsetY(0);
      setBodyHeight(null);
      setHeightReady(false);
      lastHeightRef.current = null;
    }, 300);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [isOpen]);

  // «Показать» — только когда окно уже в DOM в закрытом виде. Раньше это решали два requestAnimationFrame подряд, а
  // React коммитит setState из rAF отдельной задачей: на занятом потоке монтирование и «открыто» склеивались в один
  // кадр, и окно появлялось резко (закрывалось — всегда плавно). Принудительный расчёт стилей фиксирует закрытый вид
  // как точку старта перехода при любой загрузке потока.
  useEffect(() => {
    if (!isOpen || !render) return undefined;
    const frame = requestAnimationFrame(() => {
      void panelRef.current?.getBoundingClientRect();
      setVisible(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen, render]);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    return () => {
      if (scrollLockedRef.current) {
        scrollLockedRef.current = false;
        unlockBodyScroll();
      }
      previouslyFocusedElementRef.current?.focus({ preventScroll: true });
    };
  }, []);

  // Закрытие по Escape
  useEffect(() => {
    const focusableElements = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ) ?? []).filter((element) => !element.hidden && element.getAttribute('aria-hidden') !== 'true');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key !== 'Tab') return;
      const elements = focusableElements();
      if (elements.length === 0) {
        e.preventDefault();
        panelRef.current?.focus();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !render || !visible) return;
    const focusFrame = requestAnimationFrame(() => {
      // На тач-устройствах не фокусируем первый input/button при открытии, чтобы не выскакивала клавиатура и не дёргался скролл.
      if (window.matchMedia('(pointer: coarse)').matches) {
        panelRef.current?.focus({ preventScroll: true });
        return;
      }
      const focusableElements = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? []).filter((element) => !element.hidden && element.getAttribute('aria-hidden') !== 'true');
      (focusableElements[0] ?? panelRef.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(focusFrame);
  }, [isOpen, render, visible]);

  useEffect(() => {
    if (!render || !animateHeight) return undefined;
    const content = contentRef.current;
    const body = content?.parentElement;
    if (!content || !body) return undefined;
    const style = getComputedStyle(body);
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    let busyTimer: ReturnType<typeof setTimeout> | undefined;
    let readyFrame = 0;
    const measure = () => {
      const next = Math.ceil(content.offsetHeight + padding);
      const prev = lastHeightRef.current;
      if (next === prev) return;
      lastHeightRef.current = next;
      setBodyHeight(next);
      if (prev === null) {
        // Первый замер — без перехода (окно только появилось), переход включаем со следующего кадра.
        readyFrame = requestAnimationFrame(() => { readyFrame = requestAnimationFrame(() => setHeightReady(true)); });
        return;
      }
      setHeightBusy(true);
      clearTimeout(busyTimer);
      busyTimer = setTimeout(() => setHeightBusy(false), 320);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => {
      observer.disconnect();
      clearTimeout(busyTimer);
      cancelAnimationFrame(readyFrame);
    };
  }, [render, animateHeight]);

  // Нативный non-passive touchmove: во время свайпа вниз вызываем preventDefault(),
  // чтобы iOS не запускал rubber-band overscroll внутри контента модалки одновременно с её движением.
  useEffect(() => {
    if (!render || !swipeable) return undefined;
    const panel = panelRef.current;
    if (!panel) return undefined;

    const hasScrolledAncestor = (target: EventTarget | null) => {
      let el = target instanceof HTMLElement ? target : null;
      while (el && el !== panel) {
        if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight) {
          return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const isFromHandle = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false;
      if (headerRef.current?.contains(target)) return true;
      return target instanceof Element && Boolean(target.closest('[data-modal-drag-handle]'));
    };

    const resetSwipe = () => {
      offsetYRef.current = 0;
      setOffsetY(0);
      startY.current = null;
      startX.current = null;
      dragMode.current = 'undecided';
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const fromHandle = isFromHandle(e.target);
      if (!fromHandle && hasScrolledAncestor(e.target)) {
        startY.current = null;
        startX.current = null;
        dragMode.current = 'scroll';
        return;
      }
      startY.current = touch.clientY;
      startX.current = touch.clientX;
      startTime.current = Date.now();
      dragMode.current = fromHandle ? 'drag' : 'undecided';
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY.current === null || startX.current === null || e.touches.length !== 1) return;
      if (dragMode.current === 'scroll') return;

      const touch = e.touches[0];
      const diffY = touch.clientY - startY.current;
      const diffX = touch.clientX - startX.current;

      if (dragMode.current === 'undecided') {
        if (Math.abs(diffY) < 6 && Math.abs(diffX) < 6) return;
        // Горизонтальный жест (табы/карусель), свайп вверх или контент успел прокрутиться — отдаём скроллу.
        if (diffY <= 0 || Math.abs(diffX) > Math.abs(diffY) || hasScrolledAncestor(e.target)) {
          dragMode.current = 'scroll';
          return;
        }
        dragMode.current = 'drag';
        startY.current = touch.clientY;
        startTime.current = Date.now();
      }

      if (e.cancelable) e.preventDefault();
      const nextOffset = Math.max(0, touch.clientY - startY.current);
      offsetYRef.current = nextOffset;
      setOffsetY(nextOffset);
    };

    const onTouchEnd = () => {
      if (startY.current === null) {
        resetSwipe();
        return;
      }

      const currentOffset = offsetYRef.current;
      const elapsed = Math.max(1, Date.now() - startTime.current);
      const velocity = currentOffset / elapsed;

      if (dragMode.current === 'drag' && (currentOffset > 100 || (currentOffset > 40 && velocity > 0.45))) {
        onCloseRef.current();
      }

      resetSwipe();
    };

    panel.addEventListener('touchstart', onTouchStart, { passive: true });
    panel.addEventListener('touchmove', onTouchMove, { passive: false });
    panel.addEventListener('touchend', onTouchEnd, { passive: true });
    panel.addEventListener('touchcancel', resetSwipe, { passive: true });

    return () => {
      panel.removeEventListener('touchstart', onTouchStart);
      panel.removeEventListener('touchmove', onTouchMove);
      panel.removeEventListener('touchend', onTouchEnd);
      panel.removeEventListener('touchcancel', resetSwipe);
    };
  }, [render, swipeable]);

  if (typeof document === 'undefined' || !render) return null;

  const alignmentClasses =
    align === 'center' ? 'items-center' : 'items-end sm:items-center';

  const animationClasses =
    animation === 'fade'
      ? visible
        ? 'translate-y-0 scale-100 opacity-100'
        : 'translate-y-4 scale-95 opacity-0'
      : visible
        ? 'translate-y-0 sm:scale-100 opacity-100'
        : 'translate-y-full sm:translate-y-8 sm:scale-95 opacity-0';

  const hasRenderedTitle = showHeader && Boolean(title);
  const hasRichHeader = titleIcon != null || titleDetails != null;
  const reserveHeader = headerInFlow || hasRichHeader;

  const modalContent = (
    <div 
      className={cn(
        'glass-overlay fixed inset-0 z-[9999] flex justify-center transition-opacity duration-300 ease-out',
        alignmentClasses,
        visible ? 'opacity-100' : 'opacity-0',
        overlayClassName,
      )}
      onPointerDownCapture={(event) => {
        // Перетаскивание из окна наружу может дать click на общем предке — подложке.
        backdropPointer.current = event.isPrimary && event.button === 0 && event.target === event.currentTarget
          ? event.pointerId
          : null;
      }}
      onPointerUpCapture={(event) => {
        if (event.pointerId !== backdropPointer.current || event.target !== event.currentTarget) {
          backdropPointer.current = null;
        }
      }}
      onPointerCancelCapture={() => { backdropPointer.current = null; }}
      onClick={(event) => {
        const close = event.target === event.currentTarget && backdropPointer.current !== null;
        backdropPointer.current = null;
        if (close) onClose();
      }}
    >
      <div 
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={hasRenderedTitle ? titleId : undefined}
        aria-label={hasRenderedTitle ? undefined : (title || closeLabel)}
        tabIndex={-1}
        className={cn(
          MODAL_WIDTH_CLASSES[width],
          'max-h-[90dvh] flex flex-col transition-[transform,opacity] ease-out duration-300 relative overflow-hidden outline-none',
          !unstyled && 'bg-zinc-900 border border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl',
          animationClasses,
          panelClassName,
        )}
        style={{ 
          transform: offsetY > 0 ? `translateY(${offsetY}px)` : undefined,
          transition: offsetY === 0 ? 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)' : 'none'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {showHeader && (
          <div
            ref={headerRef}
            className={cn(
              'flex flex-col items-center bg-gradient-to-b from-zinc-900 via-zinc-900/90 to-transparent z-[999]',
              swipeable && 'touch-none',
              reserveHeader ? 'relative shrink-0' : 'absolute inset-x-0 top-0',
            )}
          >
              {swipeable && (
              <div className="w-full flex justify-center pt-3 sm:hidden cursor-grab active:cursor-grabbing">
                  <div className="w-12 h-1.5 bg-zinc-700 rounded-full" />
              </div>
              )}
              
              <div className={cn('flex items-center px-3 pb-3 sm:pt-3 w-full', hasRichHeader && 'pt-2')}>
                  <div
                    className={cn(
                      'overflow-hidden shrink-0 transition-[width,opacity,margin-right] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]',
                      onBack ? 'w-9 opacity-100 mr-2' : 'w-0 opacity-0 mr-0',
                    )}
                  >
                      <button
                          type="button"
                          aria-label={backLabel}
                          aria-hidden={!onBack}
                          tabIndex={onBack ? 0 : -1}
                          onClick={onBack}
                          className="cursor-pointer flex items-center justify-center w-9 h-9 rounded-full border border-zinc-600/30 hover:bg-zinc-800/50 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 shrink-0"
                      >
                          <Icon name="IC-chevron-left" className="w-4 h-4 fill-zinc-300" />
                      </button>
                  </div>
                  {hasRichHeader ? (
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {titleIcon}
                      <div className="min-w-0 flex-1">
                        <h2 id={titleId} className="text-lg leading-tight font-bold text-white [overflow-wrap:anywhere]">{title}</h2>
                        {titleDetails}
                      </div>
                    </div>
                  ) : (
                    <h2 id={titleId} className="text-xl font-bold text-white backdrop-shadow-lg flex-1 min-w-0 truncate">{title}</h2>
                  )}
                  {headerAction ? <div className="ml-2 shrink-0">{headerAction}</div> : null}
                  <button
                      type="button"
                      aria-label={closeLabel}
                      onClick={onClose}
                      className="cursor-pointer hidden sm:flex p-1.5 rounded-full border border-transparent hover:bg-zinc-800/50 hover:border-zinc-600/30 transition-[background-color,border-color,scale,transform] ease-[ease] duration-300 active:scale-95 ml-2 shrink-0"
                  >
                      <Icon name="IC-times" className="w-5 h-5 fill-zinc-300" />
                  </button>
              </div>
          </div>
        )}
        <div
          className={cn(
            'overflow-y-auto overflow-x-hidden overscroll-contain',
            showHeader ? (reserveHeader ? 'p-3 pt-0' : 'p-3 pt-[64px]') : 'p-0',
            bodyClassName,
          )}
          style={animateHeight && bodyHeight !== null ? {
            height: bodyHeight,
            transition: heightReady ? 'height 300ms cubic-bezier(0.32, 0.72, 0, 1)' : undefined,
            overflowY: heightBusy ? 'hidden' : undefined,
          } : undefined}
        >
          {animateHeight ? <div ref={contentRef} className="flow-root">{children}</div> : children}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
