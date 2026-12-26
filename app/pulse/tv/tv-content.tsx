'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { useMotionReady } from '../../components/motion-provider';
import styles from './tv.module.css';
import { isSyncedLyrics, type LyricsLine } from '../../lib/lrc';
import { PulseLogo } from '../pulse-components';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../pulse-image';
import { PulseLyricsDesktop, PulseLyricsPlain, type PulseLyricsClock } from '../player/pulse-lyrics';
import { cn } from '../player/player-utils';
import { usePulseTint } from '../player/use-pulse-tint';

function formatClockTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export type PulseTvState = {
  visible?: boolean;
  remote?: boolean;
  sentAt?: number;
  trackKey?: string;
  sourceLabel?: string;
  title?: string;
  artist?: string;
  artwork?: string;
  lines?: LyricsLine[];
  lyricsEnabled?: boolean;
  isPlaying?: boolean;
  currentTime?: number;
  duration?: number;
  rate?: number;
};

type TvClock = PulseLyricsClock & {
  sync: (time: number, playing: boolean, rate: number) => void;
};

function createTvClock(): TvClock {
  let baseTime = 0;
  let baseWallMs = 0;
  let playing = false;
  let rate = 1;
  const listeners = new Map<string, Set<() => void>>();

  const emit = (type: string) => {
    listeners.get(type)?.forEach((fn) => fn());
  };

  return {
    get currentTime() {
      if (!playing || !baseWallMs) return baseTime;
      const elapsed = Math.max(0, (performance.now() - baseWallMs) / 1000);
      return baseTime + elapsed * rate;
    },
    get paused() {
      return !playing;
    },
    addEventListener(type: string, listener: () => void) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener);
    },
    sync(time: number, nextPlaying: boolean, nextRate: number) {
      const wasPlaying = playing;
      const prevTime = this.currentTime;
      baseTime = Number.isFinite(time) && time >= 0 ? time : 0;
      baseWallMs = performance.now();
      playing = nextPlaying;
      rate = Number.isFinite(nextRate) && nextRate > 0 ? nextRate : 1;

      if (Math.abs(baseTime - prevTime) > 0.35) {
        emit('seeked');
      }
      if (wasPlaying !== playing) {
        emit(playing ? 'play' : 'pause');
      }
      emit('timeupdate');
    },
  };
}

declare global {
  interface Window {
    __ZYPO_TV_PENDING__?: PulseTvState;
    __ZYPO_TV_UPDATE__?: (payload: PulseTvState) => void;
    __ZYPO_TV_TICK__?: (time: number, isPlaying: boolean, duration: number, rate?: number) => void;
  }
}

/**
 * Экран Pulse для внешнего дисплея (AirPlay Screen Mirroring / HDMI на iOS):
 * все визуальные эффекты полного плеера (tint, размытый фон обложки, синхронизированный караоке-текст),
 * но полностью без кнопок — только обложка, название/артист, полоса прогресса и текст.
 */
export default function PulseTvContent() {
  const [state, setState] = useState<PulseTvState>({
    title: '',
    artist: '',
    artwork: '',
    lines: [],
    lyricsEnabled: true,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    rate: 1,
  });

  const [displayTime, setDisplayTime] = useState(0);
  const [clock] = useState<TvClock>(() => createTvClock());
  const clockRef = useRef<TvClock | null>(clock);

  useEffect(() => {
    let remote = false;
    window.__ZYPO_TV_UPDATE__ = (payload: PulseTvState) => {
      if (!payload || typeof payload !== 'object') return;
      remote = payload.remote ?? remote;
      const elapsed = remote && payload.isPlaying && payload.sentAt
        ? Math.max(0, Date.now() - payload.sentAt) / 1000 : 0;
      const position = (payload.currentTime ?? clock.currentTime) + elapsed;
      const duration = payload.duration ?? 0;
      const ended = duration > 0 && position >= duration;
      const time = ended ? duration : position;
      const playing = !ended && (payload.isPlaying ?? !clock.paused);
      clock.sync(time, playing, payload.rate ?? 1);
      setDisplayTime(time);
      setState((prev) => {
        const changed = payload.trackKey !== undefined && payload.trackKey !== prev.trackKey;
        return {
          ...prev,
          ...payload,
          isPlaying: playing,
          lines: Array.isArray(payload.lines) ? payload.lines : changed ? [] : prev.lines,
        };
      });
    };

    if (window.__ZYPO_TV_PENDING__) {
      window.__ZYPO_TV_UPDATE__(window.__ZYPO_TV_PENDING__);
      delete window.__ZYPO_TV_PENDING__;
    }

    window.__ZYPO_TV_TICK__ = (time: number, isPlaying: boolean, duration: number, rate = 1) => {
      // AVPlayer на iPhone может прислать последний тик после передачи звука другому устройству.
      if (remote) return;
      clock.sync(time, isPlaying, rate);
      if (!isPlaying) setDisplayTime(time);
      setState((prev) => {
        if (prev.isPlaying === isPlaying && Math.abs((prev.duration ?? 0) - duration) < 0.25) {
          return prev;
        }
        return { ...prev, isPlaying, duration, rate };
      });
    };

    return () => {
      delete window.__ZYPO_TV_UPDATE__;
      delete window.__ZYPO_TV_TICK__;
    };
  }, [clock]);

  // Плавное обновление индикатора прогресса без лишних ререндеров текста (текст сам крутится по rAF от clockRef).
  useEffect(() => {
    const update = () => {
      const time = clock.currentTime;
      if (state.duration && state.duration > 0 && time >= state.duration) {
        clock.sync(state.duration, false, 1);
        setDisplayTime(state.duration);
        setState((prev) => prev.isPlaying ? { ...prev, isPlaying: false } : prev);
        return;
      }
      setDisplayTime(time);
    };
    if (!state.isPlaying) return undefined;
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [clock, state.duration, state.isPlaying, state.trackKey]);

  const reducedMotion = useReducedMotion();
  const animate = useMotionReady() && !reducedMotion;
  const trackKey = state.trackKey || JSON.stringify([state.artist, state.title]);
  const artwork = state.artwork || '';
  const tint = usePulseTint(artwork, null);
  const lines = state.lines ?? [];
  const hasLyrics = state.lyricsEnabled !== false && lines.length > 0;
  const lyricsSynced = isSyncedLyrics(lines);
  const duration = state.duration && state.duration > 0 ? state.duration : 0;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-[200] flex h-screen w-screen items-center justify-center overflow-hidden bg-black text-white select-none">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" data-playing={!!state.isPlaying}>
        <AnimatePresence initial={false}>
          {artwork && (
            <m.div
              key={artwork}
              className="absolute inset-0"
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: animate ? 1.2 : 0 }}
            >
              <div className={styles.light} style={{ backgroundImage: `url("${artwork}")` }} />
              <div className={styles.reflection} style={{ backgroundImage: `url("${artwork}")` }} />
            </m.div>
          )}
        </AnimatePresence>
        <div className={styles.glow} style={{ color: tint ?? 'transparent' }} />
        <div className={styles.shade} style={{ backgroundColor: tint ? `color-mix(in srgb, ${tint} 24%, transparent)` : 'transparent' }} />
      </div>

      <div className="absolute top-6 left-12 z-20 flex max-w-[42vw] items-center gap-3 lg:left-18">
        <PulseLogo className="h-auto w-[clamp(5rem,9vw,12rem)]" />
        <span
          key={state.sourceLabel}
          className="motion-safe:animate-opacity-fade-in truncate text-[clamp(1rem,1.8vw,2.25rem)] leading-tight font-semibold tracking-tight text-white/85"
        >
          {state.sourceLabel}
        </span>
      </div>

      <AnimatePresence initial={false}>
        <m.div
          key={trackKey}
          className="absolute inset-x-0 top-12 bottom-0 z-10 flex items-center justify-center gap-12 px-12 py-6 lg:px-18"
          initial={animate ? { opacity: 0, scale: 0.975 } : false}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: animate ? 1.015 : 1, transition: { duration: animate ? 0.3 : 0 } }}
          transition={{ duration: animate ? 0.54 : 0, ease: [0.22, 1, 0.36, 1], delay: animate ? 0.12 : 0 }}
        >
          <m.div
            layout={animate}
            layoutDependency={hasLyrics}
            transition={{ layout: { duration: 0.54, ease: [0.32, 0.72, 0, 1] } }}
            className={cn(styles.album, 'flex shrink-0 flex-col items-center', !hasLyrics && 'text-center')}
            data-lyrics={hasLyrics}
          >
            <div
              className={cn(
                'relative aspect-square w-full overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900 shadow-2xl shadow-black/70 transition-[opacity,scale,transform] duration-300 motion-reduce:transition-none',
                !state.isPlaying && 'motion-safe:scale-[0.96] opacity-90',
              )}
            >
              <PulseCoverImage
                src={artwork}
                alt={state.title || ''}
                sizes={PULSE_COVER_IMAGE_SIZES.playerFull}
                className="h-full w-full object-cover"
              />
            </div>

            <div className={cn('mt-6 flex w-full flex-col', hasLyrics ? 'items-start' : 'items-center')}>
              <h1 className="w-full truncate text-[clamp(1.5rem,3vw,3.75rem)] leading-tight font-bold tracking-tight text-white">
                {state.title || 'Zypo Pulse'}
              </h1>
              {state.artist ? (
                <p className="w-full truncate text-[clamp(1.25rem,2vw,2.5rem)] leading-tight font-medium text-white/65">
                  {state.artist}
                </p>
              ) : null}
            </div>

            {/* Только полоса прогресса и время — никаких кнопок */}
            {duration > 0 ? (
              <div className="mt-3 flex w-full flex-col gap-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-white/90 motion-safe:transition-transform duration-300 ease-linear"
                    style={{ transform: `translateX(${progressPct - 100}%)` }}
                  />
                </div>
                <div className="flex w-full justify-between text-[clamp(0.875rem,1.2vw,1.5rem)] font-medium tabular-nums text-white/50">
                  <span>{formatClockTime(displayTime)}</span>
                  <span>{formatClockTime(duration)}</span>
                </div>
              </div>
            ) : null}
          </m.div>

          {hasLyrics ? (
            <div className={cn(styles.lyrics, 'flex h-full min-w-0 flex-1 items-center justify-center overflow-hidden')}>
              {lyricsSynced ? (
                <PulseLyricsDesktop
                  audioRef={clockRef}
                  lines={lines}
                  onSeek={() => {}}
                  widthClassName="w-full"
                />
              ) : (
                <PulseLyricsPlain
                  label=""
                  lines={lines}
                  variant="desktop"
                  widthClassName="w-full"
                />
              )}
            </div>
          ) : null}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
