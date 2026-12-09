'use client';

import type { CSSProperties } from 'react';

import Icon from '../../components/svg-icon';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { cn } from '../../lib/cn';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../pulse-image';
import { getPlayerTrackArtwork } from './player-utils';
import { usePulseTint } from './use-pulse-tint';

// Как NavItem в пилюле навигации: круг 56px, иконка 32px, hover — zinc-700.
const RAIL_BUTTON = 'flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent p-1 duration-300 hover:border-zinc-600/30 hover:bg-zinc-700/95 active:scale-95';

/** ПК, мессенджер: вертикальный мини-плеер под навигацией — обложка (открыть плеер), назад, play, вперёд. */
export function PulsePlayerRail({ top, active }: { top: number; active: boolean }) {
  const { currentTrackObj, isOpen, isPlaying, mode, setMode, togglePlay } = usePulsePlayer();
  const artwork = currentTrackObj ? getPlayerTrackArtwork(currentTrackObj) : '';
  const tint = usePulseTint(artwork, currentTrackObj?.mood);
  const visible = Boolean(isOpen && currentTrackObj && mode !== 'full' && top > 0 && active);

  return (
    <div
      className={cn(
        // Выезжает из-под пилюли навигации (она выше по z) и уходит под неё же — при старте трека и выходе из full.
        'pulse-player-mini-host fixed left-3 z-[49] hidden origin-top flex-col items-center gap-1 rounded-full border border-zinc-600/30 p-1 transition-[translate,scale,opacity] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none starting:-translate-y-[calc(100%_+_12px)] starting:scale-90 starting:opacity-0 lg:flex',
        visible ? 'translate-y-0 scale-100 opacity-100 duration-500' : 'pointer-events-none -translate-y-[calc(100%_+_12px)] scale-90 opacity-0 duration-300',
      )}
      style={{ top }}
    >
      <div className="glass-nav absolute inset-0 z-[-1] rounded-full" />
      <span className="pointer-events-none absolute inset-0 z-[-1] rounded-full opacity-50 duration-500" style={{ backgroundColor: tint ?? 'transparent' }} />

      <button type="button" onClick={() => setMode('full')} className="group relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-full active:scale-95">
        {artwork ? <PulseCoverImage alt="" className="rounded-full" sizes={PULSE_COVER_IMAGE_SIZES.miniPlayer} src={artwork} /> : null}
        <span className="absolute inset-0 flex items-center justify-center bg-zinc-900/80 opacity-0 duration-300 group-hover:opacity-100">
          <Icon name="IC-full-mode" className="h-6 w-6 fill-white" />
        </span>
      </button>

      <button type="button" onClick={() => window.prevplaylisttrack?.()} className={RAIL_BUTTON}>
        <Icon name="IC-moveback" className="h-8 w-8 fill-white" />
      </button>

      <button
        type="button"
        onClick={togglePlay}
        className="flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-[var(--play-tint,var(--color-zinc-700))] p-1 duration-300 hover:brightness-110 active:scale-95"
        style={{ '--play-tint': tint ?? undefined } as CSSProperties}
      >
        <Icon name={isPlaying ? 'IC-pause' : 'IC-play'} className="h-8 w-8 fill-white" />
      </button>

      <button type="button" onClick={() => window.nextplaylisttrack?.()} className={RAIL_BUTTON}>
        <Icon name="IC-moveforward" className="h-8 w-8 fill-white" />
      </button>
    </div>
  );
}
