'use client';

import { useCallback, useEffect, type ReactNode } from 'react';

import { beginFavoriteRequest, endFavoriteRequest } from '../favorite-icon';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { globalWS } from '../../lib/global-ws';
import { toNumber } from './player-utils';
import { usePulseFavoriteIds } from './use-pulse-favorite-ids';

type LangMap = Record<string, string> | null;
type Notice = (notice: { content: ReactNode; time?: number; type?: 'error' | 'info' | 'success' }) => void;
type Navigate = (href: string) => void;

type ToggleSongLikeOptions = {
  playlistId?: number | string | null;
  triggerPlaylistRedirect?: boolean;
  /** Id трека в базе, который вернул сервер (у виртуального трека Яндекса он появляется только после лайка). */
  onResolved?: (songId: number) => void;
};

/**
 * Player-facing favorite actions. Shared IDs/cache/browser events are owned by
 * usePulseFavoriteIds so player and Pulse pages cannot drift into separate state.
 */
export function usePulseFavorites({
  isAuthenticated,
  lang,
  notify,
  navigate,
}: {
  isAuthenticated: boolean;
  lang: LangMap;
  notify: Notice;
  navigate: Navigate;
}) {
  const {
    favoriteIds: likedSongIds,
    getFavoriteIds,
    getFavoriteIdsSnapshot,
    replaceFavoriteIds: setLikedSongsState,
  } = usePulseFavoriteIds();

  const ensureLikedSongsLoaded = useCallback(async (force = false) => {
    if (!isAuthenticated) {
      setLikedSongsState([]);
      return [];
    }

    const snapshot = getFavoriteIdsSnapshot();
    if (!force && snapshot.ids.length > 0) return snapshot.ids;

    try {
      const result = await AncialAPI.pulseGetLibrary<{ ids?: unknown }>('favorites');
      const nextIds = Array.isArray(result.ids)
        ? result.ids.map((id) => toNumber(id)).filter(Boolean)
        : [];

      // Any page/player mutation or browser event makes this response stale.
      if (snapshot.revision === getFavoriteIdsSnapshot().revision) {
        setLikedSongsState(nextIds);
        return nextIds;
      }
      return getFavoriteIds();
    } catch {
      return getFavoriteIds();
    }
  }, [getFavoriteIds, getFavoriteIdsSnapshot, isAuthenticated, setLikedSongsState]);

  useEffect(() => {
    if (isAuthenticated) void ensureLikedSongsLoaded(true);
  }, [ensureLikedSongsLoaded, isAuthenticated]);

  // Лайк на другом устройстве (телефон, другая вкладка) — сразу обновляем сердечко здесь.
  // После переподключения сокета и возврата во вкладку — перечитываем список (события могли пропасть).
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const onRemote = (payload?: unknown) => {
      const data = (payload as { data?: { track_id?: number | string; liked?: boolean } } | undefined)?.data;
      const id = toNumber(data?.track_id);
      if (!id) return;
      const current = getFavoriteIds();
      if (data?.liked) {
        if (!current.includes(id)) setLikedSongsState([id, ...current]);
      } else if (current.includes(id)) {
        setLikedSongsState(current.filter((item) => item !== id));
      }
    };
    const resync = () => void ensureLikedSongsLoaded(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') resync();
    };
    globalWS.addDialogListener('pulse:favorites', onRemote);
    globalWS.addDialogListener('auth_ok', resync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      globalWS.removeDialogListener('pulse:favorites', onRemote);
      globalWS.removeDialogListener('auth_ok', resync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ensureLikedSongsLoaded, getFavoriteIds, isAuthenticated, setLikedSongsState]);

  /** Возвращает true, если трек теперь лайкнут (сервер подтвердил добавление). */
  const toggleSongLike = useCallback(async (songId: number | string, options?: ToggleSongLikeOptions): Promise<boolean> => {
    const rawId = String(songId ?? '').trim();
    if (!rawId || !beginFavoriteRequest(rawId)) return false;

    try {
      let resolvedSongId = toNumber(rawId);
      const response = await AncialAPI.pulseTrackAction<{ id?: number | string; message?: string }>('add_favorite', rawId);
      const result = response.message || '';

      if (response.id) {
        resolvedSongId = toNumber(response.id) || resolvedSongId;
      }
      if (resolvedSongId) options?.onResolved?.(resolvedSongId);

      const currentIds = getFavoriteIds();
      const shouldRedirect = Boolean(options?.triggerPlaylistRedirect && options.playlistId);

      if (result === 'ADDED' || result === 'CREATED_ADDED') {
        if (resolvedSongId) {
          setLikedSongsState(currentIds.includes(resolvedSongId) ? currentIds : [...currentIds, resolvedSongId]);
        }
        if (shouldRedirect) navigate(`/pulse/playlist/${options?.playlistId}`);
      } else if (result === 'REMOVED') {
        if (resolvedSongId) {
          setLikedSongsState(currentIds.filter((id) => id !== resolvedSongId));
        }
        if (shouldRedirect) navigate(`/pulse/playlist/${options?.playlistId}`);
      } else if (result === 'UND_SONG') {
        notify({ content: lang?.pulse_unknown_song || 'Неизвестная песня...', type: 'error', time: 5 });
      }
      return result === 'ADDED' || result === 'CREATED_ADDED';
    } catch (err) {
      notify({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), type: 'error', time: 5 });
      return false;
    } finally {
      endFavoriteRequest(rawId);
    }
  }, [getFavoriteIds, lang, navigate, notify, setLikedSongsState]);


  const togglePlaylistLike = useCallback(async (playlistId: number | string) => {
    const resolvedPlaylistId = String(playlistId ?? '').trim();
    if (!resolvedPlaylistId) return;

    try {
      const response = await AncialAPI.pulsePlaylistAction<{ message?: string }>('like', { id: resolvedPlaylistId });
      window.dispatchEvent(new CustomEvent('pulse:playlist-like-changed', {
        detail: { liked: response.message === 'like', playlistId: resolvedPlaylistId },
      }));
    } catch (err) {
      notify({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), type: 'error', time: 5 });
    }
  }, [lang, notify]);

  return {
    ensureLikedSongsLoaded,
    likedSongIds,
    refreshLikedSongs: () => setLikedSongsState(getFavoriteIds()),
    setLikedSongsState,
    togglePlaylistLike,
    toggleSongLike,
  };
}
