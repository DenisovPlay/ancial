'use client';

import React, {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';

import type { NativeIosAudioElement, QueueTrack } from '../pulse/player/native-ios-audio';
import { apiUrl, publicUrl } from '../lib/api-url';
import { AncialAPI } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import { isPlayerSuspendedPath } from '../lib/player-routes';
import { useStableCallbacks } from '../lib/use-stable-callbacks';
import { isNativeIosEqualizer, shouldDisableWebAudioForDevice, useEqualizer } from '../pulse/player/use-equalizer';
import { useCrossfade } from '../pulse/player/use-crossfade';
import {
  computeCrossfadeVolumes,
  findNextCrossfadeTrackIndex,
  getCrossfadeNowMs,
  isDeckReadyToCrossfade,
  isDeckStopped,
  MIN_AUDIBLE_CROSSFADE_VOLUME,
  setMediaSessionPlaybackState,
  SILENT_WAV_DATA_URI,
} from '../pulse/player/web-crossfade';
import {
  matchRestoredTrackIndex,
  parseNativeSessionSnapshot,
  queueTrackToPulseTrack,
  readNativeSessionSnapshotFromStorage,
  saveNativeSessionSnapshotToStorage,
  type NativeSessionSnapshot,
} from '../pulse/player/native-session-snapshot';
import { usePulseFavorites } from '../pulse/player/use-pulse-favorites';
import { useAddToPlaylist } from '../pulse/player/use-add-to-playlist';
import {
  getServerLyricsEnabled,
  readLyricsEnabled,
  setLyricsEnabled,
  subscribeLyricsEnabled,
} from '../pulse/player/lyrics-preference';
import { globalWS } from '../lib/global-ws';
import { loadPulseCollection } from '../pulse/player/collection-loader';
import { useOfflineAudioSave } from '../pulse/player/use-offline-audio-save';
import { clearAudioPreload } from '../pulse/player/audio-preload';
import { unregisterOfflineBlobUrl } from '../pulse/player/offline-blob-registry';
import { decodeHtmlEntities } from '../lib/convert';
import { getPulseBuiltinPlaylistTitle, getPulsePlaylistCacheKey, type PulsePlaylistMeta } from '../pulse/playlist/playlist-model';
import { readPulseJsonCache } from '../pulse/pulse-cache';
import { IS_NATIVE_APP, NATIVE_MEDIA_SESSION_READY_EVENT } from '../lib/platform';
import { useVisualAudioProgress, VISUAL_PROGRESS_STEP_MS } from '../pulse/player/use-visual-audio-progress';
import type { RepeatMode } from '../pulse/player/pulse-player-full-controls';
import type { PulsePlayerFullProps } from '../pulse/player/pulse-player-full';
import PulseDislikeHost from '../pulse/dislikes/pulse-dislike-host';
import { findPlayableIndex, type DislikeTrackLike } from '../pulse/dislikes/dislike-utils';
import { ensurePulseDislikesStarted, isPulseTrackDisliked } from '../pulse/dislikes/use-pulse-dislikes';
import { getResolvedExternalIds, registerResolvedExternalId, songIdWith, useResolvedExternalIds } from '../pulse/player/external-track-ids';
import { pulseEventSourceOf, pulseExternalKeyOf, queuePulseEvent, setPulseEventsEnabled } from '../pulse/player/pulse-events';
import { PulsePlayerMini } from '../pulse/player/pulse-player-mini';
import { useMiniPlayerSlot } from '../pulse/player/mini-player-slot';
import { WaveSession } from '../pulse/wave/wave-session';
import {
  getCatchUpRate,
  getListenAlongSnapshot,
  getServerListenAlongSnapshot,
  getTargetPositionMs,
  closeListenAlongRoom,
  joinListenAlong,
  LISTEN_JOIN_TIMEOUT_MS,
  leaveListenAlong,
  resumeListenAlong,
  LISTEN_HARD_SEEK_MS,
  LISTEN_STATE_INTERVAL_MS,
  sendListenState,
  setHostSyncRequestHandler,
  setListenClosedHandler,
  subscribeListenAlong,
} from '../pulse/player/listen-along';
import {
  activateDevice,
  announceDevice,
  claimActiveDevice,
  DEVICE_STATE_INTERVAL_MS,
  getRemoteDevicesSnapshot,
  getRemotePositionMs,
  getServerRemoteDevicesSnapshot,
  hasOtherDevices as hasOtherDevicesNow,
  isRemotePlayback,
  releaseActiveDevice,
  retireDevice,
  remotePlaybackClockRef,
  sendDeviceCommand,
  sendDeviceQueue,
  sendDeviceState,
  setDeviceCommandHandler,
  setDeviceQueueHandler,
  setDeviceLocalPlaybackProbe,
  setDeviceReleasedHandler,
  setDeviceStopHandler,
  setDeviceSyncHandler,
  setDeviceUnreachableHandler,
  subscribeRemoteDevices,
  type RemoteCommand,
  type RemoteQueue,
} from '../pulse/player/remote-devices';

/**
 * Индекс трека в очереди: по ID, если он известен (порядок очереди и списка на странице может различаться),
 * иначе по индексу. -1 — нужного трека в списке нет.
 */
/** Ключ «уже игравшего» для exclude: id из базы либо ext_<сервис>_<id> (0 — нет ключа). */
function playedKeyOf(sid: unknown): number | string {
  const id = toNumber(sid as number | string | null | undefined);
  return id > 0 ? id : pulseExternalKeyOf(sid) || 0;
}

/** Сдвиг содержимого мини-плеера при свайпе — через CSS-переменные оболочки (без setState на каждый touchmove). */
const MINI_SWIPE_MS = 260;
function setMiniSwipe(shell: HTMLElement, x: number, ms: number) {
  shell.style.setProperty('--mini-swipe-ms', `${ms}ms`);
  shell.style.setProperty('--mini-swipe-x', `${x}px`);
  // Подкраска под обложку перетекает к соседнему треку по мере сдвига: доли и время сглаживания читает слой цвета мини-плеера.
  const width = parseFloat(shell.style.getPropertyValue('--mini-w')) || 320;
  shell.style.setProperty('--mini-tint-n', String(x < 0 ? Math.min(1, -x / width) : 0));
  shell.style.setProperty('--mini-tint-p', String(x > 0 ? Math.min(1, x / width) : 0));
  shell.style.setProperty('--mini-tint-ms', ms === 0 && x !== 0 ? '0ms' : '500ms');
  // Соседние треки видны, пока жест идёт и пока содержимое возвращается; полностью на месте — прячем.
  // --mini-fade: размытый край у кнопок справа, пока едет соседний трек (иначе его текст ложится на кнопки).
  const setPeek = (visible: boolean) => {
    shell.style.setProperty('--mini-peek', visible ? 'visible' : 'hidden');
    shell.style.setProperty('--mini-fade', visible ? '14px' : '0px');
  };
  if (x !== 0) setPeek(true);
  else if (ms === 0) setPeek(false);
  else {
    window.setTimeout(() => {
      if (shell.style.getPropertyValue('--mini-swipe-x') === '0px') setPeek(false);
    }, ms + 40);
  }
}

function findTrackIndex(tracks: PulseTrack[], expectedTrackId: number | string, fallbackIndex: number) {
  if (expectedTrackId) {
    if (playedKeyOf(tracks[fallbackIndex]?.sid) === expectedTrackId) return fallbackIndex;
    return tracks.findIndex((track) => playedKeyOf(track.sid) === expectedTrackId);
  }
  return fallbackIndex >= 0 && fallbackIndex < tracks.length ? fallbackIndex : -1;
}

// Длительность переезда мини-плеера снизу в шапку чата (совпадает с duration-500 в pulse-player-mini).
const MINI_PLAYER_HANDOFF_MS = 500;
import { shouldRunPulseFullPlayerWork } from '../pulse/player/pulse-player-visibility';
import { useAuth } from './AuthContext';
import { useNotification } from './NotificationContext';
import { useUserCountry } from '../lib/user-geo';
import { type PulseLyricsLine } from '../pulse/player/pulse-lyrics';

import {
  buildMediaArtwork,
  clamp,
  cn,
  formatPlaybackTime,
  getTrackArtist,
  getPlayerTrackArtwork,
  getTrackDisplayTitle,
  isTrackPlayable,
  normalizeSongIds,
  normalizeText,
  normalizeTrackSource,
  parsePlaylistSongs,
  toNumber,
} from '../pulse/player/player-utils';


// Типы и константы плеера вынесены в pulse-player-types.ts (реэкспорт сохраняет публичный API).
import type {
  PulseArtwork,
  PulseCollectionKind,
  PulsePlayerMode,
  PulsePlayerState,
  PulseTrack,
} from '../pulse/player/pulse-player-types';
import { DOWNLOADS_COLLECTION_ID } from '../pulse/player/pulse-player-types';
import type { PulsePlayerContextValue } from './PulsePlayerContext';

const PRELOAD_PROGRESS_THRESHOLD = 0.5;
const PLAYER_LISTEN_COUNT_AT_SECONDS = 30;
const PLAYER_PROGRESS_LOOP_INTERVAL_MS = VISUAL_PROGRESS_STEP_MS;
/** Свёрнутый полный плеер держим в памяти ещё столько — хватает доиграть анимацию ухода (500 мс). */
const PulsePlayerModals = dynamic(
  () => import('../pulse/player/pulse-player-modals').then((mod) => mod.PulsePlayerModals),
  { ssr: false }
);

let offlineAudioPromise: Promise<typeof import('../pulse/player/offline-audio')> | null = null;
const loadOfflineAudio = () => {
  offlineAudioPromise ??= import('../pulse/player/offline-audio').catch((error: unknown) => {
    offlineAudioPromise = null;
    throw error;
  });
  return offlineAudioPromise;
};

function releaseObjectUrl(objectUrl: string | null | undefined) {
  if (!objectUrl) return null;
  unregisterOfflineBlobUrl(objectUrl);
  try {
    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    console.error('Failed to revoke audio object URL', error);
  }
  return null;
}

const FULL_PLAYER_UNMOUNT_DELAY_MS = 1000;

function saveNativeSessionSnapshot(snapshot: NativeSessionSnapshot | null): string {
  if (!IS_NATIVE_APP) return '';
  return saveNativeSessionSnapshotToStorage(snapshot);
}

function readNativeSessionSnapshot(): NativeSessionSnapshot | null {
  if (!IS_NATIVE_APP) return null;
  return readNativeSessionSnapshotFromStorage();
}

/**
 * Полный плеер (обложки, текст песни, очередь) — отдельный чанк: до первого раскрытия он не нужен
 * ни на одной странице. Грузим его заранее, когда появляется мини-плеер. Без next/dynamic:
 * тот рендерит через Suspense, а React придерживает показ после Suspense до 300 мс — раскрытие
 * заметно запаздывало бы даже с уже загруженным кодом.
 */
type PulsePlayerFullComponent = ComponentType<PulsePlayerFullProps>;
let pulsePlayerFullPromise: Promise<PulsePlayerFullComponent> | null = null;
const loadPulsePlayerFull = () => {
  pulsePlayerFullPromise ??= import('../pulse/player/pulse-player-full')
    .then((module) => module.PulsePlayerFull)
    .catch((error: unknown) => {
      // Не загрузился (сеть) — следующая попытка начнёт заново.
      pulsePlayerFullPromise = null;
      throw error;
    });
  return pulsePlayerFullPromise;
};
const PLAYER_MEDIA_POSITION_UPDATE_INTERVAL_MS = 1000;
const PULSE_COLLECTION_KINDS: PulseCollectionKind[] = ['artist', 'downloads', 'genlist', 'playlist', 'track'];

type SyncTrackProgressOptions = {
  forceProgressUpdate?: boolean;
};

type CrossfadeSession =
  | {
      phase: 'staging';
      token: number;
      outgoing: HTMLAudioElement;
      incoming: HTMLAudioElement;
      nextIndex: number;
      nextTrack: PulseTrack;
      trackId: number;
      trackSource: string;
      resolvedSource: string;
      isFromCache: boolean;
      blobUrl: string | null;
      startedAtMs: number;
    }
  | {
      phase: 'fading';
      token: number;
      outgoing: HTMLAudioElement;
      incoming: HTMLAudioElement;
      startedAtMs: number;
      durationMs: number;
    };

function syncWindowAudioElement(element: HTMLAudioElement | null) {
  if (typeof window !== 'undefined') {
    window.audio = element;
  }
}

function readSavedVolume() {
  if (typeof window === 'undefined') return 0.7;

  // Ключ постоянный, поэтому хранится сырой строкой и читается уже числом: тишина (0) —
  // валидное значение, и отбрасывать её как «пусто» нельзя, иначе звук сам прыгал на 70%.
  const rawVolume = cache.get<number | string>('pulse-volume');
  const savedVolume = typeof rawVolume === 'number' ? rawVolume : Number.parseFloat(String(rawVolume ?? ''));
  if (!Number.isFinite(savedVolume)) return 0.7;
  return clamp(savedVolume, 0, 1);
}

export function PulsePlayerEngine({ publish }: {
  publish: (value: PulsePlayerContextValue) => void;
}) {
  const router = useRouter();
  // Во время звонка плеер не виден и молчит, но остаётся смонтированным (см. isPlayerSuspendedPath).
  const isSuspended = isPlayerSuspendedPath(usePathname());
  const { isAuthenticated, lang } = useAuth();
  useEffect(() => {
    setPulseEventsEnabled(isAuthenticated);
  }, [isAuthenticated]);
  const { showNote } = useNotification();

  const primaryAudioRef = useRef<HTMLAudioElement | null>(null);
  const secondaryAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadingOutAudioRef = useRef<HTMLAudioElement | null>(null);
  const fadingOutBlobUrlRef = useRef<string | null>(null);
  const crossfadeTimerRef = useRef<number | null>(null);
  const crossfadeActiveRef = useRef(false);
  const crossfadeTriggeredSessionRef = useRef<number | null>(null);
  const crossfadeSessionRef = useRef<CrossfadeSession | null>(null);
  const crossfadeTokenRef = useRef(0);
  const secondaryPrimedRef = useRef(false);
  const triggerWebCrossfadeRef = useRef<((nextIndex: number, remainingSec: number) => void) | null>(null);
  const stepCrossfadeRef = useRef<(() => void) | null>(null);
  const cancelCrossfadeRef = useRef<((restoreVolume?: boolean, options?: { keepPreloaded?: boolean }) => void) | null>(null);
  const primeCrossfadeDeckRef = useRef<(() => void) | null>(null);
  const sourceRequest = useRef(0);
  const [nativeLoad, setNativeLoad] = useState<{ sid: string } | null>(null);
  const preparedRadio = useRef<{ seed: PulseTrack; tracks: PulseTrack[] } | null>(null);
  const [nativeAudioReady, setNativeAudioReady] = useState(false);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const progressLoopRef = useRef<number | null>(null);
  const lastMediaPositionUpdateRef = useRef(0);
  const collectionRequestIdRef = useRef(0);
  const preloadStartedRef = useRef(false);
  // Предрезолвленный источник следующего трека (blob:/http) — готовится заранее,
  // пока играет текущий, чтобы переход по ended на iOS был полностью синхронным.
  const preloadedNextRef = useRef<{ trackId: number; src: string; isBlobUrl: boolean } | null>(null);
  const playbackSessionRef = useRef(0);
  const listenReportedSessionRef = useRef<number | null>(null);
  const currentSongIdRef = useRef(0);
  /** Счётчик авто-ретраев при сбое ЗАГРУЗКИ трека (сеть/таймаут), чтобы не путать с регион-блоком. */
  const loadErrorRetryRef = useRef(0);
  const nativeRetryPositionRef = useRef(0);
  const currentCollectionIdRef = useRef('0');
  const currentIsPlaylistRef = useRef(false);
  const playlistRef = useRef<PulseTrack[]>([]);
  const indexRef = useRef(0);
  const seekingSliderRef = useRef<'desktop' | 'mobile' | null>(null);

  const volumeSliderRef = useRef<HTMLInputElement | null>(null);
  const ghostMiniSeekInputRef = useRef<HTMLInputElement | null>(null);
  const ghostMiniTimeLabelRef = useRef<HTMLDivElement | null>(null);
  const ghostMiniVolumeSliderRef = useRef<HTMLInputElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const mediaSessionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerCloseTimerRef = useRef<number | null>(null);
  const {
    desktopCurrentTimeLabelRef,
    desktopSeekInputRef,
    mobileCurrentTimeLabelRef,
    mobileSeekInputRef,
    syncVisualProgress,
  } = useVisualAudioProgress(audioRef, seekingSliderRef);

  const { changeEqGain, eqGains, hasActiveEq, initWebAudio, resetEqGains, resumeWebAudio } = useEqualizer(audioRef);
  const { changeCrossfadeSeconds, crossfadeSeconds, crossfadeSecondsRef, resetCrossfade, syncNativeCrossfade } = useCrossfade(audioRef);

  useLayoutEffect(() => {
    if (!isNativeIosEqualizer() && !audioRef.current) {
      audioRef.current = primaryAudioRef.current;
    }
  }, []);

  useEffect(() => {
    if (!isNativeIosEqualizer()) return;
    let active = true;
    void import('../pulse/player/native-ios-audio').then(({ getSharedNativeIosAudio }) => {
      if (!active) return;
      audioRef.current = getSharedNativeIosAudio() as unknown as HTMLAudioElement;
      initWebAudio();
      syncNativeCrossfade();
      setNativeAudioReady(true);
    });
    return () => {
      active = false;
    };
  }, [initWebAudio, syncNativeCrossfade]);
  const likedSongIdsRef = useRef<number[]>([]);
  /** Лайкнут ли играющий трек (по рефам — безопасно из обработчиков, привязанных при монтировании). */
  const isCurrentTrackLiked = () => {
    // -5 — ГенЛист «Твой» (рекомендации), не избранное: лайк определяется только списком избранных.
    return likedSongIdsRef.current.includes(currentSongIdRef.current);
  };
  const [isEqualizerOpen, setIsEqualizerOpen] = useState(false);
  const [canUseEqualizer, setCanUseEqualizer] = useState(false);

  useEffect(() => () => {
    if (playerCloseTimerRef.current !== null) {
      window.clearTimeout(playerCloseTimerRef.current);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- возможность EQ определяет браузер после гидратации
    setCanUseEqualizer(!shouldDisableWebAudioForDevice());
  }, []);

  const [isVisible, setIsVisible] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [mode, setModeState] = useState<PulsePlayerMode>('mini');
  const modeRef = useRef<PulsePlayerMode>('mini');
  const setMode = useCallback((nextMode: PulsePlayerMode) => {
    modeRef.current = nextMode;
    setModeState(nextMode);
  }, []);

  const [playlist, setPlaylist] = useState<PulseTrack[]>([]);
  const [index, setIndex] = useState(0);
  const [isPlaylist, setIsPlaylist] = useState(false);
  const [playlistId, setPlaylistId] = useState('0');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(() => readSavedVolume());
  // Живая громкость для обработчиков, привязанных один раз (ended → nextTrack → showPlayer):
  // их замыкание держит громкость с момента загрузки страницы.
  const volumeRef = useRef(volume);
  const [lyricsLines, setLyricsLines] = useState<PulseLyricsLine[]>([]);
  const lyricsEnabled = useSyncExternalStore(
    subscribeLyricsEnabled,
    () => readLyricsEnabled(),
    getServerLyricsEnabled,
  );
  const [seekValue, setSeekValue] = useState(0);
  // Последнее отправленное значение перемотки: итоговый change после pointerup не должен слать то же значение второй раз.
  const updateSeekValue = (value: number) => setSeekValue(value);
  const [activeSeekSlider, setActiveSeekSlider] = useState<'desktop' | 'mobile' | null>(null);
  // Зеркало isPlaying для обработчиков аудио, подписанных один раз: сверяем кнопку с реальным состоянием <audio>.
  const isPlayingMirrorRef = useRef(false);
  const [listenCounted, setListenCounted] = useState(false);
  const [statusAudio, setStatusAudio] = useState('');
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isRadioMode, setIsRadioMode] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('none');
  const repeatModeRef = useRef<RepeatMode>('none');
  // Статус принудительного сохранения текущего трека: 'idle' | 'saving' | 'saved' | 'already' | 'error'

  const [radioSeedName, setRadioSeedName] = useState('');

  const touchStartXRef = useRef<number | null>(null);
  const touchStartFullRef = useRef<{ x: number, y: number } | null>(null);
  const touchStartMiniRef = useRef<{ x: number, y: number } | null>(null);
  // Ширина пилюли мини-плеера: замеряется на touchstart для расчёта доката карусели.
  // State, а не ref: значение читается при рендере (проп в PulsePlayerMini).
  // Радио: трек-источник, набор уже воспроизведённых ID, флаг загрузки
  const radioSeedTrackIdRef = useRef<number>(0);
  /** Исходный sid семени радио (бывает виртуальным ext_…): сервер сам запишет такой трек в базу. */
  const radioSeedRawRef = useRef('');
  /** Бесконечная очередь: радио по треку, Вейв или Вейв по артисту (общий код подгрузки, разные источники). */
  const infiniteKindRef = useRef<'radio' | 'wave' | 'artist_wave'>('radio');
  const [infiniteKind, setInfiniteKind] = useState<'radio' | 'wave' | 'artist_wave'>('radio');
  const artistWaveIdRef = useRef('');
  const infiniteSessionRef = useRef(0);
  const waveSessionRef = useRef<WaveSession | null>(null);
  /** playCollection для вызова из самого себя (откат на одиночный трек): прямой рекурсии линтер не пропускает. */
  const playCollectionRef = useRef<((kind: PulseCollectionKind, id: number | string, forceReload?: boolean, shuffle?: number, startIndex?: number) => Promise<void>) | null>(null);
  /** Артисты последних пропусков в Вейве: сервер на полчаса убирает их из выдачи. */
  const waveSkipArtistsRef = useRef<Array<{ key: string; at: number }>>([]);
  /** Уже игравшие в радио/Вейве: id из базы или ключ виртуального трека (ext_yandex_123). */
  const radioPlayedIdsRef = useRef<Set<number | string>>(new Set());
  const radioLoadingRef = useRef(false);
  const isRadioModeRef = useRef(false);
  const radioSeedNameRef = useRef('');


  const currentTrack = playlist[index] ?? null;
  const prevTrackObj = playlist[index - 1] ?? null;
  const nextTrackObj = playlist[index + 1] ?? null;
  // Виртуальные треки Яндекса (sid ext_…): id в базе появляется после первого взаимодействия (запуск, лайк…) —
  // запоминаем соответствие, и дальше трек для плеера обычный (лайк, история, текст, «В плейлист», пульт).
  const resolvedExternalIds = useResolvedExternalIds();
  const resolvingExtRef = useRef<Set<string>>(new Set());
  const currentSongId = songIdWith(resolvedExternalIds, currentTrack?.sid);
  const currentTrackKey = currentSongId > 0 ? String(currentSongId) : pulseExternalKeyOf(currentTrack?.sid);
  const registerResolvedExternal = (key: string, songId: number) => {
    registerResolvedExternalId(key, songId);
    if (pulseExternalKeyOf(playlistRef.current[indexRef.current]?.sid) === key) currentSongIdRef.current = songId;
  };
  const resolveExternalTrack = (key: string) => {
    if (getResolvedExternalIds()[key] || resolvingExtRef.current.has(key)) return;
    resolvingExtRef.current.add(key);
    AncialAPI.pulseGetTrack<{ track?: { id?: number | string } }>(key)
      .then((response) => registerResolvedExternal(key, toNumber(response?.track?.id)))
      .catch(() => { /* мост недоступен — трек играет и без id, повторим при лайке/событиях */ })
      .finally(() => resolvingExtRef.current.delete(key));
  };
  const { cacheCurrentTrackInBackground, deleteOfflineTrack, offlineSaveStatus, saveCurrentTrack } = useOfflineAudioSave(currentTrack);
  // Страна пользователя: мгновенно из кэша, затем обновляем из GetCountry.php
  const userCountry = useUserCountry();
  const playerTitle = getTrackDisplayTitle(currentTrack, lang);
  const playerArtist = getTrackArtist(currentTrack, lang);
  const playerArtwork = getPlayerTrackArtwork(currentTrack);
  const prevArtwork = getPlayerTrackArtwork(prevTrackObj);
  const nextArtwork = getPlayerTrackArtwork(nextTrackObj);
  // Открытый чат забирает мини-плеер к себе в шапку. Нижний при этом ещё полсекунды остаётся
  // смонтированным и уезжает вниз, пока плеер в шапке выезжает сверху.
  const miniPlayerSlot = useMiniPlayerSlot();
  const [prevMiniPlayerSlot, setPrevMiniPlayerSlot] = useState<HTMLElement | null>(null);
  const [bottomMiniLeaving, setBottomMiniLeaving] = useState(false);
  if (miniPlayerSlot !== prevMiniPlayerSlot) {
    setPrevMiniPlayerSlot(miniPlayerSlot);
    setBottomMiniLeaving(Boolean(miniPlayerSlot && !prevMiniPlayerSlot));
  }
  const showBottomMiniPlayer = !miniPlayerSlot || bottomMiniLeaving;

  // Совместное прослушивание: с кем слушаем, кто слушает вместе и последнее состояние хоста.
  const listenAlong = useSyncExternalStore(subscribeListenAlong, getListenAlongSnapshot, getServerListenAlongSnapshot);
  // Устройства аккаунта: звук всегда только на одном, остальные работают пультами.
  const remoteDevices = useSyncExternalStore(subscribeRemoteDevices, getRemoteDevicesSnapshot, getServerRemoteDevicesSnapshot);
  const isRemoteDevice = remoteDevices.isRemote;
  const isActiveDevice = remoteDevices.isActiveSelf;
  // Соседняя вкладка — такой же получатель состояния, хотя устройство то же самое.
  const hasOtherDevices = remoteDevices.connections > 1 || remoteDevices.devices.length > 1;
  const remoteState = remoteDevices.state;
  const [remoteTime, setRemoteTime] = useState(0);
  const followingHostId = listenAlong.followingHostId;
  useEffect(() => {
    if (!bottomMiniLeaving) return;
    const timer = window.setTimeout(() => setBottomMiniLeaving(false), MINI_PLAYER_HANDOFF_MS);
    return () => window.clearTimeout(timer);
  }, [bottomMiniLeaving]);
  // На страницах без плеера (кино) провайдер не монтируется — см. PulsePlayerBoundary.
  const effectivePlayerVisible = isMounted && !isSuspended;

  const isPlayerAnimatingIn = isVisible && isMounted;
  const isFullPlayerActive = shouldRunPulseFullPlayerWork(mode, isVisible, isMounted);
  const externalPlaylistLabel = useMemo(() => {
    if (!IS_NATIVE_APP || !isFullPlayerActive) return '';
    if (isRadioMode) {
      if ((infiniteKind !== 'wave' && infiniteKind !== 'artist_wave') || !lang?.pulse_wave) return '';
      const wave = lang.pulse_wave;
      return radioSeedName ? `${wave} · ${radioSeedName}` : wave;
    }
    if (!isPlaylist || playlistId === '0') return '';
    const builtin = getPulseBuiltinPlaylistTitle(playlistId, lang ?? undefined);
    if (builtin) return builtin;
    const meta = readPulseJsonCache<{ playlist?: PulsePlaylistMeta }>(getPulsePlaylistCacheKey(playlistId))?.playlist;
    if (Number(meta?.type) === 3) return lang?.playlist_favorites || lang?.favoritetracks || '';
    return decodeHtmlEntities(meta?.name);
  }, [isFullPlayerActive, isRadioMode, infiniteKind, lang, radioSeedName, isPlaylist, playlistId]);
  // На пульте плеер показывает чужое воспроизведение: своё аудио здесь пустое.
  const effectiveIsPlaying = isRemoteDevice ? Boolean(remoteState?.playing) : isPlaying;
  const effectiveDuration = isRemoteDevice ? (remoteState?.durationMs ?? 0) / 1000 : duration;
  const effectiveCurrentTime = isRemoteDevice ? remoteTime : currentTime;
  const displayedCurrentTime = activeSeekSlider ? seekValue : effectiveCurrentTime;
  useEffect(() => {
    isPlayingMirrorRef.current = isPlaying;
  });

  const notify = useCallback(({
    content,
    html,
    time = 4,
    type = 'info',
  }: {
    content: React.ReactNode;
    html?: boolean;
    time?: number;
    type?: 'error' | 'info' | 'success';
  }) => {
    showNote({
      content,
      html,
      time,
      type,
    });
  }, [showNote]);

  // lang для использования внутри статичного audio-эффекта (там прямое замыкание было бы устаревшим).
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const syncWindowState = () => {
    if (typeof window === 'undefined') return;

    const nextState: PulsePlayerState = {
      currentSongId: currentSongIdRef.current,
      isPlaylist: currentIsPlaylistRef.current,
      listenCounted,
      listenedCounted: listenCounted,
      playlistId: currentCollectionIdRef.current,
    };

    window.PlayerState = nextState;
    window._pulseLikedSongs = likedSongIdsRef.current;
    window.statusAudio = statusAudio;
    window.dispatchEvent(
      new CustomEvent('pulse-state-change', {
        detail: {
          currentSongId: currentSongIdRef.current,
          currentTrack,
          isOpen: isVisible,
          isPlaying,
          isPlaylist: currentIsPlaylistRef.current,
          mode,
          playlist: playlistRef.current,
          playlistId: currentCollectionIdRef.current,
        },
      }),
    );
  };

  const setPlaylistState = (nextPlaylist: PulseTrack[]) => {
    playlistRef.current = nextPlaylist;
    setPlaylist(nextPlaylist);
  };

  const setPlaylistIndex = (nextIndex: number) => {
    indexRef.current = nextIndex;
    setIndex(nextIndex);
  };

  const setPlaylistMode = (nextIsPlaylist: boolean, nextPlaylistId: string) => {
    currentIsPlaylistRef.current = nextIsPlaylist;
    currentCollectionIdRef.current = nextPlaylistId;
    setIsPlaylist(nextIsPlaylist);
    setPlaylistId(nextPlaylistId);

    // Сбрасываем режим радио/Вейва при ручном запуске нового плейлиста/трека
    if (!nextPlaylistId.startsWith('radio_') && nextPlaylistId !== 'wave' && !nextPlaylistId.startsWith('artist_wave_')) {
      isRadioModeRef.current = false;
      waveSessionRef.current = null;
      setIsRadioMode(false);
      setRadioSeedName('');
      radioSeedNameRef.current = '';
    }
  };

  const updateMediaPositionState = () => {
    const audio = audioRef.current;
    if (!audio || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (typeof navigator.mediaSession.setPositionState !== 'function') return;

    try {
      navigator.mediaSession.setPositionState({
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
        playbackRate: audio.playbackRate,
        position: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      });
    } catch {
      // ignore unsupported position state errors
    }
  };

  const forceUpdateMediaPositionState = () => {
    lastMediaPositionUpdateRef.current = Date.now();
    updateMediaPositionState();
  };

  // Ведомый не управляет воспроизведением: проверки читают ref, чтобы не пересоздавать обработчики.
  const followingHostIdRef = useRef(0);
  const hasListenersRef = useRef(false);
  /** true, пока трек включает сама синхронизация: такой запуск из комнаты не выкидывает. */
  const followDrivenPlayRef = useRef(false);
  /** Слушатель сам поставил паузу: она переживает смену трека, пока он не нажмёт плей. */
  const followerPausedRef = useRef(false);
  /** Играет ли сейчас хост — чтобы отличать свою паузу от паузы хоста. */
  const hostPlayingRef = useRef(false);

  /** Вид и «чистый» идентификатор коллекции — по ним пульт соберёт ту же очередь у себя. */
  const offlineCollectionRef = useRef(false);
  const currentCollectionKindRef = useRef<PulseCollectionKind | ''>('');
  const currentCollectionRawIdRef = useRef('');
  /** Что мы попросили включить на активном устройстве — на случай, если оно окажется недоступно. */
  const pendingRemotePlayRef = useRef<{ kind: PulseCollectionKind; id: number | string; forceReload: boolean; shuffle: number; startIndex: number; expectedSongId: number | string | null | undefined; at: number } | null>(null);
  /** Очередь разошлась с коллекцией (перемешивание, правки, радио, «Сохранённые») — шлём её целиком. */
  const queueDirtyRef = useRef(false);
  const queueShuffledRef = useRef(false);
  /** Позиция, на которую надо встать сразу после загрузки трека (перенос с другого устройства). */
  const pendingSeekMsRef = useRef(0);

  /**
   * Подключаемся к чужому прослушиванию: свою музыку сразу останавливаем, иначе она продолжала бы
   * играть, пока едет первый трек хоста, а контролы уже вели бы себя как у ведомого.
   */
  const handleJoinListenAlong = (hostId: number | string) => {
    // Слушаем чужое здесь — значит, звук аккаунта переезжает на это устройство.
    claimActiveDevice();
    audioRef.current?.pause();
    followerPausedRef.current = false;
    joinListenAlong(hostId);
  };

  /** Слушатель включил свою музыку — управление только у хоста, поэтому выходим из комнаты. */
  const leaveRoomOnOwnPlayback = () => {
    if (followingHostIdRef.current > 0 && !followDrivenPlayRef.current) {
      leaveListenAlong();
    }
  };

  /**
   * Хост отдаёт слушателям трек, позицию и признак «играет». Без слушателей молчим.
   * force — когда сервер сам просит состояние для только что подключившегося: признак «есть слушатели»
   * к этому моменту ещё не обновился эффектом, и обычная отправка потерялась бы.
   */
  const emitPlaybackState = useCallback((force = false) => {
    const audio = audioRef.current;
    if (!audio) return;

    const playing = !audio.paused && !audio.ended;
    const positionMs = Math.round((Number.isFinite(audio.currentTime) ? audio.currentTime : 0) * 1000);

    // Пультам — трек, позиция и место в очереди. Пульт сам ничего не вещает: звук не у него.
    if (!isRemotePlayback() && (force || hasOtherDevicesNow())) {
      sendDeviceState({
        durationMs: Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : 0,
        index: indexRef.current,
        playing,
        positionMs,
        trackId: currentSongIdRef.current,
      });
    }

    if (isRemotePlayback()) return;
    if (!force && !hasListenersRef.current) return;

    sendListenState({ playing, positionMs, trackId: currentSongIdRef.current });
  }, []);

  const finishSeek = () => {
    if (!seekingSliderRef.current) return;
    seekingSliderRef.current = null;
    setActiveSeekSlider(null);
    // Пульт и ведомый слушатель позиции своего аудио не меняют — им нечего досинхронизировать.
    if (followingHostIdRef.current > 0 || isRemotePlayback()) return;
    const audio = audioRef.current;
    if (audio && Number.isFinite(audio.currentTime)) {
      setCurrentTime(audio.currentTime);
      updateSeekValue(audio.currentTime);
    }
    syncVisualProgress();
  };

  const cancelCrossfade = (restoreVolume = true, options?: { keepPreloaded?: boolean }) => {
    crossfadeTokenRef.current += 1;
    if (crossfadeTimerRef.current !== null) {
      window.clearInterval(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    const session = crossfadeSessionRef.current;
    crossfadeSessionRef.current = null;
    if (session?.phase === 'staging') {
      session.incoming.pause();
      session.incoming.removeAttribute('src');
      session.incoming.load();
      session.incoming.volume = volumeRef.current;
      if (options?.keepPreloaded && session.resolvedSource && session.trackId > 0) {
        if (preloadedNextRef.current?.isBlobUrl && preloadedNextRef.current.src !== session.blobUrl) {
          releaseObjectUrl(preloadedNextRef.current.src);
        }
        preloadedNextRef.current = {
          trackId: session.trackId,
          src: session.resolvedSource,
          isBlobUrl: Boolean(session.blobUrl),
        };
      } else {
        releaseObjectUrl(session.blobUrl);
      }
    }
    const outgoing = fadingOutAudioRef.current;
    if (outgoing) {
      fadingOutAudioRef.current = null;
      outgoing.pause();
      outgoing.removeAttribute('src');
      outgoing.load();
      outgoing.volume = volumeRef.current;
    }
    fadingOutBlobUrlRef.current = releaseObjectUrl(fadingOutBlobUrlRef.current);
    crossfadeActiveRef.current = false;
    if (restoreVolume && audioRef.current) {
      audioRef.current.volume = volumeRef.current;
    }
  };

  /**
   * На Android WebView / Chrome вторая дека <audio> ни разу не играла в видимом окне,
   * поэтому в фоне Chromium откладывает её загрузку (DeferMediaLoad) до возврата в приложение.
   * Однократный «прогрев» 10 мс тишиной в видимом окне по жесту пользователя снимает блокировку.
   */
  const primeCrossfadeDeck = () => {
    if (nativeAudioReady || secondaryPrimedRef.current || crossfadeSecondsRef.current <= 0) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const idleDeck = audioRef.current === primaryAudioRef.current ? secondaryAudioRef.current : primaryAudioRef.current;
    if (
      !idleDeck ||
      idleDeck === fadingOutAudioRef.current ||
      crossfadeSessionRef.current?.incoming === idleDeck
    ) {
      return;
    }
    secondaryPrimedRef.current = true;
    idleDeck.volume = Math.min(MIN_AUDIBLE_CROSSFADE_VOLUME, Math.max(volumeRef.current, MIN_AUDIBLE_CROSSFADE_VOLUME));
    idleDeck.src = SILENT_WAV_DATA_URI;
    idleDeck.load();
    void idleDeck.play()
      .then(() => {
        if (
          audioRef.current === idleDeck ||
          fadingOutAudioRef.current === idleDeck ||
          crossfadeSessionRef.current?.incoming === idleDeck
        ) {
          return;
        }
        idleDeck.pause();
        idleDeck.removeAttribute('src');
        idleDeck.load();
        idleDeck.volume = volumeRef.current;
      })
      .catch(() => {
        secondaryPrimedRef.current = false;
      });
  };

  const commitSeekValue = (value: number) => {
    if (followingHostIdRef.current > 0 || !Number.isFinite(value)) return;
    updateSeekValue(value);
    if (isRemotePlayback()) {
      sendDeviceCommand('seek', Math.round(value * 1000));
      return;
    }
    cancelCrossfade();
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration - value > crossfadeSecondsRef.current + 1) {
      crossfadeTriggeredSessionRef.current = null;
    }
    audio.currentTime = value;
    setCurrentTime(value);
    forceUpdateMediaPositionState();
    emitPlaybackState();
    syncVisualProgress();
  };

  const clearMediaSession = () => {
    // Cancel any pending debounced metadata update first
    if (mediaSessionDebounceRef.current !== null) {
      clearTimeout(mediaSessionDebounceRef.current);
      mediaSessionDebounceRef.current = null;
    }

    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    try {
      navigator.mediaSession.playbackState = 'none';
    } catch { }

    try {
      navigator.mediaSession.metadata = null;
    } catch { }

    const actions = [
      'play',
      'pause',
      'previoustrack',
      'nexttrack',
      'stop',
      'seekto',
      'seekbackward',
      'seekforward',
    ] as const;

    actions.forEach((action) => {
      try {
        navigator.mediaSession.setActionHandler(action, null);
      } catch {
        // ignore unsupported action handlers
      }
    });
  };

  const bindMediaSession = () => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    try {
      // Через мост window.play (togglePlay): он знает про пульт и подгружает показанный трек.
      navigator.mediaSession.setActionHandler('play', () => {
        if (audioRef.current?.paused !== false) window.play?.();
      });
    } catch { }

    try {
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
      });
    } catch { }

    try {
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        window.prevplaylisttrack?.();
      });
    } catch { }

    try {
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        window.nextplaylisttrack?.();
      });
    } catch { }

    try {
      navigator.mediaSession.setActionHandler('stop', () => {
        window.PlayerClose?.();
      });
    } catch { }

    try {
      navigator.mediaSession.setActionHandler('seekto', (event) => {
        if (!audioRef.current) return;
        if (typeof event.seekTime !== 'number') return;

        audioRef.current.currentTime = event.seekTime;
        setCurrentTime(event.seekTime);
        setSeekValue(event.seekTime);
        syncVisualProgress();
        forceUpdateMediaPositionState();
      });
    } catch { }
  };

  const syncTrackProgress = (options: SyncTrackProgressOptions = {}) => {
    const audio = audioRef.current;
    if (!audio) return;

    const { forceProgressUpdate = false } = options;
    const nextCurrentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    const nextDuration = Number.isFinite(audio.duration) ? audio.duration : 0;

    // Слайдеры и таймеры обновляются напрямую через DOM-рефы в useVisualAudioProgress,
    // поэтому React-состояние времени/длительности обновляем только при смене длительности
    // или явном forceProgressUpdate (старт, перемотка, пауза), не перерисовывая провайдер 4 раза в секунду.
    setDuration((prev) => (prev === nextDuration ? prev : nextDuration));
    if (forceProgressUpdate) {
      setCurrentTime(nextCurrentTime);

      if (!seekingSliderRef.current) {
        setSeekValue(nextCurrentTime);
      }
    }

    if (
      !listenCounted &&
      listenReportedSessionRef.current !== playbackSessionRef.current &&
      nextCurrentTime >= PLAYER_LISTEN_COUNT_AT_SECONDS &&
      currentSongIdRef.current > 0
    ) {
      listenReportedSessionRef.current = playbackSessionRef.current;
      setListenCounted(true);
      // Режим «лайкнутые»: трек сохраняется офлайн, только когда он прослушан и лайкнут.
      if (cache.audio.getAutoSaveMode() === 'liked' && isCurrentTrackLiked()) {
        cacheCurrentTrackInBackground(playlistRef.current[indexRef.current] ?? null);
      }
      AncialAPI.pulseTrackAction('listened', currentSongIdRef.current).catch(() => {
        // ignore listen counter errors
      });
      AncialAPI.pulseTrackAction('history_add', currentSongIdRef.current).catch(() => {
        // ignore history errors
      });
    }

    const remainingSec = nextDuration > 0 ? Math.max(0, nextDuration - nextCurrentTime) : 0;
    const crossfadeSec = crossfadeSecondsRef.current;
    const nextPlayableIndex = findNextCrossfadeTrackIndex(
      playlistRef.current,
      indexRef.current,
      repeatModeRef.current,
      isRadioModeRef.current,
      (track) => isPulseTrackDisliked(track),
    );

    if (
      !preloadStartedRef.current &&
      nextDuration > 0 &&
      (nextCurrentTime / nextDuration > PRELOAD_PROGRESS_THRESHOLD || (crossfadeSec > 0 && remainingSec <= crossfadeSec + 12))
    ) {
      const nextTrack = nextPlayableIndex >= 0
        ? playlistRef.current[nextPlayableIndex]
        : playlistRef.current[indexRef.current + 1];
      if (preloadAudioRef.current && nextTrack && isTrackPlayable(nextTrack, userCountry)) {
        preloadStartedRef.current = true;

        // Резолвим источник следующего трека заранее: IndexedDB → blob:, иначе сеть.
        // Пока текущий трек играет, JS жив — все await безопасны. К моменту ended/кроссфейда
        // источник уже готов, и переключение происходит синхронно (важно для iOS PWA и Android в фоне).
        const nextTrackId = songIdWith(getResolvedExternalIds(), nextTrack.sid);
        const nextSource = normalizeTrackSource(nextTrack.src);
        const request = sourceRequest.current;
        void (async () => {
          try {
            let resolved = nextSource;
            let isBlobUrl = false;
            if (nextTrackId > 0) {
              const { getCachedAudioObjectUrl } = await loadOfflineAudio();
              const localBlobUrl = await getCachedAudioObjectUrl(nextTrackId);
              if (localBlobUrl) {
                resolved = localBlobUrl;
                isBlobUrl = true;
              }
            }
            // Пока читали IndexedDB, мог смениться трек, очередь или сам плеер.
            const expectedTrack = nextPlayableIndex >= 0
              ? playlistRef.current[nextPlayableIndex]
              : playlistRef.current[indexRef.current + 1];
            if (request !== sourceRequest.current || expectedTrack !== nextTrack) {
              if (isBlobUrl) releaseObjectUrl(resolved);
              return;
            }
            if (preloadedNextRef.current?.isBlobUrl) releaseObjectUrl(preloadedNextRef.current.src);
            preloadedNextRef.current = { trackId: nextTrackId, src: resolved, isBlobUrl };
            // Прогреваем сетевой источник в отдельном аудио-элементе,
            // чтобы при переходе данные уже были в HTTP-кэше WebKit.
            if (!isBlobUrl && preloadAudioRef.current) {
              preloadAudioRef.current.src = resolved;
            }
          } catch (e) {
            console.error('Failed to preload next track source', e);
          }
        })();
      }
    }

    // Плавный кроссфейд на Web / Android (iOS Native делает свой кроссфейд внутри AVPlayer).
    if (
      !nativeAudioReady &&
      crossfadeSec > 0 &&
      !crossfadeSessionRef.current &&
      !audio.paused &&
      !audio.ended &&
      !isRemotePlayback() &&
      followingHostIdRef.current === 0 &&
      repeatModeRef.current !== 'one' &&
      crossfadeTriggeredSessionRef.current !== playbackSessionRef.current &&
      nextDuration >= crossfadeSec * 2.5 &&
      remainingSec > 0.35 &&
      remainingSec <= crossfadeSec &&
      nextPlayableIndex >= 0
    ) {
      triggerWebCrossfadeRef.current?.(nextPlayableIndex, remainingSec);
      return;
    }

    const now = Date.now();
    if (
      forceProgressUpdate ||
      now - lastMediaPositionUpdateRef.current >= PLAYER_MEDIA_POSITION_UPDATE_INTERVAL_MS
    ) {
      forceUpdateMediaPositionState();
    }

    if (!document.hidden) syncVisualProgress();
  };


  const stopProgressLoop = () => {
    if (progressLoopRef.current !== null) {
      window.clearTimeout(progressLoopRef.current);
      progressLoopRef.current = null;
    }
  };

  const startProgressLoop = () => {
    stopProgressLoop();
    if (document.hidden) return;

    const tick = () => {
      syncTrackProgress();

      if (audioRef.current && !audioRef.current.paused && !audioRef.current.ended) {
        progressLoopRef.current = window.setTimeout(tick, PLAYER_PROGRESS_LOOP_INTERVAL_MS);
      } else {
        progressLoopRef.current = null;
      }
    };

    progressLoopRef.current = window.setTimeout(tick, PLAYER_PROGRESS_LOOP_INTERVAL_MS);
  };

  const showPlayer = () => {
    if (playerCloseTimerRef.current !== null) {
      window.clearTimeout(playerCloseTimerRef.current);
      playerCloseTimerRef.current = null;
    }

    // Громкость уже живёт в состоянии плеера — перечитывать хранилище на каждом открытии нельзя:
    // плеер открывается и при смене трека, и при синхронизации с другим устройством.
    if (audioRef.current && !crossfadeActiveRef.current) {
      audioRef.current.volume = volumeRef.current;
    }

    setIsMounted(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setIsVisible(true);
      });
    });
  };

  // Провайдер выгружают на страницах без плеера (кино): звук, Media Session и комната совместного
  // прослушивания остаться не должны. Устройство из списка аккаунта убирает retireDevice выше.
  const clearMediaSessionRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    clearMediaSessionRef.current = clearMediaSession;
  });
  useEffect(() => {
    const audio = audioRef.current;
    const primaryDeck = primaryAudioRef.current;
    const secondaryDeck = secondaryAudioRef.current;
    const requests = sourceRequest;
    return () => {
      requests.current++;
      if (followingHostIdRef.current > 0) {
        leaveListenAlong();
      } else if (hasListenersRef.current) {
        closeListenAlongRoom();
      }
      if (preloadedNextRef.current?.isBlobUrl) releaseObjectUrl(preloadedNextRef.current.src);
      preloadedNextRef.current = null;
      crossfadeTokenRef.current += 1;
      if (crossfadeTimerRef.current !== null) {
        window.clearInterval(crossfadeTimerRef.current);
        crossfadeTimerRef.current = null;
      }
      if (crossfadeSessionRef.current?.phase === 'staging') {
        releaseObjectUrl(crossfadeSessionRef.current.blobUrl);
      }
      crossfadeSessionRef.current = null;
      fadingOutBlobUrlRef.current = releaseObjectUrl(fadingOutBlobUrlRef.current);
      fadingOutAudioRef.current = null;
      crossfadeActiveRef.current = false;
      const decks = new Set<HTMLAudioElement | null>([audioRef.current, audio, primaryDeck, secondaryDeck]);
      decks.forEach((deck) => {
        if (!deck) return;
        deck.pause();
        deck.removeAttribute('src');
        deck.load();
      });
      if (activeBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        } catch (error) {
          console.error('Failed to revoke object URL on player unmount', error);
        }
        activeBlobUrlRef.current = null;
      }
      clearMediaSessionRef.current();
    };
  }, []);

  // Звонок: ставим на паузу и снимаем Media Session, чтобы плеер не перехватывал медиаклавиши и шторку.
  // После звонка плеер возвращается на паузе с тем же треком (автоматически не играет).
  const mediaSessionControlRef = useRef({ clear: () => {}, restore: () => {} });
  useEffect(() => {
    mediaSessionControlRef.current = {
      clear: clearMediaSession,
      restore: () => {
        // Провайдер выгружают — восстанавливать нечего (ref аудио к этому моменту уже пуст).
        if (!audioRef.current || !currentTrack) return;
        bindMediaSession();
        if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
          navigator.mediaSession.metadata = new MediaMetadata({
            album: normalizeText(currentTrack.album) || 'Zypo',
            artist: playerArtist,
            artwork: buildMediaArtwork(currentTrack),
            title: playerTitle,
          });
        }
      },
    };
  });
  useEffect(() => {
    if (!isSuspended) return;
    cancelCrossfade();
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
      setIsPlaying(false);
    }
    mediaSessionControlRef.current.clear();
    return () => mediaSessionControlRef.current.restore();
  }, [isSuspended]);

  const closePlayer = () => {
    // Крестик на пульте закрывает воспроизведение, а не только своё окно: музыка на аккаунте одна,
    // и оставлять её играть на другом устройстве после закрытия было бы странно.
    if (isRemotePlayback()) sendDeviceCommand('close');

    // Закрыли плеер — выходим из чужой комнаты, а свою распускаем: слушать больше нечего.
    // На пульте комната чужая только на вид: её ведёт то устройство, где идёт звук.
    if (followingHostIdRef.current > 0) {
      leaveListenAlong();
    } else if (hasListenersRef.current && !isRemotePlayback()) {
      closeListenAlongRoom();
    }
    sourceRequest.current++;
    collectionRequestIdRef.current++;
    infiniteSessionRef.current++;
    waveSessionRef.current = null;
    // Звука на аккаунте больше нет — пультам показывать нечего.
    releaseActiveDevice();

    // Закрытие прекращает и фоновую загрузку. Пауза оставляет предзагрузку для перехода.
    cancelCrossfade(false);
    clearAudioPreload(preloadAudioRef.current);
    if (preloadedNextRef.current?.isBlobUrl) releaseObjectUrl(preloadedNextRef.current.src);
    preloadedNextRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute('src');
      audio.load();
    }

    if (activeBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      } catch (e) {
        console.error('Failed to revoke object URL on player close', e);
      }
      activeBlobUrlRef.current = null;
    }

    stopProgressLoop();
    saveNativeSessionSnapshot(null);
    if (nativeAudioReady) {
      (audioRef.current as unknown as NativeIosAudioElement | null)?.setSessionContext?.('');
    }
    clearMediaSession();
    setMode('mini');
    setIsPlaying(false);
    setIsVisible(false);

    if (playerCloseTimerRef.current !== null) {
      window.clearTimeout(playerCloseTimerRef.current);
    }

    // Keep the full-player content mounted while its exit transition runs.
    playerCloseTimerRef.current = window.setTimeout(() => {
      playerCloseTimerRef.current = null;
      setStatusAudio('');
      preloadStartedRef.current = false;
      lastMediaPositionUpdateRef.current = 0;
      currentSongIdRef.current = 0;
      setPlaylistState([]);
      setPlaylistIndex(0);
      setPlaylistMode(false, '0');
      seekingSliderRef.current = null;
      setActiveSeekSlider(null);
      setCurrentTime(0);
      setDuration(0);
      setSeekValue(0);
      setListenCounted(false);
      listenReportedSessionRef.current = null;
      setLyricsLines([]);
      setIsMounted(false);
      clearMediaSession();
      syncWindowState();
    }, 600);
  };

  const {
    addToPlaylistSongId,
    isAddToPlaylistOpen,
    isPlaylistEditorOpen,
    openAddToPlaylist,
    playlistOptions,
    playlistOptionsLoading,
    setIsAddToPlaylistOpen,
    setIsPlaylistEditorOpen,
    toggleSongInPlaylist,
  } = useAddToPlaylist({ lang, navigate: router.push, notify });

  const [isBlockedTrackModalOpen, setIsBlockedTrackModalOpen] = useState(false);
  const openBlockedTrackModal = useCallback(() => {
    setIsBlockedTrackModalOpen(true);
  }, []);

  const {
    ensureLikedSongsLoaded,
    likedSongIds,
    refreshLikedSongs,
    setLikedSongsState,
    togglePlaylistLike,
    toggleSongLike,
  } = usePulseFavorites({
    isAuthenticated,
    lang,
    navigate: router.push,
    notify,
  });

  const likeCurrentSong = async () => {
    const track = playlistRef.current[indexRef.current] ?? null;
    const knownId = currentSongIdRef.current;
    const externalKey = knownId > 0 ? '' : pulseExternalKeyOf(track?.sid);
    if (!knownId && !externalKey) return;
    const likedNow = await toggleSongLike(knownId || externalKey, {
      onResolved: (songId) => {
        if (externalKey) registerResolvedExternal(externalKey, songId);
      },
    });
    // Лайк уже после засчитанного прослушивания — в режиме «лайкнутые» сохраняем сразу.
    if (likedNow && listenCounted && cache.audio.getAutoSaveMode() === 'liked') {
      cacheCurrentTrackInBackground(playlistRef.current[indexRef.current] ?? null);
    }
  };

  useEffect(() => {
    likedSongIdsRef.current = likedSongIds;
  }, [likedSongIds]);

  const activeLike = currentTrack
    ? likedSongIds.includes(songIdWith(resolvedExternalIds, currentTrack.sid))
    : false;

  /**
   * Завершает фазу прогрева (staging) и передаёт активное воспроизведение входящей деке,
   * когда она реально заиграла (!paused && readyState >= 2). До этого момента активной
   * остаётся outgoing: если Android WebView в фоне заморозил загрузку второй деки,
   * ended на outgoing безопасно включит следующий трек на той же деке без паузы.
   */
  const commitStagedCrossfade = (session: Extract<CrossfadeSession, { phase: 'staging' }>) => {
    const { outgoing, incoming, nextIndex, nextTrack, trackId, isFromCache, trackSource, blobUrl } = session;

    // Фиксируем дослушивание уходящего трека для рекомендаций и радио.
    const outSongId = currentSongIdRef.current;
    const outExternalKey = outSongId > 0 ? '' : pulseExternalKeyOf(playlistRef.current[indexRef.current]?.sid);
    if (outSongId > 0 || outExternalKey) {
      queuePulseEvent({
        ratio: 100,
        songId: outSongId,
        externalId: outExternalKey,
        src: pulseEventSourceOf(currentCollectionIdRef.current),
      });
    }
    if (isRadioModeRef.current) {
      const playedSid = playedKeyOf(playlistRef.current[indexRef.current]?.sid);
      if (playedSid) radioPlayedIdsRef.current.add(playedSid);
    }

    sourceRequest.current += 1;
    fadingOutBlobUrlRef.current = releaseObjectUrl(fadingOutBlobUrlRef.current);
    fadingOutBlobUrlRef.current = activeBlobUrlRef.current;
    activeBlobUrlRef.current = blobUrl;
    fadingOutAudioRef.current = outgoing;

    audioRef.current = incoming;
    syncWindowAudioElement(incoming);

    const isNewTrack = currentSongIdRef.current !== trackId;
    currentSongIdRef.current = trackId;
    const externalKey = trackId > 0 ? '' : pulseExternalKeyOf(nextTrack.sid);
    if (externalKey) resolveExternalTrack(externalKey);
    playbackSessionRef.current += 1;
    loadErrorRetryRef.current = 0;
    nativeRetryPositionRef.current = 0;
    listenReportedSessionRef.current = null;
    setListenCounted(false);
    preloadStartedRef.current = false;
    const pendingPreload = preloadedNextRef.current;
    if (pendingPreload && pendingPreload.trackId !== trackId) {
      if (pendingPreload.isBlobUrl) releaseObjectUrl(pendingPreload.src);
      preloadedNextRef.current = null;
    }
    if (isNewTrack) setLyricsLines([]);
    setStatusAudio('Ready');
    setPlaylistIndex(nextIndex);

    if (isAuthenticated) void ensureLikedSongsLoaded();
    if (!isFromCache && trackId > 0 && trackSource && cache.audio.getAutoSaveMode() === 'listened') {
      cacheCurrentTrackInBackground(nextTrack);
    }
    if (isRadioModeRef.current && nextIndex >= playlistRef.current.length - 3) {
      void prefetchInfiniteQueue();
    }

    const outDur = Number.isFinite(outgoing.duration) ? outgoing.duration : 0;
    const outPos = Number.isFinite(outgoing.currentTime) ? outgoing.currentTime : 0;
    const outRemaining = outDur > 0 ? Math.max(0, outDur - outPos) : 0;

    if (isDeckStopped(outgoing) || outRemaining < 0.2) {
      // Входящая дека успела заиграть на самом финише уходящей — просто завершаем переход без скачка.
      crossfadeSessionRef.current = null;
      cancelCrossfade(true);
    } else {
      const durationMs = Math.max(400, Math.min(crossfadeSecondsRef.current, outRemaining) * 1000);
      crossfadeActiveRef.current = true;
      crossfadeSessionRef.current = {
        phase: 'fading',
        token: session.token,
        outgoing,
        incoming,
        startedAtMs: getCrossfadeNowMs(),
        durationMs,
      };
      const { outgoingVolume, incomingVolume } = computeCrossfadeVolumes(0, volumeRef.current);
      outgoing.volume = outgoingVolume;
      incoming.volume = incomingVolume;
    }

    isPlayingMirrorRef.current = true;
    setIsPlaying(true);
    claimActiveDevice();
    if (hasActiveEq()) {
      initWebAudio();
      resumeWebAudio();
    }
    bindMediaSession();
    setMediaSessionPlaybackState('playing');
    if (!nativeAudioReady) startProgressLoop();
    syncTrackProgress({ forceProgressUpdate: true });
    emitPlaybackState();
  };

  /**
   * Один шаг автомата кроссфейда. Вызывается и таймером (на экране), и событиями
   * playing / canplay / timeupdate / ended обеих дек (в фоне на Android, где setInterval душится).
   */
  const stepCrossfade = () => {
    const session = crossfadeSessionRef.current;
    if (!session) return;

    if (session.phase === 'staging') {
      if (audioRef.current !== session.outgoing) {
        cancelCrossfade();
        return;
      }
      if (isDeckReadyToCrossfade(session.incoming)) {
        commitStagedCrossfade(session);
        return;
      }
      const maxWaitMs = Math.max(6000, crossfadeSecondsRef.current * 1000 + 1000);
      if (isDeckStopped(session.outgoing) || getCrossfadeNowMs() - session.startedAtMs > maxWaitMs) {
        cancelCrossfade(true, { keepPreloaded: true });
      }
      return;
    }

    if (audioRef.current !== session.incoming || fadingOutAudioRef.current !== session.outgoing) {
      cancelCrossfade();
      return;
    }

    const outStopped = isDeckStopped(session.outgoing);
    const progress = session.durationMs > 0 ? (getCrossfadeNowMs() - session.startedAtMs) / session.durationMs : 1;
    const { outgoingVolume, incomingVolume } = computeCrossfadeVolumes(outStopped ? 1 : progress, volumeRef.current);
    session.outgoing.volume = outgoingVolume;
    session.incoming.volume = incomingVolume;

    if (progress >= 1 || outStopped) {
      const incoming = session.incoming;
      cancelCrossfade(true);
      // Страховка для Android: если при остановке уходящей деки система кратко притормозила новую — дожимаем play.
      if (incoming.paused && !incoming.ended && isPlayingMirrorRef.current) {
        void incoming.play().catch(() => {});
      }
    }
  };

  const triggerWebCrossfade = (nextIndex: number, remainingSec: number) => {
    const outgoing = audioRef.current;
    const incoming = outgoing === primaryAudioRef.current ? secondaryAudioRef.current : primaryAudioRef.current;
    const nextTrack = playlistRef.current[nextIndex] ?? null;
    if (!outgoing || !incoming || outgoing === incoming || !nextTrack) return;
    if (crossfadeSessionRef.current) return;
    if (!isTrackPlayable(nextTrack, userCountry)) return;

    crossfadeTriggeredSessionRef.current = playbackSessionRef.current;
    const capturedPlaybackSession = playbackSessionRef.current;
    const token = ++crossfadeTokenRef.current;

    const launchStagedDeck = (resolvedSource: string, isFromCache: boolean, blobUrl: string | null, trackId: number, trackSource: string) => {
      if (
        token !== crossfadeTokenRef.current ||
        capturedPlaybackSession !== playbackSessionRef.current ||
        audioRef.current !== outgoing ||
        isDeckStopped(outgoing)
      ) {
        releaseObjectUrl(blobUrl);
        return;
      }
      const outDur = Number.isFinite(outgoing.duration) ? outgoing.duration : 0;
      const outPos = Number.isFinite(outgoing.currentTime) ? outgoing.currentTime : 0;
      const liveRemaining = outDur > 0 ? Math.max(0, outDur - outPos) : remainingSec;
      if (liveRemaining < 0.35) {
        if (blobUrl && trackId > 0) {
          if (preloadedNextRef.current?.isBlobUrl && preloadedNextRef.current.src !== blobUrl) {
            releaseObjectUrl(preloadedNextRef.current.src);
          }
          preloadedNextRef.current = { trackId, src: blobUrl, isBlobUrl: true };
        }
        return;
      }

      crossfadeSessionRef.current = {
        phase: 'staging',
        token,
        outgoing,
        incoming,
        nextIndex,
        nextTrack,
        trackId,
        trackSource,
        resolvedSource,
        isFromCache,
        blobUrl,
        startedAtMs: getCrossfadeNowMs(),
      };

      const startVol = volumeRef.current > 0
        ? Math.min(MIN_AUDIBLE_CROSSFADE_VOLUME, volumeRef.current)
        : 0;
      incoming.volume = startVol;
      incoming.src = resolvedSource;
      incoming.load();

      if (crossfadeTimerRef.current !== null) {
        window.clearInterval(crossfadeTimerRef.current);
      }
      crossfadeTimerRef.current = window.setInterval(() => {
        stepCrossfadeRef.current?.();
      }, 50);

      void incoming.play().then(() => {
        if (crossfadeSessionRef.current?.token === token) {
          stepCrossfadeRef.current?.();
        }
      }).catch(() => {
        // В фоне Android WebView / Chrome мог заблокировать play() на второй деке —
        // тихо снимаем прогрев и отдаём переход штатному ended на активной деке.
        if (crossfadeSessionRef.current?.token === token && crossfadeSessionRef.current.phase === 'staging') {
          cancelCrossfadeRef.current?.(true, { keepPreloaded: true });
        }
      });
    };

    const trackId = songIdWith(getResolvedExternalIds(), nextTrack.sid);
    const trackSource = normalizeTrackSource(nextTrack.src);
    const preloadedNext = preloadedNextRef.current;
    if (
      preloadedNext &&
      preloadedNext.trackId === trackId &&
      trackId > 0 &&
      (nextTrack.src !== 'offline-indexeddb' || preloadedNext.isBlobUrl)
    ) {
      preloadedNextRef.current = null;
      const blobUrl = preloadedNext.isBlobUrl ? preloadedNext.src : null;
      launchStagedDeck(preloadedNext.src, preloadedNext.isBlobUrl, blobUrl, trackId, trackSource);
      return;
    }

    if (trackId > 0) {
      void (async () => {
        let resolved = trackSource;
        let isFromCache = false;
        let blobUrl: string | null = null;
        try {
          const { getCachedAudioObjectUrl } = await loadOfflineAudio();
          const localBlobUrl = await getCachedAudioObjectUrl(trackId);
          if (localBlobUrl) {
            resolved = localBlobUrl;
            isFromCache = true;
            blobUrl = localBlobUrl;
          }
        } catch (e) {
          console.error('Failed to resolve crossfade track cache', e);
        }
        if (!resolved) {
          releaseObjectUrl(blobUrl);
          return;
        }
        launchStagedDeck(resolved, isFromCache, blobUrl, trackId, trackSource);
      })();
      return;
    }

    if (trackSource) {
      launchStagedDeck(trackSource, false, null, trackId, trackSource);
    }
  };

  const playLoadedTrack = async (track: PulseTrack | null, retryCount = 0): Promise<void> => {
    // Осознанное локальное воспроизведение — забираем звук на это устройство ДО события play,
    // чтобы гейт в handlePlay не принял его за случайное возобновление на пульте.
    const request = ++sourceRequest.current;
    cancelCrossfade();
    primeCrossfadeDeck();
    if (track) claimActiveDevice();
    const audio = audioRef.current;
    if (!audio || !track) {
      if (track) console.error('[Pulse] <audio> не смонтирован — трек не запущен');
      return;
    }

    if (!isTrackPlayable(track, userCountry)) {
      notify({
        content: lang?.pulse_track_unavailable || '<b>Трек недоступен или удалён.</b><br> Переходим к следующему...',
        type: 'error',
        time: 5,
        html: true,
      });

      // Ведомый не листает сам: трек недоступен в его стране — ждём следующий от хоста.
      if (followingHostIdRef.current > 0) return;

      if (currentIsPlaylistRef.current && indexRef.current < playlistRef.current.length - 1) {
        window.nextplaylisttrack?.();
      }
      return;
    }

    const trackId = songIdWith(getResolvedExternalIds(), track.sid);
    const trackSource = normalizeTrackSource(track.src);
    let finalSource = trackSource;
    let isFromCache = false;

    // iOS PWA fast-path: если источник этого трека был предрезолвлен заранее
    // (пока играл предыдущий), переключаемся синхронно — без await к IndexedDB.
    // После ended аудио-сессия WebKit гаснет и замораживает JS: любой await здесь
    // может не возобновиться, и трек «не прогружается», пока не откроешь PWA.
    const preloadedNext = preloadedNextRef.current;
    if (preloadedNext && preloadedNext.trackId === trackId && trackId > 0 &&
        (track.src !== 'offline-indexeddb' || preloadedNext.isBlobUrl)) {
      preloadedNextRef.current = null;
      activeBlobUrlRef.current = releaseObjectUrl(activeBlobUrlRef.current);
      if (preloadedNext.isBlobUrl) {
        activeBlobUrlRef.current = preloadedNext.src;
        finalSource = preloadedNext.src;
        isFromCache = true;
      } else {
        finalSource = preloadedNext.src;
      }
      void applyResolvedSource(track, finalSource, isFromCache, trackSource);
      return;
    }

    // Освобождаем память от старого Blob URL перед загрузкой нового трека
    activeBlobUrlRef.current = releaseObjectUrl(activeBlobUrlRef.current);

    if (trackId > 0) {
      try {
        const { getCachedAudioObjectUrl } = await loadOfflineAudio();
        const localBlobUrl = await getCachedAudioObjectUrl(trackId);
        if (request !== sourceRequest.current) {
          releaseObjectUrl(localBlobUrl);
          return;
        }
        if (localBlobUrl) {
          activeBlobUrlRef.current = localBlobUrl;
          finalSource = localBlobUrl;
          isFromCache = true;
        }
      } catch (e) {
        console.error('Failed to check audio cache', e);
      }
    }

    if (request !== sourceRequest.current) return;
    if (!finalSource) {
      notify({
        content: lang?.pulse_unknown_song || 'Неизвестная песня...',
        type: 'error',
        time: 5,
      });
      return;
    }

    // Источник известен — применяем его синхронно (общий путь для обычной загрузки
    // и iOS fast-path с предрезолвом).
    void applyResolvedSource(track, finalSource, isFromCache, trackSource);
  };

  /**
   * Синхронная часть запуска трека: источник уже резолвлен.
   * Никаких await до audio.play() — критично для перехода по ended на iOS PWA.
   */
  const applyResolvedSource = (
    track: PulseTrack,
    resolvedSource: string,
    resolvedFromCache: boolean,
    trackSource: string,
    retryCount = 0,
  ): void => {
    const audio = audioRef.current;
    if (!audio || !track) return;

    const trackId = songIdWith(getResolvedExternalIds(), track.sid);
    const isNewTrack = currentSongIdRef.current !== trackId;
    currentSongIdRef.current = trackId;
    // Виртуальный трек Яндекса (из Вейва/радио/поиска): запуск — взаимодействие, сервер заводит его в базу и отдаёт id.
    const externalKey = trackId > 0 ? '' : pulseExternalKeyOf(track.sid);
    if (retryCount === 0 && externalKey) resolveExternalTrack(externalKey);
    if (retryCount === 0) {
      playbackSessionRef.current += 1;
      loadErrorRetryRef.current = 0;
      nativeRetryPositionRef.current = 0;
      listenReportedSessionRef.current = null;
      setListenCounted(false);
      preloadStartedRef.current = false;
      // Предрезолв остаётся валидным только если он для этого же трека
      // (быстрый переход вперёд-назад), иначе сбрасываем с освобождением blob.
      const pendingPreload = preloadedNextRef.current;
      if (pendingPreload && pendingPreload.trackId !== trackId) {
        if (pendingPreload.isBlobUrl) {
          releaseObjectUrl(pendingPreload.src);
        }
        preloadedNextRef.current = null;
      }
      if (isNewTrack) {
        setLyricsLines([]);
      }
    }
    setStatusAudio('Loading');

    if (isAuthenticated) {
      void ensureLikedSongsLoaded();
    }

    if (audio.src !== resolvedSource || audio.ended || (isNewTrack && isNativeIosEqualizer())) {
      preparedRadio.current = null;
      if (isNativeIosEqualizer()) {
        const art = apiUrl(getPlayerTrackArtwork(track));
        (audio as unknown as NativeIosAudioElement).setTrackMeta({
          index: indexRef.current,
          sid: String(track.sid ?? ''),
          url: resolvedSource.startsWith('blob:') ? '' : apiUrl(resolvedSource),
          title: getTrackDisplayTitle(track, langRef.current),
          artist: getTrackArtist(track, langRef.current),
          album: normalizeText(track.album) || 'Zypo',
          artwork: art.startsWith('/') ? publicUrl(art) : art,
        });
      }
      audio.src = resolvedSource;
      audio.load();
    }

    // Режим «прослушиваемые»: трек из сети сохраняется офлайн в фоне сразу при запуске.
    if (!resolvedFromCache && trackId > 0 && trackSource && cache.audio.getAutoSaveMode() === 'listened') {
      cacheCurrentTrackInBackground(track);
    }

    showPlayer();

    try {
      void audio.play().catch((error: unknown) => {
        if (
          error instanceof DOMException &&
          (error.name === 'AbortError' || error.name === 'NotAllowedError')
        ) {
          return;
        }

        if (retryCount < 2 && playlistRef.current[indexRef.current]?.sid === track.sid) {
          window.setTimeout(() => {
            if (audio.src !== resolvedSource || playlistRef.current[indexRef.current]?.sid !== track.sid) return;
            applyResolvedSource(track, resolvedSource, resolvedFromCache, trackSource, retryCount + 1);
          }, 1500);
          return;
        }

        console.error('Pulse player playback error', error);
      });
    } catch (error) {
      console.error('Pulse player playback error', error);
    }
  };

  const fetchTrackCollection = async (
    kind: PulseCollectionKind,
    id: number | string,
    remoteView = false,
    expectedTrackId?: number | string,
  ) => {
    const resolvedId = normalizeText(String(id));
    const playerCacheKey = `pulse_collection_${kind}_${resolvedId}`;
    const readCachedTracks = () => {
      // Prefer the same list that the playlist page has just displayed.
      const uiKey = kind === 'playlist' ? `playlist_tracks_${resolvedId}`
        : kind === 'genlist' ? `playlist_tracks_gid_${resolvedId}`
        : `playlist_tracks_aid_${resolvedId}`;
      try {
        const ui = cache.get<PulseTrack[]>(uiKey, { category: 'pulse', allowStale: true });
        if (Array.isArray(ui) && ui.length > 0) return ui;
        const previous = cache.get<PulseTrack[]>(playerCacheKey, { category: 'pulse', subcategory: 'tracks', allowStale: true });
        return Array.isArray(previous) ? previous : [];
      } catch {
        return [];
      }
    };
    const resolvedExternal = getResolvedExternalIds();
    const expectedNumId = expectedTrackId ? songIdWith(resolvedExternal, expectedTrackId) : 0;
    const expectedKnownCached = expectedNumId > 0 && cache.audio.hasSync(expectedNumId) === true;
    return loadPulseCollection<PulseTrack>({
      id: resolvedId,
      kind,
      isOffline: navigator.onLine === false,
      remoteView,
      fetchTracks: async () => {
        // Когда сеть «висит» (на телефоне navigator.onLine часто остаётся true без реального интернета),
        // не держим запуск кэшированного плейлиста минутами — быстрее падаем в офлайн-кэш.
        const hasCached = kind !== 'track' && readCachedTracks().length > 0;
        const timeoutMs = expectedKnownCached ? 2500 : hasCached && !expectedTrackId ? 3500 : 8000;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
          const result = await AncialAPI.pulseGetPlaylist<PulseTrack[]>({
            id: kind === 'playlist' ? resolvedId : undefined,
            gid: kind === 'genlist' ? resolvedId : undefined,
            aid: kind === 'artist' ? resolvedId : undefined,
            tid: kind === 'track' ? resolvedId : undefined,
          }, controller ? { signal: controller.signal } : undefined);
          const tracks = Array.isArray(result) ? result : [];
          if (kind !== 'track') {
            if (tracks.length) cache.set(playerCacheKey, tracks, { category: 'pulse', subcategory: 'tracks' });
            else cache.remove(playerCacheKey, { category: 'pulse', subcategory: 'tracks' });
          }
          return tracks;
        } finally {
          if (timer !== null) window.clearTimeout(timer);
        }
      },
      readCachedTracks,
      readDownloadedTracks: async () => {
        try {
          const { getDownloadedAudioTracks, mapDownloadedAudioToTracks } = await loadOfflineAudio();
          return mapDownloadedAudioToTracks(await getDownloadedAudioTracks());
        } catch {
          return [];
        }
      },
      resolveTrackId: (sid) => {
        const num = songIdWith(resolvedExternal, sid);
        return num > 0 ? String(num) : String(sid ?? '').trim();
      },
    });
  };

  const playCollection = async (
    kind: PulseCollectionKind,
    id: number | string,
    forceReload = false,
    shuffle = 0,
    startIndex = 0,
    expectedSongId?: number | string | null,
  ) => {
    // Пульт включает музыку не у себя, а там, где она уже идёт — как в Spotify.
    // «Сохранённые» исключение: это офлайн-файлы конкретного устройства, у другого их нет.
    const knownOffline = navigator.onLine === false;
    if (!knownOffline && globalWS.isConnected() && globalWS.isReady() && isRemotePlayback() && kind !== 'downloads') {
      // Запоминаем интент: если активное устройство недоступно, включим здесь (см. unreachable-обработчик).
      pendingRemotePlayRef.current = { kind, id, forceReload: forceReload === true, shuffle: Number(shuffle) || 0, startIndex: Number(startIndex) || 0, expectedSongId, at: Date.now() };
      sendDeviceCommand('play_collection', 0, {
        expected_song_id: expectedSongId ?? null,
        force_reload: forceReload === true,
        id: String(id),
        kind,
        shuffle: Number(shuffle) || 0,
        start_index: Number(startIndex) || 0,
      });
      return;
    }

    leaveRoomOnOwnPlayback();
    const resolvedId = normalizeText(String(id));
    const playId = kind === 'artist' ? `artist_${resolvedId}` : resolvedId;
    // «Сохранённые» на пульте: своей копии коллекции здесь нет, поэтому грузим заново.
    const shouldForceReload = forceReload === true || isRemotePlayback();
    const expectedTrackId = playedKeyOf(expectedSongId);

    if (
      kind !== 'track' &&
      currentIsPlaylistRef.current &&
      currentCollectionIdRef.current === playId &&
      (!knownOffline || offlineCollectionRef.current) &&
      playlistRef.current.length > 0 &&
      // Очередь есть, а в <audio> ничего не загружено (сброс, восстановление) — переключать паузу нечему, грузим заново
      currentSongIdRef.current > 0 &&
      Boolean(audioRef.current?.src)
    ) {
      if (!shouldForceReload) {
        if (audioRef.current?.paused) {
          try {
            const audio = audioRef.current;
            if (isNativeIosEqualizer()) {
              await (audio as unknown as NativeIosAudioElement).play(true);
            } else {
              await audio.play();
            }
          } catch {
            // ignore blocked autoplay
          }
        } else {
          audioRef.current?.pause();
        }
        return;
      }

      // Очередь перемешана — клик по треку должен вернуть обычный порядок, поэтому берём коллекцию заново.
      if (Number(shuffle) === 0 && !queueShuffledRef.current) {
        // Порядок очереди может не совпадать со списком на странице — ищем трек по ID, индекс лишь подсказка.
        const cachedIndex = findTrackIndex(playlistRef.current, expectedTrackId, startIndex);
        if (cachedIndex >= 0) {
          setPlaylistIndex(cachedIndex);
          await playLoadedTrack(playlistRef.current[cachedIndex]);
          showPlayer();
          return;
        }
      }
    }

    collectionRequestIdRef.current += 1;
    const requestId = collectionRequestIdRef.current;
    const { tracks: nextTracks, offline } = await fetchTrackCollection(kind, resolvedId, false, expectedTrackId);
    if (requestId !== collectionRequestIdRef.current) return;
    const notifyNotDownloaded = () => notify({
      content: expectedTrackId || kind === 'track'
        ? lang?.pulse_offline_track_missing || 'Этот трек не скачан.'
        : lang?.pulse_offline_collection_empty || 'Здесь нет скачанных треков.',
      type: 'info',
      time: 4,
    });
    const tryPlaySingleOfflineTrack = async () => {
      if (!offline || kind === 'track' || !expectedTrackId) return false;
      const single = await fetchTrackCollection('track', expectedTrackId);
      if (requestId !== collectionRequestIdRef.current) return true;
      if (single.tracks.length === 0) return false;
      offlineCollectionRef.current = true;
      currentCollectionKindRef.current = 'track';
      currentCollectionRawIdRef.current = String(expectedTrackId);
      queueDirtyRef.current = true;
      queueShuffledRef.current = false;
      setPlaylistState(single.tracks);
      setPlaylistIndex(0);
      setPlaylistMode(false, '0');
      await playLoadedTrack(single.tracks[0]);
      showPlayer();
      return true;
    };
    if (!nextTracks.length) {
      if (await tryPlaySingleOfflineTrack()) return;
      if (offline) notifyNotDownloaded();
      return;
    }

    const preparedTracks =
      kind !== 'track' && Number(shuffle) === 1
        ? nextTracks.slice().sort(() => 0.5 - Math.random())
        : nextTracks.slice();
    // Страница передаёт индекс в СВОЁМ списке (например popular_tracks артиста), а коллекция с сервера
    // бывает отсортирована иначе — поэтому сначала ID трека, по которому кликнули, и только потом индекс.
    const matchedIndex = kind === 'track' ? 0 : findTrackIndex(preparedTracks, expectedTrackId, startIndex);
    // Кликнули по треку, которого нет в собранной коллекции (сервер не отдаёт «не интересно» в генерируемых списках,
    // а страница ещё показывает его): играем именно его, а не соседний по индексу.
    if (kind !== 'track' && expectedTrackId && matchedIndex < 0) {
      if (offline) {
        if (!(await tryPlaySingleOfflineTrack())) notifyNotDownloaded();
      } else {
        await playCollectionRef.current?.('track', expectedTrackId, true, 0, 0);
      }
      return;
    }
    const requestedIndex = matchedIndex >= 0 ? matchedIndex : clamp(startIndex, 0, Math.max(preparedTracks.length - 1, 0));
    // «Не интересно»: если запуск не по клику на конкретный трек («Слушать» целиком), начинаем с первого не отмеченного.
    // Явный клик по строке сюда приходит уже после вопроса «Всё равно включить?» — его не трогаем.
    ensurePulseDislikesStarted();
    const clickedExplicitly = Boolean(expectedTrackId) && playedKeyOf(preparedTracks[requestedIndex]?.sid) === expectedTrackId;
    const firstPlayable = kind !== 'track' && !clickedExplicitly
      ? findPlayableIndex<DislikeTrackLike>(preparedTracks, requestedIndex, 1, (track) => isPulseTrackDisliked(track))
      : -1;
    const nextIndex = firstPlayable >= 0 ? firstPlayable : requestedIndex;
    const nextTrack = preparedTracks[nextIndex] ?? null;

    if (kind === 'track' && !isTrackPlayable(nextTrack, userCountry)) {
      setIsBlockedTrackModalOpen(true);
      return;
    }

    // Пульт соберёт ту же очередь сам — по виду коллекции и её идентификатору.
    offlineCollectionRef.current = offline;
    currentCollectionKindRef.current = kind;
    currentCollectionRawIdRef.current = resolvedId;
    // «Сохранённые» лежат в IndexedDB каждого устройства, перемешанный порядок не повторить.
    queueDirtyRef.current = offline || Number(shuffle) === 1;
    queueShuffledRef.current = kind !== 'track' && Number(shuffle) === 1;

    setPlaylistState(preparedTracks);
    setPlaylistIndex(nextIndex);
    setPlaylistMode(kind !== 'track', kind !== 'track' ? playId : '0');
    await playLoadedTrack(nextTrack);
    showPlayer();

    if (kind === 'playlist' && !offline) {
      AncialAPI.pulsePlaylistAction('history_add', { id: resolvedId }).catch(() => {
        // ignore history failures
      });
    }
  };

  const playTrack = async (trackId: number | string) => {
    await playCollection('track', trackId, true, 0, 0);
  };

  const playPlaylist = async (
    nextPlaylistId: number | string,
    forceReload = false,
    shuffle = 0,
    startIndex = 0,
    expectedSongId?: number | string | null,
  ) => {
    await playCollection('playlist', nextPlaylistId, forceReload, shuffle, startIndex, expectedSongId);
  };

  const playGenlist = async (
    nextPlaylistId: number | string,
    forceReload = false,
    shuffle = 0,
    startIndex = 0,
    expectedSongId?: number | string | null,
  ) => {
    await playCollection('genlist', nextPlaylistId, forceReload, shuffle, startIndex, expectedSongId);
  };

  const playArtistPlaylist = async (
    artistId: number | string,
    forceReload = false,
    shuffle = 0,
    startIndex = 0,
    expectedSongId?: number | string | null,
  ) => {
    await playCollection('artist', artistId, forceReload, shuffle, startIndex, expectedSongId);
  };

  const playDownloadedTracks = async (forceReload = false, shuffle = 0, startIndex = 0) => {
    await playCollection('downloads', DOWNLOADS_COLLECTION_ID, forceReload, shuffle, startIndex);
  };

  const prevTrack = async () => {
    // Ведомый не листает вообще: треки переключает хост. Кнопки у него выключены,
    // но есть ещё свайп по мини-плееру и кнопки на наушниках — их закрываем здесь.
    if (followingHostIdRef.current > 0) return;
    if (isRemotePlayback()) {
      sendDeviceCommand('prev');
      return;
    }
    if (followingHostIdRef.current > 0) return;
    if (!currentIsPlaylistRef.current || !playlistRef.current.length) return;

    const previousPlayable = findPlayableIndex(playlistRef.current, indexRef.current - 1, -1, (track) => isPulseTrackDisliked(track));
    const nextIndex = previousPlayable >= 0 ? previousPlayable : (indexRef.current > 0 ? indexRef.current : 0);
    setPlaylistIndex(nextIndex);
    await playLoadedTrack(playlistRef.current[nextIndex] ?? null);
  };

  /**
   * Следующая порция бесконечной очереди: радио по треку, Вейв или Вейв по артисту.
   * Единый WaveSession помнит всю текущую очередь (включая ещё не доигранные хвосты при предзагрузке),
   * уже игравшие ID, резолвы ext_* → DB ID и дубли записей (сингл/альбом).
   * Когда пул для радио / Вейва по артисту исчерпан, круг начинается заново без повтора текущего трека.
   */
  const fetchAndTakeInfiniteBatch = async (
    sessionId: number,
    kind: 'wave' | 'radio' | 'artist_wave',
  ): Promise<PulseTrack[]> => {
    const isStillActive = () =>
      isRadioModeRef.current &&
      sessionId === infiniteSessionRef.current &&
      infiniteKindRef.current === kind &&
      (kind !== 'wave' || currentCollectionIdRef.current === 'wave');

    if (!isStillActive()) return [];
    const session = kind === 'wave'
      ? waveSessionRef.current
      : (waveSessionRef.current ?? (waveSessionRef.current = new WaveSession()));
    if (!session) return [];

    const requestBatch = async (exclusions: string[], skipArtists: string[]): Promise<PulseTrack[]> => {
      if (kind === 'wave') {
        const batch = await AncialAPI.pulseGetWave<PulseTrack[]>(exclusions, skipArtists);
        return Array.isArray(batch) ? batch : [];
      }
      if (kind === 'artist_wave') {
        const artistId = artistWaveIdRef.current;
        if (!artistId) return [];
        const batch = await AncialAPI.pulseGetArtistWave<PulseTrack[]>(artistId, exclusions, skipArtists);
        return Array.isArray(batch) ? batch.filter((track) => isTrackPlayable(track, userCountry)) : [];
      }
      const seedId = radioSeedRawRef.current || radioSeedTrackIdRef.current;
      if (!seedId) return [];
      const batch = await AncialAPI.pulseGetRadioWave<PulseTrack[]>(seedId, exclusions);
      return Array.isArray(batch) ? batch.filter((track) => isTrackPlayable(track, userCountry)) : [];
    };

    const resolvedBefore = getResolvedExternalIds();
    session.remember(playlistRef.current);
    session.rememberIds(radioPlayedIdsRef.current);
    if (kind === 'radio') {
      if (radioSeedRawRef.current) session.rememberIds([radioSeedRawRef.current]);
      if (radioSeedTrackIdRef.current > 0) session.rememberIds([radioSeedTrackIdRef.current]);
    }

    let skipArtists: string[] = [];
    if (kind === 'wave' || kind === 'artist_wave') {
      const cutoff = Date.now() - 30 * 60 * 1000;
      waveSkipArtistsRef.current = waveSkipArtistsRef.current.filter((item) => item.at > cutoff).slice(-5);
      skipArtists = waveSkipArtistsRef.current.map((item) => item.key);
    }

    const raw = await requestBatch(session.exclusions(resolvedBefore), skipArtists);
    if (!isStillActive()) return [];

    session.remember(playlistRef.current);
    const fresh = session.take(raw, getResolvedExternalIds());
    if (fresh.length > 0 || kind === 'wave') return fresh;

    // Для радио и Вейва по артисту: если все подходящие треки круга отыграли — начинаем свежий круг,
    // оставив в исключениях только текущий играющий трек и семя, чтобы не повторились прямо сразу.
    session.reset();
    radioPlayedIdsRef.current.clear();
    const activeTrack = playlistRef.current[indexRef.current];
    if (activeTrack) {
      session.remember([activeTrack]);
      const activeKey = playedKeyOf(activeTrack.sid);
      if (activeKey) radioPlayedIdsRef.current.add(activeKey);
    }
    if (kind === 'radio') {
      if (radioSeedRawRef.current) session.rememberIds([radioSeedRawRef.current]);
      if (radioSeedTrackIdRef.current > 0) {
        session.rememberIds([radioSeedTrackIdRef.current]);
        radioPlayedIdsRef.current.add(radioSeedTrackIdRef.current);
      }
    }

    const retry = await requestBatch(session.exclusions(getResolvedExternalIds()), []);
    if (!isStillActive()) return [];
    return session.take(retry, getResolvedExternalIds());
  };

  /** Подгружает порцию и сразу включает следующий трек (дошли до конца очереди). */
  const fillRadioWave = async () => {
    if (radioLoadingRef.current) return;
    radioLoadingRef.current = true;
    const sessionId = infiniteSessionRef.current;
    const kind = infiniteKindRef.current;
    try {
      const batch = await fetchAndTakeInfiniteBatch(sessionId, kind);
      if (batch.length === 0) return;
      const previousLength = playlistRef.current.length;
      const updated = [...playlistRef.current, ...batch];
      setPlaylistState(updated);
      const nextIndex = kind === 'wave' ? previousLength : indexRef.current + 1;
      setPlaylistIndex(nextIndex);
      await playLoadedTrack(updated[nextIndex] ?? null);
    } catch (e) {
      console.error('[Radio] Failed to fetch wave', e);
    } finally {
      radioLoadingRef.current = false;
    }
  };

  /** Подгружает порцию в конец очереди заранее, не переключая трек (старт и «осталось 3 трека»). */
  const prefetchInfiniteQueue = async () => {
    if (radioLoadingRef.current || !isRadioModeRef.current) return;
    radioLoadingRef.current = true;
    const sessionId = infiniteSessionRef.current;
    const kind = infiniteKindRef.current;
    try {
      const batch = await fetchAndTakeInfiniteBatch(sessionId, kind);
      if (batch.length > 0) setPlaylistState([...playlistRef.current, ...batch]);
    } catch (e) {
      console.error('[Radio] Failed to prefetch wave', e);
    } finally {
      radioLoadingRef.current = false;
    }
  };

  /** Радио по треку: сразу играет сам трек, дальше бесконечная лента похожих. */
  const startRadio = async (track: PulseTrack | null | undefined) => {
    const rawSid = String(track?.sid ?? '').trim();
    if (!track || !rawSid) return;
    leaveRoomOnOwnPlayback();
    collectionRequestIdRef.current += 1;
    infiniteSessionRef.current += 1;
    infiniteKindRef.current = 'radio';
    setInfiniteKind('radio');
    isRadioModeRef.current = true;
    setIsRadioMode(true);
    const seedName = getTrackDisplayTitle(track, langRef.current);
    setRadioSeedName(seedName);
    radioSeedNameRef.current = seedName;
    const numericSid = toNumber(rawSid);
    radioSeedTrackIdRef.current = numericSid;
    radioSeedRawRef.current = rawSid;
    const playedSeed = playedKeyOf(rawSid);
    radioPlayedIdsRef.current = new Set(playedSeed ? [playedSeed] : []);
    const session = new WaveSession();
    session.remember([track]);
    if (playedSeed) session.rememberIds([playedSeed]);
    waveSessionRef.current = session;
    // Лента собирается на лету: повторить её по идентификатору коллекции нельзя.
    queueDirtyRef.current = true;
    setPlaylistState([track]);
    setPlaylistIndex(0);
    setPlaylistMode(true, `radio_${rawSid}`);
    await playLoadedTrack(track);
    showPlayer();
    void prefetchInfiniteQueue();
  };

  /** Вейв: настройки берутся с аккаунта; label — краткая подпись настроек для плеера. Возвращает false, если треков нет. */
  const startWave = async (label = ''): Promise<boolean> => {
    leaveRoomOnOwnPlayback();
    const request = ++collectionRequestIdRef.current;
    const session = new WaveSession();
    let batch: PulseTrack[] = [];
    try {
      const response = await AncialAPI.pulseGetWave<PulseTrack[]>();
      if (Array.isArray(response)) batch = session.take(response, getResolvedExternalIds());
    } catch (e) {
      console.error('[Wave] Failed to load', e);
    }
    if (request !== collectionRequestIdRef.current || batch.length === 0) return false;
    infiniteSessionRef.current++;
    waveSessionRef.current = session;
    infiniteKindRef.current = 'wave';
    radioPlayedIdsRef.current = new Set();
    waveSkipArtistsRef.current = [];
    setInfiniteKind('wave');
    isRadioModeRef.current = true;
    setIsRadioMode(true);
    setRadioSeedName(label);
    radioSeedNameRef.current = label;
    radioSeedTrackIdRef.current = 0;
    radioSeedRawRef.current = '';
    queueDirtyRef.current = true;
    setPlaylistState(batch);
    setPlaylistIndex(0);
    setPlaylistMode(true, 'wave');
    await playLoadedTrack(batch[0]);
    showPlayer();
    return true;
  };

  /** Вейв по артисту: треки самого артиста + похожие артисты (similar_artists.php) + рекомендации. */
  const startArtistWave = async (artistId: number | string, artistName = ''): Promise<boolean> => {
    const resolvedArtistId = normalizeText(String(artistId));
    if (!resolvedArtistId) return false;
    leaveRoomOnOwnPlayback();
    const request = ++collectionRequestIdRef.current;
    const session = new WaveSession();
    let batch: PulseTrack[] = [];
    try {
      const response = await AncialAPI.pulseGetArtistWave<PulseTrack[]>(resolvedArtistId);
      if (Array.isArray(response)) {
        batch = session.take(
          response.filter((track) => isTrackPlayable(track, userCountry)),
          getResolvedExternalIds(),
        );
      }
    } catch (e) {
      console.error('[ArtistWave] Failed to load', e);
    }
    if (request !== collectionRequestIdRef.current || batch.length === 0) return false;
    infiniteSessionRef.current++;
    waveSessionRef.current = session;
    infiniteKindRef.current = 'artist_wave';
    artistWaveIdRef.current = resolvedArtistId;
    radioPlayedIdsRef.current = new Set(
      batch[0]?.sid ? [playedKeyOf(batch[0].sid)].filter(Boolean) as Array<number | string> : [],
    );
    waveSkipArtistsRef.current = [];
    setInfiniteKind('artist_wave');
    isRadioModeRef.current = true;
    setIsRadioMode(true);
    setRadioSeedName(artistName);
    radioSeedNameRef.current = artistName;
    radioSeedTrackIdRef.current = 0;
    radioSeedRawRef.current = '';
    queueDirtyRef.current = true;
    setPlaylistState(batch);
    setPlaylistIndex(0);
    setPlaylistMode(true, `artist_wave_${resolvedArtistId}`);
    await playLoadedTrack(batch[0]);
    showPlayer();
    return true;
  };

  const nextTrack = async () => {
    // Трек кончился или его пролистнули — у ведомого следующий всё равно придёт от хоста.
    if (followingHostIdRef.current > 0) return;
    if (isRemotePlayback()) {
      sendDeviceCommand('next');
      return;
    }
    // Листать нельзя: ведомый идёт за хостом, следующий трек придёт от него.
    if (followingHostIdRef.current > 0) return;

    const audio = audioRef.current;
    if (!audio) return;

    // Сигнал вкуса: ушли с трека раньше конца — «пропустил», дослушали — «доиграл». Первые секунды — случайное нажатие.
    const leftSongId = currentSongIdRef.current;
    const leftExternalKey = leftSongId > 0 ? '' : pulseExternalKeyOf(playlistRef.current[indexRef.current]?.sid);
    if ((leftSongId > 0 || leftExternalKey) && audio.currentTime >= 3 && Number.isFinite(audio.duration) && audio.duration > 0) {
      const leftRatio = (audio.currentTime / audio.duration) * 100;
      queuePulseEvent({ ratio: leftRatio, songId: leftSongId, externalId: leftExternalKey, src: pulseEventSourceOf(currentCollectionIdRef.current) });
      // Вейв: артиста, которого пропустили, на полчаса убираем из выдачи.
      if (leftRatio < 30 && isRadioModeRef.current && (infiniteKindRef.current === 'wave' || infiniteKindRef.current === 'artist_wave')) {
        const skippedArtist = String(playlistRef.current[indexRef.current]?.artist ?? '').split(',')[0].trim();
        if (skippedArtist) waveSkipArtistsRef.current.push({ key: skippedArtist, at: Date.now() });
      }
    }

    // Имя трека — из рефов, а не из замыкания: в конце песни сюда приходит обработчик ended,
    // привязанный при монтировании, и в его замыкании трека ещё нет («Загрузка...»).
    const liveTitle = getTrackDisplayTitle(playlistRef.current[indexRef.current] ?? null, langRef.current);

    if (!currentIsPlaylistRef.current || !playlistRef.current.length) {
      // Одиночный трек — запускаем радио на его основе
      const sid = currentSongIdRef.current;
      if (sid > 0) {
        isRadioModeRef.current = true;
        setIsRadioMode(true);
        setRadioSeedName(liveTitle);
        radioSeedNameRef.current = liveTitle;
        radioSeedTrackIdRef.current = sid;
        radioSeedRawRef.current = String(sid);
        infiniteSessionRef.current += 1;
        infiniteKindRef.current = 'radio';
        setInfiniteKind('radio');
        radioPlayedIdsRef.current = new Set([sid]);
        const session = new WaveSession();
        session.remember(playlistRef.current);
        session.rememberIds([sid]);
        waveSessionRef.current = session;
        // Переводим плеер в playlist-режим, чтобы очередь работала
        setPlaylistMode(true, `radio_${sid}`);
        // Волна собирается на лету: повторить её по идентификатору коллекции нельзя.
        queueDirtyRef.current = true;
        await fillRadioWave();
      } else {
        if (!isNativeIosEqualizer() || !audio.ended) audio.currentTime = 0;
        audio.pause();
      }
      return;
    }

    // Отмеченные «не интересно» в автоматической очереди пропускаем; если дальше только они — это конец списка.
    const nextPlayableIndex = findPlayableIndex(playlistRef.current, indexRef.current + 1, 1, (track) => isPulseTrackDisliked(track));
    if (nextPlayableIndex >= 0) {
      const nextIndex = nextPlayableIndex;
      // Запоминаем воспроизведённый трек для радио
      if (isRadioModeRef.current) {
        const playedSid = playedKeyOf(playlistRef.current[indexRef.current]?.sid);
        if (playedSid) radioPlayedIdsRef.current.add(playedSid);
      }
      setPlaylistIndex(nextIndex);
      await playLoadedTrack(playlistRef.current[nextIndex] ?? null);
      // Радио/Вейв: осталось три трека — подгружаем следующую порцию заранее, без паузы на загрузку.
      if (isRadioModeRef.current && nextIndex >= playlistRef.current.length - 3) void prefetchInfiniteQueue();
      return;
    }

    // На устройстве закончились треки офлайн-очереди — сетевое радио не подставляем.
    if (offlineCollectionRef.current && navigator.onLine === false) {
      if (!isNativeIosEqualizer() || !audio.ended) audio.currentTime = 0;
      audio.pause();
      return;
    }

    // Конец плейлиста
    const lastSid = toNumber(playlistRef.current[indexRef.current]?.sid);
    const lastPlayedKey = playedKeyOf(playlistRef.current[indexRef.current]?.sid);
    if (lastPlayedKey) radioPlayedIdsRef.current.add(lastPlayedKey);

    if (isRadioModeRef.current) {
      // В режиме радио — подгружаем следующую волну
      await fillRadioWave();
      return;
    }

    // Плейлист кончился — автоматически включаем радио на основе последнего трека
    if (lastSid > 0) {
      isRadioModeRef.current = true;
      setIsRadioMode(true);

      const lastTrack = playlistRef.current[indexRef.current];
      const seedName = lastTrack ? getTrackDisplayTitle(lastTrack, langRef.current) : liveTitle;
      setRadioSeedName(seedName);
      radioSeedNameRef.current = seedName;

      radioSeedTrackIdRef.current = lastSid;
      radioSeedRawRef.current = String(lastSid);
      infiniteSessionRef.current += 1;
      infiniteKindRef.current = 'radio';
      setInfiniteKind('radio');
      radioPlayedIdsRef.current = new Set(
        playlistRef.current.map(t => playedKeyOf(t.sid)).filter(Boolean) as Array<number | string>
      );
      const session = new WaveSession();
      session.remember(playlistRef.current);
      waveSessionRef.current = session;
      await fillRadioWave();
      return;
    }

    if (!isNativeIosEqualizer() || !audio.ended) audio.currentTime = 0;
    audio.pause();
  };

  /**
   * Возобновить ровно тот трек, что показан в плеере. Пока устройство было пультом, индекс уезжал
   * за играющим устройством, а в <audio> оставался src прежнего трека — голый audio.play() включил бы
   * «не тот» трек под названием нынешнего. Не совпало — загружаем показанный.
   */
  const resumeCurrentTrack = (userInitiated = false) => {
    if (isSuspended) return;
    const audio = audioRef.current;
    if (!audio) return;
    const track = playlistRef.current[indexRef.current] ?? null;
    if (track && songIdWith(getResolvedExternalIds(), track.sid) !== currentSongIdRef.current) {
      void playLoadedTrack(track);
      return;
    }
    const playback = isNativeIosEqualizer()
      ? (audio as unknown as NativeIosAudioElement).play(true, userInitiated)
      : audio.play();
    void playback.catch(() => {
      // автозапуск заблокирован — человек нажмёт плей на самом устройстве
    });
  };

  const togglePlay = () => {
    if (isSuspended) return;
    // Пульт: звук на другом устройстве, здесь только команда.
    if (isRemotePlayback()) {
      sendDeviceCommand(getRemoteDevicesSnapshot().state?.playing ? 'pause' : 'play');
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      // Слушатель вернулся к прослушиванию — снимаем свою паузу и дальше идём за хостом.
      followerPausedRef.current = false;
      primeCrossfadeDeck();
      resumeCurrentTrack(true);
    } else {
      cancelCrossfade();
      audio.pause();
    }
  };

  /** Громкость до выключения звука — чтобы кнопка вернула ровно её, а не значение по умолчанию. */
  const preMuteVolumeRef = useRef(0.7);

  const changeVolume = useCallback((nextVolume: number | string) => {
    const resolvedVolume = clamp(Number.parseFloat(String(nextVolume)), 0, 1);
    volumeRef.current = resolvedVolume;
    setVolume(resolvedVolume);

    if (audioRef.current && !crossfadeActiveRef.current) {
      audioRef.current.volume = resolvedVolume;
    }

    cache.set('pulse-volume', String(resolvedVolume), { category: 'pulse' });
  }, []);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const toggleMute = useCallback(() => {
    if (volumeRef.current > 0) {
      preMuteVolumeRef.current = volumeRef.current;
      changeVolume(0);
      return;
    }
    changeVolume(preMuteVolumeRef.current > 0 ? preMuteVolumeRef.current : 0.7);
  }, [changeVolume]);

  const queueTrackNext = async (trackId: number | string) => {
    if (isRemotePlayback()) {
      sendDeviceCommand('queue_next', 0, { track_id: String(trackId) });
      notify({ content: lang?.pulse_will_play_next || 'Будет играть следующим', type: 'success', time: 3 });
      return;
    }
    queueDirtyRef.current = true;
    if (!currentIsPlaylistRef.current || !playlistRef.current.length) {
      notify({
        content:
          lang?.pulse_queue_rule ||
          'Включите любой трек из плейлиста, чтобы ставить треки в очередь',
        type: 'info',
        time: 5,
      });
      return;
    }

    const { tracks: nextTracks } = await fetchTrackCollection('track', trackId);
    const nextTrack = nextTracks[0];

    if (!nextTrack) return;

    const updatedPlaylist = playlistRef.current.slice();
    updatedPlaylist.splice(indexRef.current + 1, 0, nextTrack);
    setPlaylistState(updatedPlaylist);

    notify({
      content: lang?.pulse_will_play_next || 'Будет играть следующим',
      type: 'success',
      time: 5,
    });
  };

  // latest-ref: колбэки ниже всегда вызывают актуальную версию playLoadedTrack,
  // оставаясь стабильными между рендерами (поведение идентично прямому вызову).
  const playLoadedTrackRef = useRef(playLoadedTrack);
  useEffect(() => {
    playCollectionRef.current = playCollection;
  });
  useEffect(() => {
    playLoadedTrackRef.current = playLoadedTrack;
  });
  useEffect(() => {
    triggerWebCrossfadeRef.current = triggerWebCrossfade;
    stepCrossfadeRef.current = stepCrossfade;
    cancelCrossfadeRef.current = cancelCrossfade;
    primeCrossfadeDeckRef.current = primeCrossfadeDeck;
  });

  useEffect(() => {
    if (crossfadeSeconds > 0 && isPlaying && !nativeAudioReady) {
      primeCrossfadeDeckRef.current?.();
    }
  }, [crossfadeSeconds, isPlaying, nativeAudioReady]);

  const toggleRepeatMode = useCallback(() => {
    const currentMode = repeatModeRef.current;
    const nextMode: RepeatMode =
      currentMode === 'none' ? 'all' : currentMode === 'all' ? 'one' : 'none';
    repeatModeRef.current = nextMode;
    setRepeatMode(nextMode);
  }, []);

  const removeQueueTrack = useCallback((targetIndex: number) => {
    const currentList = playlistRef.current;
    if (targetIndex < 0 || targetIndex >= currentList.length) return;
    if (isRemotePlayback()) {
      sendDeviceCommand('queue_remove', targetIndex);
      return;
    }
    // Очередь правили руками — пультам её теперь придётся слать списком.
    queueDirtyRef.current = true;

    const newPlaylist = currentList.filter((_, i) => i !== targetIndex);
    if (newPlaylist.length === 0) {
      setPlaylistState([]);
      setPlaylistIndex(0);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      notify({
        content: lang?.pulse_queue_empty || 'Очередь воспроизведения пуста',
        type: 'info',
        time: 3,
      });
      return;
    }

    setPlaylistState(newPlaylist);

    if (targetIndex === indexRef.current) {
      const nextIdx = Math.min(targetIndex, newPlaylist.length - 1);
      setPlaylistIndex(nextIdx);
      void playLoadedTrackRef.current(newPlaylist[nextIdx] ?? null);
    } else if (targetIndex < indexRef.current) {
      setPlaylistIndex(indexRef.current - 1);
    }

    notify({
      content: lang?.pulse_track_removed_from_queue || 'Трек удалён из очереди',
      type: 'success',
      time: 3,
    });
  }, [lang, notify]);

  const moveQueueTrack = useCallback((fromIndex: number, toIndex: number) => {
    if (isRemotePlayback()) {
      sendDeviceCommand('queue_move', 0, { from: fromIndex, to: toIndex });
      return;
    }
    queueDirtyRef.current = true;
    const list = playlistRef.current.slice();
    if (
      fromIndex < 0 ||
      fromIndex >= list.length ||
      toIndex < 0 ||
      toIndex >= list.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const [movedTrack] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, movedTrack);

    let newCurrentIndex = indexRef.current;
    if (fromIndex === indexRef.current) {
      newCurrentIndex = toIndex;
    } else if (fromIndex < indexRef.current && toIndex >= indexRef.current) {
      newCurrentIndex = indexRef.current - 1;
    } else if (fromIndex > indexRef.current && toIndex <= indexRef.current) {
      newCurrentIndex = indexRef.current + 1;
    }

    setPlaylistState(list);
    setPlaylistIndex(newCurrentIndex);
  }, []);

  const playQueueTrack = useCallback((targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= playlistRef.current.length) return;
    if (isRemotePlayback()) {
      sendDeviceCommand('queue_index', targetIndex);
      return;
    }
    const targetTrack = playlistRef.current[targetIndex] ?? null;
    if (targetTrack && !isTrackPlayable(targetTrack, userCountry)) {
      setIsBlockedTrackModalOpen(true);
      return;
    }
    // Очередь запускает трек в обход playCollection — выходим из комнаты здесь же.
    if (followingHostIdRef.current > 0) leaveListenAlong();
    setPlaylistIndex(targetIndex);
    void playLoadedTrackRef.current(targetTrack);
  }, [userCountry]);


  useEffect(() => {
    playlistRef.current = playlist;
  }, [playlist]);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    currentIsPlaylistRef.current = isPlaylist;
  }, [isPlaylist]);

  useEffect(() => {
    currentCollectionIdRef.current = playlistId;
  }, [playlistId]);

  useEffect(() => {
    likedSongIdsRef.current = likedSongIds;
  }, [likedSongIds]);

  useEffect(() => {
    if (!currentTrack) {
      currentSongIdRef.current = 0;
      return;
    }

    currentSongIdRef.current = songIdWith(getResolvedExternalIds(), currentTrack.sid);
  }, [currentTrack]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    document.body.classList.toggle('pulse-player-visible', effectivePlayerVisible);
    document.body.classList.toggle('pulse-player-full', effectivePlayerVisible && mode === 'full');

    return () => {
      document.body.classList.remove('pulse-player-visible');
      document.body.classList.remove('pulse-player-full');
    };
  }, [effectivePlayerVisible, mode]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || crossfadeActiveRef.current) return;

    audio.volume = clamp(volume, 0, 1);
  }, [nativeAudioReady, volume]);

  // Готовим очередь до блокировки экрана. В фоне WKWebView может не получить ended
  // до разблокировки, поэтому за переход и обновление системного плеера отвечает AVPlayer.
  useEffect(() => {
    if (!IS_NATIVE_APP || !nativeAudioReady || !nativeLoad || nativeLoad.sid !== String(currentTrack?.sid)) return;
    const native = audioRef.current as unknown as NativeIosAudioElement;
    const tracks: QueueTrack[] = [];
    const local = !isRemoteDevice && !followingHostId;
    const addTrack = (track: PulseTrack, i: number) => {
      const artwork = apiUrl(getPlayerTrackArtwork(track));
      const url = normalizeTrackSource(track.src);
      if (!url && tracks.length) return false;
      tracks.push({
        index: i, sid: String(track.sid), url,
        title: getTrackDisplayTitle(track, lang),
        artist: getTrackArtist(track, lang),
        album: normalizeText(track.album) || 'Zypo',
        artwork: artwork.startsWith('/') ? publicUrl(artwork) : artwork,
      });
      return true;
    };
    if (local && currentTrack && (isPlaylist || repeatMode === 'one')) {
      const first = repeatMode === 'one' ? index : index + 1;
      const wrap = repeatMode === 'all' && !isRadioMode;
      for (let n = 0; n < playlist.length && tracks.length < 32; n++) {
        const pos = first + n;
        if (pos >= playlist.length && !wrap) break;
        const i = pos % playlist.length;
        const track = playlist[i];
        if (repeatMode !== 'one' && (isPulseTrackDisliked(track) || !isTrackPlayable(track, userCountry))) continue;
        if (!addTrack(track, i) || repeatMode === 'one') break;
      }
    }
    let cancelled = false;
    const request = sourceRequest.current;
    const isCurrent = () => !cancelled && sourceRequest.current === request;
    const prepare = async () => {
      // Одиночный трек и конец плейлиста запускают радио. Запрос делаем до
      // окончания звука, сам режим меняем только при фактическом переходе.
      const seed = toNumber(currentTrack?.sid);
      if (local && currentTrack && !tracks.length && !isRadioMode && repeatMode === 'none' && seed > 0 && navigator.onLine) {
        await native.prepareQueue([]);
        if (!isCurrent()) return;
        const played = playlist.map(track => playedKeyOf(track.sid)).filter(Boolean);
        const batch = await AncialAPI.pulseGetRadioWave<PulseTrack[]>(seed, played.slice(-200));
        if (!isCurrent() || !Array.isArray(batch)) return;
        const previewSession = new WaveSession();
        previewSession.remember(playlist);
        const upcoming = previewSession.take(
          batch.filter(track => String(track.sid) !== String(currentTrack.sid) &&
            !isPulseTrackDisliked(track) && isTrackPlayable(track, userCountry) && normalizeTrackSource(track.src)),
          getResolvedExternalIds(),
        );
        preparedRadio.current = { seed: currentTrack, tracks: upcoming };
        upcoming.slice(0, 32).forEach((track, i) => addTrack(track, playlist.length + i));
      }
      const next = tracks[0];
      const nextTrackId = next ? songIdWith(getResolvedExternalIds(), next.sid) : 0;
      if (next && nextTrackId > 0) {
        const { getCachedAudioObjectUrl } = await loadOfflineAudio();
        const blob = await getCachedAudioObjectUrl(nextTrackId).catch((error: unknown) => {
          console.error('Pulse cache lookup failed', error);
          return null;
        });
        if (!isCurrent()) {
          releaseObjectUrl(blob);
          return;
        }
        if (preloadedNextRef.current?.isBlobUrl) releaseObjectUrl(preloadedNextRef.current.src);
        if (blob) next.url = blob;
        preloadedNextRef.current = next.url ? { trackId: nextTrackId, src: next.url, isBlobUrl: Boolean(blob) } : null;
      }
      if (isCurrent()) await native.prepareQueue(next && !next.url ? [] : tracks);
    };
    void prepare().catch((error: unknown) => console.error('Pulse queue preparation failed', error));
    return () => { cancelled = true; };
  }, [nativeAudioReady, nativeLoad, playlist, index, currentTrack, repeatMode, isPlaylist, isRadioMode, followingHostId, isRemoteDevice, userCountry, lang]);

  useEffect(() => {
    if (!isNativeIosEqualizer()) {
      preloadAudioRef.current = new Audio();
      preloadAudioRef.current.preload = 'auto';
    }

    return () => {
      stopProgressLoop();
      clearAudioPreload(preloadAudioRef.current);
      preloadAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const decks = nativeAudioReady
      ? [audioRef.current].filter((el): el is HTMLAudioElement => Boolean(el))
      : [primaryAudioRef.current, secondaryAudioRef.current].filter((el): el is HTMLAudioElement => Boolean(el));
    if (!decks.length) return undefined;
    if (!nativeAudioReady && !audioRef.current) {
      audioRef.current = primaryAudioRef.current;
    }
    const isActiveDeckEvent = (event?: Event) => {
      if (nativeAudioReady) return true;
      return !event?.currentTarget || event.currentTarget === audioRef.current;
    };

    // Трек грузится/буферизуется — дорожка перемотки пульсирует (CSS по атрибуту на <html>, без перерисовок React).
    // Выключаем не сразу, а в конце текущего витка пульса: на границе витка дорожка в исходном цвете — исчезает без скачка.
    let loadingEndTimer: number | undefined;
    let loadingEndListener: ((event: AnimationEvent) => void) | null = null;
    const cancelLoadingEnd = () => {
      window.clearTimeout(loadingEndTimer);
      loadingEndTimer = undefined;
      if (loadingEndListener) document.removeEventListener('animationiteration', loadingEndListener, true);
      loadingEndListener = null;
    };
    const setLoading = (loading: boolean) => {
      const root = document.documentElement;
      cancelLoadingEnd();
      if (loading) {
        root.setAttribute('data-pulse-loading', '');
        return;
      }
      if (!root.hasAttribute('data-pulse-loading')) return;
      const finish = () => {
        cancelLoadingEnd();
        root.removeAttribute('data-pulse-loading');
      };
      loadingEndListener = (event: AnimationEvent) => {
        if (event.animationName === 'pulse-seek-loading') finish();
      };
      // Дорожки на экране нет (анимация не идёт) — событие не придёт, гасим по таймеру.
      loadingEndTimer = window.setTimeout(finish, 1300);
      document.addEventListener('animationiteration', loadingEndListener, true);
    };
    const handleAdvance = () => {
      const audio = audioRef.current;
      if (!audio) return;
      const next = (audio as unknown as NativeIosAudioElement).advancedTrack;
      if (!next || followingHostIdRef.current || isRemotePlayback()) return;
      const previous = playlistRef.current[indexRef.current];
      const previousCollection = currentCollectionIdRef.current;
      const radio = preparedRadio.current;
      if (radio && String(radio.seed.sid) === String(previous?.sid) && next.index >= playlistRef.current.length &&
          String(radio.tracks[next.index - playlistRef.current.length]?.sid) === next.sid) {
        const name = getTrackDisplayTitle(previous, langRef.current);
        radioSeedNameRef.current = name;
        setRadioSeedName(name);
        radioSeedTrackIdRef.current = toNumber(previous.sid);
        radioSeedRawRef.current = String(previous.sid);
        radioPlayedIdsRef.current = new Set(playlistRef.current.map(item => playedKeyOf(item.sid)).filter(Boolean));
        infiniteSessionRef.current += 1;
        infiniteKindRef.current = 'radio';
        setInfiniteKind('radio');
        isRadioModeRef.current = true;
        setIsRadioMode(true);
        queueDirtyRef.current = true;
        setPlaylistMode(true, `radio_${previous.sid}`);
        const nextCombined = [...playlistRef.current, ...radio.tracks];
        const session = new WaveSession();
        session.remember(nextCombined);
        waveSessionRef.current = session;
        setPlaylistState(nextCombined);
      }
      preparedRadio.current = null;
      // The WebView can miss several steps or the user may have reordered the playlist.
      const nextIndex = String(playlistRef.current[next.index]?.sid) === next.sid
        ? next.index : playlistRef.current.findIndex(track => String(track.sid) === next.sid);
      const track = playlistRef.current[nextIndex];
      if (!track) {
        audio.pause();
        setIsPlaying(false);
        setLoading(false);
        return;
      }
      const songId = currentSongIdRef.current;
      const externalId = songId > 0 ? '' : pulseExternalKeyOf(previous?.sid);
      if (songId > 0 || externalId) {
        queuePulseEvent({ ratio: 100, songId, externalId, src: pulseEventSourceOf(previousCollection) });
      }
      const played = playedKeyOf(previous?.sid);
      if (isRadioModeRef.current && played) radioPlayedIdsRef.current.add(played);
      // Нативный плеер уже выбрал источник. Повторный load/play перезапустил бы трек.
      activeBlobUrlRef.current = releaseObjectUrl(activeBlobUrlRef.current);
      if (preloadedNextRef.current?.isBlobUrl) releaseObjectUrl(preloadedNextRef.current.src);
      preloadedNextRef.current = null;
      setPlaylistIndex(nextIndex);
      currentSongIdRef.current = songIdWith(getResolvedExternalIds(), track.sid);
      const key = pulseExternalKeyOf(track.sid);
      if (key) resolveExternalTrack(key);
      playbackSessionRef.current++;
      loadErrorRetryRef.current = 0;
      nativeRetryPositionRef.current = 0;
      listenReportedSessionRef.current = null;
      setListenCounted(false);
      if (next.url.startsWith('http') && cache.audio.getAutoSaveMode() === 'listened') cacheCurrentTrackInBackground(track);
      syncTrackProgress({ forceProgressUpdate: true });
      if (isRadioModeRef.current && nextIndex >= playlistRef.current.length - 3) void prefetchInfiniteQueue();
    };
    const handleLoadStart = (event?: Event) => {
      if (!isActiveDeckEvent(event)) return;
      if (nativeAudioReady) setNativeLoad({ sid: String(playlistRef.current[indexRef.current]?.sid) });
      setStatusAudio('Loading');
      setLoading(true);
    };
    const handleWaiting = (event?: Event) => {
      if (!isActiveDeckEvent(event)) return;
      const audio = audioRef.current;
      if (nativeAudioReady || (audio && !audio.paused)) setLoading(true);
    };
    const handleSettled = (event?: Event) => {
      if (!isActiveDeckEvent(event)) return;
      setLoading(false);
    };
    // В браузере события после быстрой паузы, старта или перемотки могут прийти позже
    // самого переключения. Сверяемся с текущим состоянием элемента в обе стороны.
    const reconcilePlaying = () => {
      const el = audioRef.current;
      if (!el || el.ended || isRemotePlayback()) return;
      if (el.paused) {
        if (!nativeAudioReady && isPlayingMirrorRef.current) handlePause();
        return;
      }
      if (!isPlayingMirrorRef.current) handlePlay();
    };
    const handlePlaying = (event?: Event) => {
      if (crossfadeSessionRef.current && event?.currentTarget === crossfadeSessionRef.current.incoming) {
        stepCrossfadeRef.current?.();
      }
      if (!isActiveDeckEvent(event)) return;
      setLoading(false);
      reconcilePlaying();
    };

    const handleCanPlay = (event?: Event) => {
      if (crossfadeSessionRef.current && event?.currentTarget === crossfadeSessionRef.current.incoming) {
        stepCrossfadeRef.current?.();
      }
      if (!isActiveDeckEvent(event)) return;
      setStatusAudio('Ready');
      setLoading(false);
      // AVPlayer can be ready and fail before a single sample plays. A native retry
      // only earns a fresh budget once it has actually advanced past the checkpoint.
      if (!nativeAudioReady) loadErrorRetryRef.current = 0;
    };

    const handlePlay = (event?: Event) => {
      if (!isActiveDeckEvent(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      if (!nativeAudioReady && (audio.paused || audio.ended)) return;
      // Пульт: локального звука быть не должно. Частый случай — ОС возобновила старый трек
      // после сна ноутбука, пока играющим стало другое устройство. Глушим и не «крадём» звук.
      if (isRemotePlayback()) {
        audioRef.current?.pause();
        return;
      }
      isPlayingMirrorRef.current = true;
      setIsPlaying(true);
      // Заиграло здесь — значит, звук аккаунта теперь тут, остальные устройства становятся пультами.
      claimActiveDevice();
      // Граф поднимаем только если эквалайзер реально что-то делает — иначе звук
      // не должен зависеть от живучести WebAudio-контекста.
      if (hasActiveEq()) {
        initWebAudio();
        resumeWebAudio();
      }
      bindMediaSession();
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'playing';
        } catch { }
      }
      // AVPlayer сам присылает позицию каждые 250 мс. Таймер WebView после
      // разблокировки может остаться замороженным и подавлять реальные timeupdate.
      if (!nativeAudioReady) startProgressLoop();
      syncTrackProgress({ forceProgressUpdate: true });
      emitPlaybackState();

      // Следующий трек от хоста не должен снимать паузу, которую поставил сам слушатель.
      if (followingHostIdRef.current > 0 && followerPausedRef.current) {
        audioRef.current?.pause();
      }
    };

    const handlePause = (event?: Event) => {
      if (!isActiveDeckEvent(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      if (!nativeAudioReady && !audio.paused) return;
      cancelCrossfadeRef.current?.();
      setLoading(false);
      isPlayingMirrorRef.current = false;
      setIsPlaying(false);
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'paused';
        } catch { }
      }
      stopProgressLoop();
      syncTrackProgress({ forceProgressUpdate: true });
      emitPlaybackState();

      // Пауза хоста — общая, её запоминать не нужно; своя пауза слушателя переживает смену трека.
      if (followingHostIdRef.current > 0 && hostPlayingRef.current) {
        followerPausedRef.current = true;
      }
    };

    const handleEnded = (event?: Event) => {
      const cfSession = crossfadeSessionRef.current;
      if (cfSession && event?.currentTarget === cfSession.outgoing) {
        if (cfSession.phase === 'fading') {
          stepCrossfadeRef.current?.();
          return;
        }
        // В фоне вторая дека так и не заиграла до конца трека — отменяем кроссфейд,
        // сохраняем предрезолвленный источник и запускаем следующий трек на этой же деке.
        cancelCrossfadeRef.current?.(true, { keepPreloaded: true });
      }
      if (!isActiveDeckEvent(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      isPlayingMirrorRef.current = false;
      stopProgressLoop();
      setIsPlaying(false);

      if (repeatModeRef.current === 'one') {
        if (nativeAudioReady) {
          void (audio as unknown as NativeIosAudioElement).play(true).catch(() => {});
        } else if (audioRef.current) {
          audioRef.current.currentTime = 0;
          void audioRef.current.play().catch(() => {});
        }
        return;
      }

      if (
        repeatModeRef.current === 'all' &&
        !isRadioModeRef.current &&
        playlistRef.current.length > 0 &&
        indexRef.current >= playlistRef.current.length - 1
      ) {
        setPlaylistIndex(0);
        void playLoadedTrack(playlistRef.current[0] ?? null);
        return;
      }

      void nextTrack();
    };

    const handleLoadedMetadata = (event?: Event) => {
      if (!isActiveDeckEvent(event)) return;
      // Перенос с другого устройства: встаём на ту же секунду, а не в начало трека.
      if (pendingSeekMsRef.current > 0 && audioRef.current) {
        audioRef.current.currentTime = pendingSeekMsRef.current / 1000;
        pendingSeekMsRef.current = 0;
      }
      syncTrackProgress({ forceProgressUpdate: true });
      // Трек сменился — слушателям нужна новая опорная точка.
      emitPlaybackState();
    };

    const handleTimeUpdate = (event?: Event) => {
      const cfSession = crossfadeSessionRef.current;
      if (cfSession && (event?.currentTarget === cfSession.outgoing || event?.currentTarget === cfSession.incoming)) {
        stepCrossfadeRef.current?.();
      }
      if (!isActiveDeckEvent(event)) return;
      const audio = audioRef.current;
      if (!audio) return;
      if (nativeAudioReady && !audio.paused && !audio.ended && loadErrorRetryRef.current > 0 &&
          audio.currentTime > nativeRetryPositionRef.current + 2) {
        loadErrorRetryRef.current = 0;
      }
      reconcilePlaying();
      // Во время воспроизведения на экране прогресс ведёт таймер (4 раза в секунду) — timeupdate его
      // только дублировал бы. В фоне таймеры браузер душит, а события аудио нет: там (и на паузе,
      // при перемотке) предзагрузку следующего трека и позицию для медиасессии ведёт timeupdate.
      if (progressLoopRef.current !== null && !document.hidden) return;
      syncTrackProgress();
    };

    const handleError = (event?: Event) => {
      const cfSession = crossfadeSessionRef.current;
      if (cfSession?.phase === 'staging' && event?.currentTarget === cfSession.incoming) {
        cancelCrossfadeRef.current?.(true, { keepPreloaded: true });
        return;
      }
      if (!isActiveDeckEvent(event)) return;
      setIsPlaying(false);
      setStatusAudio('Ready');
      stopProgressLoop();

      const audio = audioRef.current;
      const track = playlistRef.current[indexRef.current] ?? null;
      if (!audio || !track) return;

      // Сами прервали загрузку (смена трека/сброс src) — это не сбой.
      if (audio.error && audio.error.code === MediaError.MEDIA_ERR_ABORTED) return;
      if (!audio.src && !audio.currentSrc) return;

      // ВАЖНО: регион-блок известен заранее (isTrackPlayable до воспроизведения). Сюда попадают
      // ТОЛЬКО сбои загрузки/сети/декодирования — их НЕ показываем как «недоступен в регионе».
      // Ретраим несколько раз с бэкоффом, перезагружая источник.
      const session = playbackSessionRef.current;
      const native = nativeAudioReady ? audio as unknown as NativeIosAudioElement : null;
      const failureVersion = native?.failureVersion;
      if (native && (native.ended || failureVersion === undefined)) return;
      if (loadErrorRetryRef.current < 3) {
        if (native) nativeRetryPositionRef.current = native.currentTime;
        loadErrorRetryRef.current += 1;
        const attempt = loadErrorRetryRef.current;
        window.setTimeout(() => {
          const current = playlistRef.current[indexRef.current] ?? null;
          const el = audioRef.current;
          if (session !== playbackSessionRef.current || el !== audio || !current || String(current.sid) !== String(track.sid)) return;
          if (native && failureVersion !== undefined) {
            void native.retryFailedPlayback(failureVersion).catch(() => {});
            return;
          }
          try {
            el.load();
            void el.play().catch(() => {});
          } catch {
            // повторный сбой придёт новым error-событием
          }
        }, 1200 * attempt);
        return;
      }

      // Ретраи исчерпаны — это сеть/таймаут, а не регион. Оставляем трек заряженным: можно нажать play.
      loadErrorRetryRef.current = 0;
      notify({
        content: langRef.current?.pulse_track_load_error || 'Не удалось загрузить трек. Проверьте соединение и попробуйте снова.',
        type: 'error',
        time: 5,
      });
    };

    // В фоне timeupdate сохраняет предзагрузку, историю и Media Session без второго таймера.
    const handleRestore = () => {
      const audio = audioRef.current;
      if (!audio || !nativeAudioReady || isRemotePlayback()) return;
      const native = audio as unknown as NativeIosAudioElement;
      const meta = native.advancedTrack ?? native.restoredMetadata;
      const targetSid = String(native.advancedTrack?.sid ?? '').trim();
      const targetUrl = String(audio.src ?? '').trim();
      const resolvedExternal = getResolvedExternalIds();
      const targetNumId = targetSid ? songIdWith(resolvedExternal, targetSid) : 0;
      const saved = parseNativeSessionSnapshot(native.restoredSessionContext) ?? readNativeSessionSnapshot();
      let restoredList: PulseTrack[] = [];
      let restoredIndex = 0;
      let restoredIsPlaylist = false;
      let restoredCollectionId = '0';
      let restoredFromSnapshot: NativeSessionSnapshot | null = null;

      if (saved && saved.playlist.length > 0) {
        const matched = matchRestoredTrackIndex(saved.playlist, {
          targetSid,
          targetNumId,
          targetUrl,
          title: normalizeText(meta?.title),
          artist: normalizeText(meta?.artist),
          hintIndex: typeof native.advancedTrack?.index === 'number' ? native.advancedTrack.index : saved.index,
          resolveNumericId: (sid) => songIdWith(resolvedExternal, sid),
          normalizeUrl: (src) => normalizeTrackSource(src),
          toApiUrl: (path) => apiUrl(path),
        });
        if (matched >= 0) {
          restoredList = saved.playlist;
          restoredIndex = matched;
          restoredIsPlaylist = saved.isPlaylist;
          restoredCollectionId = saved.collectionId;
          restoredFromSnapshot = saved;
        }
      }

      if (!restoredList.length) {
        const title = normalizeText(meta?.title);
        const artist = normalizeText(meta?.artist);
        const artwork = normalizeText(meta?.artwork);
        if (!targetSid && !title) return;
        const activeFallback: PulseTrack = {
          sid: targetSid || '0',
          title: title || (langRef.current?.pulse_unknown_track || 'Неизвестный трек'),
          artist: artist || 'Pulse',
          album: normalizeText(meta?.album) || undefined,
          src: targetUrl || undefined,
          status: '1',
          artwork: artwork ? [{ src: artwork, sizes: '512x512', type: 'image/png' }] : [],
        };
        // Если снимок потерялся, но в памяти Swift ещё осталась очередь плейлиста —
        // восстанавливаем её вместо сброса в одиночный трек и запуска радио.
        const nativeQueue = native.restoredQueue;
        if (nativeQueue.length > 0) {
          restoredList = [activeFallback, ...nativeQueue.map(queueTrackToPulseTrack)];
          restoredIndex = 0;
          restoredIsPlaylist = true;
          restoredCollectionId = saved?.collectionId && saved.collectionId !== '0' ? saved.collectionId : 'restored_queue';
        } else {
          restoredList = [activeFallback];
          restoredIndex = 0;
        }
      }

      const active = restoredList[restoredIndex] ?? null;
      if (!active) return;
      setPlaylistState(restoredList);
      setPlaylistIndex(restoredIndex);
      setPlaylistMode(restoredIsPlaylist, restoredCollectionId);

      // Восстанавливаем расширенный контекст ПОСЛЕ setPlaylistMode, чтобы он не сбросил
      // радио/Вейв/повтор и коллекцию, из которой играл плейлист.
      if (restoredFromSnapshot) {
        currentCollectionKindRef.current = restoredFromSnapshot.collectionKind;
        currentCollectionRawIdRef.current = restoredFromSnapshot.collectionRawId;
        offlineCollectionRef.current = restoredFromSnapshot.offlineCollection;
        queueShuffledRef.current = restoredFromSnapshot.queueShuffled;
        queueDirtyRef.current = restoredFromSnapshot.queueDirty;
        repeatModeRef.current = restoredFromSnapshot.repeatMode;
        setRepeatMode(restoredFromSnapshot.repeatMode);
        isRadioModeRef.current = restoredFromSnapshot.isRadioMode;
        setIsRadioMode(restoredFromSnapshot.isRadioMode);
        infiniteKindRef.current = restoredFromSnapshot.infiniteKind;
        setInfiniteKind(restoredFromSnapshot.infiniteKind);
        radioSeedNameRef.current = restoredFromSnapshot.radioSeedName;
        setRadioSeedName(restoredFromSnapshot.radioSeedName);
        radioSeedTrackIdRef.current = restoredFromSnapshot.radioSeedTrackId;
        radioSeedRawRef.current = restoredFromSnapshot.radioSeedRaw;
        artistWaveIdRef.current = restoredFromSnapshot.artistWaveId;
        if (restoredFromSnapshot.isRadioMode) {
          radioPlayedIdsRef.current = new Set(
            restoredList.slice(0, restoredIndex + 1).map((item) => playedKeyOf(item.sid)).filter(Boolean),
          );
          const restoredSession = new WaveSession();
          restoredSession.remember(restoredList);
          waveSessionRef.current = restoredSession;
        }
      }

      currentSongIdRef.current = songIdWith(resolvedExternal, active.sid);
      isPlayingMirrorRef.current = !audio.paused;
      setIsPlaying(!audio.paused);
      setCurrentTime(Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setStatusAudio('Ready');
      setLoading(false);
      setNativeLoad({ sid: String(active.sid ?? '') });
      showPlayer();
      bindMediaSession();
      syncTrackProgress({ forceProgressUpdate: true });
      if (isAuthenticated) void ensureLikedSongsLoaded();
      if (restoredFromSnapshot?.isRadioMode && restoredIndex >= restoredList.length - 3) {
        void prefetchInfiniteQueue();
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopProgressLoop();
        return;
      }
      // После блокировки сокет мог выжить, а события очереди — нет.
      if (IS_NATIVE_APP && isRemotePlayback()) announceDevice(true);
      if (crossfadeSessionRef.current) stepCrossfadeRef.current?.();
      syncVisualProgress();
      const activeAudio = audioRef.current;
      if (!nativeAudioReady && activeAudio && !activeAudio.paused && !activeAudio.ended) {
        primeCrossfadeDeckRef.current?.();
        startProgressLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    decks.forEach((deck) => {
      deck.addEventListener('restore', handleRestore);
      deck.addEventListener('loadstart', handleLoadStart);
      deck.addEventListener('waiting', handleWaiting);
      deck.addEventListener('playing', handlePlaying);
      deck.addEventListener('canplay', handleCanPlay);
      deck.addEventListener('play', handlePlay);
      deck.addEventListener('pause', handlePause);
      deck.addEventListener('advance', handleAdvance);
      deck.addEventListener('ended', handleEnded);
      deck.addEventListener('loadedmetadata', handleLoadedMetadata);
      deck.addEventListener('timeupdate', handleTimeUpdate);
      deck.addEventListener('error', handleError);
      deck.addEventListener('error', handleSettled);
    });
    if (nativeAudioReady && (audioRef.current as unknown as NativeIosAudioElement | null)?.hasRestored) {
      handleRestore();
    }

    return () => {
      window.clearTimeout(loadingEndTimer);
      if (loadingEndListener) document.removeEventListener('animationiteration', loadingEndListener, true);
      document.documentElement.removeAttribute('data-pulse-loading');
      document.removeEventListener('visibilitychange', handleVisibility);
      stopProgressLoop();
      decks.forEach((deck) => {
        deck.removeEventListener('restore', handleRestore);
        deck.removeEventListener('loadstart', handleLoadStart);
        deck.removeEventListener('waiting', handleWaiting);
        deck.removeEventListener('playing', handlePlaying);
        deck.removeEventListener('error', handleSettled);
        deck.removeEventListener('canplay', handleCanPlay);
        deck.removeEventListener('play', handlePlay);
        deck.removeEventListener('pause', handlePause);
        deck.removeEventListener('advance', handleAdvance);
        deck.removeEventListener('ended', handleEnded);
        deck.removeEventListener('loadedmetadata', handleLoadedMetadata);
        deck.removeEventListener('timeupdate', handleTimeUpdate);
        deck.removeEventListener('error', handleError);
      });
    };
    // We intentionally keep this subscription stable and read live player state from refs/events,
    // otherwise adding every helper here would re-bind audio listeners on frequent progress updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeAudioReady]);

  // iOS: сохраняем компактный снимок активной очереди в localStorage и в память нативного плагина,
  // чтобы после выгрузки WKWebView в фоне мгновенно восстановить весь плейлист и режим воспроизведения.
  useEffect(() => {
    if (!IS_NATIVE_APP || !nativeAudioReady || !currentTrack) return;
    const serialized = saveNativeSessionSnapshot({
      playlist,
      index,
      isPlaylist,
      collectionId: playlistId,
      collectionKind: currentCollectionKindRef.current,
      collectionRawId: currentCollectionRawIdRef.current,
      isRadioMode,
      infiniteKind,
      radioSeedName,
      radioSeedTrackId: radioSeedTrackIdRef.current,
      radioSeedRaw: radioSeedRawRef.current,
      artistWaveId: artistWaveIdRef.current,
      repeatMode,
      queueShuffled: queueShuffledRef.current,
      queueDirty: queueDirtyRef.current,
      offlineCollection: offlineCollectionRef.current,
    });
    if (serialized) {
      (audioRef.current as unknown as NativeIosAudioElement | null)?.setSessionContext?.(serialized);
    }
  }, [nativeAudioReady, playlist, index, isPlaylist, playlistId, currentTrack, isRadioMode, infiniteKind, radioSeedName, repeatMode]);

  // Приложение: мост к нативной медиасессии ставится после запуска плеера — если трек уже выбран,
  // отдаём его метаданные заново (иначе уведомление остаётся без названия и обложки до смены трека).
  useEffect(() => {
    if (!IS_NATIVE_APP || !currentTrack) return undefined;
    const applyMetadata = () => {
      if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
      navigator.mediaSession.metadata = new MediaMetadata({
        album: normalizeText(currentTrack.album) || 'Zypo',
        artist: playerArtist,
        artwork: buildMediaArtwork(currentTrack),
        title: playerTitle,
      });
    };
    window.addEventListener(NATIVE_MEDIA_SESSION_READY_EVENT, applyMetadata);
    return () => window.removeEventListener(NATIVE_MEDIA_SESSION_READY_EVENT, applyMetadata);
  }, [currentTrack, playerArtist, playerTitle]);

  useEffect(() => {
    if (!currentTrackKey || !currentTrack) {
      // Сброс лирики для пустого трека — терминальное состояние, сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLyricsLines([]);
      // На iOS не затираем системный плеер пустыми метаданными до реального closePlayer():
      // при перезагрузке WKWebView AVPlayer может продолжать играть в фоне.
      if (!isNativeIosEqualizer()) clearMediaSession();
      syncWindowState();
      return;
    }

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
      // Debounce MediaSession metadata updates to avoid a race condition in Chrome for Android:
      // rapid consecutive setMetadata() calls cause Chrome to recycle bitmaps mid-flight,
      // resulting in a fatal native crash ("cannot use a recycled source in createBitmap").
      // This is especially triggered when the equalizer restarts the AudioContext on track change.
      if (mediaSessionDebounceRef.current !== null) {
        clearTimeout(mediaSessionDebounceRef.current);
      }
      const capturedTrack = currentTrack;
      const capturedArtist = playerArtist;
      const capturedTitle = playerTitle;
      mediaSessionDebounceRef.current = setTimeout(() => {
        mediaSessionDebounceRef.current = null;
        try {
          if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined') {
            navigator.mediaSession.metadata = new MediaMetadata({
              album: normalizeText(capturedTrack.album) || 'Zypo',
              artist: capturedArtist,
              artwork: buildMediaArtwork(capturedTrack),
              title: capturedTitle,
            });
          }
        } catch {
          // ignore MediaMetadata errors
        }
      }, nativeAudioReady ? 0 : 300);
    }

    let cancelled = false;
    const controller = new AbortController();
    const capturedTrack = currentTrack;

    // Immediately clear lyrics for the old track so it never bleeds onto the new one
    setLyricsLines([]);

    // Текст выключен настройкой — не тратим запрос, и rAF-цикл прогресса тоже не стартует.
    if (!isFullPlayerActive || !lyricsEnabled) {
      syncWindowState();
      return () => {
        controller.abort();
        if (mediaSessionDebounceRef.current !== null) {
          clearTimeout(mediaSessionDebounceRef.current);
          mediaSessionDebounceRef.current = null;
        }
      };
    }

    void (async () => {
      try {
        const { loadPulseLyrics } = await import('../pulse/player/lyrics-service');
        const lyricsData = await loadPulseLyrics({ ...capturedTrack, sid: currentSongId }, controller.signal);
        if (cancelled) return;
        setLyricsLines(lyricsData.lines);
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
        console.error('Failed to load lyrics', e);
      }
    })();

    syncWindowState();

    return () => {
      cancelled = true;
      controller.abort();
      // Also cancel any pending debounced metadata update so stale artwork
      // from the previous track is never applied after the track changes.
      if (mediaSessionDebounceRef.current !== null) {
        clearTimeout(mediaSessionDebounceRef.current);
        mediaSessionDebounceRef.current = null;
      }
    };
    // Depend on currentSongId (primitive ID) rather than currentTrack (object reference)
    // so that background re-renders don't cancel in-flight lyric loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrackKey, isFullPlayerActive, lyricsEnabled]);

  useEffect(() => {
    syncWindowState();
    // syncWindowState closes over live refs/state; depending on it would make this fire every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack, isPlaying, isVisible, listenCounted, mode, playlistId, statusAudio]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const compatWindow = window;

    compatWindow.audio = audioRef.current;
    compatWindow.PlayerClose = closePlayer;
    compatWindow.PlayerMode = (nextMode) => {
      setMode(nextMode === 'full' ? 'full' : 'mini');
    };
    compatWindow.PlayerShow = showPlayer;
    compatWindow.changevolume = changeVolume;
    compatWindow.likeplaylist = (nextPlaylistId) => {
      void togglePlaylistLike(nextPlaylistId);
    };
    compatWindow.likesong = (songId, type, nextPlaylistId) => {
      void toggleSongLike(songId, {
        playlistId: nextPlaylistId,
        triggerPlaylistRedirect: Number(type) === 3,
      });
    };
    compatWindow.nextplaylisttrack = () => {
      void nextTrack();
    };
    compatWindow.openAddToPlaylist = openAddToPlaylist;
    compatWindow.play = togglePlay;
    compatWindow.playGenlist = (nextPlaylistId, forceReload, shuffle, startIndex, expectedSongId) => {
      void playGenlist(nextPlaylistId, Boolean(forceReload), Number(shuffle ?? 0), Number(startIndex ?? 0), expectedSongId);
    };
    compatWindow.playNext = (trackId) => {
      void queueTrackNext(trackId);
    };
    compatWindow.playerLikeSong = () => {
      void likeCurrentSong();
    };
    compatWindow.playlist = (nextPlaylistId, forceReload, shuffle, startIndex, expectedSongId) => {
      void playPlaylist(nextPlaylistId, Boolean(forceReload), Number(shuffle ?? 0), Number(startIndex ?? 0), expectedSongId);
    };
    compatWindow.playtrack = (trackId) => {
      void playTrack(trackId);
    };
    compatWindow.playtrackfromartist = (artistId, trackNumber, expectedSongId) => {
      void playArtistPlaylist(artistId, true, 0, Number(trackNumber ?? 1) - 1, expectedSongId);
    };
    compatWindow.playtrackfromgenlist = (nextPlaylistId, trackNumber, expectedSongId) => {
      void playGenlist(nextPlaylistId, true, 0, Number(trackNumber ?? 1) - 1, expectedSongId);
    };
    compatWindow.playtrackfromplaylist = (nextPlaylistId, trackNumber, expectedSongId) => {
      void playPlaylist(nextPlaylistId, true, 0, Number(trackNumber ?? 1) - 1, expectedSongId);
    };
    compatWindow.prevplaylisttrack = () => {
      void prevTrack();
    };
    compatWindow.trackP = (trackId) => {
      void playTrack(trackId);
    };
    compatWindow.artistPlaylist = (artistId, forceReload, shuffle, startIndex, expectedSongId) => {
      void playArtistPlaylist(artistId, Boolean(forceReload), Number(shuffle ?? 0), Number(startIndex ?? 0), expectedSongId);
    };
    compatWindow.updatePlayerLikeBtn = (songId) => {
      void ensureLikedSongsLoaded().then(() => {
        syncWindowState();
        if (toNumber(songId) === currentSongIdRef.current) {
          refreshLikedSongs();
        }
      });
    };

    return () => {
      delete compatWindow.PlayerClose;
      delete compatWindow.PlayerMode;
      delete compatWindow.PlayerShow;
      delete compatWindow.PlayerState;
      delete compatWindow._pulseLikedSongs;
      delete compatWindow.artistPlaylist;
      delete compatWindow.audio;
      delete compatWindow.changevolume;
      delete compatWindow.likeplaylist;
      delete compatWindow.likesong;
      delete compatWindow.nextplaylisttrack;
      delete compatWindow.openAddToPlaylist;
      delete compatWindow.play;
      delete compatWindow.playGenlist;
      delete compatWindow.playNext;
      delete compatWindow.playerLikeSong;
      delete compatWindow.playlist;
      delete compatWindow.playtrack;
      delete compatWindow.playtrackfromartist;
      delete compatWindow.playtrackfromgenlist;
      delete compatWindow.playtrackfromplaylist;
      delete compatWindow.prevplaylisttrack;
      delete compatWindow.statusAudio;
      delete compatWindow.trackP;
      delete compatWindow.updatePlayerLikeBtn;
    };
    // Global bridge methods are installed once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeAudioReady]);

  /** «Перенести сюда»: звук уходит с другого устройства на это, с той же секунды. */
  const transferPlaybackHere = useCallback(() => {
    const snapshot = getRemoteDevicesSnapshot();
    if (!snapshot.isRemote) return;

    const targetIndex = snapshot.state ? Math.min(snapshot.state.index, playlistRef.current.length - 1) : indexRef.current;
    const targetTrack = playlistRef.current[targetIndex] ?? null;
    if (!targetTrack) return;

    // Слушаем вместе с кем-то: входим в комнату и этим соединением, иначе после ухода прежнего
    // устройства аккаунт остался бы в ней только на бумаге. Свою паузу при переносе снимаем.
    if (followingHostIdRef.current > 0) {
      followerPausedRef.current = false;
      joinListenAlong(followingHostIdRef.current);
    }

    pendingSeekMsRef.current = snapshot.state ? getRemotePositionMs(snapshot.state) : 0;
    setPlaylistIndex(targetIndex);
    // Звук забираем не «по заявке», а когда он здесь реально пошёл: иначе при заблокированном
    // автозапуске музыка замолчала бы у обоих устройств.
    void playLoadedTrackRef.current(targetTrack);
  }, []);

  // Функции — постоянные ссылки на свежие версии, а само значение меняется только вместе с данными.
  // Без этого каждый тик прогресса перерисовывал бы всех потребителей (чат, списки треков, превью).
  const playerActions = useStableCallbacks({
    closePlayer,
    openAddToPlaylist,
    openBlockedTrackModal,
    playArtistPlaylist,
    playDownloadedTracks,
    playGenlist,
    playNextTrack: queueTrackNext,
    playPlaylist,
    playTrack,
    startRadio,
    startWave,
    startArtistWave,
    setMode,
    togglePlay,
    toggleRepeatMode,
    playQueueTrack,
    removeQueueTrack,
    moveQueueTrack,
    joinListenAlong: handleJoinListenAlong,
    transferPlaybackHere,
    leaveListenAlong,
  });

  const listenAlongListeners = listenAlong.listeners;
  const contextValue = useMemo<PulsePlayerContextValue>(() => ({
    ...playerActions,
    currentCollectionId: playlistId,
    currentSongId,
    currentTrackObj: currentTrack || null,
    isOpen: isVisible,
    isPlaying: effectiveIsPlaying,
    mode,
    repeatMode,
    playlist,
    currentIndex: index,
    listenAlongHostId: followingHostId,
    listenAlongListeners,
  }), [
    currentSongId,
    currentTrack,
    effectiveIsPlaying,
    followingHostId,
    index,
    isVisible,
    listenAlongListeners,
    mode,
    playerActions,
    playlist,
    playlistId,
    repeatMode,
  ]);

  useLayoutEffect(() => publish(contextValue), [contextValue, publish]);

  // --- Совместное прослушивание ---------------------------------------------------------------

  useEffect(() => {
    followingHostIdRef.current = followingHostId;
    if (followingHostId === 0) followerPausedRef.current = false;
  }, [followingHostId]);

  useEffect(() => {
    hostPlayingRef.current = Boolean(listenAlong.state?.playing);
  }, [listenAlong.state?.playing]);

  useEffect(() => {
    hasListenersRef.current = listenAlong.listeners.length > 0 && followingHostId === 0;
  }, [followingHostId, listenAlong.listeners.length]);

  // Подключился новый слушатель — сервер просит хоста отдать состояние немедленно.
  useEffect(() => {
    setHostSyncRequestHandler(() => {
      // Слушатель уже в комнате: помечаем это сразу, иначе первая отправка уйдёт в никуда,
      // и человек ждал бы следующей опорной точки (до 10 секунд).
      hasListenersRef.current = true;
      emitPlaybackState(true);
    });
    return () => setHostSyncRequestHandler(null);
  }, [emitPlaybackState]);

  // Хост ушёл или закрыл плеер: музыка у слушателя продолжает играть, но об окончании надо сказать.
  useEffect(() => {
    setListenClosedHandler(({ reason, wasFollowing }) => {
      // Отключение по кнопке приходит всем устройствам аккаунта: это не уход хоста.
      if (!wasFollowing || reason === 'self_leave') return;

      if (reason === 'listen_host_busy' || reason === 'access_denied') {
        notify({
          content: reason === 'listen_host_busy'
            ? lang?.listen_along_busy || 'Этот человек сам слушает вместе с кем-то'
            : lang?.listen_along_denied || 'Этот человек не разрешает слушать вместе',
          type: 'error',
          time: 5,
        });
        return;
      }

      notify({
        content: lang?.listen_along_closed || 'Совместное прослушивание завершено: хост отключился',
        type: 'info',
        time: 5,
      });
    });
    return () => setListenClosedHandler(null);
  }, [lang?.listen_along_busy, lang?.listen_along_closed, lang?.listen_along_denied, notify]);

  // Опорная точка раз в 10 секунд: без неё ведомый копил бы расхождение между событиями.
  useEffect(() => {
    if (followingHostId > 0 || listenAlong.listeners.length === 0) return;
    const timer = window.setInterval(emitPlaybackState, LISTEN_STATE_INTERVAL_MS);

    // Хост вернулся из фона: слушатели ждут свежую опорную точку, таймер там стоял.
    const handleVisible = () => {
      if (document.hidden) return;
      resumeListenAlong();
      emitPlaybackState();
    };
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [emitPlaybackState, followingHostId, listenAlong.listeners.length]);

  // Хост не ответил: не оставляем человека в вечном «подключаемся».
  useEffect(() => {
    if (followingHostId <= 0 || listenAlong.state || isRemoteDevice) return;
    const timer = window.setTimeout(() => {
      leaveListenAlong();
      notify({
        content: lang?.listen_along_failed || 'Не удалось подключиться: хост не отвечает',
        type: 'error',
        time: 5,
      });
    }, LISTEN_JOIN_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [followingHostId, isRemoteDevice, lang?.listen_along_failed, listenAlong.state, notify]);

  const playFollowedTrack = useEffectEvent((trackId: string) => {
    // Это переключение пришло от хоста, а не от человека — из комнаты не выходим.
    followDrivenPlayRef.current = true;
    void playTrack(trackId).finally(() => {
      followDrivenPlayRef.current = false;
    });
  });

  // Ведомый: включаем тот же трек, что у хоста.
  const followedTrackId = listenAlong.state?.trackId || '';
  useEffect(() => {
    if (followingHostId <= 0 || !followedTrackId) return;
    // Трек за хостом включает только то устройство, которому принадлежит звук аккаунта.
    // Пульту нельзя: иначе после ухода игравшего устройства он заиграл бы сам.
    if (!isActiveDevice) return;
    if (String(currentSongIdRef.current) === followedTrackId) return;

    playFollowedTrack(followedTrackId);
  }, [followedTrackId, followingHostId, isActiveDevice]);

  // Ведомый: держим позицию. Сами звук не включаем — это и политика браузеров про автозапуск,
  // и правило «поставил паузу — стоишь, пока не подключишься обратно».
  const followedState = listenAlong.state;
  useEffect(() => {
    if (followingHostId <= 0 || !followedState || !isActiveDevice) return;

    const align = () => {
      // Звук мог уехать на другое устройство прямо между тиками: иначе поймали бы два источника.
      if (!getRemoteDevicesSnapshot().isActiveSelf) return;
      const audio = audioRef.current;
      if (!audio || String(currentSongIdRef.current) !== followedState.trackId) return;

      if (!followedState.playing) {
        if (!audio.paused) audio.pause();
        return;
      }

      // Хост играет: сами возобновляем, только если слушатель не ставил паузу вручную.
      if (audio.paused) {
        if (followerPausedRef.current) return;
        void audio.play().catch(() => {
          // автозапуск заблокирован — слушатель нажмёт плей сам
        });
        return;
      }

      const driftMs = getTargetPositionMs(followedState) - audio.currentTime * 1000;
      if (Math.abs(driftMs) > LISTEN_HARD_SEEK_MS) {
        audio.currentTime = Math.max(0, getTargetPositionMs(followedState) / 1000);
        audio.playbackRate = 1;
        return;
      }
      audio.playbackRate = getCatchUpRate(driftMs);
    };

    align();
    const timer = window.setInterval(align, 1000);

    // В PWA на телефоне таймеры в фоне замораживаются, а звук играет дальше: вернулись — сразу ровняемся.
    const handleVisible = () => {
      if (document.hidden) return;
      resumeListenAlong();
      align();
    };
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisible);
      if (audioRef.current) audioRef.current.playbackRate = 1;
    };
  }, [followedState, followingHostId, isActiveDevice]);

  // --- Устройства аккаунта ---------------------------------------------------------------------

  useEffect(() => {
    if (!isAuthenticated || isSuspended) return;
    activateDevice();
    // Провайдер выгружают на страницах без плеера (кино), а во время звонка приостанавливают:
    // устройство из списка аккаунта убираем.
    return () => retireDevice();
  }, [isAuthenticated, isSuspended]);

  // Стали пультом (в т.ч. после переподключения, когда device:stop не дошёл) — глушим локальный звук.
  useEffect(() => {
    if (isRemoteDevice) audioRef.current?.pause();
  }, [isRemoteDevice]);

  /**
   * Очередь для пультов. Смена трека сюда не относится: место в очереди едет в состоянии,
   * а лишняя пересборка списка на пульте только сбивала бы перемешанный порядок.
   */
  const publishDeviceQueue = useCallback((full: boolean) => {
    if (isRemotePlayback()) return;
    if (!full && !hasOtherDevicesNow()) return;
    const tracks = playlistRef.current;
    if (!tracks.length) return;

    sendDeviceQueue({
      collectionId: currentCollectionRawIdRef.current,
      collectionKey: currentCollectionIdRef.current,
      index: indexRef.current,
      isPlaylist: currentIsPlaylistRef.current,
      kind: currentCollectionKindRef.current,
      // Пересобрать по коллекции нельзя (перемешали, правили, радио) — значит, треки едут списком.
      // Без вида коллекции пульт тоже ничего не соберёт, поэтому шлём список и в этом случае.
      tracks: queueDirtyRef.current || !currentCollectionKindRef.current ? tracks : null,
    });
  }, []);

  // Играющее устройство: очередь пультам — когда она действительно поменялась.
  useEffect(() => {
    if (isRemoteDevice || !hasOtherDevices) return;
    publishDeviceQueue(false);
  }, [hasOtherDevices, isRemoteDevice, playlist, playlistId, publishDeviceQueue]);

  // Звук только что стал нашим: очередь, ушедшая до этого, сервером отброшена — он принимает её
  // лишь от играющего устройства. Поэтому отдаём всё заново, и пульт показывает плеер сразу.
  useEffect(() => {
    if (!isActiveDevice) return;
    publishDeviceQueue(true);
    emitPlaybackState(true);
  }, [emitPlaybackState, isActiveDevice, publishDeviceQueue]);

  // Опорная точка: без неё позиция на пульте застывала бы между событиями.
  useEffect(() => {
    if (isRemoteDevice || !hasOtherDevices) return;
    const timer = window.setInterval(() => emitPlaybackState(), DEVICE_STATE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [emitPlaybackState, hasOtherDevices, isRemoteDevice]);

  // Пульт: позиция едет сама, событий от играющего устройства ждать нечего.
  useEffect(() => {
    if (!isRemoteDevice || !remoteState) return undefined;
    const tick = () => {
      const positionMs = getRemotePositionMs(remoteState);
      setRemoteTime((remoteState.durationMs > 0 ? Math.min(positionMs, remoteState.durationMs) : positionMs) / 1000);
    };
    tick();
    if (!remoteState.playing) return undefined;
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [isRemoteDevice, remoteState]);

  // Пульт: играющее устройство переключило трек — показываем тот же.
  const remoteIndex = remoteState?.index ?? -1;
  const remoteTrackId = remoteState?.trackId ?? '';
  const requestedRemoteTrack = useRef('');
  useEffect(() => {
    if (!isRemoteDevice || remoteIndex < 0) {
      requestedRemoteTrack.current = '';
      return;
    }

    // Очередь могла собраться чуть иначе (коллекция обновилась) — сначала ищем трек по ID.
    const expectedTrackId = playedKeyOf(remoteTrackId);
    const matchedIndex = findTrackIndex(playlistRef.current, expectedTrackId, remoteIndex);
    if (IS_NATIVE_APP && matchedIndex < 0 && expectedTrackId && requestedRemoteTrack.current !== remoteTrackId) {
      // Пока экран был заблокирован, могла смениться вся очередь. Один запрос на трек.
      requestedRemoteTrack.current = remoteTrackId;
      announceDevice(true);
    }
    if (matchedIndex >= 0) requestedRemoteTrack.current = '';
    const nextIndex = matchedIndex >= 0 ? matchedIndex : remoteIndex;
    if (nextIndex === indexRef.current || nextIndex >= playlistRef.current.length) return;
    setPlaylistIndex(nextIndex);
  }, [isRemoteDevice, remoteIndex, remoteTrackId, playlist]);

  /** Команда с пульта: исполняет её только то устройство, на котором идёт звук. */
  const handleDeviceCommand = (command: RemoteCommand) => {
    // «Забери звук себе» приходит как раз пульту — он и становится играющим.
    if (command.action === 'takeover') {
      transferPlaybackHere();
      return;
    }
    if (isRemotePlayback()) return;
    const audio = audioRef.current;

    switch (command.action) {
      case 'play':
        followerPausedRef.current = false;
        resumeCurrentTrack();
        return;
      case 'pause':
        audio?.pause();
        return;
      case 'next':
        void nextTrack();
        return;
      case 'prev':
        void prevTrack();
        return;
      case 'seek':
        if (audio) {
          audio.currentTime = Math.max(0, command.value / 1000);
          emitPlaybackState();
        }
        return;
      case 'queue_index':
        playQueueTrack(Math.round(command.value));
        return;
      case 'queue_next':
        void queueTrackNext(String(command.params?.track_id ?? ''));
        return;
      case 'queue_remove':
        removeQueueTrack(Math.round(command.value));
        return;
      case 'queue_move':
        moveQueueTrack(Math.round(Number(command.params?.from) || 0), Math.round(Number(command.params?.to) || 0));
        return;
      case 'close':
        closePlayer();
        return;
      case 'play_collection': {
        const params = command.params ?? {};
        const kind = String(params.kind ?? '');
        if (!PULSE_COLLECTION_KINDS.includes(kind as PulseCollectionKind)) return;
        void playCollection(
          kind as PulseCollectionKind,
          String(params.id ?? ''),
          Boolean(params.force_reload),
          Number(params.shuffle) || 0,
          Number(params.start_index) || 0,
          (params.expected_song_id as number | string | null) ?? null,
        );
        return;
      }
      default:
    }
  };

  /** Очередь с играющего устройства: показываем её у себя, звук при этом не трогаем. */
  const remoteQueueGeneration = useRef(0);
  const applyRemoteQueue = async (queue: RemoteQueue) => {
    if (!isRemotePlayback()) return;
    const generation = ++remoteQueueGeneration.current;
    const sender = getRemoteDevicesSnapshot().activeDeviceId;

    let tracks = queue.tracks;
    if (!tracks?.length) {
      if (!queue.kind || !queue.collectionId) return;
      tracks = (await fetchTrackCollection(queue.kind, queue.collectionId, true)).tracks;
    }
    if (!tracks.length || !isRemotePlayback() || generation !== remoteQueueGeneration.current
      || sender !== getRemoteDevicesSnapshot().activeDeviceId) return;

    offlineCollectionRef.current = false;
    currentCollectionKindRef.current = queue.kind;
    currentCollectionRawIdRef.current = queue.collectionId;
    queueDirtyRef.current = Boolean(queue.tracks?.length);

    setPlaylistState(tracks);
    setPlaylistIndex(Math.min(queue.index, tracks.length - 1));
    setPlaylistMode(queue.isPlaylist, queue.collectionKey || '0');
    showPlayer();
  };

  /**
   * Звук забрало другое устройство: просто замолкаем. Оставаться ли аккаунту в комнате совместного
   * прослушивания, решает то устройство, которое звук забрало: включило своё — выйдет само,
   * подключилось к другу — только что вошло. Выходить отсюда значило бы рушить чужой вход.
   */
  const handleDeviceStop = () => {
    cancelCrossfade();
    audioRef.current?.pause();
  };

  /** Подключилось новое устройство — отдаём ему очередь и позицию, не дожидаясь опорной точки. */
  const handleDeviceSync = () => {
    if (isRemotePlayback()) return;
    // Список устройств приедет своим событием, а очередь и позиция нужны прямо сейчас.
    publishDeviceQueue(true);
    emitPlaybackState(true);
  };

  // Команда ушла на активное устройство, а оно недоступно. Если мы только что просили включить
  // музыку — включаем здесь же (интент был «играть»), иначе показываем ошибку.
  const handleDeviceUnreachable = () => {
    const intent = pendingRemotePlayRef.current;
    if (intent && Date.now() - intent.at < 8000) {
      pendingRemotePlayRef.current = null;
      claimActiveDevice();
      void playCollection(intent.kind, intent.id, intent.forceReload, intent.shuffle, intent.startIndex, intent.expectedSongId);
      return;
    }
    notify({
      content: lang?.pulse_device_unreachable || 'Устройство недоступно',
      type: 'error',
      time: 4,
    });
  };

  const deviceHandlersRef = useRef({
    command: handleDeviceCommand,
    queue: applyRemoteQueue,
    stop: handleDeviceStop,
    sync: handleDeviceSync,
    unreachable: handleDeviceUnreachable,
    released: closePlayer,
  });
  useEffect(() => {
    deviceHandlersRef.current = {
      command: handleDeviceCommand,
      queue: applyRemoteQueue,
      stop: handleDeviceStop,
      sync: handleDeviceSync,
      unreachable: handleDeviceUnreachable,
      released: closePlayer,
    };
  });

  useEffect(() => {
    setDeviceCommandHandler((command) => deviceHandlersRef.current.command(command));
    setDeviceQueueHandler((queue) => { void deviceHandlersRef.current.queue(queue); });
    setDeviceStopHandler(() => deviceHandlersRef.current.stop());
    setDeviceSyncHandler(() => deviceHandlersRef.current.sync());
    setDeviceUnreachableHandler(() => deviceHandlersRef.current.unreachable());
    // После обрыва сокета звук возвращаем себе, только если он реально играет здесь (см. remote-devices).
    setDeviceLocalPlaybackProbe(() => Boolean(audioRef.current && !audioRef.current.paused && !audioRef.current.ended));
    // Играющее устройство закрыло плеер — пульт закрывает свой (команд никуда не шлёт: он уже не пульт).
    setDeviceReleasedHandler(() => deviceHandlersRef.current.released());
    return () => {
      setDeviceCommandHandler(null);
      setDeviceQueueHandler(null);
      setDeviceStopHandler(null);
      setDeviceSyncHandler(null);
      setDeviceUnreachableHandler(null);
      setDeviceLocalPlaybackProbe(null);
      setDeviceReleasedHandler(null);
    };
  }, []);

  const isFullMode = mode === 'full';
  const isFullPlayerShown = isFullMode && isPlayerAnimatingIn;

  // Полный плеер живёт в DOM, только пока раскрыт (и секунду после — на анимацию ухода):
  // свёрнутый он держал разметку, большие обложки, размытый фон и текст песни.
  const [isFullPlayerMounted, setIsFullPlayerMounted] = useState(false);
  if (isFullPlayerShown && !isFullPlayerMounted) setIsFullPlayerMounted(true);

  useEffect(() => {
    if (isFullPlayerShown || !isFullPlayerMounted) return undefined;
    const timer = window.setTimeout(() => setIsFullPlayerMounted(false), FULL_PLAYER_UNMOUNT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [isFullPlayerMounted, isFullPlayerShown]);

  // Мини-плеер появился — в простое подгружаем код полного, чтобы раскрытие не ждало сеть.
  const [PulsePlayerFull, setPulsePlayerFull] = useState<PulsePlayerFullComponent | null>(null);
  const needsFullPlayerCode = !PulsePlayerFull && (effectivePlayerVisible || isFullPlayerMounted);
  useEffect(() => {
    if (!needsFullPlayerCode) return undefined;
    let cancelled = false;
    const prefetch = () => {
      loadPulsePlayerFull()
        .then((component) => {
          if (!cancelled) setPulsePlayerFull(() => component);
        })
        .catch((error: unknown) => {
          console.error('Failed to load full player', error);
        });
    };
    // Уже раскрывают — грузим сразу, не дожидаясь простоя.
    if (isFullPlayerMounted) {
      prefetch();
      return () => {
        cancelled = true;
      };
    }
    if (typeof window.requestIdleCallback === 'function') {
      const idleId = window.requestIdleCallback(prefetch, { timeout: 1000 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(idleId);
      };
    }
    const timer = window.setTimeout(prefetch, 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isFullPlayerMounted, needsFullPlayerCode]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const isFullActive = effectivePlayerVisible && isFullMode;
    document.documentElement.classList.toggle('pulse-player-full', isFullActive);
    document.body.classList.toggle('pulse-player-full', isFullActive);

    if (isFullActive) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }

    return () => {
      document.documentElement.classList.remove('pulse-player-full');
      document.body.classList.remove('pulse-player-full');
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [effectivePlayerVisible, isFullMode]);

  // Живой мини-плеер — в шапке чата, если она открыта, иначе нижний. Уезжающая копия получает пустые ref'ы,
  // чтобы rAF-цикл перемотки и громкость не писали в уходящий DOM.
  const renderMiniPlayer = (docked: boolean) => {
    const live = docked || !miniPlayerSlot;
    return (
      <PulsePlayerMini
        activeSeekSlider={activeSeekSlider}
        currentTime={effectiveCurrentTime}
        desktopCurrentTimeLabelRef={live ? desktopCurrentTimeLabelRef : ghostMiniTimeLabelRef}
        desktopSeekInputRef={live ? desktopSeekInputRef : ghostMiniSeekInputRef}
        docked={docked}
        duration={effectiveDuration}
        favoriteTrackId={currentSongId || String(currentTrack?.sid ?? '')}
        isLiked={activeLike}
        isPlaying={effectiveIsPlaying}
        isVisible={live && !isFullMode && isPlayerAnimatingIn}
        onLike={() => { void likeCurrentSong(); }} /* eslint-disable-line react-hooks/refs -- обработчик клика, вызывается по событию, а не в рендере */
        showLike={isAuthenticated}
        lang={lang}
        onChangeVolume={changeVolume}
        onToggleMute={toggleMute}
        onDesktopSeekCancel={() => finishSeek()}
        onDesktopSeekChange={(value) => updateSeekValue(value)}
        onDesktopSeekCommit={(value) => commitSeekValue(value)}
        onDesktopSeekStart={() => {
          seekingSliderRef.current = 'desktop';
          setActiveSeekSlider('desktop');
          updateSeekValue(effectiveCurrentTime);
        }}
        onDesktopSeekSubmit={() => finishSeek()}
        onNextTrack={() => { void nextTrack(); }} /* eslint-disable-line react-hooks/refs -- обработчик клика: nextTrack/prevTrack/setMode вызываются по событию, а не в рендере; ложное срабатывание react-compiler (finishSeek с тем же телом и этот же вызов ниже по дереву не флагаются) */
        onOpenFull={() => setMode('full')} /* eslint-disable-line react-hooks/refs -- обработчик клика: nextTrack/prevTrack/setMode вызываются по событию, а не в рендере; ложное срабатывание react-compiler (finishSeek с тем же телом и этот же вызов ниже по дереву не флагаются) */
        onPrevTrack={() => { void prevTrack(); }} /* eslint-disable-line react-hooks/refs -- обработчик клика: nextTrack/prevTrack/setMode вызываются по событию, а не в рендере; ложное срабатывание react-compiler (finishSeek с тем же телом и этот же вызов ниже по дереву не флагаются) */
        onTouchStart={(event) => {
          if (window.innerWidth >= 1024) return;
          touchStartMiniRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
          window.clearTimeout(Number(event.currentTarget.dataset.swipeTimer));
          // Соседний трек стоит вплотную к области трека (а не к краю всей пилюли): появляется сразу, без пустого промежутка.
          const trackWidth = event.currentTarget.querySelector<HTMLElement>('[data-mini-track]')?.clientWidth ?? 0;
          event.currentTarget.style.setProperty('--mini-w', `${Math.max(trackWidth || event.currentTarget.clientWidth, 120)}px`);
          setMiniSwipe(event.currentTarget, 0, 0);
        }}
        onTouchMove={(event) => {
          // Живое перелистывание: содержимое пилюли едет за пальцем (только горизонталь), без перерисовки React.
          // Вертикальный жест остаётся «свайпом вверх для full» и не двигает контент.
          const start = touchStartMiniRef.current;
          if (!start || window.innerWidth >= 1024) return;
          const deltaX = event.touches[0].clientX - start.x;
          const deltaY = event.touches[0].clientY - start.y;
          if (Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
            const blocked = (deltaX > 0 && !prevTrackObj) || (deltaX < 0 && !nextTrackObj && !isRadioModeRef.current && !currentTrack);
            setMiniSwipe(event.currentTarget, blocked ? deltaX * 0.3 : deltaX, 0);
          } else {
            setMiniSwipe(event.currentTarget, 0, 0);
          }
        }}
        onTouchEnd={(event) => {
          const start = touchStartMiniRef.current;
          if (!start) return;
          touchStartMiniRef.current = null;
          if (window.innerWidth >= 1024) return;
          const shell = event.currentTarget;

          const deltaY = event.changedTouches[0].clientY - start.y;
          const deltaX = event.changedTouches[0].clientX - start.x;

          // Свайп вверх — открыть полный плеер. В шапке чата жест не работает: плеер уже наверху.
          if (!miniPlayerSlot && deltaY < -50 && Math.abs(deltaY) > Math.abs(deltaX) * 1.5) {
            setMiniSwipe(shell, 0, 0);
            setMode('full');
            return;
          }

          // Горизонтальный свайп — перелистывание трека: докат на ширину пилюли (входящий трек заходит с края,
          // уходящий уходит за противоположный), затем смена трека; на место содержимое возвращает сам мини-плеер,
          // когда отрисовался новый трек (useLayoutEffect), а если трек не сменился — страховочный возврат.
          const threshold = 60;
          const slideDistance = parseFloat(shell.style.getPropertyValue('--mini-w')) || Math.max(shell.clientWidth, 320); // тот же шаг, на котором стоят соседи
          const commit = (direction: 1 | -1, change: () => Promise<void>) => {
            setMiniSwipe(shell, direction * slideDistance, MINI_SWIPE_MS);
            setTimeout(() => {
              void change();
              // Страховочный возврат; новый свайп (touchstart) его отменяет, чтобы не дёрнуть содержимое посреди жеста.
              shell.dataset.swipeTimer = String(window.setTimeout(() => setMiniSwipe(shell, 0, 220), 600));
            }, MINI_SWIPE_MS);
          };

          // В конце списка nextTrack сам включает радио по последнему треку — поэтому листать вперёд можно всегда, пока есть трек.
          if (deltaX < -threshold && (nextTrackObj || isRadioModeRef.current || currentTrack)) {
            commit(-1, nextTrack);
          } else if (deltaX > threshold && prevTrackObj) {
            commit(1, prevTrack);
          } else {
            // Отмена свайпа: плавный возврат на место
            setMiniSwipe(shell, 0, 220);
          }
        }}
        onTogglePlay={togglePlay}
        playerArtist={playerArtist}
        playerArtwork={playerArtwork}
        playerTitle={playerTitle}
        nextTitle={nextTrackObj || isRadioMode ? getTrackDisplayTitle(nextTrackObj, lang) : (lang?.pulse_start_radio || 'Радио по треку')}
        nextArtist={nextTrackObj || isRadioMode ? getTrackArtist(nextTrackObj, lang) : playerTitle}
        prevTitle={getTrackDisplayTitle(prevTrackObj, lang)}
        prevArtist={getTrackArtist(prevTrackObj, lang)}
        nextArtwork={nextTrackObj || isRadioMode ? nextArtwork : playerArtwork}
        nextMood={(nextTrackObj ?? currentTrack)?.mood}
        playerMood={currentTrack?.mood}
        prevMood={prevTrackObj?.mood}
        prevArtwork={prevArtwork}
        seekValue={seekValue}
        volume={volume}
        volumeSliderRef={live ? volumeSliderRef : ghostMiniVolumeSliderRef}
      />
    );
  };

  const [modalsMounted, setModalsMounted] = useState(false);
  const anyPlayerModalOpen =
    isAddToPlaylistOpen || isBlockedTrackModalOpen || isEqualizerOpen || isPlaylistEditorOpen;
  if (anyPlayerModalOpen && !modalsMounted) {
    setModalsMounted(true);
  }

  return (
    <>
      <audio ref={primaryAudioRef} id="htmlaudio" className="hidden" crossOrigin="anonymous" />
      <audio ref={secondaryAudioRef} id="htmlaudio-crossfade" className="hidden" crossOrigin="anonymous" />

      {effectivePlayerVisible ? (
        <div
          id="NAVP"
          className="pointer-events-none fixed inset-0 z-[1500]"
        >
          {isMounted && isFullPlayerMounted && PulsePlayerFull ? (
            <PulsePlayerFull
            audioRef={isRemoteDevice ? remotePlaybackClockRef : audioRef}
            mobileCurrentTimeLabelRef={mobileCurrentTimeLabelRef}
            mobileSeekInputRef={mobileSeekInputRef}

            playerTitle={playerTitle}
            playerArtist={playerArtist}
            playerArtwork={playerArtwork}
            prevArtwork={prevArtwork}
            nextArtwork={nextArtwork}
            prevTrackObj={prevTrackObj}
            nextTrackObj={nextTrackObj}
            trackKey={currentTrackKey}

            repeatMode={repeatMode}
            playlist={playlist}
            currentIndex={index}
            isRadioMode={isRadioMode}
            radioSeedName={radioSeedName}

            onToggleRepeat={toggleRepeatMode}
            onPlayQueueTrack={playQueueTrack}
            onRemoveQueueTrack={removeQueueTrack}
            onMoveQueueTrack={moveQueueTrack}

            swipeX={swipeX}
            isSwiping={isSwiping}

            displayedCurrentTime={displayedCurrentTime}
            duration={effectiveDuration}

            isPlaying={effectiveIsPlaying}
            isVisible={isFullPlayerShown}

            favoriteTrackId={currentSongId || String(currentTrack?.sid ?? '')}
            activeLike={activeLike}
            isAuthenticated={isAuthenticated}

            lyricsLines={isFullPlayerActive ? lyricsLines : []}
            lyricsEnabled={lyricsEnabled}
            onToggleLyrics={() => setLyricsEnabled(!lyricsEnabled)}

            remotePlayback={isRemoteDevice ? remoteState : undefined}
            externalPlaylistLabel={externalPlaylistLabel}
            albumLabel={isRadioMode && (infiniteKind === 'wave' || infiniteKind === 'artist_wave')
              ? (radioSeedName ? `${lang?.pulse_wave || 'Вейв'} · ${radioSeedName}` : (lang?.pulse_wave || 'Вейв'))
              : isRadioMode && radioSeedName
                ? `${lang?.pulse_radio_by || 'Радио по'} «${radioSeedName}»`
                : normalizeText(currentTrack?.album) || (lang?.pulse_playing_now || 'Сейчас играет')}
            canOpenAlbum={isRadioMode || Boolean(normalizeText(String(currentTrack?.albumid ?? '')))}

            canUseEqualizer={canUseEqualizer}
            offlineSaveStatus={offlineSaveStatus}
            lang={lang}

            onClose={closePlayer}
            onMinimize={() => setMode('mini')}
            currentTrack={currentTrack}
            onOpenArtist={(artistId) => {
              router.push(`/pulse/artist/${encodeURIComponent(artistId)}`);
              setMode('mini');
            }}
            onOpenAlbum={() => {
              // Вейв — на главную Pulse, Вейв по артисту — к артисту, радио — на страницу трека-семени.
              if (isRadioMode) {
                if (infiniteKind === 'artist_wave' && artistWaveIdRef.current) {
                  router.push(`/pulse/artist/${encodeURIComponent(artistWaveIdRef.current)}`);
                  setMode('mini');
                  return;
                }
                const seedId = radioSeedTrackIdRef.current;
                router.push(infiniteKind === 'wave' || seedId <= 0 ? '/pulse' : `/pulse/track/${seedId}`);
                setMode('mini');
                return;
              }
              const albumId = normalizeText(String(currentTrack?.albumid ?? ''));
              if (!albumId) return;
              router.push(`/pulse/playlist/${albumId}`);
              setMode('mini');
            }}

            onTouchStartCover={(e) => {
              touchStartXRef.current = e.touches[0].clientX;
              setIsSwiping(false);
            }}
            onTouchMoveCover={(e) => {
              if (touchStartXRef.current !== null) {
                const delta = e.touches[0].clientX - touchStartXRef.current;
                setSwipeX(delta);
              }
            }}
            onTouchEndCover={() => {
              if (touchStartXRef.current !== null) {
                const threshold = 60;
                const delta = swipeX;
                touchStartXRef.current = null;

                const screenWidth = typeof window !== 'undefined' ? window.innerWidth : 400;
                // Distance to move incoming cover image exactly to center (0px) is (screenWidth - 12)
                const slideDistance = screenWidth - 12;

                if (delta < -threshold) {
                  setIsSwiping(true);
                  setSwipeX(-slideDistance);
                  setTimeout(() => {
                    void nextTrack();
                    setIsSwiping(false);
                    setSwipeX(0);
                  }, 250);
                } else if (delta > threshold) {
                  setIsSwiping(true);
                  setSwipeX(slideDistance);
                  setTimeout(() => {
                    void prevTrack();
                    setIsSwiping(false);
                    setSwipeX(0);
                  }, 250);
                } else {
                  setIsSwiping(true);
                  setSwipeX(0);
                  setTimeout(() => {
                    setIsSwiping(false);
                  }, 250);
                }
              }
            }}

            onTouchStartFull={(e) => {
              if (window.innerWidth >= 1024) return;
              touchStartFullRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }}
            onTouchEndFull={(e) => {
              if (touchStartFullRef.current && window.innerWidth < 1024) {
                const navpFull = e.currentTarget;
                const deltaY = e.changedTouches[0].clientY - touchStartFullRef.current.y;
                const deltaX = e.changedTouches[0].clientX - touchStartFullRef.current.x;
                if (deltaY > 50 && Math.abs(deltaY) > Math.abs(deltaX) * 1.5 && navpFull.scrollTop <= 0) {
                  setMode('mini');
                }
                touchStartFullRef.current = null;
              }
            }}

            onSeekCancel={() => finishSeek()}
            onSeekChange={(value) => updateSeekValue(value)}
            onSeekCommit={(value) => commitSeekValue(value)}
            onSeekStart={() => {
              seekingSliderRef.current = 'mobile';
              setActiveSeekSlider('mobile');
              updateSeekValue(effectiveCurrentTime);
            }}
            onSeekSubmit={() => finishSeek()}

            // Виртуальный трек Яндекса (sid ext_…): id в базе нет — отдаём ключ, окно само заведёт трек через GetTrack.php.
            onAddToPlaylist={() => openAddToPlaylist(currentSongId || resolvedExternalIds[pulseExternalKeyOf(currentTrack?.sid)] || pulseExternalKeyOf(currentTrack?.sid))}
            onStartRadio={() => void startRadio(currentTrack)}
            onDownload={() => {
              const track = currentTrack;
              if (!track?.src) return;
              const trackSource = normalizeTrackSource(track.src);
              if (!trackSource) return;
              const link = document.createElement('a');
              link.href = trackSource;
              link.download = `${playerArtist ? `${playerArtist} - ` : ''}${playerTitle || 'track'}.mp3`;
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
            onLike={() => { void likeCurrentSong(); }}
            onNext={() => { void nextTrack(); }}
            onOpenEqualizer={() => {
              initWebAudio();
              resumeWebAudio();
              setIsEqualizerOpen(true);
            }}
            onPrev={() => { void prevTrack(); }}
            onSaveOffline={async () => {
              if (offlineSaveStatus === 'already') {
                // Track is already cached — delete it
                const result = await deleteOfflineTrack(currentTrack);
                if (result === 'deleted') {
                  notify({ content: lang?.pulse_removed_offline || 'Трек удалён из офлайна', type: 'info', time: 3 });
                } else if (result === 'failed') {
                  notify({ content: lang?.pulse_save_offline_error || 'Не удалось удалить трек', type: 'error', time: 4 });
                }
                return;
              }
              const result = await saveCurrentTrack(currentTrack);
              if (result === 'saved') {
                notify({ content: lang?.pulse_saved_offline || 'Сохранено!', type: 'success', time: 3 });
              } else if (result === 'failed') {
                notify({ content: lang?.pulse_save_offline_error || 'Не удалось сохранить трек', type: 'error', time: 4 });
              }
            }}
            onTogglePlay={togglePlay}

            onLyricsSeek={(nextTime) => {
              // Ведомый позицию не задаёт, а пульт перематывает командой.
              if (followingHostIdRef.current > 0) return;
              if (isRemotePlayback()) {
                sendDeviceCommand('seek', Math.round(nextTime * 1000));
                return;
              }
              cancelCrossfade();
              if (!audioRef.current) return;
              if (Number.isFinite(audioRef.current.duration) && audioRef.current.duration - nextTime > crossfadeSecondsRef.current + 1) {
                crossfadeTriggeredSessionRef.current = null;
              }
              audioRef.current.currentTime = nextTime;
              setCurrentTime(nextTime);
              setSeekValue(nextTime);
              forceUpdateMediaPositionState();
            }}
            />
          ) : null}

          {/* Телефон: чат открывается поверх — уезжающий нижний плеер не должен проезжать по нему, сразу прячем. */}
      {showBottomMiniPlayer ? (miniPlayerSlot ? <div className="max-lg:hidden">{renderMiniPlayer(false)}</div> : renderMiniPlayer(false)) : null}
          {miniPlayerSlot ? createPortal(renderMiniPlayer(true), miniPlayerSlot) : null}
        </div>
      ) : null}

      {modalsMounted ? (
        <PulsePlayerModals
          addToPlaylistSongId={addToPlaylistSongId}
          canUseEqualizer={canUseEqualizer}
          changeCrossfadeSeconds={changeCrossfadeSeconds}
          changeEqGain={changeEqGain}
          crossfadeSeconds={crossfadeSeconds}
          eqGains={eqGains}
          isAddToPlaylistOpen={isAddToPlaylistOpen}
          isBlockedTrackModalOpen={isBlockedTrackModalOpen}
          isEqualizerOpen={isEqualizerOpen}
          isPlaylistEditorOpen={isPlaylistEditorOpen}
          lang={lang}
          notify={notify}
          onOpenAddToPlaylist={openAddToPlaylist}
          onResetEqualizer={() => {
            resetEqGains();
            resetCrossfade();
          }}
          playlistOptions={playlistOptions}
          playlistOptionsLoading={playlistOptionsLoading}
          setIsAddToPlaylistOpen={setIsAddToPlaylistOpen}
          setIsBlockedTrackModalOpen={setIsBlockedTrackModalOpen}
          setIsEqualizerOpen={setIsEqualizerOpen}
          setIsPlaylistEditorOpen={setIsPlaylistEditorOpen}
          toggleSongInPlaylist={toggleSongInPlaylist}
        />
      ) : null}
      <PulseDislikeHost />
    </>
  );
}

