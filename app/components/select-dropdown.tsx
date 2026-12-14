'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';

import { useFloatingPlace } from '../hooks/use-floating-place';
import { cn } from '../lib/cn';
import { useNeedsScroll } from '../hooks/use-needs-scroll';
import { useAppearanceMotion } from '../lib/use-appearance';
import MenuButton from './menu-button';
import { DropdownMenuPanel } from './navigation';
import Icon from './svg-icon';

export interface SelectOption {
  value: string;
  label: string;
  /** Имя иконки из icons.svg. */
  icon?: string;
  /** Текстовый префикс (например, флаг языка). */
  prefix?: string;
}

/**
 * Выпадающий список в стиле наших дропдаунов: поле-«пилюля» и стеклянная панель (портал поверх модалок),
 * пункты с той же отзывчивостью, что в навигации. Для длинных списков — поиск прямо в поле.
 */
export default function SelectDropdown({
  allowEmpty = true,
  className,
  compact = false,
  disabled = false,
  fit = false,
  id,
  tiny = false,
  narrowMenu = false,
  label,
  onChange,
  options,
  placeholder,
  searchable,
  value,
}: {
  /** Пункт сброса («Не указан» / «Любой») первым в списке. */
  allowEmpty?: boolean;
  className?: string;
  /** Компактное поле справа в строке настроек (без подписи над полем). */
  compact?: boolean;
  disabled?: boolean;
  /** Ширина по самому длинному варианту (не прыгает при смене значения). Вместе с compact. */
  fit?: boolean;
  id?: string;
  /** Совсем маленькое поле-пилюля (h-7, мелкий шрифт) — для строк инструментов, например в редакторе поста. */
  tiny?: boolean;
  /** Узкие строки в выпадающем списке (как в редакторе поста) при обычной высоте триггера. */
  narrowMenu?: boolean;
  label?: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Текст пустого значения (и пункт сброса в списке). */
  placeholder?: string;
  /** По умолчанию — при больше чем 12 вариантах. */
  searchable?: boolean;
  value: string;
}) {
  const responsive = useAppearanceMotion().menu;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const withSearch = searchable ?? options.length > 12;
  const current = options.find((o) => o.value === value);
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
    return q || !allowEmpty ? list : [{ value: '', label: placeholder ?? '' }, ...list];
  }, [options, placeholder, query, allowEmpty]);

  const estimatedRoom = Math.min(320, items.length * (tiny || narrowMenu ? 32 : 44) + 16);
  const place = useFloatingPlace(triggerRef, open, {
    getPanel: () => panelRef.current?.parentElement ?? null,
    minWidth: tiny ? 176 : undefined,
    room: estimatedRoom,
  });
  const needsScroll = useNeedsScroll(listRef, [open, Boolean(place), query, options.length]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (next: string) => {
    onChange(next);
    close();
  };
  const openList = () => {
    if (disabled) return;
    setOpen(true);
    // Подсветка — только от клавиатуры; мышь подсвечивает через hover.
    setActive(-1);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return undefined;
    const openedAt = performance.now();
    const onDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      close();
    };
    const onScroll = (event: Event) => {
      if (performance.now() - openedAt < 80) return;
      const target = event.target;
      if (target instanceof Node && (panelRef.current?.contains(target) || rootRef.current?.contains(target))) return;
      close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  // При открытии — выбранный пункт в зоне видимости.
  useEffect(() => {
    if (!open || !place) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, Boolean(place)]);

  const move = (next: number) => {
    setActive(next);
    listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
        event.preventDefault();
        openList();
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(active < 0 ? Math.max(0, items.findIndex((o) => o.value === value)) : Math.min(active + 1, items.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(active < 0 ? Math.max(0, items.findIndex((o) => o.value === value)) : Math.max(0, active - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[active];
      if (item) pick(item.value);
    }
  };

  return (
    <div ref={rootRef} className={cn('relative z-10 flex flex-col', compact ? (fit ? 'w-auto shrink-0' : 'w-32 shrink-0') : 'w-full', className)}>
      {label ? <label htmlFor={id} className="relative z-20 pl-4 text-zinc-400">{label}</label> : null}
      <div
        ref={triggerRef}
        id={id}
        role="combobox"
        aria-expanded={open}
        tabIndex={disabled || (open && withSearch) ? -1 : 0}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          'relative z-10 flex w-full cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/90 outline-none duration-300 active:scale-95',
          tiny ? 'h-7 gap-1 bg-zinc-900 pl-2.5 pr-1.5 text-xs shadow hover:bg-zinc-700 lg:text-sm' : compact ? 'h-10 pl-3.5 pr-2.5' : '-mt-3 h-12 px-4',
          disabled && 'cursor-not-allowed opacity-50',
        )}
      >
        {open && withSearch ? (
          <input
            ref={inputRef}
            value={query}
            autoComplete="off"
            placeholder={current?.label || placeholder}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(event.target.value ? 0 : -1);
            }}
            onKeyDown={onKeyDown}
            className="w-full flex-grow bg-transparent text-white placeholder-zinc-500 focus:border-0 focus:outline-0 focus:ring-0"
          />
        ) : fit ? (
          <span className={cn('grid flex-grow', current ? 'text-white' : 'text-zinc-500')}>
            {Array.from(new Set([...options.map((o) => o.label), placeholder || ''])).map((text) => (
              <span
                key={text}
                aria-hidden={text !== (current?.label || placeholder || '')}
                className={cn('col-start-1 row-start-1 whitespace-nowrap', text !== (current?.label || placeholder || '') && 'invisible')}
              >
                {text}
              </span>
            ))}
          </span>
        ) : (
          <span className={cn('flex min-w-0 flex-grow items-center gap-2 truncate', current ? 'text-white' : 'text-zinc-500')}>
            {current?.icon ? <Icon name={current.icon} className="h-5 w-5 shrink-0 fill-white" /> : null}
            {current?.prefix ? <span className="shrink-0 leading-none">{current.prefix}</span> : null}
            <span className="truncate">{current?.label || placeholder}</span>
          </span>
        )}
        <Icon name="IC-chevron-down" className={cn('shrink-0 fill-zinc-400 duration-300', tiny ? 'h-4 w-4' : 'h-5 w-5', open && 'rotate-180')} />
      </div>

      {typeof document !== 'undefined' ? createPortal(
        <AnimatePresence>
          {open && place ? (
            <DropdownMenuPanel
              responsive={responsive}
              style={{ left: place.left, top: place.top, bottom: place.bottom, width: place.width }}
              className={cn(
                'glass-menu fixed z-[10005] flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 shadow-2xl shadow-black/60',
                place.top !== undefined ? 'origin-top' : 'origin-bottom',
              )}
            >
              <div
                ref={(el) => {
                  panelRef.current = el;
                  listRef.current = el;
                }}
                data-lenis-prevent
                onWheel={(event) => event.stopPropagation()}
                onTouchMove={(event) => event.stopPropagation()}
                className={cn('relative z-10 flex w-full flex-col overflow-x-hidden overscroll-contain', (tiny || narrowMenu) ? 'gap-0.5 p-1' : 'gap-1 p-1.5', needsScroll ? 'overflow-y-auto' : 'overflow-y-hidden')}
                style={{ maxHeight: Math.min(320, place.maxHeight) }}
              >
                {items.length === 0 ? (
                  <span className="p-2 text-sm text-zinc-500">—</span>
                ) : items.map((option, index) => (
                  <MenuButton
                    key={option.value || '__empty'}
                    dataIndex={index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(option.value)}
                    className={cn(
                      'w-full shrink-0 cursor-pointer border text-left font-medium duration-150 hover:shadow active:scale-95',
                      (tiny || narrowMenu) ? 'rounded-full px-2.5 py-1 text-sm' : 'rounded-3xl p-2',
                      // Выбранный — фиолетовый фон вместо галочки; клавиатура и наведение — серый.
                      option.value === value && option.value
                        ? cn('border-purple-500/30 bg-purple-600/30 shadow hover:bg-purple-600/40', index === active && 'bg-purple-600/40')
                        : index === active
                          ? 'border-zinc-500/20 bg-zinc-700/80 shadow'
                          : 'border-transparent bg-zinc-700/0 hover:border-zinc-500/20 hover:bg-zinc-700/80',
                      option.value ? 'text-white' : 'text-zinc-400',
                    )}
                  >
                    {option.icon ? <Icon name={option.icon} className={cn('shrink-0 fill-white', tiny ? 'h-5 w-5' : 'h-6 w-6')} /> : null}
                    {option.prefix ? <span className="shrink-0 leading-none">{option.prefix}</span> : null}
                    <span className="flex-grow truncate">{option.label}</span>
                  </MenuButton>
                ))}
              </div>
            </DropdownMenuPanel>
          ) : null}
        </AnimatePresence>,
        document.body,
      ) : null}
    </div>
  );
}
