'use client';

import React, { type CSSProperties, useEffect, useRef } from 'react';
import { normalizeText } from './player-utils';
import { cn } from '../../lib/cn';
import { observeVisibleElement } from '../../lib/observe-visible-element';
import { useAppearanceMotion } from '../../lib/use-appearance';
import type { LyricsLine, LyricsWord } from '../../lib/lrc';

/**
 * Часы для текста песни. Обычно это само аудио, но когда звук идёт на другом устройстве —
 * подставляем часы удалённого воспроизведения: интерфейс у них одинаковый.
 */
export type PulseLyricsClock = {
  addEventListener(type: string, listener: () => void): void;
  currentTime: number;
  paused: boolean;
  removeEventListener(type: string, listener: () => void): void;
};

export type PulseLyricsLine = LyricsLine;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function getActiveLyricState(lines: PulseLyricsLine[], currentTime: number) {
  let activeIndex = -1;

  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].time <= currentTime) {
      activeIndex = index;
      continue;
    }
    break;
  }

  if (activeIndex < 0) {
    return {
      activeIndex: -1,
      progress: 0,
    };
  }

  const currentLine = lines[activeIndex];
  // Та же длительность, что и у заливки слов: строка догорает целиком к моменту смены.
  const duration = getLyricLineDuration(lines, activeIndex);
  const progress = clamp((currentTime - currentLine.time) / duration, 0, 1);

  return {
    activeIndex,
    progress,
  };
}

export function splitLyricText(text: string) {
  let backText = '';
  const mainText = text.replace(/\(([^)]*)\)/g, (_, value: string) => {
    backText += `${value} `;
    return '';
  }).trim();

  return {
    backText: normalizeText(backText),
    mainText: normalizeText(mainText) || '♪',
  };
}

const LYRIC_LINE_TAIL = 0.5;
/** Запас на звучание последнего слова: метка не может стоять позже конца строки. */
const LYRIC_WORD_TAIL = 0.25;
/** Слишком короткое окно слова не показывает заливку — оно проскакивает мгновенно. */
const LYRIC_WORD_MIN_SPAN = 0.05;
/** Окно короче двух кадров rAF: плавная заливка не видна, слово зажигается сразу в своей метке. */
const LYRIC_FLASH_SPAN = 0.04;

/** Та же пара ключ/значение, что и у CSS-переменных в стилях, но без React-типов. */
export type LyricWordVars = Record<string, string | number>;

/** Длительность строки до появления следующей — одна для подсветки и для заливки слов. */
export function getLyricLineDuration(lines: PulseLyricsLine[], index: number): number {
  const line = lines[index];
  if (!line) return 0.1;
  const nextLine = lines[index + 1];
  let end = (nextLine?.time ?? line.time + 4) - LYRIC_LINE_TAIL;
  // Метка слова позже расчётного конца строки: продлеваем строку, иначе последнее слово
  // оказывается за краем прогресса и светится целиком ещё до своей метки.
  for (const word of line.words ?? []) {
    if (typeof word.time === 'number' && word.time + LYRIC_WORD_TAIL > end) end = word.time + LYRIC_WORD_TAIL;
  }
  return Math.max(0.1, end - line.time);
}

/**
 * CSS-переменные заливки слов строки с метками.
 * Окно слова — от его метки до метки следующего слова; слова без своей метки идут по общему
 * времени строки и делят своё окно поровну. Доля заливки = p * a + b: только умножение
 * и сложение, поэтому CSS не делит на переменную и не рискует невалидным calc.
 */
export function getLyricWordVars(times: (number | null)[], lineTime: number, duration: number): LyricWordVars[] {
  // Единая форма переменных: TS не спорит о необязательных ключах, CSS читает только нужные.
  const lineEnd = lineTime + duration;
  // Окна слов в секундах: [начало, конец]. Метка слова — всегда начало его окна.
  const windows: [number, number][] = [];

  let index = 0;
  while (index < times.length) {
    const startTime = times[index];
    let next = index + 1;
    while (next < times.length && times[next] === null) next += 1;
    const spanEnd = next < times.length ? (times[next] as number) : lineEnd;

    if (startTime === null) {
      // Слова без метки: делят промежуток строки до следующей метки поровну.
      const spanStart = index === 0 ? lineTime : lineTime;
      const end = Math.max(spanStart + LYRIC_WORD_MIN_SPAN, spanEnd);
      const count = next - index;
      for (let offset = 0; offset < count; offset += 1) {
        windows.push([
          spanStart + ((end - spanStart) * offset) / count,
          spanStart + ((end - spanStart) * (offset + 1)) / count,
        ]);
      }
    } else {
      windows.push([startTime, Math.max(startTime, spanEnd)]);
    }

    index = next;
  }

  // Окно слова — от его метки до метки следующего. Очень короткое окно («them» между
  // 54.46 и 54.48) короче кадра rAF: плавно его не видно, поэтому такое слово зажигается
  // сразу в своей метке. Последнее слово строки растягивается до её конца, чтобы строка догорала.
  const vars: LyricWordVars[] = [];
  windows.forEach(([startTime, endTime]) => {
    const from = clamp((startTime - lineTime) / duration, 0, 1);
    const to = clamp((endTime - lineTime) / duration, 0, 1);
    // Окно целиком вне строки (метка позже её конца) — слово не должно гореть раньше времени.
    // Строго отрицательное окно — метка за концом строки, тоже не горит.
    if (to - from < -1e-4) {
      vars.push({ '--a': '0', '--b': '0', '--hit': '0' });
      return;
    }
    // Нулевое или очень короткое окно: метки соседних слов совпали или идут вплотную.
    // Плавно такое не показать — слово вспыхивает в своей метке и остаётся белым.
    if (to - from <= 1e-4 || endTime - startTime < LYRIC_FLASH_SPAN) {
      vars.push({ '--hit': `clamp(0, calc((var(--lyric-p, 0) - ${from.toFixed(4)}) * 10000), 1)`, '--a': '0', '--b': '0' });
      return;
    }
    vars.push({ '--a': (1 / (to - from)).toFixed(4), '--b': (-from / (to - from)).toFixed(4), '--hit': '0' });
  });
  return vars;
}

function renderLyricWords(text: string, words: LyricsWord[] | undefined, lineTime: number, duration: number) {
  const timed = words && words.length > 1 ? words : null;
  const tokens = timed ? timed.map((word) => word.text) : text.split(' ').filter(Boolean);
  if (!tokens.length) {
    return <span>{text}</span>;
  }

  // Заливка слов считается в CSS из --lyric-p строки: кадры анимации не трогают React.
  // Со своими метками слово получает --a/--b, без меток — прежние --i/--n.
  const fills = timed ? getLyricWordVars(timed.map((word) => word.time), lineTime, duration) : null;
  return tokens.map((token, tokenIndex) => {
    const wordVars = fills?.[tokenIndex];
    const style = wordVars
      ? (wordVars as CSSProperties)
      : ({ '--i': tokenIndex, '--n': tokens.length } as CSSProperties);
    const isFlash = Boolean(wordVars && wordVars['--hit'] !== '0');
    return (
      <React.Fragment key={`${token}:${tokenIndex}`}>
        <span className="pulse-lyric-word" style={style} data-flash={isFlash ? '' : undefined}>
          {token}
        </span>
        {tokenIndex < tokens.length - 1 ? ' ' : null}
      </React.Fragment>
    );
  });
}

/**
 * В видимой панели: rAF для заливки слов или таймер для смены строк.
 * React обновляется только при смене активной строки.
 */
function useActiveLyric<T extends HTMLElement>(
  audioRef: React.RefObject<PulseLyricsClock | null>,
  lines: PulseLyricsLine[],
  viewportRef: React.RefObject<HTMLElement | null>,
  leaving: boolean,
  initialIndex = -1,
) {
  const { lyrics } = useAppearanceMotion();
  const wordFill = lyrics === 'words';
  const [activeIndex, setActiveIndex] = React.useState(initialIndex);
  const activeLineRef = useRef<T | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    const viewport = viewportRef.current;
    if (!audio || !viewport || leaving || lines.length === 0) return;

    let visible = false;
    let frame: number | null = null;
    let timer: number | null = null;
    let lastIndex = Number.NaN;

    const sync = () => {
      const currentTime = audio.currentTime;
      const { activeIndex: nextIndex, progress } = getActiveLyricState(lines, currentTime);
      const changed = nextIndex !== lastIndex;
      if (changed) {
        lastIndex = nextIndex;
        setActiveIndex(nextIndex);
      }
      if (wordFill) activeLineRef.current?.style.setProperty('--lyric-p', progress.toFixed(4));
      return { changed, untilNextLine: ((lines[nextIndex + 1]?.time ?? Infinity) - currentTime) * 1000 };
    };

    const cancel = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (timer !== null) window.clearTimeout(timer);
      frame = null;
      timer = null;
    };

    const tick = () => {
      frame = null;
      timer = null;
      if (!visible || document.hidden) return;
      const { changed, untilNextLine } = sync();
      if (wordFill) {
        // На паузе нужен ещё кадр, если React только что переставил ref на новую строку.
        if (!audio.paused || changed) frame = requestAnimationFrame(tick);
      } else if (!audio.paused) {
        // Проверяем часы периодически даже вдали от границы (буферизация, другой темп или удалённый плеер).
        timer = window.setTimeout(tick, clamp(untilNextLine, 16, 200));
      }
    };

    const refresh = () => {
      cancel();
      if (!visible || document.hidden) return;
      if (wordFill) frame = requestAnimationFrame(tick);
      else timer = window.setTimeout(tick, 0);
    };

    const stopObserving = observeVisibleElement(viewport, (nextVisible) => {
      if (nextVisible === visible) return;
      visible = nextVisible;
      refresh();
    });
    const events = ['play', 'pause', 'ended', 'seeked'] as const;
    events.forEach((event) => audio.addEventListener(event, refresh));

    return () => {
      cancel();
      stopObserving();
      events.forEach((event) => audio.removeEventListener(event, refresh));
    };
  }, [audioRef, lines, leaving, viewportRef, wordFill]);

  return { activeIndex, activeLineRef, wordFill };
}

/** Mobile overlay lyrics displayed on top of artwork. */
export function PulseLyricsMobile({
  audioRef,
  expandLabel,
  leaving = false,
  lines,
  onExpand,
}: {
  audioRef: React.RefObject<PulseLyricsClock | null>;
  expandLabel: string;
  leaving?: boolean;
  lines: PulseLyricsLine[];
  onExpand: (activeIndex: number) => void;
}) {
  const viewportRef = useRef<HTMLButtonElement>(null);
  const { activeIndex, activeLineRef, wordFill } = useActiveLyric<HTMLSpanElement>(audioRef, lines, viewportRef, leaving);
  const activeLine = activeIndex >= 0 ? lines[activeIndex] : undefined;
  const lyric = activeLine ? splitLyricText(activeLine.text) : null;
  const mainText = lyric?.mainText || '♪';
  const backText = lyric?.backText || '';
  const duration = wordFill ? getLyricLineDuration(lines, activeIndex) : 0;
  // Слова с метками идут в общий текст, только если у строки нет вокальных скобок: их мы показываем отдельно.
  const timedWords = activeLine?.words && !activeLine.text.includes('(') ? activeLine.words : undefined;

  // Подложку с блюром держит родитель: при смене режима она не мигает, меняется только контент.
  return (
    <button
      type="button"
      ref={viewportRef}
      onClick={() => onExpand(activeIndex)}
      aria-label={expandLabel}
      data-tip={expandLabel}
      className={cn(
        'absolute inset-0 flex cursor-pointer flex-col items-center justify-center p-3 text-left',
        leaving ? 'pulse-lyrics-line-out pointer-events-none' : 'pulse-lyrics-line-in',
      )}
    >
      <div className="relative flex min-h-[140px] w-full flex-col items-center justify-center text-center text-zinc-100 drop-shadow-lg">
        <div key={`lyric-${activeIndex}-${mainText}`} className="pulse-mobile-lyric-enter flex flex-col items-center justify-center px-3">
          <span
            ref={activeLineRef}
            className={cn('pulse-lyric-line is-active block text-2xl font-bold leading-tight', timedWords && 'pulse-lyric-timed')}
          >
            {wordFill ? renderLyricWords(mainText, timedWords, activeLine?.time ?? 0, duration) : mainText}
          </span>
          {backText ? (
            <span className="mt-3 block text-sm font-semibold text-white/60">
              ({backText})
            </span>
          ) : null}
        </div>
      </div>

      <span className="absolute bottom-3 flex items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-3 py-1.5 text-xs text-zinc-300">
        {expandLabel}
      </span>
    </button>
  );
}

const PulseLyricLine = React.memo(
  React.forwardRef<HTMLButtonElement, {
    className?: string;
    duration: number;
    isActive: boolean;
    line: PulseLyricsLine;
    onSeek: (time: number) => void;
    style?: CSSProperties;
    wordFill: boolean;
  }>(function PulseLyricLine({ className, duration, isActive, line, onSeek, style, wordFill }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        onClick={() => onSeek(line.time)}
        className={cn(
          'pulse-lyric-line block cursor-pointer py-1.5 text-center text-white/40 duration-300',
          isActive && 'is-active scale-[1.03] text-white',
          !isActive && 'hover:text-white/70',
          line.words && 'pulse-lyric-timed',
          className,
        )}
        style={{
          ...style,
          textShadow: isActive ? '0 0 18px rgba(255,255,255,0.2)' : undefined,
          transformOrigin: 'center',
        }}
      >
        {wordFill ? renderLyricWords(line.text, line.words, line.time, duration) : line.text}
      </button>
    );
  }),
  (prevProps, nextProps) => prevProps.isActive === nextProps.isActive
    && prevProps.line === nextProps.line
    && prevProps.duration === nextProps.duration
    && prevProps.wordFill === nextProps.wordFill,
);

/** Автопрокрутка к активной строке с паузой, пока пользователь листает сам. */
function useLyricsAutoScroll(
  activeIndex: number,
  activeLineRef: React.RefObject<HTMLElement | null>,
  containerRef: React.RefObject<HTMLDivElement | null>,
) {
  const userScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<number | null>(null);
  const hasPositionedRef = useRef(false);

  // Layout-эффект и мгновенная первая прокрутка: список появляется уже на текущей строке,
  // без проезда от начала через весь текст.
  React.useLayoutEffect(() => {
    if (!containerRef.current || !activeLineRef.current || userScrollingRef.current) return;

    const container = containerRef.current;
    const activeLine = activeLineRef.current;
    const targetTop = activeLine.offsetTop - container.clientHeight / 2 + activeLine.clientHeight / 2;

    container.scrollTo({
      behavior: hasPositionedRef.current ? 'smooth' : 'auto',
      top: Math.max(0, targetTop),
    });
    hasPositionedRef.current = true;
  }, [activeIndex, activeLineRef, containerRef]);

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current !== null) {
        window.clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const handleUserScroll = () => {
    userScrollingRef.current = true;

    if (scrollTimeoutRef.current !== null) {
      window.clearTimeout(scrollTimeoutRef.current);
    }

    scrollTimeoutRef.current = window.setTimeout(() => {
      userScrollingRef.current = false;
      scrollTimeoutRef.current = null;
    }, 3000);
  };

  return handleUserScroll;
}

const SHEET_STAGGER_RADIUS = 8;
const SHEET_STAGGER_STEP_MS = 40;

/** Полный текст на телефоне: список всех строк с перемоткой по тапу. */
export function PulseLyricsMobileSheet({
  audioRef,
  initialIndex = -1,
  leaving = false,
  lines,
  onSeek,
}: {
  audioRef: React.RefObject<PulseLyricsClock | null>;
  initialIndex?: number;
  leaving?: boolean;
  lines: PulseLyricsLine[];
  onSeek: (time: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { activeIndex, activeLineRef, wordFill } = useActiveLyric<HTMLButtonElement>(audioRef, lines, containerRef, leaving, initialIndex);
  const handleUserScroll = useLyricsAutoScroll(activeIndex, activeLineRef, containerRef);
  // Точка, от которой «раскрывается» список, фиксируется при монтировании.
  const [expandOrigin] = React.useState(() => Math.max(initialIndex, 0));

  // Маска только на прокручиваемом тексте; подложку с блюром держит родитель.
  return (
    <div
      ref={containerRef}
      onWheel={handleUserScroll}
      onTouchMove={handleUserScroll}
      className={cn(
        'viewport pulse-lyrics-fade absolute inset-0 flex flex-col gap-3 overflow-y-auto overflow-x-hidden px-3 py-24 text-center text-xl font-bold',
        leaving ? 'pulse-lyrics-sheet-out pointer-events-none' : 'pulse-lyrics-line-in',
      )}
    >
      {lines.map((line, lineIndex) => {
        const isActive = lineIndex === activeIndex;
        const distance = Math.abs(lineIndex - expandOrigin);
        // Текущая строка уже на месте — вокруг неё мягко проявляется контекст. Дальние за краем не анимируем.
        const fadesIn = distance > 0 && distance <= SHEET_STAGGER_RADIUS;

        return (
          <PulseLyricLine
            key={`${line.time}:${lineIndex}`}
            ref={isActive ? activeLineRef : null}
            className={fadesIn ? 'pulse-lyrics-context-in' : undefined}
            style={fadesIn ? ({ '--d': `${distance * SHEET_STAGGER_STEP_MS}ms` } as CSSProperties) : undefined}
            duration={wordFill ? getLyricLineDuration(lines, lineIndex) : 0}
            isActive={isActive}
            line={line}
            onSeek={onSeek}
            wordFill={wordFill}
          />
        );
      })}
    </div>
  );
}

/** Desktop side panel synchronized lyrics. */
export function PulseLyricsDesktop({
  audioRef,
  leaving = false,
  lines,
  onSeek,
  widthClassName = 'lg:w-[420px] xl:w-[480px] 2xl:w-[540px]',
}: {
  audioRef: React.RefObject<PulseLyricsClock | null>;
  leaving?: boolean;
  lines: PulseLyricsLine[];
  onSeek: (time: number) => void;
  /** Ширина панели; предпросмотр в Creators растягивает её на карточку. */
  widthClassName?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { activeIndex, activeLineRef, wordFill } = useActiveLyric<HTMLButtonElement>(audioRef, lines, containerRef, leaving);
  const handleUserScroll = useLyricsAutoScroll(activeIndex, activeLineRef, containerRef);

  return (
    <div
      className={cn(
        'flex h-full shrink-0',
        widthClassName,
        leaving ? 'pulse-lyrics-panel-out pointer-events-none' : 'pulse-lyrics-panel-in',
      )}
    >
      <div className="relative h-full w-full">
        <div
          ref={containerRef}
          onWheel={handleUserScroll}
          onTouchMove={handleUserScroll}
          className="viewport pulse-lyrics-fade flex h-full w-full flex-col gap-3 overflow-y-auto overflow-x-hidden px-3 py-32 text-center text-2xl font-bold leading-tight lg:gap-6 lg:text-[clamp(1.875rem,2.3vw,2.75rem)]"
        >
          {lines.map((line, lineIndex) => {
            const isActive = lineIndex === activeIndex;

            return (
              <PulseLyricLine
                key={`${line.time}:${lineIndex}`}
                ref={isActive ? activeLineRef : null}
                duration={wordFill ? getLyricLineDuration(lines, lineIndex) : 0}
                isActive={isActive}
                line={line}
                onSeek={onSeek}
                wordFill={wordFill}
              />
            );
          })}
          <div className="h-[45vh] shrink-0"></div>
        </div>
      </div>
    </div>
  );
}

/**
 * Текст без тайм-кодов: целиком, без подсветки и перемотки — строки не к чему привязать.
 * На телефоне показывается только списком (одну «текущую» строку не определить).
 */
export function PulseLyricsPlain({
  label,
  leaving = false,
  lines,
  variant,
  widthClassName = 'lg:w-[420px] xl:w-[480px] 2xl:w-[540px]',
}: {
  label: string;
  leaving?: boolean;
  lines: PulseLyricsLine[];
  variant: 'desktop' | 'mobile';
  /** Ширина панели на десктопе; предпросмотр в Creators растягивает её на карточку. */
  widthClassName?: string;
}) {
  const list = (
    <div
      className={cn(
        'viewport pulse-lyrics-fade flex flex-col items-center gap-3 overflow-y-auto overflow-x-hidden px-3 text-center font-semibold leading-snug text-white/80',
        variant === 'desktop' ? 'h-full w-full py-32 text-xl lg:text-[clamp(1.5rem,1.8vw,2.25rem)]' : 'absolute inset-0 py-24 text-lg',
        variant === 'mobile' && (leaving ? 'pulse-lyrics-sheet-out pointer-events-none' : 'pulse-lyrics-line-in'),
      )}
    >
      <span className="shrink-0 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-3 py-1.5 text-xs font-normal text-zinc-400">
        {label}
      </span>
      {lines.map((line, lineIndex) => (
        <p key={`${lineIndex}:${line.text}`} className="w-full break-words">
          {line.text}
        </p>
      ))}
    </div>
  );

  if (variant === 'mobile') return list;

  return (
    <div
      className={cn(
        'flex h-full shrink-0',
        widthClassName,
        leaving ? 'pulse-lyrics-panel-out pointer-events-none' : 'pulse-lyrics-panel-in',
      )}
    >
      <div className="relative h-full w-full">{list}</div>
    </div>
  );
}
