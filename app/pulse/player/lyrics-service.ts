'use client';

import { AncialAPI, AncialAPIError } from '../../lib/api-v2';
import { cache } from '../../lib/cache';
import { isSyncedLyrics, parseLyricsText, type LyricsLine } from '../../lib/lrc';
import { getResolvedExternalIds, songIdWith } from './external-track-ids';

type LyricsTrack = {
  sid?: number | string | null;
};

export type PulseLyricsData = {
  /** Сервер не ответил (сеть, 5xx). Повтор возможен после короткого кэша ошибки. */
  failed?: boolean;
  /** Старые частичные результаты перечитываем один раз после обновления клиента. */
  checkedForSync?: boolean;
  lines: LyricsLine[];
  source: string;
};

const EMPTY_LYRICS: PulseLyricsData = { lines: [], source: '' };
const CACHE_OPTIONS = { category: 'pulse', subcategory: 'lyrics' } as const;
// Автор может поправить текст в Creators — слушатели увидят правку не позже чем через сутки.
const LYRICS_CACHE_TTL = 24 * 60 * 60 * 1000;
const LYRICS_PARTIAL_CACHE_TTL = 6 * 60 * 60 * 1000;
const LYRICS_FAILURE_CACHE_TTL = 15 * 60 * 1000;

/** v2: до перехода на music_lyrics в кэше лежали ответы старого поиска — их не читаем. */
export function lyricsCacheKey(songId: number): string {
  return `lyrics:v2:${songId}`;
}

/** Текст трека: локальный кэш, иначе сервер (он сам хранит текст и ищет у провайдеров). */
export async function loadPulseLyrics(
  track: LyricsTrack | null,
  signal?: AbortSignal,
): Promise<PulseLyricsData> {
  const songId = songIdWith(getResolvedExternalIds(), track?.sid);
  if (songId <= 0) return EMPTY_LYRICS;

  const cacheKey = lyricsCacheKey(songId);
  let fallback: PulseLyricsData | null = null;
  try {
    const hit = cache.get<PulseLyricsData>(cacheKey, CACHE_OPTIONS);
    // Записи до v2 несли сырой текст: у строк с метками слов перечитываем, иначе тайминги теряются.
    if (hit && Array.isArray(hit.lines) && typeof hit.source === 'string' && !hit.lines.some((line) => /\<\d+:\d+(?:\.\d+)?>/.test(line.text))) {
      if (hit.failed || hit.checkedForSync || hit.source === 'author' || isSyncedLyrics(hit.lines)) return hit;
      if (hit.lines.length > 0) fallback = hit;
    }
  } catch { /* битый кэш — просто спросим сервер */ }

  try {
    const response = await AncialAPI.pulseLyrics(songId, { cache: 'no-store', signal });
    const data: PulseLyricsData = { lines: parseLyricsText(response.lyrics), source: response.source, checkedForSync: true };
    const ttl = response.retry_soon ? LYRICS_FAILURE_CACHE_TTL
      : data.source === 'author' || isSyncedLyrics(data.lines) ? LYRICS_CACHE_TTL : LYRICS_PARTIAL_CACHE_TTL;
    try {
      cache.set(cacheKey, data, { ...CACHE_OPTIONS, ttl });
    } catch { /* best-effort */ }
    return data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    const data = err instanceof AncialAPIError && err.status < 500
      ? EMPTY_LYRICS
      : { ...(fallback ?? EMPTY_LYRICS), failed: true };
    try {
      cache.set(cacheKey, data, { ...CACHE_OPTIONS, ttl: LYRICS_FAILURE_CACHE_TTL });
    } catch { /* best-effort */ }
    return data;
  }
}
