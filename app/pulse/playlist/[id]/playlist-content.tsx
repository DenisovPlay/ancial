'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from "@/app/components/app-link";

import ReportModal from '../../../components/report-modal';
import { useAuth } from '../../../context/AuthContext';
import { usePulsePlayer } from '../../../context/PulsePlayerContext';
import { usePulseNote } from '../../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../../hooks/use-pulse-track-report';
import { useRequireAuth } from '../../../hooks/use-require-auth';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import { buildPulseTrackReportReasons } from '../../../lib/report-reasons';
import { useListWindow } from '../../../lib/use-list-window';
import { beginFavoriteRequest, endFavoriteRequest, FavoriteStateIcon, useFavoritePending } from '../../favorite-icon';
import { isTrackDisliked } from '../../dislikes/dislike-utils';
import { usePulseDislikes } from '../../dislikes/use-pulse-dislikes';
import { useUserCountry } from '../../../lib/user-geo';
import { readPulseJsonCache, removePulseCache, writePulseJsonCache } from '../../pulse-cache';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../../pulse-image';
import { usePulseFavoriteIds } from '../../player/use-pulse-favorite-ids';
import PulsePlaylistEditorModal from '../../pulse-playlist-editor-modal';
import {
  DEFAULT_TRACK_IMAGE,
  PulseArtistsModal,
  PulseCoverCaption,
  PulseLegalFooter,
  PulseLogo,
  PulseTrackRow,
  TracksPanelSkeleton,
  cn,
  decodeHtmlEntities,
  getArtistIds,
  getImageUrl,
  getTrackArtwork,
  normalizeText,
  toNumber,
  type PulseTrack,
} from '../../pulse-components';
import { usePulseTrackShare } from '../../../hooks/use-pulse-track-share';
import PulseUploadTrackModal, { PulseDeleteTrackModal } from '../../pulse-upload-track-modal';
import {
  canUploadToPulseFavoritesPlaylist,
  isPulsePersonalPlaylist,
  canViewPulsePlaylist,
  getPulseBuiltinPlaylistCover,
  getPulseBuiltinPlaylistMeta,
  getPulseBuiltinPlaylistTitle,
  getPulseDailySlot,
  getPulsePlaylistActionTarget,
  getPulsePlaylistCacheKey,
  getPulsePlaylistListenTotal,
  getPulsePlaylistTracksCacheKey,
  isPulseBuiltinGeneratedPlaylist,
  normalizePulsePlaylistId,
  getPulsePlaylistTrackParams,
  type PulsePlaylistMeta,
} from '../playlist-model';
import Icon from '../../../components/svg-icon';
import ErrorState from '../../../components/error-state';

type PlaylistPageResponse = {
  is_liked?: boolean;
  daily_cover?: string | null;
  playlist?: PulsePlaylistMeta | null;
};

const FAVORITES_CACHE_KEY = 'pulse_fav_ids';
const FALLBACK_PLAYLIST_NAME = 'Неизвестный плейлист';

function getPlaylistCover(playlistId: string, playlist: PulsePlaylistMeta | null, tracks: PulseTrack[]) {
  const fallbackCover = getPulseBuiltinPlaylistCover(playlistId)
    || (tracks[0] ? getTrackArtwork(tracks[0]) : DEFAULT_TRACK_IMAGE);

  return getImageUrl(playlist?.img, fallbackCover);
}

function getPlaylistTitle(playlistId: string, playlist: PulsePlaylistMeta | null, tracks: PulseTrack[], lang?: Record<string, string> | null) {
  if (getPulseDailySlot(playlistId)) return getPulseBuiltinPlaylistTitle(playlistId, lang ?? undefined) || FALLBACK_PLAYLIST_NAME;
  if (Number(playlist?.type) === 3) {
    return lang?.playlist_favorites || lang?.favoritetracks || 'Избранное';
  }
  return decodeHtmlEntities(playlist?.name)
    || getPulseBuiltinPlaylistTitle(playlistId, lang ?? undefined)
    || decodeHtmlEntities(tracks[0]?.album)
    || (lang?.unknown_playlist || FALLBACK_PLAYLIST_NAME);
}


export default function PulsePlaylistContent({ playlistId: rawPlaylistId }: { playlistId: string }) {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const {
    currentCollectionId,
    currentSongId,
    isPlaying,
    openAddToPlaylist,
    playGenlist,
    playNextTrack,
    playPlaylist,
  } = usePulsePlayer();

  const playlistId = useMemo(() => normalizePulsePlaylistId(rawPlaylistId), [rawPlaylistId]);
  const isBuiltinPlaylist = useMemo(() => isPulseBuiltinGeneratedPlaylist(playlistId), [playlistId]);
  const builtinPlaylist = useMemo(() => getPulseBuiltinPlaylistMeta(playlistId), [playlistId]);
  const cachedPlaylistResponse = useMemo(() => readPulseJsonCache<PlaylistPageResponse>(getPulsePlaylistCacheKey(playlistId)), [playlistId]);
  const cachedPlaylist = cachedPlaylistResponse?.playlist ?? builtinPlaylist;
  const cachedTracks = useMemo(
    () => readPulseJsonCache<PulseTrack[]>(getPulsePlaylistTracksCacheKey(playlistId, cachedPlaylist)) ?? [],
    [cachedPlaylist, playlistId],
  );

  const dailyKey = isAuthenticated && user?.id && /^-1[123]$/.test(playlistId) ? `${user.id}:${playlistId}` : '';
  const [daily, setDaily] = useState<{ key: string; cover: string | null } | null>(null);
  const [playlist, setPlaylist] = useState<PulsePlaylistMeta | null>(cachedPlaylist);
  const [playlistLiked, setPlaylistLiked] = useState(Boolean(cachedPlaylistResponse?.is_liked));
  const playlistLikePending = useFavoritePending(playlistId, 'playlist');
  const [tracks, setTracks] = useState<PulseTrack[]>(cachedTracks);
  const { replaceFavoriteIds } = usePulseFavoriteIds();
  const [metaLoading, setMetaLoading] = useState(!cachedPlaylist && !isBuiltinPlaylist);
  const [metaFailed, setMetaFailed] = useState(false);
  const [tracksLoading, setTracksLoading] = useState(!cachedTracks.length);
  const [error, setError] = useState('');
  const [isPlaylistEditorOpen, setIsPlaylistEditorOpen] = useState(false);
  const [isArtistsOpen, setIsArtistsOpen] = useState(false);
  const [isUploadTrackModalOpen, setIsUploadTrackModalOpen] = useState(false);
  const [trackToDelete, setTrackToDelete] = useState<PulseTrack | null>(null);
  const [trackToEdit, setTrackToEdit] = useState<PulseTrack | null>(null);
  const [tracksReloadToken, setTracksReloadToken] = useState(0);
  const [metaReloadToken, setMetaReloadToken] = useState(0);

  const userCountry = useUserCountry();

  const playlistType = toNumber(playlist?.type);
  const isOwnUserPlaylist = playlistType === 2 && Boolean(user?.id) && String(playlist?.creator ?? '') === String(user?.id);
  const playlistPlayTarget = getPulsePlaylistActionTarget(playlistId, playlist);
  const playlistActive = currentCollectionId === playlistPlayTarget.id && isPlaying;
  const playlistTitle = getPlaylistTitle(playlistId, playlist, tracks, lang);
  const playlistArtist = decodeHtmlEntities(playlist?.artist);
  const playlistArtistIds = [...new Set(playlist ? getArtistIds(playlist).filter((id) => /^[1-9]\d*$/.test(id)) : [])];
  const playlistCover = getPulseDailySlot(playlistId)
    ? (dailyKey && daily?.key === dailyKey ? daily.cover : null)
    : getPlaylistCover(playlistId, playlist, tracks);
  const playlistDescription = decodeHtmlEntities(playlist?.desk);
  const playlistLikes = normalizeText(String(playlist?.likes ?? '0')) || '0';
  const canUploadTrack = canUploadToPulseFavoritesPlaylist(playlistId, playlist, user?.id ?? null);
  const listensTotal = useMemo(() => getPulsePlaylistListenTotal(tracks), [tracks]);

  const showPulseNote = usePulseNote();
  const { copyTrackLink, shareModal } = usePulseTrackShare(showPulseNote);
  const requireAuth = useRequireAuth(showPulseNote);

  useEffect(() => {
    const handleLikesUpdated = () => {
      if (window._pagePlaylistConf?.type === 3) {
        setTracksReloadToken((token) => token + 1);
      }
    };
    window.addEventListener('pulse-likes-updated', handleLikesUpdated);
    return () => window.removeEventListener('pulse-likes-updated', handleLikesUpdated);
  }, []);

  useEffect(() => {
    window._pagePlaylistConf = {
      id: playlistId,
      type: Number(playlist?.type ?? 0),
    };

    return () => {
      window._pagePlaylistConf = null;
    };
  }, [playlist?.type, playlistId]);

  useEffect(() => {
    if (!authLoading && isPulsePersonalPlaylist(playlistId) && !isAuthenticated) {
      router.replace(`/login?backurl=/pulse/playlist/${encodeURIComponent(playlistId)}`);
    }
  }, [authLoading, isAuthenticated, playlistId, router]);

  useEffect(() => {
    let cancelled = false;

    if (isBuiltinPlaylist && isPulsePersonalPlaylist(playlistId) && !isAuthenticated) {
      return () => {
        cancelled = true;
      };
    }

    void AncialAPI.pulseGetPlaylistMeta<PlaylistPageResponse>(playlistId)
      .then((result) => {
        if (cancelled) return;

        setMetaFailed(false);
        if (dailyKey) setDaily({ key: dailyKey, cover: result.daily_cover ?? null });
        const nextPlaylist = result.playlist ?? builtinPlaylist;
        setPlaylist(nextPlaylist);
        setPlaylistLiked(Boolean(result.is_liked));

        if (nextPlaylist && !dailyKey) {
          writePulseJsonCache(getPulsePlaylistCacheKey(playlistId), {
            ...result,
            playlist: nextPlaylist,
          });
        } else {
          removePulseCache(getPulsePlaylistCacheKey(playlistId));
        }

        if (!authLoading && nextPlaylist && !canViewPulsePlaylist(nextPlaylist, isAuthenticated)) {
          router.replace(`/login?backurl=/pulse/playlist/${encodeURIComponent(playlistId)}`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (cachedPlaylist) {
            setPlaylist(cachedPlaylist);
          } else if (builtinPlaylist) {
            setPlaylist(builtinPlaylist);
          } else {
            setPlaylist(null);
            setMetaFailed(true);
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setMetaLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, builtinPlaylist, cachedPlaylist, dailyKey, isAuthenticated, isBuiltinPlaylist, metaReloadToken, playlistId, router]);

  useEffect(() => {
    let cancelled = false;

    if (!playlist && !isBuiltinPlaylist) {
      return () => {
        cancelled = true;
      };
    }

    const tracksCacheKey = getPulsePlaylistTracksCacheKey(playlistId, playlist);

    void AncialAPI.pulseGetPlaylist<PulseTrack[]>(getPulsePlaylistTrackParams(playlistId, playlist))
      .then((result) => {
        if (!cancelled) {
          const nextTracks = Array.isArray(result) ? result : [];
          setError('');
          setTracks(nextTracks);
          writePulseJsonCache(tracksCacheKey, nextTracks);
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (cachedTracks && cachedTracks.length > 0) {
            setTracks(cachedTracks);
          } else {
            setError(lang?.somethingwrong || 'Произошла ошибка =(');
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTracksLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cachedTracks только fallback в catch: перезапуск загрузки при обновлении кэша недопустим
  }, [isBuiltinPlaylist, lang?.somethingwrong, playlist, playlistId, tracksReloadToken]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let cancelled = false;

    void AncialAPI.pulseGetLibrary<{ ids?: Array<number | string> }>('favorites')
      .then((result) => {
        if (cancelled) return;

        const nextIds = Array.isArray(result.ids)
          ? result.ids.map((id) => toNumber(id)).filter(Boolean)
          : [];

        replaceFavoriteIds(nextIds);
      })
      .catch(() => {
        if (!cancelled) {
          // Keep IDs from the shared cache/event source.
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, replaceFavoriteIds]);

  const playPlaylistFromStart = useCallback(() => {
    const target = getPulsePlaylistActionTarget(playlistId, playlist);

    if (target.kind === 'genlist') {
      void playGenlist(target.id, target.forceReload, target.shuffle);
      return;
    }

    void playPlaylist(target.id, target.forceReload, target.shuffle);
  }, [playGenlist, playPlaylist, playlist, playlistId]);

  const shufflePlaylist = useCallback(() => {
    const target = getPulsePlaylistActionTarget(playlistId, playlist, { shuffle: true });

    if (target.kind === 'genlist') {
      void playGenlist(target.id, target.forceReload, target.shuffle);
      return;
    }

    void playPlaylist(target.id, target.forceReload, target.shuffle);
  }, [playGenlist, playPlaylist, playlist, playlistId]);

  const playTrackAtIndex = useCallback((track: PulseTrack, index: number) => {
    const target = getPulsePlaylistActionTarget(playlistId, playlist);

    if (target.kind === 'genlist') {
      void playGenlist(target.id, true, 0, index, track.sid);
      return;
    }

    void playPlaylist(target.id, true, 0, index, track.sid);
  }, [playGenlist, playPlaylist, playlist, playlistId]);

  const showSoon = useCallback(() => {
    const legacyWindow = window as Window & { toast?: (message: string) => void };

    if (typeof legacyWindow.toast === 'function') {
      legacyWindow.toast(lang?.coming_soon || 'Скоро!');
      return;
    }

    showPulseNote(lang?.coming_soon || 'Скоро!', 'info');
  }, [lang, showPulseNote]);

  const openPlaylistEditor = useCallback(() => {
    setIsPlaylistEditorOpen(true);
  }, []);

  const handlePlaylistSaved = useCallback((nextPlaylist: { img?: string | null; name: string; visibility?: 'public' | 'link' | 'private' }) => {
    removePulseCache(getPulsePlaylistCacheKey(playlistId), 'pulse_library', 'pulse_library_big');
    setPlaylist((currentPlaylist) => currentPlaylist
      ? {
        ...currentPlaylist,
        img: nextPlaylist.img ?? currentPlaylist.img,
        name: nextPlaylist.name,
        visibility: nextPlaylist.visibility ?? currentPlaylist.visibility,
      }
      : currentPlaylist);
  }, [playlistId]);

  const openUploadTrack = useCallback(() => {
    if (!requireAuth(lang?.logintouploadtrack || 'Войдите, чтобы загрузить трек')) return;

    setIsUploadTrackModalOpen(true);
  }, [lang, requireAuth]);

  const closeTrackEditor = useCallback(() => {
    setIsUploadTrackModalOpen(false);
    setTrackToEdit(null);
  }, []);

  const togglePlaylistLike = useCallback(async () => {
    if (!requireAuth(lang?.logintoaddplaylist || 'Войдите, чтобы добавить плейлист в избранное')) return;

    if (!beginFavoriteRequest(playlistId, 'playlist')) return;

    try {
      const action = playlistLiked ? 'unlike' : 'like';
      const response = await AncialAPI.pulsePlaylistAction<{ message?: string; likes?: number }>(action, { id: playlistId });

      const liked = action === 'like';
      setPlaylistLiked(liked);
      removePulseCache(getPulsePlaylistCacheKey(playlistId), 'pulse_library', 'pulse_library_big');
      setPlaylist((currentPlaylist) => {
        if (!currentPlaylist) return currentPlaylist;

        return {
          ...currentPlaylist,
          likes: response.likes !== undefined ? String(response.likes) : String(Math.max(0, toNumber(currentPlaylist.likes) + (liked ? 1 : -1))),
        };
      });
    } catch (err) {
      showPulseNote(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), 'error');
    } finally {
      endFavoriteRequest(playlistId, 'playlist');
    }
  }, [lang, playlistId, playlistLiked, requireAuth, showPulseNote]);

  const openArtistPage = useCallback((artistId: string) => {
    router.push(`/pulse/artist/${encodeURIComponent(artistId)}`);
  }, [router]);

  const refreshAfterUpload = useCallback(() => {
    const target = getPulsePlaylistActionTarget(playlistId, playlist);
    const cacheKeys = [
      FAVORITES_CACHE_KEY,
      'pulse_library',
      'pulse_library_big',
      'playlist_tracks_gid_Your',
      `playlist_tracks_${playlistId}`,
    ];

    if (target.kind === 'genlist') {
      cacheKeys.push(`playlist_tracks_gid_${target.id}`);
    }

    removePulseCache(...cacheKeys);
    setTracksReloadToken((token) => token + 1);

    void AncialAPI.pulseGetLibrary<{ ids?: Array<number | string> }>('favorites')
      .then((result) => {
        const nextIds = Array.isArray(result.ids)
          ? result.ids.map((id) => toNumber(id)).filter(Boolean)
          : [];
        replaceFavoriteIds(nextIds);
      })
      .catch(() => { });
  }, [playlist, playlistId, replaceFavoriteIds]);

  const queueTrackNext = useCallback(async (trackId: number | string) => {
    await playNextTrack(trackId);
  }, [playNextTrack]);

  const openAddTrackToPlaylist = useCallback((trackId: number | string) => {
    if (!requireAuth(lang?.logintoaddtoplaylists || 'Войдите, чтобы добавлять треки в плейлисты')) return;

    openAddToPlaylist(trackId);
  }, [lang, openAddToPlaylist, requireAuth]);

  const {
    closeReportModal,
    handleTrackReport,
    isReportModalOpen,
    reportTrack,
  } = usePulseTrackReport<PulseTrack>(showPulseNote);

  const openEditTrack = useCallback((track: PulseTrack) => {
    setTrackToEdit(track);
  }, []);

  const openDeleteTrack = useCallback((track: PulseTrack) => {
    setTrackToDelete(track);
  }, []);

  // Генерируемые списки (Топ, Твой, ГенЛисты…) не показывают отмеченное «не интересно» — и сразу после отметки,
  // не дожидаясь перезагрузки; в обычных плейлистах такие треки остаются с пометкой.
  const dislikes = usePulseDislikes();
  const hideDisliked = playlistType === 4 || isBuiltinPlaylist;
  const listTracks = useMemo(
    () => (hideDisliked ? tracks.filter((track) => !isTrackDisliked(track, dislikes)) : tracks),
    [dislikes, hideDisliked, tracks],
  );

  // Длинный плейлист (Избранное на сотни треков) рендерим окном: дальние строки не держат разметку и обложки.
  const {
    end: tracksWindowEnd,
    setListElement: setTrackListElement,
    spacerAfter: tracksSpacerAfter,
    spacerBefore: tracksSpacerBefore,
    start: tracksWindowStart,
  } = useListWindow(listTracks.length, playlistId);
  const visibleTracks = useMemo(
    () => listTracks.slice(tracksWindowStart, tracksWindowEnd),
    [listTracks, tracksWindowEnd, tracksWindowStart],
  );

  const isMetaLoading = isBuiltinPlaylist ? false : metaLoading;
  const isMissing = !isMetaLoading && !playlist && !isBuiltinPlaylist;
  // Плейлиста нет (сервер вернул playlist: null) — треки не запрашиваются, tracksLoading не сбросится: показываем «не найден», а не вечную загрузку.
  const isLoading = isMetaLoading || authLoading || (tracksLoading && !isMissing);

  // Плейлиста нет (удалён, чужой приватный): только «назад» и пояснение — без обложки, кнопок и счётчиков.
  if (isMissing) {
    return (
      <div className="pulse-playlist-page flex flex-col items-center justify-center gap-3 pt-3 pb-0 transition-[padding] ease-[ease] duration-300 lg:pb-64">
        <div className="w-full max-w-screen-2xl px-3 lg:px-0">
          {metaFailed ? (
            <ErrorState onRetry={() => {
              setMetaLoading(true);
              setMetaReloadToken((token) => token + 1);
            }} />
          ) : (
            <ErrorState
              title={lang?.pulse_playlist_not_found || 'Плейлист не найден'}
              description={lang?.pulse_playlist_not_found_desc || 'Возможно, он удалён или доступен только владельцу'}
              actionHref="/pulse"
              actionLabel={lang?.pulse_to_home || 'На главную Pulse'}
            />
          )}
        </div>
        <PulseLegalFooter className="pb-80 lg:pb-0" />
      </div>
    );
  }

  return (
    <div className="pulse-playlist-page flex flex-col items-center justify-center gap-3 pt-3 pb-0 transition-[padding] ease-[ease] duration-300 lg:pb-64">

      <div className="flex w-full flex-col items-center justify-center gap-3">
        <div className="sticky top-14 flex w-full max-w-screen-2xl flex-col items-center justify-center gap-6 sm:top-16 lg:static lg:top-0 lg:flex-row lg:justify-start">
          <div className="relative flex h-72 w-72 shrink-0 rounded-3xl shadow lg:h-96 lg:w-96">
            {isLoading ? (
              <>
                <div className="cover-glow h-full w-full animate-pulse rounded-2xl bg-zinc-800 blur-xl" />
                <div className="absolute inset-x-0 h-full w-full animate-pulse rounded-2xl bg-zinc-800" />
              </>
            ) : (
              <>
                <PulseCoverImage
                  alt=""
                  className="cover-glow rounded-2xl opacity-80 blur-xl"
                  sizes={PULSE_COVER_IMAGE_SIZES.hero}
                  src={playlistCover}
                />
                {dailyKey ? (
                  <div className="absolute inset-0 z-[9] isolate overflow-hidden rounded-2xl bg-black">
                    <PulseCoverImage alt="" sizes={PULSE_COVER_IMAGE_SIZES.hero} src={playlistCover} />
                    <PulseCoverCaption title={playlistTitle} hero />
                  </div>
                ) : (
                  <PulseCoverImage
                    alt={playlistTitle}
                    className="z-[9] rounded-2xl"
                    sizes={PULSE_COVER_IMAGE_SIZES.hero}
                    src={playlistCover}
                  />
                )}
                {playlistType === 4 ? (
                  <span className="glass-panel [--glass-tint:var(--color-pink-500)] [--glass-blur:8px] [--glass-sat:2] absolute -bottom-1.5 -right-1.5 z-10 rounded-full border border-zinc-600/30 px-1 text-sm text-white">
                    ГенЛист
                  </span>
                ) : null}
              </>
            )}
          </div>

          <div className="flex flex-col items-center gap-3 lg:items-start">
            {isLoading ? (
              <>
                <div className="flex flex-col gap-3 text-center lg:text-left">
                  <div aria-hidden="true" className="flex h-14 w-64 animate-pulse flex-col rounded-full bg-zinc-800 text-2xl font-black md:text-4xl lg:text-7xl" />
                  <span className="flex w-full items-center justify-center gap-3 text-zinc-300 lg:justify-start">
                    <span className="h-8 w-8 animate-pulse rounded-full bg-zinc-800" />
                    <span className="flex h-8 w-14 animate-pulse flex-col rounded-full bg-zinc-800 text-2xl font-black md:text-4xl lg:text-7xl" />
                  </span>
                </div>
                <div className="grid w-fit grid-cols-3 gap-6">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <span key={index} className="h-16 w-16 animate-pulse rounded-full bg-zinc-800" />
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1.5 text-center lg:text-left">
                  <h1 className="flex max-w-[92vw] flex-col break-words text-2xl font-black leading-none md:text-4xl lg:max-w-4xl lg:text-7xl">
                    {playlistTitle}
                    {playlistArtist ? (
                      <span className="text-sm font-thin text-content-600 lg:text-lg">
                        {playlistArtistIds.length === 1 ? (
                          <Link href={`/pulse/artist/${encodeURIComponent(playlistArtistIds[0])}`} className="hover:underline focus-visible:underline">
                            {playlistArtist}
                          </Link>
                        ) : playlistArtistIds.length > 1 ? (
                          <button type="button" aria-haspopup="dialog" onClick={() => setIsArtistsOpen(true)} className="cursor-pointer hover:underline focus-visible:underline">
                            {playlistArtist}
                          </button>
                        ) : playlistArtist}
                      </span>
                    ) : null}
                  </h1>
                  {playlistDescription ? (
                    <span className="text-base text-zinc-200 md:text-lg lg:text-xl">{playlistDescription}</span>
                  ) : null}
                  {playlistType !== 3 ? (
                    <span className="flex w-full items-center justify-center gap-1 text-zinc-300 lg:justify-start">
                      <Icon name="IC-speaker" className="inline h-8 w-8 fill-zinc-300" />
                      <span>{tracksLoading ? <Icon name="IC-loader" className="inline h-6 w-6 animate-spin fill-purple-500" /> : listensTotal}</span>
                    </span>
                  ) : null}
                </div>

                <div className="grid w-fit grid-cols-3 gap-6">
                  <div className="flex flex-col items-center justify-center">
                    {isOwnUserPlaylist ? (
                      <>
                        <button
                          type="button"
                          onClick={openPlaylistEditor}
                          className="flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
                        >
                          <Icon name="IC-edit" className="inline fill-current h-10 w-10" />
                        </button>
                        <span className="text-sm text-content-500">{lang?.edit || 'Изменить'}</span>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={showSoon}
                          className="flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
                        >
                          <Icon name="IC-download" className="inline fill-current h-10 w-10" />
                        </button>
                        <span className="text-sm text-content-500">{lang?.download || 'Скачать'}</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-col items-center justify-center">
                    <div className="relative flex items-center justify-center">
                      <button
                        type="button"
                        onClick={playPlaylistFromStart}
                        className={cn('flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500 shadow duration-300 hover:bg-purple-600 active:scale-95', `playbuttonSVG${playlistPlayTarget.id}`)}
                        aria-label={playlistActive ? 'Pause playlist' : 'Play playlist'}
                      >
                        <Icon name={playlistActive ? 'IC-pause' : 'IC-play'} className="inline fill-current h-10 w-10" />
                      </button>
                      <button
                        type="button"
                        onClick={shufflePlaylist}
                        className={cn('absolute bottom-0 -right-3 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-lime-500 shadow duration-300 hover:bg-lime-600 active:scale-95', `shufflebuttonSVG${playlistPlayTarget.id}`)}
                        aria-label="Shuffle playlist"
                      >
                        <Icon name="IC-shuffle" className="inline h-5 w-5 fill-white" />
                      </button>
                    </div>
                    <span className="text-sm text-content-500">{lang?.listen || 'Слушать'}</span>
                  </div>

                  {canUploadTrack ? (
                    <div className="flex flex-col items-center justify-center">
                      <button
                        type="button"
                        onClick={openUploadTrack}
                        className="flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
                      >
                        <Icon name="IC-plus" className="inline fill-current h-10 w-10 rotate-180" />
                      </button>
                      <span className="text-sm text-content-500">{lang?.addtrack || 'Добавить'}</span>
                    </div>
                  ) : isOwnUserPlaylist ? (
                    <div className="flex flex-col items-center justify-center">
                      <button
                        type="button"
                        disabled
                        className="flex h-16 w-16 shrink-0 cursor-not-allowed items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900/20 opacity-30 shadow"
                      >
                        <Icon name="IC-heart" className="inline fill-current h-10 w-10" />
                      </button>
                      <span className="text-sm text-content-500">{playlistLikes}</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center">
                      <button
                        type="button"
                        disabled={!isAuthenticated}
                        aria-disabled={playlistLikePending || undefined}
                        aria-busy={playlistLikePending}
                        aria-pressed={playlistLiked}
                        aria-label={lang?.favorites || 'Избранное'}
                        onClick={() => void togglePlaylistLike()}
                        className={cn(
                          'flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow duration-300',
                          isAuthenticated ? (playlistLikePending ? 'cursor-wait' : 'cursor-pointer hover:bg-zinc-700 active:scale-95') : 'cursor-not-allowed opacity-30',
                        )}
                      >
                        <FavoriteStateIcon busy={playlistLikePending} liked={playlistLiked} size="h-10 w-10" likedClassName="fill-pink-400" />
                      </button>
                      <span className="text-sm text-content-500">{playlistLikes}</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="relative z-[19] h-full w-full max-w-screen-2xl rounded-3xl rounded-b-none border-t lg:border border-zinc-600/30 bg-zinc-900 transition-[border-radius] ease-[ease] duration-300 lg:rounded-b-3xl">
          <div className="flex h-full w-full max-w-screen-2xl flex-col gap-3 p-3 lg:pb-3">
            {isLoading ? <TracksPanelSkeleton rows={6} /> : null}

            {!isLoading && error ? (
              <ErrorState title={error} onRetry={() => setTracksReloadToken((token) => token + 1)} />
            ) : null}

            {!isLoading && !error && listTracks.length > 0 ? (
              <div ref={setTrackListElement} className="flex flex-col gap-3">
                {tracksSpacerBefore > 0 ? <div aria-hidden style={{ height: tracksSpacerBefore }} /> : null}
                {visibleTracks.map((track, visibleIndex) => {
                  const index = tracksWindowStart + visibleIndex;
                  return (
                    <PulseTrackRow
                      currentSongId={currentSongId}
                      isAuthenticated={isAuthenticated}
                      key={`${playlistId}-${track.sid ?? index}`}
                      onAddToPlaylist={openAddTrackToPlaylist}
                      onCopyTrackLink={copyTrackLink}
                      onDeleteTrack={openDeleteTrack}
                      onEditTrack={openEditTrack}
                      onOpenArtist={openArtistPage}
                      onPlayTrack={playTrackAtIndex}
                      onQueueTrackNext={queueTrackNext}
                      onReportTrack={reportTrack}
                      hideLike={Number(playlist?.type) === 3}
                      track={track}
                      trackIndex={index}
                      user={user}
                      userCountry={userCountry}
                    />
                  );
                })}
                {tracksSpacerAfter > 0 ? <div aria-hidden style={{ height: tracksSpacerAfter }} /> : null}
              </div>
            ) : null}

            {!isLoading && !error && listTracks.length === 0 ? (
              <div className="flex min-h-72 flex-col items-center justify-center gap-1 text-center">
                <PulseLogo className="w-48" />
                <span className="text-xl text-zinc-300">{lang?.emptytopic || 'Пусто'}</span>
                <span className="text-lg text-zinc-500">{lang?.nopostsdesc || 'В этом плейлисте пока нет треков'}</span>
              </div>
            ) : null}
          </div>

          <PulseLegalFooter className="lg:hidden pb-80" />
        </div>

        <PulseLegalFooter className="hidden lg:flex" />

        {shareModal}
        {isArtistsOpen && playlistArtistIds.length > 1 ? (
          <PulseArtistsModal artistIds={playlistArtistIds} isOpen onClose={() => setIsArtistsOpen(false)} onOpenArtist={openArtistPage} />
        ) : null}
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={closeReportModal}
          onReport={handleTrackReport}
          reasons={buildPulseTrackReportReasons(lang)}
          title={lang?.report || 'Пожаловаться'}
        />
        <PulseUploadTrackModal
          isOpen={isUploadTrackModalOpen || Boolean(trackToEdit)}
          onClose={closeTrackEditor}
          onUploaded={refreshAfterUpload}
          showNote={showPulseNote}
          track={trackToEdit}
        />
        <PulseDeleteTrackModal
          isOpen={Boolean(trackToDelete)}
          onClose={() => setTrackToDelete(null)}
          onDeleted={refreshAfterUpload}
          showNote={showPulseNote}
          track={trackToDelete}
        />
        {isOwnUserPlaylist ? (
          <PulsePlaylistEditorModal
            isOpen={isPlaylistEditorOpen}
            onClose={() => setIsPlaylistEditorOpen(false)}
            onSaved={handlePlaylistSaved}
            playlist={playlist}
            showNote={showPulseNote}
          />
        ) : null}
      </div>
    </div>
  );
}
