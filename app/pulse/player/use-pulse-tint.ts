'use client';

import type { CSSProperties } from 'react';

import { useAppearanceMotion } from '../../lib/use-appearance';
import { getPulseMoodColor } from '../mood-color';
import { useCoverColorState } from './cover-color';
import { FALLBACK_TRACK_IMAGE, getPlayerTrackArtwork } from './player-utils';
import type { PulseTrack } from '../../context/PulsePlayerContext';

/**
 * Цвет подкраски Pulse по настройке «Цвет Pulse» (Интерфейс → Анимации): обложка, настроение или ничего.
 * null — подкрашивать нечем (выключено или цвет обложки ещё считается).
 */
export function usePulseTint(artwork: string | null | undefined, mood: string | null | undefined): string | null {
  const { pulseColor } = useAppearanceMotion();
  const { color, failed } = useCoverColorState(artwork, pulseColor === 'cover' && Boolean(artwork), FALLBACK_TRACK_IMAGE);
  if (pulseColor === 'cover') return failed ? getPulseMoodColor(mood) : color;
  if (pulseColor === 'mood') return getPulseMoodColor(mood);
  return null;
}

export interface PulseLayerTint {
  className: string;
  /** Цвет обложки (CSS), если подкраска по обложке и цвет достался; иначе null. */
  color: string | null;
  mode: 'cover' | 'mood' | 'off';
  /** Общий исходный цвет подложки и её акцентов, до применения прозрачности. */
  tone: string | null;
  style: CSSProperties | undefined;
}

/**
 * Прозрачный цветной слой под блоком Pulse (страница, Вейв). По настроению — прежние цвета Tailwind,
 * по обложке — тот же слой цветом обложки (плавно: transition-colors у слоя). Нет трека — розовый Pulse.
 */
export function usePulseLayerTint(artwork: string | null | undefined, mood: string | null | undefined, hasTrack: boolean): PulseLayerTint {
  const { pulseColor } = useAppearanceMotion();
  const { color, failed } = useCoverColorState(artwork, pulseColor === 'cover' && hasTrack, FALLBACK_TRACK_IMAGE);
  if (pulseColor === 'off') return { className: '', color: null, mode: 'off', tone: null, style: undefined };
  if (pulseColor === 'cover' && hasTrack && !failed) {
    return { className: '', color, mode: 'cover', tone: color, style: color ? { backgroundColor: `color-mix(in srgb, ${color} 35%, transparent)` } : undefined };
  }
  const tone = getPulseMoodColor(mood);
  return {
    className: 'bg-[color-mix(in_oklab,var(--pulse-mood-tone)_25%,transparent)]',
    color: null,
    mode: 'mood',
    tone,
    style: { '--pulse-mood-tone': tone } as CSSProperties,
  };
}

/** Фон страниц Pulse под играющий трек. */
export function usePulsePageTint(track: PulseTrack | null | undefined): PulseLayerTint {
  return usePulseLayerTint(track ? getPlayerTrackArtwork(track) : null, track?.mood, Boolean(track));
}
