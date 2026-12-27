'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { m } from 'framer-motion';

import { cn } from '../lib/cn';
import {
  evaluateSearchInstant,
  formatDurationClock,
  formatTimezoneNow,
  type SearchInstantResult,
} from '../lib/search-instant';
import { useAppearanceMotion } from '../lib/use-appearance';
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

function TimezoneCard({
  iana,
  label,
  initialTime,
  initialSubtitle,
  lang,
  langCode,
}: {
  iana: string;
  label: string;
  initialTime: string;
  initialSubtitle?: string;
  lang?: Lang;
  langCode?: string;
}) {
  const locale = langCode === 'en' ? 'en-US' : 'ru-RU';
  const [clock, setClock] = useState({ time: initialTime, subtitle: initialSubtitle ?? '' });

  useEffect(() => {
    const update = () => setClock(formatTimezoneNow(iana, locale));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [iana, locale]);

  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-white">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm text-zinc-400">{label}</span>
        <span className="text-2xl font-bold tabular-nums text-white lg:text-3xl">{clock.time}</span>
        {clock.subtitle ? <span className="truncate text-xs text-zinc-500">{clock.subtitle}</span> : null}
      </div>
      <CopyIconButton rawValue={clock.time} lang={lang} />
    </div>
  );
}

function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.36);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    // ignore audio restrictions
  }
}

function TimerCard({
  initialSeconds,
  lang,
}: {
  initialSeconds: number;
  lang?: Lang;
}) {
  const [remaining, setRemaining] = useState(initialSeconds);
  const [running, setRunning] = useState(true);
  const endAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running || remaining <= 0) {
      endAtRef.current = null;
      return undefined;
    }
    endAtRef.current = Date.now() + remaining * 1000;
    const id = window.setInterval(() => {
      if (endAtRef.current === null) return;
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        setRunning(false);
        endAtRef.current = null;
        playTimerChime();
      }
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const progress = initialSeconds > 0 ? Math.max(0, Math.min(1, remaining / initialSeconds)) : 0;
  const done = remaining === 0;

  return (
    <div className="flex w-full flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-white">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-zinc-400">
            {done ? (lang?.search_timer_done || 'Время вышло') : (lang?.search_timer_title || 'Таймер')}
          </span>
          <span className={cn('text-3xl font-bold tabular-nums lg:text-4xl', done ? 'text-emerald-400' : 'text-white')}>
            {formatDurationClock(remaining)}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label={running ? (lang?.search_timer_pause || 'Пауза') : (lang?.search_timer_start || 'Старт')}
            data-tip={running ? (lang?.search_timer_pause || 'Пауза') : (lang?.search_timer_start || 'Старт')}
            onClick={() => {
              if (done) {
                setRemaining(initialSeconds);
                setRunning(true);
              } else {
                setRunning((prev) => !prev);
              }
            }}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95"
          >
            <Icon name={running ? 'IC-pause-solid' : 'IC-play-solid'} className="h-5 w-5 fill-current" />
          </button>
          <button
            type="button"
            aria-label={lang?.search_timer_reset || 'Сброс'}
            data-tip={lang?.search_timer_reset || 'Сброс'}
            onClick={() => {
              setRunning(false);
              setRemaining(initialSeconds);
            }}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800 text-zinc-200 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="2.5" />
            </svg>
          </button>
        </div>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className={cn('h-full rounded-full transition-[width] duration-300', done ? 'bg-emerald-500' : 'bg-purple-500')}
          style={{ width: `${progress * 100}%` }}
        />
      </div>
    </div>
  );
}

function rollRandomValue(min: number, max: number): number {
  const span = max - min + 1;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return min + (arr[0] % span);
  }
  return min + Math.floor(Math.random() * span);
}

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

// Целевая ориентация 3D-куба, чтобы нужная грань смотрела точно на пользователя
const DICE_FACE_ROTATION: Record<number, { x: number; y: number }> = {
  1: { x: 0, y: 0 },
  2: { x: -90, y: 0 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  5: { x: 90, y: 0 },
  6: { x: 0, y: 180 },
};

const DICE_FACES: Array<{ num: number; transform: string }> = [
  { num: 1, transform: 'rotateY(0deg) translateZ(26px)' },
  { num: 6, transform: 'rotateY(180deg) translateZ(26px)' },
  { num: 3, transform: 'rotateY(90deg) translateZ(26px)' },
  { num: 4, transform: 'rotateY(-90deg) translateZ(26px)' },
  { num: 2, transform: 'rotateX(90deg) translateZ(26px)' },
  { num: 5, transform: 'rotateX(-90deg) translateZ(26px)' },
];

const DICE_INNER_CORE = [
  'rotateY(0deg) translateZ(25px)',
  'rotateY(180deg) translateZ(25px)',
  'rotateY(90deg) translateZ(25px)',
  'rotateY(-90deg) translateZ(25px)',
  'rotateX(90deg) translateZ(25px)',
  'rotateX(-90deg) translateZ(25px)',
];

const COIN_EDGE_SLICES = [-2, -1, 0, 1, 2];

function Dice3D({
  rotX,
  rotY,
  rollKey,
  animate,
  onClick,
}: {
  rotX: number;
  rotY: number;
  rollKey: number;
  animate: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Dice"
      className="relative flex h-16 w-16 shrink-0 cursor-pointer flex-col items-center justify-center focus:outline-hidden"
      style={{ perspective: '280px' }}
    >
      <m.div
        key={rollKey}
        initial={animate && rollKey > 0 ? { y: 0, scale: 1, rotateZ: 0 } : false}
        animate={animate && rollKey > 0 ? { y: [0, -20, 0], scale: [1, 1.1, 1], rotateZ: [0, 14, -6, 0] } : { y: 0, scale: 1, rotateZ: 0 }}
        transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
        className="relative h-[52px] w-[52px]"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <m.div
          animate={{ rotateX: rotX, rotateY: rotY }}
          transition={animate ? { duration: 0.72, ease: [0.18, 0.9, 0.28, 1] } : { duration: 0 }}
          className="relative h-full w-full"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Непрозрачное внутреннее ядро без скруглений — полностью исключает просветы на рёбрах */}
          {DICE_INNER_CORE.map((transform, idx) => (
            <div
              key={`core-${idx}`}
              aria-hidden="true"
              className="absolute inset-0 bg-zinc-300"
              style={{ transform }}
            />
          ))}
          {DICE_FACES.map(({ num, transform }) => (
            <div
              key={num}
              className="absolute inset-0 bg-zinc-100"
              style={{
                transform,
                backfaceVisibility: 'hidden',
                borderRadius: 6,
                boxShadow: 'inset 0 0 0 1px rgba(161,161,170,0.65), inset 0 2px 6px rgba(255,255,255,0.8), inset 0 -3px 6px rgba(0,0,0,0.14)',
              }}
            >
              <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
                {DICE_PIPS[num].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r={num === 1 ? 11.5 : 9}
                    fill={num === 1 ? '#dc2626' : '#18181b'}
                  />
                ))}
              </svg>
            </div>
          ))}
        </m.div>
      </m.div>
      <m.span
        key={`shadow-${rollKey}`}
        aria-hidden="true"
        initial={false}
        animate={animate && rollKey > 0 ? { scaleX: [1, 0.52, 1], opacity: [0.45, 0.16, 0.45] } : { scaleX: 1, opacity: 0.45 }}
        transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
        className="mt-1 h-1.5 w-10 rounded-full bg-black blur-[2px]"
      />
    </button>
  );
}

function Coin3D({
  rotX,
  rollKey,
  animate,
  onClick,
}: {
  rotX: number;
  rollKey: number;
  animate: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Coin"
      className="relative flex h-16 w-16 shrink-0 cursor-pointer flex-col items-center justify-center focus:outline-hidden"
      style={{ perspective: '280px' }}
    >
      <m.div
        key={rollKey}
        initial={animate && rollKey > 0 ? { y: 0, scale: 1, rotateY: 0 } : false}
        animate={animate && rollKey > 0 ? { y: [0, -24, 0], scale: [1, 1.14, 1], rotateY: [0, 18, -10, 0] } : { y: 0, scale: 1, rotateY: 0 }}
        transition={{ duration: 0.82, ease: [0.22, 1, 0.36, 1] }}
        className="relative h-[54px] w-[54px]"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <m.div
          animate={{ rotateX: rotX }}
          transition={animate ? { duration: 0.82, ease: [0.16, 0.9, 0.25, 1] } : { duration: 0 }}
          className="relative h-full w-full"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Реальная металлическая толщина гурта монеты */}
          {COIN_EDGE_SLICES.map((z) => (
            <div
              key={z}
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-amber-700"
              style={{ transform: `translateZ(${z}px)` }}
            />
          ))}
          {/* Орёл */}
          <div
            className="absolute inset-0 flex items-center justify-center rounded-full border-2 border-amber-200/90"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'translateZ(2.5px)',
              background: 'radial-gradient(circle at 30% 25%, #fef08a 0%, #f59e0b 52%, #b45309 100%)',
              boxShadow: 'inset 0 2px 5px rgba(255,255,255,0.65), inset 0 -3px 6px rgba(120,53,15,0.55)',
            }}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-900/30">
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-amber-950/90 drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]" aria-hidden="true">
                <path d="M4 17h16l-1.4-8.5-4.1 3.4L12 6l-2.5 5.9-4.1-3.4L4 17zm1 2.2h14v1.3H5v-1.3z" />
              </svg>
            </span>
          </div>
          {/* Решка */}
          <div
            className="absolute inset-0 flex items-center justify-center rounded-full border-2 border-amber-200/80"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateX(180deg) translateZ(2.5px)',
              background: 'radial-gradient(circle at 30% 25%, #fde68a 0%, #d97706 55%, #92400e 100%)',
              boxShadow: 'inset 0 2px 5px rgba(255,255,255,0.55), inset 0 -3px 6px rgba(120,53,15,0.6)',
            }}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-amber-950/30 text-xl font-black text-amber-950/90 [text-shadow:0_1px_0_rgba(255,255,255,0.4)]">
              1
            </span>
          </div>
        </m.div>
      </m.div>
      <m.span
        key={`shadow-${rollKey}`}
        aria-hidden="true"
        initial={false}
        animate={animate && rollKey > 0 ? { scaleX: [1, 0.42, 1], opacity: [0.45, 0.14, 0.45] } : { scaleX: 1, opacity: 0.45 }}
        transition={{ duration: 0.82, ease: [0.22, 1, 0.36, 1] }}
        className="mt-1 h-1.5 w-10 rounded-full bg-black blur-[2px]"
      />
    </button>
  );
}

function RandomCard({
  config,
  expression,
  lang,
}: {
  config: NonNullable<SearchInstantResult['random']>;
  expression: string;
  lang?: Lang;
}) {
  const { decorative } = useAppearanceMotion();
  const [state, setState] = useState<{
    value: number | null;
    rolling: boolean;
    rollKey: number;
    rotX: number;
    rotY: number;
  }>({
    value: null,
    rolling: false,
    rollKey: 0,
    rotX: 0,
    rotY: 0,
  });
  const timerRef = useRef<number | null>(null);

  const roll = useCallback((animate: boolean) => {
    const next = rollRandomValue(config.min, config.max);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    setState((prev) => {
      if (config.mode === 'dice') {
        const target = DICE_FACE_ROTATION[next] ?? DICE_FACE_ROTATION[1];
        const spinsX = animate ? 360 * 2 : 0;
        const spinsY = animate ? 360 * 2 : 0;
        const baseX = Math.floor(prev.rotX / 360) * 360 + spinsX;
        const baseY = Math.floor(prev.rotY / 360) * 360 + spinsY;
        return {
          value: next,
          rolling: animate,
          rollKey: prev.rollKey + 1,
          rotX: baseX + target.x,
          rotY: baseY + target.y,
        };
      }
      if (config.mode === 'coin') {
        const spins = animate ? 360 * 5 : 0;
        const base = Math.floor(prev.rotX / 360) * 360 + spins;
        return {
          value: next,
          rolling: animate,
          rollKey: prev.rollKey + 1,
          rotX: base + (next === 1 ? 180 : 0),
          rotY: 0,
        };
      }
      return {
        value: next,
        rolling: false,
        rollKey: prev.rollKey + 1,
        rotX: 0,
        rotY: 0,
      };
    });

    if (animate && (config.mode === 'dice' || config.mode === 'coin')) {
      const duration = config.mode === 'coin' ? 800 : 700;
      timerRef.current = window.setTimeout(() => {
        setState((prev) => ({ ...prev, rolling: false }));
        timerRef.current = null;
      }, duration);
    }
  }, [config.max, config.min, config.mode]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    roll(decorative);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [decorative, roll]);

  const display = state.value === null || state.rolling
    ? '…'
    : config.mode === 'coin'
      ? (state.value === 0 ? (lang?.search_coin_heads || 'Орёл') : (lang?.search_coin_tails || 'Решка'))
      : String(state.value);

  return (
    <div className="flex w-full items-center justify-between gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-white">
      <div className="flex min-w-0 items-center gap-3">
        {config.mode === 'dice' ? (
          <Dice3D
            rotX={state.rotX}
            rotY={state.rotY}
            rollKey={state.rollKey}
            animate={decorative}
            onClick={() => roll(decorative)}
          />
        ) : config.mode === 'coin' ? (
          <Coin3D
            rotX={state.rotX}
            rollKey={state.rollKey}
            animate={decorative}
            onClick={() => roll(decorative)}
          />
        ) : null}
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-zinc-400">{expression}</span>
          <span className="text-2xl font-bold tabular-nums text-white lg:text-3xl">{display}</span>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => roll(decorative)}
          className="cursor-pointer rounded-full border border-zinc-600/30 bg-purple-500 px-4 py-2 text-sm font-medium text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95"
        >
          {lang?.search_random_again || 'Ещё раз'}
        </button>
        <CopyIconButton rawValue={display} lang={lang} />
      </div>
    </div>
  );
}

/**
 * Виджет мгновенного ответа:
 * - В выпадающем списке SearchBox (variant="dropdown"): компактная строка результата.
 * - В выдаче поиска (variant="card"): калькулятор, конвертер валют/единиц, часовой пояс, таймер или генератор случайных чисел.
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
    const showEquals = item.kind === 'calc' || item.kind === 'currency' || item.kind === 'unit';
    return (
      <div
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        className="glass-menu [--glass-blur:16px] [--glass-alpha:0.9] flex w-full items-center justify-between gap-3 rounded-3xl border border-zinc-600/30 px-3 py-2 text-white shadow transition-[var(--glass-filter-transition,backdrop-filter),background-color] ease-[ease] duration-300"
      >
        <div className="flex min-w-0 items-baseline gap-3">
          <span className="truncate text-sm text-zinc-400">
            {showEquals ? `${item.expression} =` : item.expression}
          </span>
          <span className="truncate text-base font-bold text-white">{item.result}</span>
        </div>
        {showEquals || item.kind === 'timezone' ? (
          <CopyIconButton rawValue={item.rawResult} lang={lang} onDropdownMouseDown />
        ) : null}
      </div>
    );
  }

  if (item.kind === 'calc') {
    return <FullCalculatorCard initialExpression={item.expression} langCode={langCode} />;
  }

  if (item.kind === 'timezone' && item.timezone) {
    return (
      <TimezoneCard
        iana={item.timezone.iana}
        label={item.timezone.label}
        initialTime={item.result}
        initialSubtitle={item.subtitle}
        lang={lang}
        langCode={langCode}
      />
    );
  }

  if (item.kind === 'timer' && item.timerSeconds) {
    return <TimerCard initialSeconds={item.timerSeconds} lang={lang} />;
  }

  if (item.kind === 'random' && item.random) {
    return <RandomCard config={item.random} expression={item.expression} lang={lang} />;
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
