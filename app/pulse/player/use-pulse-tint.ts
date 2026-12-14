'use client';

import type { CSSProperties } from 'react';

import { useAppearanceMotion } from '../../lib/use-appearance';
import { getPulseMoodColor } from '../mood-color';
import { getPulseBackgroundColorByMood } from '../pulse-components';
import { useCoverColorState } from './cover-color';
import { FALLBACK_TRACK_IMAGE, getPlayerTrackArtwork } from './player-utils';
import type { PulseTrack } from '../../context/PulsePlayerContext';

/**
 * Цвет подкраски Pulse по настройке «Цвет Pulse» (Интерфейс → Анимации): обложка, настроение или ничего.
 * null — подкрашивать нечем (выключено или цвет обложки ещё считается).
 */
export function usePulseTint(artwork: string | null | undefined, mood: string | null | undefined): string | null {
  const { pulseColor } = useAppearanceMotion();
  const { color, failed } = useCoverColorState(artwork, pulseColor === 'cover');
  const needFallbackCover = pulseColor === 'cover' && failed && !color && artwork !== FALLBACK_TRACK_IMAGE;
  const fallbackCover = useCoverColorState(FALLBACK_TRACK_IMAGE, needFallbackCover);
  // Обложка не загрузилась (или её нет) — берём цвет фоллбэк-обложки, чтобы плеер совпадал с тем, что на экране.
  if (pulseColor === 'cover') return color ?? (failed ? (fallbackCover.color ?? (fallbackCover.failed ? getPulseMoodColor(mood) : null)) : null);
  if (pulseColor === 'mood') return getPulseMoodColor(mood);
  return null;
}

export interface PulseLayerTint {
  className: string;
  /** Цвет обложки (CSS), если подкраска по обложке и цвет достался; иначе null. */
  color: string | null;
  mode: 'cover' | 'mood' | 'off';
  style: CSSProperties | undefined;
}

/**
 * Прозрачный цветной слой под блоком Pulse (страница, Вейв). По настроению — прежние классы Tailwind (вид не меняется),
 * по обложке — тот же слой цветом обложки (плавно: transition-colors у слоя). Нет трека — розовый Pulse.
 */
export function usePulseLayerTint(artwork: string | null | undefined, mood: string | null | undefined, hasTrack: boolean): PulseLayerTint {
  const { pulseColor } = useAppearanceMotion();
  const { color, failed } = useCoverColorState(hasTrack ? artwork : null, pulseColor === 'cover' && hasTrack);
  const needFallbackCover = pulseColor === 'cover' && hasTrack && failed && !color && artwork !== FALLBACK_TRACK_IMAGE;
  const fallbackCover = useCoverColorState(FALLBACK_TRACK_IMAGE, needFallbackCover);
  if (pulseColor === 'off') return { className: '', color: null, mode: 'off', style: undefined };
  if (pulseColor === 'cover' && hasTrack) {
    const effectiveColor = color ?? (failed ? fallbackCover.color : null);
    // Не достали цвет ни обложки, ни фоллбэк-обложки — настроение (прежний вид).
    if (failed && !effectiveColor && (!needFallbackCover || fallbackCover.failed)) {
      return { className: getPulseBackgroundColorByMood(mood), color: null, mode: 'mood', style: undefined };
    }
    return { className: '', color: effectiveColor, mode: 'cover', style: effectiveColor ? { backgroundColor: `color-mix(in srgb, ${effectiveColor} 35%, transparent)` } : undefined };
  }
  return { className: getPulseBackgroundColorByMood(mood), color: null, mode: 'mood', style: undefined };
}

/** Фон страниц Pulse под играющий трек. */
export function usePulsePageTint(track: PulseTrack | null | undefined): { className: string; style: CSSProperties | undefined } {
  const { className, style } = usePulseLayerTint(track ? getPlayerTrackArtwork(track) : null, track?.mood, Boolean(track));
  return { className, style };
}
