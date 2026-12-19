'use client';

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'framer-motion';

import { cn } from '../lib/cn';
import { useNeedsScroll } from '../hooks/use-needs-scroll';
import { useFloatingPlace } from '../hooks/use-floating-place';
import { useAppearanceMotion } from '../lib/use-appearance';
import MenuButton from './menu-button';
import { DropdownMenuPanel } from './navigation';
import Icon from './svg-icon';

export interface PillOption {
  key: string;
  label: string;
  /** Имя иконки из icons.svg. */
  icon?: string;
}

/**
 * Поле-«пилюля» с выбранными значениями внутри. Ввод фильтрует список (тот же стеклянный дропдаун,
 * что и в меню), Enter добавляет подсвеченный вариант, Backspace в пустом поле убирает последний.
 */
export default function PillsInput({
  id,
  label,
  max = Infinity,
  onChange,
  options,
  value,
}: {
  id?: string;
  /** Подпись над полем — внутри компонента, чтобы открытый список не перекрывал её. */
  label?: string;
  max?: number;
  onChange: (next: string[]) => void;
  options: PillOption[];
  value: string[];
}) {
  const responsive = useAppearanceMotion().menu;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  // -1 — ничего не подсвечено; мышь подсвечивает через hover, active — только клавиатура и ввод.
  const [active, setActive] = useState(-1);

  const byKey = useMemo(() => new Map(options.map((o) => [o.key, o])), [options]);
  const selected = useMemo(() => new Set(value), [value]);
  const full = value.length >= max;
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((o) => !selected.has(o.key) && (!q || o.label.toLowerCase().includes(q)));
  }, [options, query, selected]);

  const add = (key: string) => {
    if (full || selected.has(key)) return;
    onChange([...value, key]);
    setQuery('');
    setActive(-1);
    inputRef.current?.focus();
  };
  const remove = (key: string) => onChange(value.filter((k) => k !== key));

  const scrollTo = (index: number) => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const pick = suggestions[active] ?? suggestions[0];
      if (pick) add(pick.key);
    } else if (event.key === 'Backspace' && query === '' && value.length > 0) {
      remove(value[value.length - 1]);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      const next = active < 0 ? 0 : Math.min(active + 1, Math.max(0, suggestions.length - 1));
      setActive(next);
      scrollTo(next);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = active < 0 ? 0 : Math.max(0, active - 1);
      setActive(next);
      scrollTo(next);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  const showList = open && !full && suggestions.length > 0;
  const place = useFloatingPlace(boxRef, showList);
  const needsScroll = useNeedsScroll(listRef, [showList, Boolean(place), suggestions.length]);

  return (
    // Открытый список — поверх следующих полей формы (у их подписей z-20).
    <div className={'relative z-10 flex w-full flex-col'}>
      {label ? <label htmlFor={id} className="relative z-20 pl-4 text-zinc-400">{label}</label> : null}
      <div
        ref={boxRef}
        onClick={() => inputRef.current?.focus()}
        className={
          'relative z-10 -mt-3 flex min-h-12 w-full cursor-text flex-wrap items-center gap-1.5 rounded-3xl border border-zinc-600/30 bg-zinc-800/90 p-1.5'
        }
      >
        <AnimatePresence initial={false} mode="popLayout">
        {value.map((key) => {
          const option = byKey.get(key);
          if (!option) return null;
          return (
            <m.span
              key={key}
              layout
              initial={{ opacity: 0, scale: 0.6, filter: 'blur(4px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.6, filter: 'blur(4px)' }}
              transition={{ type: 'spring', stiffness: 500, damping: 32, mass: 0.6 }}
              className="flex items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-700/80 py-1 pl-2 pr-1 text-sm font-medium text-white shadow"
            >
              {option.icon ? <Icon name={option.icon} className="h-4 w-4 fill-white" /> : null}
              <span className={option.icon ? undefined : 'pl-0.5'}>{option.label}</span>
              <button
                type="button"
                aria-label="×"
                onClick={(event) => {
                  event.stopPropagation();
                  remove(key);
                }}
                className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-600 active:scale-95"
              >
                <Icon name="IC-times" className="h-3.5 w-3.5 fill-zinc-300" />
              </button>
            </m.span>
          );
        })}
        </AnimatePresence>
        {!full ? (
          <m.input
            layout
            ref={inputRef}
            id={id}
            value={query}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(event.target.value ? 0 : -1);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              setOpen(false);
              setActive(-1);
            }}
            onKeyDown={onKeyDown}
            className="h-8 min-w-24 flex-1 bg-transparent px-1.5 text-white placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
          />
        ) : null}
        <button
          type="button"
          tabIndex={-1}
          aria-label="▾"
          disabled={full}
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.stopPropagation();
            if (showList) {
              setOpen(false);
            } else {
              setOpen(true);
              inputRef.current?.focus();
            }
          }}
          className="ml-auto flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center self-center rounded-full disabled:cursor-default disabled:opacity-40"
        >
          <Icon name="IC-chevron-down" className={cn('h-5 w-5 fill-zinc-400 duration-300', showList && 'rotate-180')} />
        </button>
      </div>

      {typeof document !== 'undefined' ? createPortal(
      <AnimatePresence>
        {showList && place ? (
          <DropdownMenuPanel
            responsive={responsive}
            style={{ left: place.left, top: place.top, bottom: place.bottom, width: place.width }}
            className={cn(
              'glass-menu fixed z-[10005] flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 shadow-2xl shadow-black/60',
              place.top !== undefined ? 'origin-top' : 'origin-bottom',
            )}
          >
            {/* Внутренний отступ — запас для магнита и «желе» пунктов, чтобы края не обрезались. */}
            <div ref={listRef} data-lenis-prevent onWheel={(event) => event.stopPropagation()} onTouchMove={(event) => event.stopPropagation()} className={cn('relative z-10 flex w-full flex-col gap-1 overflow-x-hidden overscroll-contain p-1.5', needsScroll ? 'overflow-y-auto' : 'overflow-y-hidden')} style={{ maxHeight: Math.min(288, place.maxHeight) }}>
              {suggestions.map((option, index) => (
                <MenuButton
                  key={option.key}
                  dataIndex={index}
                  // mousedown не уводит фокус из поля — список не закрывается до клика.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => add(option.key)}
                  className={cn(
                    'flex w-full shrink-0 cursor-pointer items-center gap-2 rounded-3xl border p-2 text-left font-medium text-white duration-150 hover:shadow active:scale-95',
                    index === active
                      ? 'border-zinc-500/20 bg-zinc-700/80 shadow'
                      : 'border-transparent bg-zinc-700/0 hover:border-zinc-500/20 hover:bg-zinc-700/80',
                  )}
                >
                  {option.icon ? <Icon name={option.icon} className="h-6 w-6 shrink-0 fill-white" /> : null}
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
