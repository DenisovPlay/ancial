'use client';

import { useMemo, useState, type MouseEvent } from 'react';

import { cn } from '../lib/cn';
import { evaluateSearchInstant, type SearchInstantResult } from '../lib/search-instant';
import type { HomeCurrencyCacheData } from '../lib/home-info-cache';
import Icon from './svg-icon';

type Lang = Record<string, string> | null | undefined;

function CopyIconButton({
  rawValue,
  lang,
  onDropdownMouseDown,
}: {
  rawValue: string;
  lang?: Lang;
  onDropdownMouseDown?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (event?: MouseEvent) => {
    event?.preventDefault();
    event?.stopPropagation();
    try {
      await navigator.clipboard?.writeText(rawValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      onMouseDown={
        onDropdownMouseDown
          ? (event) => {
              void handleCopy(event);
            }
          : undefined
      }
      onClick={
        !onDropdownMouseDown
          ? (event) => {
              void handleCopy(event);
            }
          : undefined
      }
      data-tip={copied ? (lang?.search_copied || 'Скопировано') : (lang?.search_copy || 'Копировать')}
      aria-label={copied ? (lang?.search_copied || 'Скопировано') : (lang?.search_copy || 'Копировать')}
      className="relative flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/80 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
    >
      <span
        className={cn(
          'absolute inset-0 flex items-center justify-center transition-all duration-300',
          copied ? 'scale-75 opacity-0' : 'scale-100 opacity-100',
        )}
      >
        <Icon name="IC-copy-file" className="h-4 w-4 fill-zinc-300" />
      </span>
      <span
        className={cn(
          'absolute inset-0 flex items-center justify-center transition-all duration-300',
          copied ? 'scale-100 opacity-100' : 'scale-75 opacity-0',
        )}
      >
        <Icon name="IC-check" className="h-4 w-4 fill-emerald-400" />
      </span>
    </button>
  );
}

const CALC_KEYS: Array<{ label: string; value: string; kind: 'op' | 'num' | 'action' | 'equals' }> = [
  { label: 'C', value: 'C', kind: 'action' },
  { label: '⌫', value: 'BACK', kind: 'action' },
  { label: '( )', value: 'PAREN', kind: 'op' },
  { label: '÷', value: '/', kind: 'op' },
  { label: '7', value: '7', kind: 'num' },
  { label: '8', value: '8', kind: 'num' },
  { label: '9', value: '9', kind: 'num' },
  { label: '×', value: '*', kind: 'op' },
  { label: '4', value: '4', kind: 'num' },
  { label: '5', value: '5', kind: 'num' },
  { label: '6', value: '6', kind: 'num' },
  { label: '−', value: '-', kind: 'op' },
  { label: '1', value: '1', kind: 'num' },
  { label: '2', value: '2', kind: 'num' },
  { label: '3', value: '3', kind: 'num' },
  { label: '+', value: '+', kind: 'op' },
  { label: '%', value: '%', kind: 'op' },
  { label: '0', value: '0', kind: 'num' },
  { label: '.', value: '.', kind: 'num' },
  { label: '=', value: '=', kind: 'equals' },
];

function nextParenChar(expr: string): '(' | ')' {
  let balance = 0;
  for (const ch of expr) {
    if (ch === '(') balance += 1;
    else if (ch === ')') balance -= 1;
  }
  const last = expr.trimEnd().slice(-1);
  if (balance > 0 && /[\d)%]$/.test(last)) return ')';
  return '(';
}

function FullCalculatorCard({
  initialExpression,
  langCode,
}: {
  initialExpression: string;
  langCode?: string;
}) {
  const [expr, setExpr] = useState(initialExpression);
  const [historyExpr, setHistoryExpr] = useState('');

  const evaluated = useMemo(
    () => evaluateSearchInstant(expr, null, langCode || 'ru'),
    [expr, langCode],
  );

  const pressKey = (key: string) => {
    if (key === 'C') {
      setExpr('');
      setHistoryExpr('');
      return;
    }
    if (key === 'BACK') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === 'PAREN') {
      setExpr((prev) => `${prev}${nextParenChar(prev)}`);
      return;
    }
    if (key === '=') {
      if (evaluated?.kind === 'calc') {
        setHistoryExpr(`${expr} =`);
        setExpr(evaluated.rawResult);
      }
      return;
    }
    setExpr((prev) => {
      if (!prev && (key === '*' || key === '/' || key === '+' || key === '%')) return prev;
      return `${prev}${key}`;
    });
  };

  const displayResult = evaluated?.kind === 'calc' ? evaluated.result : (expr || '0');

  return (
    <div className="flex w-full flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900 text-white">
      {/* Дисплей без отступов сверху и по бокам */}
      <div className="flex flex-col gap-1.5 border-b border-zinc-600/30 bg-zinc-950/70 p-3">
        {historyExpr ? (
          <span className="truncate text-right text-xs text-zinc-400">{historyExpr}</span>
        ) : null}
        <input
          type="text"
          value={expr}
          onChange={(e) => {
            setHistoryExpr('');
            setExpr(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              pressKey('=');
            }
          }}
          placeholder="0"
          className="w-full border-none bg-transparent text-right text-2xl font-bold text-white outline-hidden focus:ring-0 lg:text-3xl"
        />
        {evaluated?.kind === 'calc' && evaluated.rawResult !== expr ? (
          <div className="text-right text-sm text-zinc-400">= {displayResult}</div>
        ) : null}
      </div>

      {/* Сетка кнопок */}
      <div className="grid grid-cols-4 gap-3 p-3">
        {CALC_KEYS.map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={() => pressKey(btn.value)}
            className={cn(
              'flex h-12 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 text-xl font-semibold duration-300 active:scale-95',
              btn.kind === 'equals'
                ? 'bg-purple-500/90 text-white hover:bg-purple-500'
                : btn.kind === 'op'
                  ? 'bg-zinc-800 text-purple-300 hover:bg-zinc-700'
                  : btn.kind === 'action'
                    ? 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    : 'bg-zinc-800/60 text-white hover:bg-zinc-700/80',
            )}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Виджет мгновенного ответа:
 * - В выпадающем списке SearchBox (variant="dropdown"): просто результат в одну строку.
 * - В выдаче поиска (variant="card"): полноценный калькулятор или карточка конвертера валют.
 */
export function SearchInstantCard({
  item,
  lang,
  langCode,
  variant = 'card',
}: {
  item: SearchInstantResult;
  lang?: Lang;
  langCode?: string;
  currencies?: HomeCurrencyCacheData | null;
  variant?: 'dropdown' | 'card';
}) {
  if (variant === 'dropdown') {
    return (
      <div
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        className="glass-menu [--glass-blur:16px] [--glass-alpha:0.9] flex w-full items-center justify-between gap-3 rounded-3xl border border-zinc-600/30 px-3 py-2 text-white shadow transition-[var(--glass-filter-transition,backdrop-filter),background-color] ease-[ease] duration-300"
      >
        <div className="flex min-w-0 items-baseline gap-3">
          <span className="truncate text-sm text-zinc-400">{item.expression} =</span>
          <span className="truncate text-base font-bold text-white">{item.result}</span>
        </div>
        <CopyIconButton rawValue={item.rawResult} lang={lang} onDropdownMouseDown />
      </div>
    );
  }

  if (item.kind === 'calc') {
    return <FullCalculatorCard initialExpression={item.expression} langCode={langCode} />;
  }

  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-white transition ease-[ease] duration-300">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="text-sm text-zinc-400">{item.expression} =</span>
          <span className="text-xl font-bold text-white lg:text-2xl">{item.result}</span>
        </div>
        {item.subtitle ? <span className="truncate text-xs text-zinc-500">{item.subtitle}</span> : null}
      </div>
      <CopyIconButton rawValue={item.rawResult} lang={lang} />
    </div>
  );
}
