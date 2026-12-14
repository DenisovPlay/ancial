'use client';

import type { PluginListenerHandle } from '@capacitor/core';
import { apiUrl } from '../../lib/api-url';

type AudioEventPayload = {
  type: string;
  src?: string;
  currentTime?: number;
  duration?: number;
  paused?: boolean;
  ended?: boolean;
  volume?: number;
  rate?: number;
};

type ZypoAudioPluginInterface = {
  loadTrack(options: { url: string }): Promise<AudioEventPayload>;
  play(): Promise<AudioEventPayload>;
  pause(): Promise<AudioEventPayload>;
  stop(): Promise<AudioEventPayload>;
  seek(options: { time: number }): Promise<AudioEventPayload>;
  setVolume(options: { volume: number }): Promise<void>;
  setRate(options: { rate: number }): Promise<void>;
  setEqBands(options: { gains: number[] }): Promise<void>;
  writeTempAudio(options: { id: string; base64: string }): Promise<{ url: string }>;
  getState(): Promise<AudioEventPayload>;
  addListener(eventName: 'audioEvent', listenerFunc: (data: AudioEventPayload) => void): Promise<PluginListenerHandle>;
};

// ВАЖНО: оборачиваем Proxy от registerPlugin в объект { plugin }, иначе JS Promise
// проверяет proxy.then, принимает Capacitor Proxy за Thenable и навсегда зависает.
let pluginPromise: Promise<{ plugin: ZypoAudioPluginInterface }> | null = null;
function getPlugin(): Promise<{ plugin: ZypoAudioPluginInterface }> {
  pluginPromise ??= import('@capacitor/core').then(({ registerPlugin }) => ({
    plugin: registerPlugin<ZypoAudioPluginInterface>('ZypoAudio'),
  }));
  return pluginPromise;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Адаптер поверх нативного ZypoAudioPlugin (AVPlayer + MTAudioProcessingTap EQ) с интерфейсом HTMLAudioElement.
 * Используется только в iOS-приложении (IS_NATIVE_APP && iOS), чтобы эквалайзер и фон работали без WebKit AudioContext.
 */
export class NativeIosAudioElement {
  private listeners = new Map<string, Set<EventListener>>();
  private _src = '';
  private _currentSrc = '';
  private _currentTime = 0;
  private _syncAtMs = 0;
  private _buffering = false;
  private _duration = 0;
  private _paused = true;
  private _ended = false;
  private _volume = 0.7;
  private _playbackRate = 1;
  private _readyState = 0;
  private _error: MediaError | null = null;
  private listenerHandle: PluginListenerHandle | null = null;
  private pendingEqGains: number[] | null = null;
  private pendingLoad: Promise<void> | null = null;
  private loadSeq = 0;
  private tempBlobUrls = new Map<string, string>();

  constructor() {
    void getPlugin().then(async ({ plugin }) => {
      this.listenerHandle = await plugin.addListener('audioEvent', (data) => {
        this.syncFromPayload(data);
        this.dispatch(data.type);
      });
      if (this.pendingEqGains) {
        void plugin.setEqBands({ gains: this.pendingEqGains });
      }
    });
  }

  private syncFromPayload(data: AudioEventPayload) {
    if (typeof data.currentTime === 'number' && Number.isFinite(data.currentTime)) {
      this._currentTime = data.currentTime;
      this._syncAtMs = typeof performance !== 'undefined' ? performance.now() : 0;
    }
    if (typeof data.duration === 'number' && Number.isFinite(data.duration)) {
      this._duration = data.duration;
    }
    if (typeof data.paused === 'boolean') this._paused = data.paused;
    if (typeof data.ended === 'boolean') this._ended = data.ended;
    if (typeof data.volume === 'number' && Number.isFinite(data.volume)) this._volume = data.volume;
    if (data.type === 'waiting' || data.type === 'loadstart') {
      this._buffering = true;
    } else if (data.type === 'playing' || data.type === 'timeupdate' || data.type === 'canplay' || data.type === 'pause' || data.type === 'ended') {
      this._buffering = false;
    }
    if (data.type === 'loadedmetadata' || data.type === 'canplay' || data.type === 'playing') {
      this._readyState = 4;
      this._error = null;
    } else if (data.type === 'error') {
      this._buffering = false;
      this._error = { code: 2, message: 'Native audio error' } as MediaError;
    }
  }

  private dispatch(type: string) {
    const set = this.listeners.get(type);
    if (!set || set.size === 0) return;
    const event = new Event(type);
    for (const fn of Array.from(set)) {
      try {
        fn(event);
      } catch (err) {
        console.error('NativeIosAudioElement listener error', err);
      }
    }
  }

  get src() { return this._src; }
  set src(value: string) {
    const next = String(value ?? '');
    this._src = next;
    this._currentSrc = next;
    this._ended = false;
    this._error = null;
    this._readyState = 0;
  }

  get currentSrc() { return this._currentSrc; }
  get duration() { return this._duration; }
  get paused() { return this._paused; }
  get ended() { return this._ended; }
  get readyState() { return this._readyState; }
  get error() { return this._error; }

  get currentTime() {
    if (this._paused || this._ended || this._buffering || this._syncAtMs === 0 || typeof performance === 'undefined') {
      return this._currentTime;
    }
    const elapsedSec = ((performance.now() - this._syncAtMs) / 1000) * this._playbackRate;
    const extrapolated = this._currentTime + Math.max(0, elapsedSec);
    return this._duration > 0 ? Math.min(this._duration, extrapolated) : extrapolated;
  }
  set currentTime(value: number) {
    const safe = Number.isFinite(value) && value >= 0 ? value : 0;
    this._currentTime = safe;
    this._syncAtMs = typeof performance !== 'undefined' ? performance.now() : 0;
    this._ended = false;
    void getPlugin().then(({ plugin }) => plugin.seek({ time: safe }));
  }

  get volume() { return this._volume; }
  set volume(value: number) {
    const safe = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1));
    this._volume = safe;
    void getPlugin().then(({ plugin }) => plugin.setVolume({ volume: safe }));
  }

  get playbackRate() { return this._playbackRate; }
  set playbackRate(value: number) {
    const safe = Math.max(0.25, Math.min(4, Number.isFinite(value) ? value : 1));
    this._playbackRate = safe;
    void getPlugin().then(({ plugin }) => plugin.setRate({ rate: safe }));
  }

  removeAttribute(name: string) {
    if (name === 'src') {
      this._src = '';
      this._currentSrc = '';
    }
  }

  load() {
    const seq = ++this.loadSeq;
    const targetSrc = this._src;
    this._currentTime = 0;
    this._duration = 0;
    this._ended = false;
    this._error = null;
    this._readyState = 0;

    if (!targetSrc) {
      this.pendingLoad = getPlugin().then(({ plugin }) => plugin.stop()).then(() => undefined);
      return;
    }

    if (targetSrc.startsWith('blob:')) {
      const cachedFileUrl = this.tempBlobUrls.get(targetSrc);
      if (cachedFileUrl) {
        this.pendingLoad = getPlugin().then(({ plugin }) => {
          if (this.loadSeq !== seq) return;
          return plugin.loadTrack({ url: cachedFileUrl }).then(() => undefined);
        });
        return;
      }
      this.pendingLoad = (async () => {
        try {
          const response = await fetch(targetSrc);
          const buffer = await response.arrayBuffer();
          const base64 = arrayBufferToBase64(buffer);
          const { plugin } = await getPlugin();
          if (this.loadSeq !== seq) return;
          const id = targetSrc.replace(/[^a-zA-Z0-9]/g, '').slice(-16) || String(seq);
          const { url } = await plugin.writeTempAudio({ id, base64 });
          this.tempBlobUrls.set(targetSrc, url);
          if (this.loadSeq !== seq) return;
          await plugin.loadTrack({ url });
        } catch {
          if (this.loadSeq === seq) {
            this._error = { code: 2, message: 'Failed to load offline blob' } as MediaError;
            this.dispatch('error');
          }
        }
      })();
      return;
    }

    const resolvedUrl = targetSrc.startsWith('/') ? apiUrl(targetSrc) : targetSrc;
    this.pendingLoad = getPlugin().then(({ plugin }) => {
      if (this.loadSeq !== seq) return;
      return plugin.loadTrack({ url: resolvedUrl }).then(() => undefined);
    });
  }

  async play(): Promise<void> {
    this._paused = false;
    this._ended = false;
    if (this.pendingLoad) {
      await this.pendingLoad;
    }
    const { plugin } = await getPlugin();
    const state = await plugin.play();
    this.syncFromPayload(state);
  }

  pause() {
    this._currentTime = this.currentTime;
    this._syncAtMs = 0;
    this._paused = true;
    void getPlugin().then(({ plugin }) => plugin.pause());
  }

  setEqBands(gains: number[]) {
    this.pendingEqGains = [...gains];
    void getPlugin().then(({ plugin }) => plugin.setEqBands({ gains }));
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const fn = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const fn = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    this.listeners.get(type)?.delete(fn);
  }

  destroy() {
    void this.listenerHandle?.remove();
    this.listenerHandle = null;
    this.listeners.clear();
  }
}

let sharedNativeAudio: NativeIosAudioElement | null = null;
export function getSharedNativeIosAudio(): NativeIosAudioElement {
  sharedNativeAudio ??= new NativeIosAudioElement();
  return sharedNativeAudio;
}
