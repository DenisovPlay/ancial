'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { cache } from '../../lib/cache.ts';
import { getAppPlatform, IS_NATIVE_APP } from '../../lib/platform';
import { connectAndroidEqualizer, supportsAndroidWebEqualizer } from './android-web-equalizer';

export function isNativeIosEqualizer() {
  return IS_NATIVE_APP && getAppPlatform() === 'ios';
}

type NativeEqTarget = { setEqBands?: (gains: number[]) => void };

export const EQ_BANDS = [60, 230, 910, 3600, 14000];

type WebkitAudioWindow = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext;
};

function hasCoarsePointer() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;

  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export function shouldDisableWebAudioForDevice() {
  if (isNativeIosEqualizer() || supportsAndroidWebEqualizer()) return false;
  if (typeof navigator === 'undefined') return false;

  const userAgent = navigator.userAgent || '';
  const maybeMobileByUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
  const maybeTouchDesktop = userAgent.includes('Mac') && typeof document !== 'undefined' && 'ontouchend' in document;
  const maybeMobileByPointer = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0 && hasCoarsePointer();
  return maybeMobileByUA || maybeTouchDesktop || maybeMobileByPointer;
}

function readSavedEqGains() {
  if (typeof window === 'undefined') return [0, 0, 0, 0, 0];

  try {
    const parsed = cache.get<number[]>('pulse-eq-bands');
    if (Array.isArray(parsed) && parsed.length === EQ_BANDS.length) {
      return parsed.map((gain) => Number.isFinite(gain) ? Math.min(12, Math.max(-12, gain)) : 0);
    }
  } catch {
    // Fall back to flat EQ.
  }

  return [0, 0, 0, 0, 0];
}

type DesktopSharedGraph = {
  context: AudioContext;
  filters: BiquadFilterNode[];
  sources: WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>;
};

/**
 * createMediaElementSource() привязывает элемент к контексту навсегда: повторный вызов
 * кидает InvalidStateError, а close() контекста оставляет элемент немым без шансов на
 * восстановление. Один общий контекст и цепочка фильтров обслуживают обе деки кроссфейда
 * (Web Audio суммирует входы на filters[0]) и переживают ремаунт провайдера.
 */
let desktopSharedGraph: DesktopSharedGraph | null = null;

export function useEqualizer(audioRef: React.RefObject<HTMLAudioElement | null>) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const androidGraphRef = useRef<ReturnType<typeof connectAndroidEqualizer> | null>(null);
  const androidElementRef = useRef<HTMLAudioElement | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const [eqGains, setEqGains] = useState<number[]>(readSavedEqGains);
  const gainsRef = useRef(eqGains);

  const hasActiveEq = useCallback(() => gainsRef.current.some((gain) => gain !== 0), []);

  const releaseAndroidGraph = useCallback(() => {
    const graph = androidGraphRef.current;
    if (!graph) return;
    graph.disconnect();
    androidGraphRef.current = null;
    androidElementRef.current = null;
    if (audioContextRef.current?.state !== 'closed') {
      void audioContextRef.current?.close().catch(() => {});
    }
    audioContextRef.current = null;
    filtersRef.current = [];
  }, []);

  const initWebAudio = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (isNativeIosEqualizer()) {
      (audioRef.current as NativeEqTarget | null)?.setEqBands?.(gainsRef.current);
      return;
    }
    if (shouldDisableWebAudioForDevice()) return;
    if (audioContextRef.current?.state === 'closed') releaseAndroidGraph();
    const element = audioRef.current;
    if (!element) return;

    const android = supportsAndroidWebEqualizer();
    if (android) {
      if (!hasActiveEq()) return;
      if (androidGraphRef.current && androidElementRef.current === element && audioContextRef.current) return;
      if (androidGraphRef.current && androidElementRef.current !== element) releaseAndroidGraph();
    } else if (desktopSharedGraph && desktopSharedGraph.context.state !== 'closed') {
      audioContextRef.current = desktopSharedGraph.context;
      filtersRef.current = desktopSharedGraph.filters;
      desktopSharedGraph.filters.forEach((filter, index) => {
        filter.gain.value = gainsRef.current[index] ?? 0;
      });
      if (!desktopSharedGraph.sources.has(element)) {
        try {
          const source = desktopSharedGraph.context.createMediaElementSource(element);
          source.connect(desktopSharedGraph.filters[0]);
          desktopSharedGraph.sources.set(element, source);
        } catch (error) {
          console.warn('Failed to attach secondary audio deck to Web Audio EQ', error);
        }
      }
      return;
    }

    let audioContext: AudioContext | undefined;
    try {
      const AudioContextConstructor = window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;
      if (!AudioContextConstructor) return;

      const context = new AudioContextConstructor();
      audioContext = context;
      const filters = EQ_BANDS.map((frequency, index) => {
        const filter = context.createBiquadFilter();
        filter.type = index === 0 ? 'lowshelf' : index === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = frequency;
        filter.gain.value = gainsRef.current[index];
        if (filter.type === 'peaking') filter.Q.value = 1;
        return filter;
      });

      filters.slice(0, -1).forEach((filter, index) => filter.connect(filters[index + 1]));
      const lastFilter = filters[filters.length - 1];
      if (android) {
        const output = context.createGain();
        output.gain.value = 0;
        lastFilter.connect(output).connect(context.destination);
        const graph = connectAndroidEqualizer(element, context, filters[0], output);
        graph.setEnabled(true);
        androidGraphRef.current = graph;
        androidElementRef.current = element;
      } else {
        lastFilter.connect(context.destination);
        const source = context.createMediaElementSource(element);
        source.connect(filters[0]);
        const sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
        sources.set(element, source);
        desktopSharedGraph = { context, filters, sources };
      }
      audioContextRef.current = context;
      filtersRef.current = filters;
    } catch (error) {
      void audioContext?.close().catch(() => {});
      console.warn('Failed to initialize Web Audio API', error);
    }
  }, [audioRef, hasActiveEq, releaseAndroidGraph]);

  const resumeWebAudio = useCallback(() => {
    const context = audioContextRef.current;
    if (context && context.state !== 'running' && context.state !== 'closed') {
      void context.resume().catch((error: unknown) => console.warn('Pulse audio context could not resume', error));
    }
  }, []);

  const applyEqGains = useCallback((next: number[]) => {
    gainsRef.current = next;
    setEqGains(next);
    cache.set('pulse-eq-bands', next, { category: 'pulse' });
    if (isNativeIosEqualizer()) {
      (audioRef.current as NativeEqTarget | null)?.setEqBands?.(next);
      return;
    }
    if (supportsAndroidWebEqualizer()) {
      if (hasActiveEq()) {
        initWebAudio();
        resumeWebAudio();
      } else {
        releaseAndroidGraph();
      }
    }
    filtersRef.current.forEach((filter, index) => { filter.gain.value = next[index]; });
  }, [audioRef, hasActiveEq, initWebAudio, releaseAndroidGraph, resumeWebAudio]);

  const changeEqGain = useCallback((index: number, nextGain: number) => {
    const next = [...gainsRef.current];
    next[index] = nextGain;
    applyEqGains(next);
  }, [applyEqGains]);

  const resetEqGains = useCallback(() => {
    applyEqGains(EQ_BANDS.map(() => 0));
  }, [applyEqGains]);

  useEffect(() => {
    if (!supportsAndroidWebEqualizer()) return;
    const resumeOnReturn = () => {
      if (!document.hidden && hasActiveEq() && !audioRef.current?.paused) resumeWebAudio();
    };
    document.addEventListener('visibilitychange', resumeOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', resumeOnReturn);
      releaseAndroidGraph();
    };
  }, [audioRef, hasActiveEq, releaseAndroidGraph, resumeWebAudio]);

  // Граф ПК принадлежит самому элементу: после createMediaElementSource()
  // закрытие контекста навсегда отключило бы выход этого элемента.
  return { changeEqGain, eqGains, hasActiveEq, initWebAudio, resetEqGains, resumeWebAudio };
}
