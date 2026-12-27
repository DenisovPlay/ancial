'use client';

import type { PluginListenerHandle } from '@capacitor/core';
import { apiUrl } from '../../lib/api-url.ts';
import { getOfflineBlobByUrl } from './offline-blob-registry.ts';

export type QueueTrack = {
  index: number;
  sid: string;
  url: string;
  title: string;
  artist: string;
  album: string;
  artwork: string;
};

type PlaybackID = { loadID: number; step: number };

export type NowPlayingMeta = {
  title?: string;
  artist?: string;
  album?: string;
  artwork?: string;
};

type AudioEventPayload = PlaybackID & {
  track?: QueueTrack;
  metadata?: NowPlayingMeta;
  queue?: QueueTrack[];
  sessionContext?: string;
  revision?: number;
  failed?: boolean;
  recoverable?: boolean;
  seekID?: number;
  type: string;
  src?: string;
  currentTime?: number;
  duration?: number;
  paused?: boolean;
  advancing?: boolean;
  ended?: boolean;
  volume?: number;
  rate?: number;
};

type ZypoAudioPluginInterface = {
  setQueue(options: PlaybackID & { tracks: QueueTrack[] }): Promise<void>;
  loadTrack(options: { url: string; loadID: number; resumeAt?: number; durationHint?: number; meta?: QueueTrack }): Promise<AudioEventPayload>;
  play(options: PlaybackID & { restartEnded: boolean; userInitiated?: true }): Promise<AudioEventPayload>;
  pause(): Promise<AudioEventPayload>;
  stop(options: { loadID: number }): Promise<AudioEventPayload>;
  seek(options: PlaybackID & { time: number }): Promise<AudioEventPayload>;
  setVolume(options: { volume: number }): Promise<void>;
  setRate(options: { rate: number }): Promise<void>;
  setEqBands(options: { gains: number[] }): Promise<void>;
  setCrossfade(options: { seconds: number }): Promise<void>;
  writeTempAudio(options: { id: string; base64: string; offset: number; final: boolean }): Promise<{ url: string }>;
  getState(): Promise<AudioEventPayload>;
  setSessionContext(options: { json: string }): Promise<void>;
  setExternalPlayerState(options: { visible: boolean; stateJson: string }): Promise<void>;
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

/** Синхронизирует состояние полноэкранного плеера Pulse с внешним экраном iOS (AirPlay Screen Mirroring / HDMI). */
export async function syncIosExternalPlayerState(visible: boolean, state: Record<string, unknown>): Promise<void> {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (Capacitor.getPlatform() !== 'ios') return;
    const { plugin } = await getPlugin();
    await plugin.setExternalPlayerState({
      visible,
      stateJson: JSON.stringify(state),
    });
  } catch {
    // На старых сборках или без внешнего дисплея тихо игнорируем.
  }
}

// Один вызов моста удерживает только часть трека. Ждём записи перед чтением следующей.
export async function writeOfflineChunks(blob: Blob, id: string, plugin: Pick<ZypoAudioPluginInterface, 'writeTempAudio'>) {
  const chunkSize = 768 * 1024;
  if (!blob.size) throw new Error('Empty offline audio');
  let url = '';
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    const chunk = blob.slice(offset, offset + chunkSize);
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const data = String(reader.result);
        resolve(data.slice(data.indexOf(',') + 1));
      };
      reader.readAsDataURL(chunk);
    });
    const final = offset + chunk.size === blob.size;
    ({ url } = await plugin.writeTempAudio({ id, base64, offset, final }));
  }
  return url;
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
  private _buffering = true;
  private _duration = 0;
  private _paused = true;
  private _ended = false;
  private _volume = 0.7;
  private _playbackRate = 1;
  private _readyState = 0;
  private _error: MediaError | null = null;
  private listenerHandle: PluginListenerHandle | null = null;
  private pendingEqGains: number[] | null = null;
  private pendingCrossfadeSeconds: number | null = null;
  private pendingLoad: Promise<void> | null = null;
  private loadSeq = 0;
  private step = 0;
  private seekSeq = 0;
  private seeking = false;
  private playSeq = 0;
  private queueSeq = 0;
  private cachedFile: { src: string; url: Promise<string> } | null = null;
  private activeTrack?: QueueTrack;
  private pendingMeta?: QueueTrack;
  private _restoredMetadata?: NowPlayingMeta;
  private _restoredQueue: QueueTrack[] = [];
  private _restoredSessionContext = '';
  private _hasRestored = false;
  get advancedTrack() { return this.activeTrack; }
  get restoredMetadata() { return this._restoredMetadata; }
  get restoredQueue() { return this._restoredQueue; }
  get restoredSessionContext() { return this._restoredSessionContext; }
  get hasRestored() { return this._hasRestored; }

  setSessionContext(json: string) {
    void this.bridge.then(({ plugin }) => plugin.setSessionContext({ json })).catch(() => {
      // Старые нативные сборки без setSessionContext продолжают работать через localStorage.
    });
  }

  setTrackMeta(meta: QueueTrack | undefined) {
    this.pendingMeta = meta;
    if (meta) this.activeTrack = meta;
  }

  private readonly bridge: ReturnType<typeof getPlugin>;
  private confirmedSeek = 0;
  private receivedRevision = 0;
  private recoveryVersion = 0;
  private recoverable = false;
  get failureVersion() { return this.recoverable ? this.recoveryVersion : undefined; }

  constructor(bridge = getPlugin()) {
    this.bridge = bridge;
    void this.bridge.then(async ({ plugin }) => {
      this.listenerHandle = await plugin.addListener('audioEvent', (data) => this.receive(data));
      if (this.pendingEqGains) void plugin.setEqBands({ gains: this.pendingEqGains });
      if (this.pendingCrossfadeSeconds !== null) void plugin.setCrossfade({ seconds: this.pendingCrossfadeSeconds });
      // Если WKWebView перезагрузился в фоне, а AVPlayer продолжает играть — сразу поднимаем состояние.
      this.syncNativeState();
    });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.refresh);
  }

  private adoptRestoredState(state: AudioEventPayload) {
    if (!state.src || (state.loadID ?? 0) <= 0 || state.ended) return false;
    this.loadSeq = state.loadID;
    this.step = state.step ?? 0;
    this.confirmedSeek = state.seekID ?? 0;
    this.receivedRevision = state.revision ?? 0;
    this.queueSeq++;
    this.seekSeq++;
    this.recoveryVersion++;
    this.seeking = false;
    this._src = state.src;
    this._currentSrc = state.src;
    this.activeTrack = state.track;
    this._restoredMetadata = state.metadata;
    this._restoredQueue = Array.isArray(state.queue) ? state.queue : [];
    this._restoredSessionContext = typeof state.sessionContext === 'string' ? state.sessionContext : '';
    this._hasRestored = true;
    this.syncFromPayload(state);
    this.dispatch('restore');
    if (this._duration > 0) this.dispatch('loadedmetadata');
    return true;
  }

  syncNativeState() {
    void this.bridge.then(({ plugin }) => plugin.getState()).then(state => {
      if (!state) return;
      // Нативный плеер пережил выгрузку/перезагрузку WKWebView: у нас пусто, а там идёт трек.
      if ((!this._src && state.src && !state.ended) || ((state.loadID ?? 0) > this.loadSeq && state.src && !state.ended)) {
        this.adoptRestoredState(state);
        return;
      }
      if (!this._src) return;
      const wasPaused = this._paused;
      this.receive({ ...state, type: state.ended ? 'ended' : state.failed && (state.step > this.step || !this._error) ? 'error' : 'timeupdate' });
      if (this._paused !== wasPaused && !this._ended) this.dispatch(this._paused ? 'pause' : 'play');
    }).catch((error: unknown) => console.error('Pulse state refresh failed', error));
  }

  private refresh = () => {
    if (document.hidden) return;
    this.syncNativeState();
  };

  private receive(data: AudioEventPayload) {
    if (data.loadID !== this.loadSeq || data.step < this.step ||
      (data.revision !== undefined && data.revision < this.receivedRevision)) return;
    if (data.seekID !== undefined && data.seekID < this.confirmedSeek) return;
    const wasEnded = data.step === this.step && this._ended;
    if (wasEnded && (data.type === 'ended' || data.type === 'error')) return;
    if (data.step > this.step) {
      if (!data.track) return;
      this.step = data.step;
      this.queueSeq++;
      this.seekSeq++;
      this.recoveryVersion++;
      this.seeking = false;
      this.activeTrack = data.track;
      this.src = data.src ?? data.track.url;
      this._buffering = true;
      this.syncFromPayload(data);
      this.dispatch('advance');
      if (data.type !== 'advance' && data.type !== 'loadstart') {
        this.dispatch('loadstart');
        if (this._duration > 0) this.dispatch('canplay');
      }
    }
    if (data.revision !== undefined) this.receivedRevision = data.revision;
    if (data.type === 'advance') return;
    if (data.seekID !== undefined && !this.seeking) this.confirmedSeek = data.seekID;
    if (data.type === 'ended' && this.seeking) return;
    this.syncFromPayload(data);
    this.dispatch(data.type);
  }

  private fileUrl(src: string) {
    if (!src.startsWith('blob:')) return Promise.resolve(apiUrl(src));
    if (this.cachedFile?.src === src) return this.cachedFile.url;
    const url = (async () => {
      const blob = getOfflineBlobByUrl(src) ?? await (await fetch(src)).blob();
      const { plugin } = await this.bridge;
      // crypto.randomUUID недоступен в старых WebView.
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
      return writeOfflineChunks(blob, id, plugin);
    })();
    this.cachedFile = { src, url };
    void url.catch(() => { if (this.cachedFile?.url === url) this.cachedFile = null; });
    return url;
  }

  async prepareQueue(tracks: QueueTrack[]) {
    const revision = ++this.queueSeq;
    const { plugin } = await this.bridge;
    await this.pendingLoad;
    if (revision !== this.queueSeq || !this._src) return;
    const id = { loadID: this.loadSeq, step: this.step };
    const resolved = tracks.map(track => ({ ...track, url: apiUrl(track.url) }));
    if (resolved[0]?.url.startsWith('blob:')) {
      resolved[0].url = await this.fileUrl(resolved[0].url);
    }
    if (revision === this.queueSeq) await plugin.setQueue({ ...id, tracks: resolved });
  }

  private syncFromPayload(data: AudioEventPayload) {
    const previousTime = this._currentTime;
    if (!this.seeking && typeof data.currentTime === 'number' && Number.isFinite(data.currentTime)) {
      this._currentTime = data.currentTime;
      this._syncAtMs = typeof performance !== 'undefined' ? performance.now() : 0;
    }
    if (typeof data.duration === 'number' && Number.isFinite(data.duration)) {
      this._duration = data.duration;
    }
    if (typeof data.paused === 'boolean') this._paused = data.paused;
    if (!this.seeking && typeof data.ended === 'boolean') this._ended = data.ended;
    if (typeof data.volume === 'number' && Number.isFinite(data.volume)) this._volume = data.volume;
    // canplay, play и нулевой timeupdate приходят ещё до первого звука.
    // Интерполируем слова только между реальными тиками AVPlayer.
    if (data.advancing === false || data.paused || data.type === 'waiting' || data.type === 'loadstart' || data.type === 'ended') {
      this._buffering = true;
    } else if (data.type === 'timeupdate' && !this.seeking) {
      this._buffering = this._currentTime <= previousTime;
    }
    if (data.type === 'loadedmetadata' || data.type === 'canplay' || data.type === 'playing') {
      this._readyState = 4;
      if (data.type !== 'loadedmetadata') {
        this._error = null;
        this.recoverable = false;
      }
    } else if (data.type === 'error') {
      this._buffering = true;
      this._paused = true;
      this.recoverable = data.recoverable !== false;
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
    if (this.seeking || this._paused || this._ended || this._buffering || this._syncAtMs === 0 || typeof performance === 'undefined') {
      return this._currentTime;
    }
    // Без следующего события часы не должны убегать на секунды при потере сети.
    const elapsedSec = Math.min(0.25, (performance.now() - this._syncAtMs) / 1000) * this._playbackRate;
    const extrapolated = this._currentTime + Math.max(0, elapsedSec);
    return this._duration > 0 ? Math.min(this._duration, extrapolated) : extrapolated;
  }
  set currentTime(value: number) {
    const safe = Number.isFinite(value) && value >= 0 ? value : 0;
    this._currentTime = safe;
    this._syncAtMs = typeof performance !== 'undefined' ? performance.now() : 0;
    this._ended = false;
    const request = ++this.seekSeq;
    this.recoveryVersion++;
    this.seeking = true;
    this._buffering = true;
    void this.bridge.then(async ({ plugin }) => {
      await this.pendingLoad;
      if (request !== this.seekSeq) return;
      const state = await plugin.seek({ loadID: this.loadSeq, step: this.step, time: safe });
      if (request !== this.seekSeq) return;
      this.seeking = false;
      this.receive({ ...state, type: 'timeupdate' });
    }).catch((error: unknown) => {
      if (request === this.seekSeq) this.seeking = false;
      console.error('Pulse seek failed', error);
    });
  }

  get volume() { return this._volume; }
  set volume(value: number) {
    const safe = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1));
    this._volume = safe;
    void this.bridge.then(({ plugin }) => plugin.setVolume({ volume: safe }));
  }

  get playbackRate() { return this._playbackRate; }
  set playbackRate(value: number) {
    const safe = Math.max(0.25, Math.min(4, Number.isFinite(value) ? value : 1));
    this._playbackRate = safe;
    void this.bridge.then(({ plugin }) => plugin.setRate({ rate: safe }));
  }

  removeAttribute(name: string) {
    if (name === 'src') {
      this._src = '';
      this._currentSrc = '';
    }
  }

  load() { this.loadAt(0); }

  retryFailedPlayback(version: number): Promise<void> {
    if (version !== this.failureVersion || !this._error || this._ended || !this._src) return Promise.resolve();
    this.loadAt(this._currentTime);
    return this.play();
  }

  private loadAt(resumeAt: number) {
    const durationHint = this._duration;
    const loadID = ++this.loadSeq;
    this.playSeq++;
    this.recoveryVersion++;
    this.seekSeq++;
    this.queueSeq++;
    this.step = 0;
    this.activeTrack = this.pendingMeta;
    this._restoredMetadata = undefined;
    this._hasRestored = false;
    this.confirmedSeek = 0;
    this.receivedRevision = 0;
    this.seeking = false;
    this._buffering = true;
    this._syncAtMs = 0;
    this._currentTime = resumeAt;
    this._duration = resumeAt > 0 ? durationHint : 0;
    this._ended = false;
    this._error = null;
    this.recoverable = false;
    this._readyState = 0;
    const src = this._src;
    const meta = this.pendingMeta;
    this.pendingMeta = undefined;
    this.pendingLoad = this.bridge.then(async ({ plugin }) => {
      if (loadID !== this.loadSeq) return;
      if (!src) {
        await plugin.stop({ loadID });
        return;
      }
      const url = await this.fileUrl(src);
      if (loadID === this.loadSeq) {
        await plugin.loadTrack({
          url,
          loadID,
          resumeAt,
          durationHint: resumeAt > 0 ? durationHint : 0,
          ...(meta ? { meta } : {}),
        });
      }
    }).catch((error: unknown) => {
      if (loadID !== this.loadSeq) return;
      this.cachedFile = null;
      console.error('Pulse load failed', error);
      this.receive({ loadID, step: 0, type: 'error', paused: true, recoverable: !this._paused });
    });
  }

  async play(restartEnded = false, userInitiated = false): Promise<void> {
    // Background resume/late play must not rewind the item that just finished.
    if (this._ended && !restartEnded) return;
    if (this._error && restartEnded) this.loadAt(this._currentTime);
    const request = ++this.playSeq;
    const id = { loadID: this.loadSeq, step: this.step };
    this._paused = false;
    const { plugin } = await this.bridge;
    await this.pendingLoad;
    if (request !== this.playSeq || id.loadID !== this.loadSeq || id.step !== this.step ||
      (this._ended && !restartEnded) || this._error || !this._src) return;
    try {
      const state = await plugin.play({ ...id, restartEnded, ...(userInitiated ? { userInitiated: true as const } : {}) });
      if (request === this.playSeq && state.loadID === this.loadSeq && state.step === this.step &&
        (state.seekID ?? 0) >= this.confirmedSeek &&
        (state.revision === undefined || state.revision >= this.receivedRevision)) {
        const wasPaused = this._paused;
        this.syncFromPayload(state);
        if (!wasPaused && this._paused) this.dispatch('pause');
      }
    } catch (error) {
      if (request === this.playSeq && id.loadID === this.loadSeq && id.step === this.step && !this._paused) {
        this._paused = true;
        this._buffering = true;
        this.dispatch('pause');
      }
      throw error;
    }
  }

  pause() {
    this.playSeq++;
    this.recoveryVersion++;
    this.recoverable = false;
    this._currentTime = this.currentTime;
    this._syncAtMs = 0;
    this._paused = true;
    this._buffering = true;
    void this.bridge.then(({ plugin }) => plugin.pause());
  }

  setEqBands(gains: number[]) {
    this.pendingEqGains = [...gains];
    void this.bridge.then(({ plugin }) => plugin.setEqBands({ gains }));
  }

  setCrossfade(seconds: number) {
    const safe = Number.isFinite(seconds) ? Math.max(0, Math.min(12, Math.round(seconds))) : 0;
    this.pendingCrossfadeSeconds = safe;
    void this.bridge.then(({ plugin }) => plugin.setCrossfade({ seconds: safe }));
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
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.refresh);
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
