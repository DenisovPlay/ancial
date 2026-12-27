import { findPlayableIndex, type DislikeTrackLike } from '../dislikes/dislike-utils.ts';

/**
 * Минимальная ненулевая громкость входящей деки кроссфейда (-40 дБ).
 * На Android Chromium (WebView / Chrome) элемент <audio> с volume === 0 считается
 * беззвучным (inaudible): в фоне браузер не даёт ему удерживать аудиофокус и может
 * приостанавливать загрузку/таймеры, как только затухающая дека остановится.
 */
export const MIN_AUDIBLE_CROSSFADE_VOLUME = 0.01;

/**
 * 10 мс чистой цифровой тишины (8 kHz, mono, 16-bit PCM WAV, нулевые сэмплы).
 * Используется для однократного «прогрева» второй деки кроссфейда в видимом окне
 * по жесту пользователя, чтобы Android WebView / Chrome сняли DeferMediaLoad и
 * политику автозапуска до ухода приложения в фон.
 */
export const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export type CrossfadeRepeatMode = 'none' | 'all' | 'one';

export function clampVolume(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Равномощная кривая кроссфейда (cos / sin) с минимальным ненулевым полом для
 * входящей деки при targetVolume > 0, чтобы Android Chromium не считал её немой.
 */
export function computeCrossfadeVolumes(progress: number, targetVolume: number) {
  const target = clampVolume(targetVolume);
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  if (target <= 0) {
    return { outgoingVolume: 0, incomingVolume: 0 };
  }
  const angle = t * Math.PI * 0.5;
  const minIncoming = Math.min(MIN_AUDIBLE_CROSSFADE_VOLUME, target);
  const outgoingVolume = clampVolume(target * Math.cos(angle));
  const incomingVolume = clampVolume(Math.max(minIncoming, target * Math.sin(angle)));
  return { outgoingVolume, incomingVolume };
}

/**
 * Единый выбор следующего трека и для предзагрузки, и для запуска кроссфейда —
 * чтобы к моменту кроссфейда источник уже был предрезолвлен без async-ожидания в фоне.
 */
export function findNextCrossfadeTrackIndex<T extends DislikeTrackLike>(
  playlist: readonly T[],
  currentIndex: number,
  repeatMode: CrossfadeRepeatMode,
  isRadioMode: boolean,
  isDisliked: (track: T) => boolean,
): number {
  if (repeatMode === 'one' || playlist.length === 0) return -1;
  let nextIndex = findPlayableIndex(playlist, currentIndex + 1, 1, isDisliked);
  if (nextIndex < 0 && repeatMode === 'all' && !isRadioMode && playlist.length > 1) {
    nextIndex = findPlayableIndex(playlist, 0, 1, isDisliked);
  }
  if (nextIndex < 0 || nextIndex === currentIndex) return -1;
  return nextIndex;
}

export function isDeckReadyToCrossfade(deck: Pick<HTMLAudioElement, 'paused' | 'ended' | 'readyState'> | null | undefined) {
  return Boolean(deck && !deck.paused && !deck.ended && deck.readyState >= 2);
}

export function isDeckStopped(deck: Pick<HTMLAudioElement, 'paused' | 'ended' | 'duration' | 'currentTime'> | null | undefined) {
  if (!deck) return true;
  if (deck.paused || deck.ended) return true;
  const dur = Number.isFinite(deck.duration) ? deck.duration : 0;
  const pos = Number.isFinite(deck.currentTime) ? deck.currentTime : 0;
  return dur > 0 && pos >= dur - 0.05;
}

export function getCrossfadeNowMs() {
  return Date.now();
}

export function setMediaSessionPlaybackState(state: MediaSessionPlaybackState) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // ignore unsupported playbackState errors
  }
}
