'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { cache } from '../../lib/cache.ts';
import { isNativeIosEqualizer } from './use-equalizer';

export const MAX_CROSSFADE_SECONDS = 12;
const CROSSFADE_CACHE_KEY = 'pulse-crossfade-seconds';

type NativeCrossfadeTarget = { setCrossfade?: (seconds: number) => void };

export function clampCrossfadeSeconds(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_CROSSFADE_SECONDS, Math.max(0, Math.round(value)));
}

function readSavedCrossfadeSeconds(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const saved = cache.get<number>(CROSSFADE_CACHE_KEY, { category: 'pulse' });
    if (typeof saved === 'number' && Number.isFinite(saved)) {
      return clampCrossfadeSeconds(saved);
    }
  } catch {
    // Default to off.
  }
  return 0;
}

export function useCrossfade(audioRef: React.RefObject<HTMLAudioElement | null>) {
  const [crossfadeSeconds, setCrossfadeSeconds] = useState<number>(readSavedCrossfadeSeconds);
  const crossfadeSecondsRef = useRef(crossfadeSeconds);

  useEffect(() => {
    crossfadeSecondsRef.current = crossfadeSeconds;
  }, [crossfadeSeconds]);

  const syncNativeCrossfade = useCallback((seconds = crossfadeSecondsRef.current) => {
    if (!isNativeIosEqualizer()) return;
    (audioRef.current as NativeCrossfadeTarget | null)?.setCrossfade?.(clampCrossfadeSeconds(seconds));
  }, [audioRef]);

  const changeCrossfadeSeconds = useCallback((nextValue: number) => {
    const clamped = clampCrossfadeSeconds(nextValue);
    crossfadeSecondsRef.current = clamped;
    setCrossfadeSeconds(clamped);
    cache.set(CROSSFADE_CACHE_KEY, clamped, { category: 'pulse' });
    if (isNativeIosEqualizer()) {
      (audioRef.current as NativeCrossfadeTarget | null)?.setCrossfade?.(clamped);
    }
  }, [audioRef]);

  const resetCrossfade = useCallback(() => {
    changeCrossfadeSeconds(0);
  }, [changeCrossfadeSeconds]);

  return {
    changeCrossfadeSeconds,
    crossfadeSeconds,
    crossfadeSecondsRef,
    resetCrossfade,
    syncNativeCrossfade,
  };
}
