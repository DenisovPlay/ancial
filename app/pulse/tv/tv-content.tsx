'use client';

import { useEffect, useRef, useState } from 'react';
import { isSyncedLyrics, type LyricsLine } from '../../lib/lrc';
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
  trackKey?: string;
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
    window.__ZYPO_TV_UPDATE__ = (payload: PulseTvState) => {
      if (!payload || typeof payload !== 'object') return;
      setState((prev) => {
        const next: PulseTvState = {
          ...prev,
          ...payload,
          lines: Array.isArray(payload.lines) ? payload.lines : prev.lines,
        };
        clockRef.current?.sync(
          typeof next.currentTime === 'number' ? next.currentTime : 0,
          Boolean(next.isPlaying),
          typeof next.rate === 'number' ? next.rate : 1,
        );
        return next;
      });
    };

    if (window.__ZYPO_TV_PENDING__) {
      window.__ZYPO_TV_UPDATE__(window.__ZYPO_TV_PENDING__);
      delete window.__ZYPO_TV_PENDING__;
    }

    window.__ZYPO_TV_TICK__ = (time: number, isPlaying: boolean, duration: number, rate = 1) => {
      clockRef.current?.sync(time, isPlaying, rate);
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
  }, []);

  // Плавное обновление индикатора прогресса без лишних ререндеров текста (текст сам крутится по rAF от clockRef).
  useEffect(() => {
    const update = () => {
      const t = clockRef.current?.currentTime ?? 0;
      setDisplayTime(t);
    };
    update();
    if (!state.isPlaying) return undefined;
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [state.isPlaying, state.trackKey]);

  const artwork = state.artwork || '';
  const tint = usePulseTint(artwork, null);
  const lines = state.lines ?? [];
  const hasLyrics = state.lyricsEnabled !== false && lines.length > 0;
  const lyricsSynced = isSyncedLyrics(lines);
  const duration = state.duration && state.duration > 0 ? state.duration : 0;
  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-[200] flex h-screen w-screen items-center justify-center overflow-hidden bg-black text-white select-none">
      {/* Глубокий размытый фон обложки — как на большом экране */}
      {artwork ? (
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-24 scale-125 opacity-35 blur-3xl transition-opacity duration-700"
          style={{
            backgroundImage: `url("${artwork}")`,
            backgroundPosition: 'center',
            backgroundSize: 'cover',
          }}
        />
      ) : null}

      {/* Фирменный tint-слой поверх обложки (идентичен PulsePlayerFull) */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 transition-colors duration-700"
        style={{
          backgroundColor: tint ? `color-mix(in srgb, ${tint} 42%, rgba(0,0,0,0.55))` : 'rgba(9,9,11,0.85)',
        }}
      />

      {/* Контент: обложка + инфо слева (или по центру без текста), синхронизированный текст справа */}
      <div className="relative z-10 flex h-full w-full flex-row items-center justify-center gap-12 px-12 py-12 lg:px-20">
        <div
          className={cn(
            'flex shrink-0 flex-col items-center transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]',
            hasLyrics ? 'w-[min(clamp(300px,28vw,460px),calc(100vh-14rem))] items-start' : 'w-[min(clamp(340px,36vw,520px),calc(100vh-14rem))] items-center text-center',
          )}
        >
          <div
            className={cn(
              'relative aspect-square w-full overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 shadow-2xl shadow-black/70 transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)]',
              state.isPlaying ? 'scale-100' : 'scale-[0.94] opacity-90',
            )}
          >
            <PulseCoverImage
              src={artwork}
              alt={state.title || ''}
              sizes={PULSE_COVER_IMAGE_SIZES.playerFull}
              className="h-full w-full object-cover"
            />
          </div>

          <div className={cn('mt-6 flex w-full flex-col gap-1', hasLyrics ? 'items-start' : 'items-center')}>
            <h1 className="w-full truncate text-3xl font-bold tracking-tight text-white">
              {state.title || 'Zypo Pulse'}
            </h1>
            {state.artist ? (
              <p className="w-full truncate text-xl font-medium text-white/65">
                {state.artist}
              </p>
            ) : null}
          </div>

          {/* Только полоса прогресса и время — никаких кнопок */}
          {duration > 0 ? (
            <div className="mt-5 flex w-full flex-col gap-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-white/90 transition-[width] duration-200 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex w-full justify-between text-xs font-medium tabular-nums text-white/50">
                <span>{formatClockTime(displayTime)}</span>
                <span>{formatClockTime(duration)}</span>
              </div>
            </div>
          ) : null}
        </div>

        {hasLyrics ? (
          <div className="flex h-full min-w-0 flex-1 items-center justify-end overflow-hidden pl-6">
            {lyricsSynced ? (
              <PulseLyricsDesktop
                audioRef={clockRef}
                lines={lines}
                onSeek={() => {}}
                widthClassName="w-full max-w-[960px]"
              />
            ) : (
              <PulseLyricsPlain
                label=""
                lines={lines}
                variant="desktop"
                widthClassName="w-full max-w-[960px]"
              />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
