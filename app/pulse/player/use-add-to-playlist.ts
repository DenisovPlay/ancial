'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';

import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { cache } from '../../lib/cache';
import { registerResolvedExternalId } from './external-track-ids';
import { normalizeText, parsePlaylistSongs, toNumber } from './player-utils';
import { usePulseFavoriteIds } from './use-pulse-favorite-ids';
import { resolvePulsePlaylistTitle } from '../playlist/playlist-model';

type LangMap = Record<string, string> | null;
type Notice = (notice: { content: ReactNode; time?: number; type?: 'error' | 'info' | 'success' }) => void;
type PlaylistItem = { id?: number | string | null; img?: string | null; name?: string | null; songs?: string | null };
export type PulsePlaylistOption = { hasSong: boolean; id: string; image: string; name: string; songs: number[] };

/** «Избранное» — обычная строка списка (всегда первая), но отметка идёт через избранное, а не через плейлист. */
export const FAVORITES_OPTION_ID = 'favorites';
const FAVORITES_IMAGE = '/img/pulse/favorite_pulse.png';
const PLAYLISTS_CACHE_KEY = 'pulse_add_to_playlist_list';
const PLAYLISTS_CACHE_SCOPE = { category: 'pulse', subcategory: 'playlists' } as const;
const FAVORITES_CACHE_KEY = 'pulse_fav_ids';
const FAVORITES_CACHE_SCOPE = { category: 'pulse', subcategory: 'favorites' } as const;

export function invalidateAddToPlaylistCache() {
  cache.remove(PLAYLISTS_CACHE_KEY, PLAYLISTS_CACHE_SCOPE);
}

function buildOptions(
  playlistList: PlaylistItem[],
  favoriteSongs: number[],
  resolvedSongId: number,
  lang: LangMap,
): PulsePlaylistOption[] {
  const favoritesOption: PulsePlaylistOption = {
    hasSong: favoriteSongs.includes(resolvedSongId),
    id: FAVORITES_OPTION_ID,
    image: FAVORITES_IMAGE,
    name: lang?.playlist_favorites || 'Избранное',
    songs: favoriteSongs,
  };
  return [
    favoritesOption,
    ...playlistList
      .map((item) => {
        const songs = parsePlaylistSongs(item.songs);
        return {
          hasSong: songs.includes(resolvedSongId),
          id: normalizeText(String(item.id ?? '')),
          image: normalizeText(item.img),
          name: resolvePulsePlaylistTitle(item, lang),
          songs,
        };
      })
      .filter((item) => item.id),
  ];
}

export function useAddToPlaylist({ lang, navigate, notify }: { lang: LangMap; navigate: (href: string) => void; notify: Notice }) {
  const [isAddToPlaylistOpen, setIsAddToPlaylistOpen] = useState(false);
  const [isPlaylistEditorOpen, setIsPlaylistEditorOpen] = useState(false);
  const [addToPlaylistSongId, setAddToPlaylistSongId] = useState(0);
  const [playlistOptions, setPlaylistOptions] = useState<PulsePlaylistOption[]>([]);
  const [playlistOptionsLoading, setPlaylistOptionsLoading] = useState(false);
  const { replaceFavoriteIds } = usePulseFavoriteIds();
  const requestIdRef = useRef(0);

  const openAddToPlaylist = useCallback((songId: number | string) => {
    const rawId = String(songId ?? '').trim();
    if (!rawId) return;

    const requestId = ++requestIdRef.current;
    const initialSongId = toNumber(rawId);
    const cachedPlaylists = cache.get<PlaylistItem[]>(PLAYLISTS_CACHE_KEY, PLAYLISTS_CACHE_SCOPE);
    const cachedFavorites = cache.get<number[]>(FAVORITES_CACHE_KEY, FAVORITES_CACHE_SCOPE);
    const hasCachedList = initialSongId > 0 && Array.isArray(cachedPlaylists);

    setIsAddToPlaylistOpen(true);
    if (hasCachedList) {
      setAddToPlaylistSongId(initialSongId);
      setPlaylistOptions(buildOptions(cachedPlaylists, Array.isArray(cachedFavorites) ? cachedFavorites : [], initialSongId, lang));
      setPlaylistOptionsLoading(false);
    } else {
      setPlaylistOptions([]);
      setPlaylistOptionsLoading(true);
    }

    void (async () => {
      try {
        let resolvedSongId = initialSongId;
        if (!resolvedSongId && rawId.startsWith('ext_')) {
          const trackRes = await AncialAPI.pulseGetTrack<{ track?: { id?: number | string } }>(rawId);
          if (trackRes?.track?.id) {
            resolvedSongId = toNumber(trackRes.track.id);
            registerResolvedExternalId(rawId, resolvedSongId);
          }
        }

        if (requestId !== requestIdRef.current) return;

        if (!resolvedSongId) {
          notify({ content: lang?.pulse_error_happened || 'Произошла ошибка =(', type: 'error', time: 5 });
          setIsAddToPlaylistOpen(false);
          return;
        }

        setAddToPlaylistSongId(resolvedSongId);

        const [result, library] = await Promise.all([
          AncialAPI.pulsePlaylistAction<{ data?: PlaylistItem[]; playlists?: PlaylistItem[]; error?: string }>('list', {}),
          AncialAPI.pulseGetLibrary<{ ids?: Array<number | string> }>('favorites').catch(() => null),
        ]);

        if (requestId !== requestIdRef.current) return;

        const favoriteSongs = Array.isArray(library?.ids)
          ? library.ids.map((id) => toNumber(id)).filter(Boolean)
          : (Array.isArray(cachedFavorites) ? cachedFavorites : []);
        const playlistList = Array.isArray(result?.data)
          ? result.data
          : Array.isArray(result?.playlists)
            ? result.playlists
            : Array.isArray(result)
              ? (result as PlaylistItem[])
              : null;
        if (!playlistList) {
          if (!hasCachedList) {
            notify({ content: getApiMessage(result?.error, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), type: 'error', time: 5 });
            setPlaylistOptions([]);
          }
          return;
        }
        cache.set(PLAYLISTS_CACHE_KEY, playlistList, PLAYLISTS_CACHE_SCOPE);
        setPlaylistOptions(buildOptions(playlistList, favoriteSongs, resolvedSongId, lang));
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        if (!hasCachedList) {
          notify({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), type: 'error', time: 5 });
          setPlaylistOptions([]);
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setPlaylistOptionsLoading(false);
        }
      }
    })();
  }, [lang, notify]);


  const toggleSongInPlaylist = useCallback(async (playlistId: string, hasSong: boolean) => {
    if (!playlistId || !addToPlaylistSongId) return;
    const option = playlistOptions.find((item) => item.id === playlistId);
    if (!option) return;
    const songs = hasSong ? option.songs.filter((id) => id !== addToPlaylistSongId) : [...option.songs, addToPlaylistSongId];

    if (playlistId === FAVORITES_OPTION_ID) {
      try {
        const response = await AncialAPI.pulseTrackAction<{ message?: string }>('add_favorite', addToPlaylistSongId);
        const added = response.message === 'ADDED' || response.message === 'CREATED_ADDED';
        if (!added && response.message !== 'REMOVED') throw new Error('favorite_failed');
        const nextSongs = added ? [addToPlaylistSongId, ...option.songs.filter((id) => id !== addToPlaylistSongId)] : option.songs.filter((id) => id !== addToPlaylistSongId);
        replaceFavoriteIds(nextSongs);
        setPlaylistOptions((current) => current.map((item) => item.id === FAVORITES_OPTION_ID ? { ...item, hasSong: added, songs: nextSongs } : item));
        notify({ content: added ? lang?.pulse_added_to_playlist || 'Добавлено в плейлист' : lang?.pulse_removed_from_playlist || 'Удалено из плейлиста', type: 'success', time: 2 });
      } catch (err) {
        notify({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), type: 'error', time: 5 });
      }
      return;
    }

    try {
      await AncialAPI.pulsePlaylistAction('update', { id: playlistId, songs: songs.join('|') });
      setPlaylistOptions((current) => current.map((item) => item.id === playlistId ? { ...item, hasSong: !hasSong, songs } : item));
      const cached = cache.get<PlaylistItem[]>(PLAYLISTS_CACHE_KEY, PLAYLISTS_CACHE_SCOPE);
      if (Array.isArray(cached)) {
        const serialized = songs.join('|');
        cache.set(
          PLAYLISTS_CACHE_KEY,
          cached.map((item) => normalizeText(String(item.id ?? '')) === playlistId ? { ...item, songs: serialized } : item),
          PLAYLISTS_CACHE_SCOPE,
        );
      }
      notify({ content: hasSong ? lang?.pulse_removed_from_playlist || 'Удалено из плейлиста' : lang?.pulse_added_to_playlist || 'Добавлено в плейлист', type: 'success', time: 2 });
      if (window._pagePlaylistConf?.type === 2 && normalizeText(String(window._pagePlaylistConf.id ?? '')) === playlistId) {
        window.setTimeout(() => { setIsAddToPlaylistOpen(false); navigate(`/pulse/playlist/${playlistId}`); }, 400);
      }
    } catch (err) {
      notify({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), type: 'error', time: 5 });
    }
  }, [addToPlaylistSongId, lang, navigate, notify, playlistOptions, replaceFavoriteIds]);

  return {
    addToPlaylistSongId, isAddToPlaylistOpen, isPlaylistEditorOpen, openAddToPlaylist,
    playlistOptions, playlistOptionsLoading, setIsAddToPlaylistOpen, setIsPlaylistEditorOpen,
    toggleSongInPlaylist,
  };
}
