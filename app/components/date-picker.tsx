'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';

import { useAuth } from '../context/AuthContext';
import { useFloatingPlace } from '../hooks/use-floating-place';
import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';
import MenuButton from './menu-button';
import { DropdownMenuPanel } from './navigation';
import Icon from './svg-icon';

type View = 'days' | 'months' | 'years';

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parseIso(value: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) } : null;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Ячейка сетки: та же отзывчивость, что у пунктов меню; текст строго по центру. */
const CELL = 'w-full cursor-pointer rounded-3xl border text-sm font-medium duration-150 active:scale-95 disabled:cursor-default disabled:opacity-30 disabled:active:scale-100';
function cellTone(selected: boolean, current = false) {
  if (selected) return 'border-purple-500/60 bg-purple-600/60 text-white shadow';
  if (current) return 'border-zinc-600/30 bg-zinc-700/50 text-white';
  return 'border-transparent bg-zinc-700/0 text-zinc-200 hover:border-zinc-500/20 hover:bg-zinc-700/80 hover:shadow disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:shadow-none';
}

/**
 * Выбор даты в стиле наших дропдаунов: поле-«пилюля» + стеклянная панель (портал поверх модалок).
 * Дни → по заголовку годы → месяцы → дни. Значение — 'YYYY-MM-DD' или ''.
 */
export default function DatePicker({
  id,
  label,
  max,
  min,
  onChange,
  value,
}: {
  id?: string;
  /** Подпись над полем — внутри компонента, чтобы открытая панель не перекрывала её. */
  label?: string;
  max?: string;
  min?: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const { lang } = useAuth();
  const responsive = useAppearanceMotion().menu;
  const code = (lang?.langname || 'ru').toLowerCase();
  const locale = code === 'en' || code === 'be' ? code : 'ru';

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const yearsRef = useRef<HTMLDivElement | null>(null);

  const selected = parseIso(value);
  const maxDate = parseIso(max ?? '') ?? { y: new Date().getFullYear(), m: 11, d: 31 };
  const minDate = parseIso(min ?? '') ?? { y: maxDate.y - 110, m: 0, d: 1 };
  const minIso = toIso(minDate.y, minDate.m, minDate.d);
  const maxIso = toIso(maxDate.y, maxDate.m, maxDate.d);

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>('days');
  const [cursor, setCursor] = useState(() => ({ y: selected?.y ?? maxDate.y, m: selected?.m ?? 0 }));
  // Ширина как у поля, но не уже 288px (на телефоне поле — полстроки, годы не помещались).
  const place = useFloatingPlace(triggerRef, open, { room: 400, minWidth: 288 });

  const openPicker = () => {
    setCursor({ y: selected?.y ?? maxDate.y, m: selected?.m ?? 0 });
    // Пустой день рождения — сразу выбор года: три нажатия вместо листания месяцев.
    setView(selected ? 'days' : 'years');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown, { passive: true });
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  // Годы: один раз при открытии списка ставим текущий год по центру; дальше листает пользователь.
  const yearsCenteredRef = useRef(false);
  useEffect(() => {
    if (!open || view !== 'years') yearsCenteredRef.current = false;
  }, [open, view]);
  useLayoutEffect(() => {
    const box = yearsRef.current;
    if (!open || view !== 'years' || !box || yearsCenteredRef.current) return;
    const cell = box.querySelector<HTMLElement>('[data-current="true"]');
    // Дата не выбрана — список с самого верха (самые поздние допустимые годы), без подсветки.
    if (!cell) {
      box.scrollTop = 0;
      yearsCenteredRef.current = true;
      return;
    }
    const cellTop = cell.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = cellTop - box.clientHeight / 2 + cell.offsetHeight / 2;
    yearsCenteredRef.current = true;
  }, [open, view, place]);

  const { monthNames, monthShort, weekdays, dateFormat } = useMemo(() => {
    const long = new Intl.DateTimeFormat(locale, { month: 'long' });
    const short = new Intl.DateTimeFormat(locale, { month: 'short' });
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const months = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1));
    return {
      monthNames: months.map(date => cap(long.format(date))),
      monthShort: months.map(date => cap(short.format(date).replace('.', ''))),
      weekdays: Array.from({ length: 7 }, (_, i) => cap(weekday.format(new Date(2024, 0, 1 + i))).slice(0, 2)),
      dateFormat: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
    };
  }, [locale]);

  const displayLabel = selected ? dateFormat.format(new Date(selected.y, selected.m, selected.d)) : '';

  // Только нужные недели месяца (4–6), без пустой строки снизу.
  const offset = (new Date(cursor.y, cursor.m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: Array<number | null> = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, i) => {
    const d = i - offset + 1;
    return d >= 1 && d <= daysInMonth ? d : null;
  });

  const monthKey = (y: number, m: number) => y * 12 + m;
  const canPrev = monthKey(cursor.y, cursor.m) > monthKey(minDate.y, minDate.m);
  const canNext = monthKey(cursor.y, cursor.m) < monthKey(maxDate.y, maxDate.m);
  const shift = (delta: number) => setCursor(({ y, m }) => {
    const t = y * 12 + m + delta;
    return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
  });
  const years = Array.from({ length: maxDate.y - minDate.y + 1 }, (_, i) => maxDate.y - i);

  const title = view === 'days' ? `${monthNames[cursor.m]} ${cursor.y}` : view === 'months' ? String(cursor.y) : (lang?.date_pick_year || 'Год');

  return (
    <div ref={rootRef} className="relative z-10 flex w-full flex-col">
      {label ? <label htmlFor={id} className="relative z-20 pl-4 text-zinc-400">{label}</label> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={() => (open ? setOpen(false) : openPicker())}
        className="relative z-10 -mt-3 flex h-12 w-full cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/90 px-4 text-left"
      >
        <span className={cn('flex-grow truncate', displayLabel ? 'text-white' : 'text-zinc-500')}>{displayLabel || lang?.date_not_set || 'Не указан'}</span>
        <Icon name="IC-chevron-down" className={cn('h-5 w-5 shrink-0 fill-zinc-400 duration-300', open && 'rotate-180')} />
      </button>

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
              <div ref={panelRef} className="relative z-10 flex w-full flex-col gap-1.5 overflow-hidden p-2">
                {/* Заголовок: по нажатию — выбор года; стрелки листают месяцы. */}
                <div className="flex items-center gap-1">
                  <MenuButton
                    wrapperClassName="mr-auto min-w-0 w-auto"
                    onClick={() => setView(view === 'days' ? 'years' : view === 'months' ? 'years' : 'days')}
                    className="h-10 max-w-full cursor-pointer rounded-3xl border border-transparent bg-zinc-700/0 px-3 font-semibold text-white transition-[background-color,border-color,box-shadow,scale,transform] ease-[ease] duration-150 hover:border-zinc-500/20 hover:bg-zinc-700/80 hover:shadow active:scale-95"
                    contentClassName="gap-1.5"
                  >
                    <span className="truncate">{title}</span>
                    <Icon name="IC-chevron-down" className={cn('h-4 w-4 shrink-0 fill-zinc-400 duration-300', view !== 'days' && 'rotate-180')} />
                  </MenuButton>
                  {view === 'days' ? (
                    <>
                      <MenuButton
                        wrapperClassName="w-auto shrink-0"
                        aria-label="‹"
                        disabled={!canPrev}
                        onClick={() => shift(-1)}
                        className="h-10 w-10 cursor-pointer rounded-full border border-transparent bg-zinc-700/0 transition-[background-color,border-color,opacity,scale,transform] ease-[ease] duration-150 hover:border-zinc-500/20 hover:bg-zinc-700/80 active:scale-95 disabled:cursor-default disabled:opacity-30"
                        contentClassName="justify-center"
                      >
                        <Icon name="IC-chevron-left" className="h-5 w-5 fill-white" />
                      </MenuButton>
                      <MenuButton
                        wrapperClassName="w-auto shrink-0"
                        aria-label="›"
                        disabled={!canNext}
                        onClick={() => shift(1)}
                        className="h-10 w-10 cursor-pointer rounded-full border border-transparent bg-zinc-700/0 transition-[background-color,border-color,opacity,scale,transform] ease-[ease] duration-150 hover:border-zinc-500/20 hover:bg-zinc-700/80 active:scale-95 disabled:cursor-default disabled:opacity-30"
                        contentClassName="justify-center"
                      >
                        <Icon name="IC-chevron-right" className="h-5 w-5 fill-white" />
                      </MenuButton>
                    </>
                  ) : null}
                </div>

                {view === 'days' ? (
                  <div className="flex flex-col gap-1">
                    <div className="grid grid-cols-7 gap-1">
                      {weekdays.map((day, i) => (
                        <span key={i} className={cn('flex h-6 items-center justify-center text-xs font-medium', i >= 5 ? 'text-zinc-500' : 'text-zinc-400')}>{day}</span>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {cells.map((day, i) => {
                        if (day === null) return <span key={i} className="h-10" />;
                        const iso = toIso(cursor.y, cursor.m, day);
                        return (
                          <MenuButton
                            key={i}
                            disabled={iso < minIso || iso > maxIso}
                            onClick={() => {
                              onChange(iso);
                              setOpen(false);
                            }}
                            className={cn(CELL, 'h-10', cellTone(value === iso))}
                            contentClassName="justify-center"
                          >
                            {day}
                          </MenuButton>
                        );
                      })}
                    </div>
                  </div>
                ) : view === 'years' ? (
                  <div
                    ref={yearsRef}
                    data-lenis-prevent
                    onWheel={(event) => event.stopPropagation()}
                    onTouchMove={(event) => event.stopPropagation()}
                    className="relative grid h-[300px] grid-cols-4 content-start gap-1 overflow-x-hidden overflow-y-auto overscroll-contain p-1 [mask-image:linear-gradient(to_bottom,transparent,black_16px,black_calc(100%-16px),transparent)]"
                  >
                    {years.map((year) => (
                      <MenuButton
                        key={year}
                        data-current={Boolean(selected) && year === cursor.y}
                        onClick={() => {
                          setCursor((c) => ({ ...c, y: year }));
                          setView('months');
                        }}
                        className={cn(CELL, 'h-11', cellTone(year === selected?.y, Boolean(selected) && year === cursor.y && year !== selected?.y))}
                        contentClassName="justify-center"
                      >
                        {year}
                      </MenuButton>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1 p-1">
                    {monthShort.map((name, m) => {
                      const outOfRange = monthKey(cursor.y, m) > monthKey(maxDate.y, maxDate.m) || monthKey(cursor.y, m) < monthKey(minDate.y, minDate.m);
                      return (
                        <MenuButton
                          key={m}
                          disabled={outOfRange}
                          onClick={() => {
                            setCursor((c) => ({ ...c, m }));
                            setView('days');
                          }}
                          className={cn(CELL, 'h-14', cellTone(selected?.y === cursor.y && selected?.m === m))}
                          contentClassName="justify-center"
                        >
                          {name}
                        </MenuButton>
                      );
                    })}
                  </div>
                )}

                {value ? (
                  <MenuButton
                    onClick={() => {
                      onChange('');
                      setOpen(false);
                    }}
                    className="h-10 w-full cursor-pointer rounded-3xl border border-transparent bg-zinc-700/0 px-2 text-left font-medium text-white transition-[background-color,border-color,box-shadow,scale,transform] ease-[ease] duration-150 hover:border-zinc-500/20 hover:bg-zinc-700/80 hover:shadow active:scale-95"
                  >
                    <Icon name="IC-times" className="h-5 w-5 shrink-0 fill-white" />
                    {lang?.date_clear || 'Очистить'}
                  </MenuButton>
                ) : null}
              </div>
            </DropdownMenuPanel>
          ) : null}
        </AnimatePresence>,
        document.body,
      ) : null}
    </div>
  );
}
