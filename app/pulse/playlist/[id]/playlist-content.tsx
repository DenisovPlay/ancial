'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from "@/app/components/app-link";

import { Dropdown, DropdownItem } from '../../../components/navigation';
import ReportModal from '../../../components/report-modal';
import SelectDropdown from '../../../components/select-dropdown';
import ZippyEmptyState from '../../../components/zippy-empty-state';
import { useAuth } from '../../../context/AuthContext';
import { usePulsePlayer } from '../../../context/PulsePlayerContext';
import { usePulseNote } from '../../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../../hooks/use-pulse-track-report';
import { useRequireAuth } from '../../../hooks/use-require-auth';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import { apiUrl } from '../../../lib/api-url';
import { triggerBackendFileDownload } from '../../../lib/backend-download';
import { cache } from '../../../lib/cache';
import { buildPulseTrackReportReasons } from '../../../lib/report-reasons';
import { matchesSmartSearch, prepareSearchTarget, prepareSmartSearchQuery } from '../../../lib/text-search';
import { useListWindow } from '../../../lib/use-list-window';
import { useUserCountry } from '../../../lib/user-geo';
import { beginFavoriteRequest, endFavoriteRequest, FavoriteStateIcon, useFavoritePending } from '../../favorite-icon';
import { isTrackDisliked } from '../../dislikes/dislike-utils';
import { usePulseDislikes } from '../../dislikes/use-pulse-dislikes';
import { readPulseJsonCache, removePulseCache, writePulseJsonCache } from '../../pulse-cache';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../../pulse-image';
import { warmCoverInServiceWorker } from '../../player/offline-audio';
import { isTrackPlayable, normalizeTrackSource } from '../../player/player-utils';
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
  formatPulseTracksCount,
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
const EMPTY_MUSIC_IMAGE = '/img/zippy/zippy-nomusic.webp';

type PlaylistSortOption = 'default' | 'popular' | 'title' | 'artist';
type PlaylistTransferState = {
  done: number;
  kind: 'offline' | 'remove' | 'zip';
  percent: number;
  total: number;
};

type PlaylistArchiveJobResponse = {
  added?: number;
  done?: number;
  download_url?: string;
  error?: string;
  expires_at?: string;
  filename?: string;
  job_id?: string;
  percent?: number;
  reached_limit?: boolean;
  reused?: boolean;
  stale?: boolean;
  status?: 'building' | 'cancelled' | 'error' | 'ready';
  total?: number;
};

type ReadyPlaylistArchive = {
  added: number;
  downloadUrl: string;
  expiresAt?: string;
  filename?: string;
  jobId: string;
  reachedLimit: boolean;
  stale: boolean;
  total: number;
};

function resolveTrackCoverForCache(track: PulseTrack): string | undefined {
  const raw = Array.isArray(track.artwork)
    ? track.artwork.map((item) => normalizeText(item?.src)).find(Boolean)
    : '';
  if (!raw || raw.includes('track.png')) return undefined;
  return raw;
}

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
  const playlistId = normalizePulsePlaylistId(rawPlaylistId);
  return <PulsePlaylistContentInner key={playlistId} playlistId={playlistId} />;
}

function PulsePlaylistContentInner({ playlistId }: { playlistId: string }) {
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
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<PlaylistSortOption>('default');
  const [offlineSavedState, setOfflineSavedState] = useState<{ count: number; key: string }>({ count: 0, key: '' });
  const [transferState, setTransferState] = useState<PlaylistTransferState | null>(null);
  const [readyArchive, setReadyArchive] = useState<ReadyPlaylistArchive | null>(null);
  const transferAbortRef = useRef<AbortController | null>(null);
  const archiveJobIdRef = useRef<string | null>(null);
  const archiveKindRef = useRef<'offline' | 'remove' | 'zip' | null>(null);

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

  const cancelTransfer = useCallback(() => {
    transferAbortRef.current?.abort();
    transferAbortRef.current = null;
    const jobId = archiveJobIdRef.current;
    archiveJobIdRef.current = null;
    archiveKindRef.current = null;
    if (jobId) {
      void AncialAPI.pulseCancelPlaylistArchive(jobId).catch(() => {});
    }
    setTransferState(null);
  }, []);

  // Уход со страницы останавливает только локальный поллинг/офлайн-загрузку,
  // но НЕ отменяет серверную сборку ZIP — она завершится в фоне и пришлёт уведомление.
  useEffect(() => () => {
    transferAbortRef.current?.abort();
    transferAbortRef.current = null;
  }, []);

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

  const handlePlaylistDeleted = useCallback(() => {
    removePulseCache(
      getPulsePlaylistCacheKey(playlistId),
      getPulsePlaylistTracksCacheKey(playlistId, playlist),
      'pulse_library',
      'pulse_library_big',
    );
    router.replace('/pulse/my');
  }, [playlist, playlistId, router]);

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

  const originalIndexByTrack = useMemo(() => {
    const map = new Map<PulseTrack, number>();
    tracks.forEach((track, idx) => map.set(track, idx));
    return map;
  }, [tracks]);

  const downloadableTracks = useMemo(
    () => listTracks.filter((track) => isTrackPlayable(track, userCountry) && (Boolean(normalizeTrackSource(track.src)) || toNumber(track.sid) > 0)),
    [listTracks, userCountry],
  );

  const offlineTrackIds = useMemo(
    () => Array.from(new Set(downloadableTracks.map((track) => toNumber(track.sid)).filter((id) => id > 0))),
    [downloadableTracks],
  );
  const offlineIdsKey = offlineTrackIds.join(',');

  useEffect(() => {
    if (!offlineTrackIds.length) return undefined;
    let cancelled = false;

    void Promise.all(offlineTrackIds.map((id) => cache.audio.has(id)))
      .then((results) => {
        if (!cancelled) setOfflineSavedState({ count: results.filter(Boolean).length, key: offlineIdsKey });
      })
      .catch(() => {
        if (!cancelled) setOfflineSavedState({ count: 0, key: offlineIdsKey });
      });

    return () => {
      cancelled = true;
    };
  }, [offlineIdsKey, offlineTrackIds]);

  const offlineSavedCount = offlineTrackIds.length > 0 && offlineSavedState.key === offlineIdsKey ? offlineSavedState.count : 0;
  const allOfflineSaved = offlineTrackIds.length > 0 && offlineSavedCount >= offlineTrackIds.length;

  const savePlaylistOffline = useCallback(async () => {
    if (transferState) return;
    const candidates = downloadableTracks
      .map((track) => ({
        artwork: resolveTrackCoverForCache(track),
        artist: decodeHtmlEntities(track.artist) || undefined,
        id: toNumber(track.sid),
        source: apiUrl(normalizeTrackSource(track.src)),
        title: decodeHtmlEntities(track.title) || undefined,
      }))
      .filter((item) => item.id > 0 && Boolean(item.source));

    if (!candidates.length) {
      showPulseNote(lang?.pulse_no_downloadable_tracks || 'Нет доступных треков для сохранения', 'info');
      return;
    }

    const controller = new AbortController();
    transferAbortRef.current = controller;
    archiveKindRef.current = 'offline';
    let done = 0;
    let saved = 0;
    setTransferState({ kind: 'offline', done: 0, total: candidates.length, percent: 0 });

    try {
      let cursor = 0;
      const worker = async () => {
        while (cursor < candidates.length && !controller.signal.aborted) {
          const item = candidates[cursor++];
          try {
            if (item.artwork) warmCoverInServiceWorker(item.artwork);
            const ok = await cache.audio.save(
              item.id,
              item.source,
              { title: item.title, artist: item.artist, artwork: item.artwork },
              controller.signal,
              true,
            );
            if (ok) saved += 1;
          } catch {
            // Продолжаем со следующими треками
          } finally {
            done += 1;
            if (!controller.signal.aborted) {
              setTransferState({
                kind: 'offline',
                done,
                total: candidates.length,
                percent: Math.min(100, Math.round((done / candidates.length) * 100)),
              });
            }
          }
        }
      };

      const concurrency = Math.min(2, candidates.length);
      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      if (controller.signal.aborted) {
        showPulseNote(lang?.pulse_download_cancelled || 'Загрузка отменена', 'info');
      } else if (saved === 0) {
        showPulseNote(lang?.pulse_save_offline_error || 'Не удалось сохранить треки', 'error');
      } else if (saved < candidates.length) {
        showPulseNote(
          (lang?.pulse_playlist_saved_partial || 'Сохранено офлайн: {saved} из {total}')
            .replace('{saved}', String(saved))
            .replace('{total}', String(candidates.length)),
          'info',
        );
      } else {
        showPulseNote(
          (lang?.pulse_playlist_saved_offline || 'Сохранено офлайн: {count}').replace('{count}', String(saved)),
          'success',
        );
      }
    } finally {
      if (transferAbortRef.current === controller) transferAbortRef.current = null;
      if (archiveKindRef.current === 'offline') archiveKindRef.current = null;
      setTransferState(null);
      if (offlineTrackIds.length) {
        void Promise.all(offlineTrackIds.map((id) => cache.audio.has(id)))
          .then((results) => setOfflineSavedState({ count: results.filter(Boolean).length, key: offlineIdsKey }))
          .catch(() => {});
      }
    }
  }, [downloadableTracks, lang, offlineIdsKey, offlineTrackIds, showPulseNote, transferState]);

  const removePlaylistOffline = useCallback(async () => {
    if (transferState || !offlineTrackIds.length) return;
    setTransferState({ kind: 'remove', done: 0, total: offlineTrackIds.length, percent: 0 });
    let removed = 0;
    try {
      for (const id of offlineTrackIds) {
        if (await cache.audio.has(id)) {
          await cache.audio.remove(id);
          removed += 1;
        }
        setTransferState({
          kind: 'remove',
          done: removed,
          total: offlineTrackIds.length,
          percent: Math.min(100, Math.round((removed / offlineTrackIds.length) * 100)),
        });
      }
      setOfflineSavedState({ count: 0, key: offlineIdsKey });
      showPulseNote(lang?.pulse_playlist_removed_offline || 'Плейлист удалён из офлайна', 'info');
    } finally {
      setTransferState(null);
    }
  }, [lang, offlineIdsKey, offlineTrackIds, showPulseNote, transferState]);

  const toReadyArchive = useCallback((state: PlaylistArchiveJobResponse, fallbackJobId = ''): ReadyPlaylistArchive | null => {
    const downloadUrl = normalizeText(state.download_url);
    const jobId = normalizeText(state.job_id) || fallbackJobId;
    if (state.status !== 'ready' || !downloadUrl || !jobId) return null;
    const total = toNumber(state.total);
    return {
      added: toNumber(state.added) || total,
      downloadUrl,
      expiresAt: state.expires_at,
      filename: state.filename,
      jobId,
      reachedLimit: Boolean(state.reached_limit),
      stale: Boolean(state.stale),
      total,
    };
  }, []);

  const pollArchiveJob = useCallback(async (
    initialState: PlaylistArchiveJobResponse,
    options: { autoDownloadOnReady: boolean; notifyStarted?: boolean },
  ) => {
    const jobId = normalizeText(initialState.job_id);
    if (!jobId) return;

    transferAbortRef.current?.abort();
    const controller = new AbortController();
    transferAbortRef.current = controller;
    archiveJobIdRef.current = jobId;
    archiveKindRef.current = 'zip';

    const sleep = (ms: number) => new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, ms);
      controller.signal.addEventListener('abort', () => {
        window.clearTimeout(timer);
        resolve();
      }, { once: true });
    });

    const syncProgress = (next: PlaylistArchiveJobResponse) => {
      const total = Math.max(0, toNumber(next.total));
      const done = Math.max(0, toNumber(next.done));
      const percent = typeof next.percent === 'number' && Number.isFinite(next.percent)
        ? Math.min(100, Math.max(0, Math.round(next.percent)))
        : (total > 0 ? Math.min(99, Math.round((done / total) * 100)) : 0);
      setTransferState({ kind: 'zip', done, total, percent });
    };

    try {
      let state = initialState;
      syncProgress(state);

      if (options.notifyStarted && state.status === 'building' && !state.reused) {
        showPulseNote(
          lang?.pulse_archive_started_bg || 'Собираем архив на сервере — можно закрыть страницу, придёт уведомление',
          'info',
          6,
        );
      }

      while (state.status === 'building' && !controller.signal.aborted) {
        await sleep(750);
        if (controller.signal.aborted) break;
        state = await AncialAPI.pulseGetPlaylistArchiveStatus<PlaylistArchiveJobResponse>(jobId, {
          signal: controller.signal,
        });
        syncProgress(state);
      }

      // Уход со страницы или явная отмена: при отмене cancelTransfer уже очистил ref.
      if (controller.signal.aborted) {
        if (archiveJobIdRef.current === null && archiveKindRef.current === null) {
          showPulseNote(lang?.pulse_download_cancelled || 'Загрузка отменена', 'info');
        }
        return;
      }

      if (state.status === 'cancelled') {
        showPulseNote(lang?.pulse_download_cancelled || 'Загрузка отменена', 'info');
        return;
      }

      const ready = toReadyArchive(state, jobId);
      if (!ready) {
        showPulseNote(lang?.pulse_archive_failed || 'Не удалось собрать архив', 'error');
        return;
      }

      setReadyArchive(ready);
      setTransferState({ kind: 'zip', done: ready.total, total: ready.total, percent: 100 });
      archiveJobIdRef.current = null;

      if (options.autoDownloadOnReady) {
        await triggerBackendFileDownload(ready.downloadUrl, ready.filename);
        if (ready.reachedLimit) {
          showPulseNote(
            (lang?.pulse_archive_limit_reached || 'Архив собран: {saved} из {total} треков (лимит размера)')
              .replace('{saved}', String(ready.added))
              .replace('{total}', String(ready.total)),
            'info',
          );
        } else {
          showPulseNote(
            (lang?.pulse_archive_ready || 'Архив готов ({count})').replace('{count}', String(ready.added)),
            'success',
          );
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      showPulseNote(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_archive_failed || 'Не удалось собрать архив'), 'error');
    } finally {
      if (transferAbortRef.current === controller) {
        transferAbortRef.current = null;
        if (archiveJobIdRef.current === jobId) archiveJobIdRef.current = null;
        if (archiveKindRef.current === 'zip') archiveKindRef.current = null;
        setTransferState(null);
      }
    }
  }, [lang, showPulseNote, toReadyArchive]);

  // При заходе на страницу (на этом или другом устройстве) и при изменении состава плейлиста
  // синхронизируем состояние серверной сборки: подхватываем идущий прогресс или готовый архив.
  const tracksSignature = useMemo(
    () => tracks.map((track) => `${track.sid ?? ''}:${track.title ?? ''}`).join('|'),
    [tracks],
  );
  useEffect(() => {
    if (!isAuthenticated || authLoading || tracksLoading || isOwnUserPlaylist || !downloadableTracks.length) return undefined;
    let cancelled = false;
    const controller = new AbortController();
    const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';

    void AncialAPI.pulseGetLatestPlaylistArchive<{ archive?: PlaylistArchiveJobResponse | null }>(playlistId, {
      country: userCountry || undefined,
      signal: controller.signal,
      tz: tz || undefined,
    })
      .then((res) => {
        if (cancelled) return;
        const archive = res?.archive ?? null;
        if (!archive) {
          setReadyArchive(null);
          return;
        }
        if (archive.status === 'building') {
          if (archiveJobIdRef.current !== archive.job_id) {
            void pollArchiveJob(archive, { autoDownloadOnReady: false });
          }
          return;
        }
        const ready = toReadyArchive(archive);
        setReadyArchive(ready);
      })
      .catch(() => {
        // Тихо игнорируем при офлайне
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authLoading, downloadableTracks.length, isAuthenticated, isOwnUserPlaylist, playlistId, pollArchiveJob, toReadyArchive, tracksLoading, tracksSignature, userCountry]);

  const downloadPlaylistArchive = useCallback(async () => {
    if (transferState) return;
    if (!downloadableTracks.length) {
      showPulseNote(lang?.pulse_no_downloadable_tracks || 'Нет доступных треков для скачивания', 'info');
      return;
    }

    // Если свежий архив с тем же составом уже готов на сервере — качаем мгновенно без пересборки.
    if (readyArchive && !readyArchive.stale) {
      const expiresMs = readyArchive.expiresAt ? Date.parse(readyArchive.expiresAt) : NaN;
      if (!Number.isFinite(expiresMs) || expiresMs > Date.now()) {
        await triggerBackendFileDownload(readyArchive.downloadUrl, readyArchive.filename);
        return;
      }
    }

    const controller = new AbortController();
    transferAbortRef.current = controller;
    archiveKindRef.current = 'zip';
    setTransferState({ kind: 'zip', done: 0, total: downloadableTracks.length, percent: 0 });

    try {
      const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
      const state = await AncialAPI.pulseStartPlaylistArchive<PlaylistArchiveJobResponse>(playlistId, {
        country: userCountry || undefined,
        signal: controller.signal,
        tz: tz || undefined,
      });
      if (controller.signal.aborted) return;

      if (state.status === 'ready') {
        const ready = toReadyArchive(state);
        if (ready) {
          setReadyArchive(ready);
          setTransferState(null);
          transferAbortRef.current = null;
          archiveKindRef.current = null;
          await triggerBackendFileDownload(ready.downloadUrl, ready.filename);
          showPulseNote(
            (lang?.pulse_archive_ready || 'Архив готов ({count})').replace('{count}', String(ready.added)),
            'success',
          );
          return;
        }
      }

      if (!normalizeText(state.job_id)) {
        setTransferState(null);
        transferAbortRef.current = null;
        archiveKindRef.current = null;
        showPulseNote(lang?.pulse_archive_failed || 'Не удалось собрать архив', 'error');
        return;
      }

      await pollArchiveJob(state, { autoDownloadOnReady: true, notifyStarted: true });
    } catch (err) {
      if (transferAbortRef.current === controller) {
        transferAbortRef.current = null;
        archiveKindRef.current = null;
        setTransferState(null);
      }
      if (controller.signal.aborted) return;
      showPulseNote(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_archive_failed || 'Не удалось собрать архив'), 'error');
    }
  }, [downloadableTracks.length, lang, playlistId, pollArchiveJob, readyArchive, showPulseNote, toReadyArchive, transferState, userCountry]);

  const isFavoritesPlaylist = playlistType === 3;
  const searchTargetsByTrack = useMemo(() => {
    const map = new Map<PulseTrack, ReturnType<typeof prepareSearchTarget>>();
    if (!isFavoritesPlaylist) return map;
    for (const track of listTracks) {
      map.set(
        track,
        prepareSearchTarget(`${decodeHtmlEntities(track.title)} ${decodeHtmlEntities(track.artist)}`),
      );
    }
    return map;
  }, [isFavoritesPlaylist, listTracks]);

  const normalizedSearch = isFavoritesPlaylist ? searchQuery.trim().toLowerCase() : '';
  const activeSort: PlaylistSortOption = isFavoritesPlaylist ? sortBy : 'default';
  const filteredTracks = useMemo(() => {
    if (!isFavoritesPlaylist) return listTracks;

    const tokenGroups = prepareSmartSearchQuery(searchQuery);
    const matched = tokenGroups.length
      ? listTracks.filter((track) => {
        const target = searchTargetsByTrack.get(track);
        return target ? matchesSmartSearch(target, tokenGroups) : false;
      })
      : listTracks;

    if (activeSort === 'default') return matched;

    const sorted = [...matched];
    if (activeSort === 'popular') {
      sorted.sort((a, b) => toNumber(b.listens) - toNumber(a.listens));
    } else if (activeSort === 'title') {
      sorted.sort((a, b) => decodeHtmlEntities(a.title).localeCompare(decodeHtmlEntities(b.title), undefined, { sensitivity: 'base' }));
    } else if (activeSort === 'artist') {
      sorted.sort((a, b) => {
        const cmp = decodeHtmlEntities(a.artist).localeCompare(decodeHtmlEntities(b.artist), undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : decodeHtmlEntities(a.title).localeCompare(decodeHtmlEntities(b.title), undefined, { sensitivity: 'base' });
      });
    }
    return sorted;
  }, [activeSort, isFavoritesPlaylist, listTracks, searchQuery, searchTargetsByTrack]);

  // Длинный плейлист (Избранное на сотни треков) рендерим окном: дальние строки не держат разметку и обложки.
  const {
    end: tracksWindowEnd,
    setListElement: setTrackListElement,
    spacerAfter: tracksSpacerAfter,
    spacerBefore: tracksSpacerBefore,
    start: tracksWindowStart,
  } = useListWindow(filteredTracks.length, `${playlistId}:${activeSort}:${normalizedSearch}`);
  const visibleTracks = useMemo(
    () => filteredTracks.slice(tracksWindowStart, tracksWindowEnd),
    [filteredTracks, tracksWindowEnd, tracksWindowStart],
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
                    <span className="flex w-full flex-wrap items-center justify-center gap-1 text-zinc-300 lg:justify-start">
                      <Icon name="IC-speaker" className="inline h-8 w-8 fill-zinc-300" />
                      {tracksLoading ? (
                        <Icon name="IC-loader" className="inline h-6 w-6 animate-spin fill-purple-500" />
                      ) : (
                        <span>
                          {listensTotal}
                          <span aria-hidden="true" className="text-zinc-500"> · </span>
                          {formatPulseTracksCount(tracks.length, lang)}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="flex w-full items-center justify-center gap-1.5 text-zinc-300 lg:justify-start">
                      <Icon name="IC-music" className="inline h-7 w-7 fill-zinc-300" />
                      <span>{tracksLoading ? <Icon name="IC-loader" className="inline h-6 w-6 animate-spin fill-purple-500" /> : formatPulseTracksCount(tracks.length, lang)}</span>
                    </span>
                  )}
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
                        {transferState ? (
                          <button
                            type="button"
                            onClick={cancelTransfer}
                            data-tip={`${lang?.cancel || 'Отменить'} (${transferState.done}/${transferState.total})`}
                            aria-label={`${lang?.cancel || 'Отменить'} (${transferState.done}/${transferState.total})`}
                            className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-zinc-600/30 bg-zinc-800/90 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800 active:scale-95"
                          >
                            <span
                              aria-hidden
                              className="pointer-events-none absolute inset-x-0 bottom-0 bg-zinc-600/65 transition-[height] duration-300 ease-out"
                              style={{ height: `${transferState.percent}%` }}
                            />
                            <span className="relative z-10 flex items-center justify-center">
                              {transferState.percent > 0 ? (
                                <span className="text-sm font-semibold tabular-nums text-white">
                                  {transferState.percent}%
                                </span>
                              ) : (
                                <Icon name="IC-loader" className="inline h-7 w-7 animate-spin fill-zinc-300" />
                              )}
                            </span>
                          </button>
                        ) : (
                          <Dropdown
                            align="start"
                            portal
                            position="bottom"
                            width="auto"
                            triggerAriaLabel={lang?.download || 'Скачать'}
                            triggerClassName="h-16 w-16 rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow hover:bg-zinc-700"
                            triggerIcon="IC-download"
                            triggerNode={
                              allOfflineSaved ? (
                                <Icon name="IC-check" className="inline h-9 w-9 fill-lime-400" />
                              ) : (
                                <Icon name="IC-download" className="inline fill-current h-10 w-10 text-white" />
                              )
                            }
                            triggerSize="sm"
                          >
                            {!allOfflineSaved ? (
                              <DropdownItem icon="IC-database" onClick={() => void savePlaylistOffline()}>
                                {lang?.pulse_save_offline || 'Сохранить офлайн'}
                              </DropdownItem>
                            ) : null}
                            <DropdownItem icon="IC-download" onClick={() => void downloadPlaylistArchive()}>
                              {readyArchive && !readyArchive.stale
                                ? (lang?.pulse_download_ready_archive || 'Скачать готовый архив (.zip)')
                                : readyArchive?.stale
                                  ? (lang?.pulse_rebuild_archive || 'Обновить архив (.zip)')
                                  : (lang?.pulse_download_archive || 'Скачать архивом (.zip)')}
                            </DropdownItem>
                            {offlineSavedCount > 0 ? (
                              <DropdownItem icon="IC-trash" onClick={() => void removePlaylistOffline()}>
                                {lang?.pulse_remove_offline || 'Удалить из офлайна'}
                              </DropdownItem>
                            ) : null}
                          </Dropdown>
                        )}
                        <span className="text-sm text-content-500 tabular-nums">
                          {transferState
                            ? transferState.kind === 'zip'
                              ? (transferState.total > 0
                                ? `${lang?.pulse_archive_building || 'Сборка'} ${transferState.done}/${transferState.total}`
                                : (lang?.pulse_archive_building || 'Сборка'))
                              : `${transferState.done} / ${transferState.total}`
                            : allOfflineSaved
                              ? (lang?.pulse_saved_offline_short || 'Офлайн')
                              : (lang?.download || 'Скачать')}
                        </span>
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

            {!isLoading && !error && isFavoritesPlaylist && listTracks.length > 1 ? (
              <div className="flex w-full items-center gap-3">
                <form
                  onSubmit={(event) => event.preventDefault()}
                  className="glass-input [--glass-sat:2] z-[11] flex h-12 w-full items-center justify-center rounded-full border border-zinc-600/30 p-1"
                >
                  <input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    className="w-full border-0 bg-transparent pl-3 text-white placeholder-zinc-500 focus:border-0 focus:outline-0 focus:ring-0"
                    placeholder={lang?.pulse_playlist_search || 'Поиск по трекам...'}
                    autoComplete="off"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label={lang?.clear || 'Очистить'}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,scale,transform] duration-300 ease-[ease] hover:border-zinc-600/30 hover:bg-zinc-700/50 active:scale-95"
                    >
                      <Icon name="IC-times" className="inline h-5 w-5 fill-zinc-300" />
                    </button>
                  ) : (
                    <span className="pointer-events-none flex h-10 w-10 shrink-0 items-center justify-center">
                      <Icon name="IC-search" className="inline h-7 w-7 fill-zinc-400" />
                    </span>
                  )}
                </form>

                <SelectDropdown
                  narrowMenu
                  allowEmpty={false}
                  searchable={false}
                  ariaLabel={lang?.pulse_sort || 'Сортировка'}
                  menuAlign="end"
                  menuMinWidth={196}
                  triggerClassName={cn(
                    'glass-panel [--glass-sat:2] transition-[var(--glass-filter-transition,backdrop-filter),background-color,border-color,scale,transform] ease-[ease]',
                    sortBy !== 'default'
                      ? '[--glass-tint:var(--color-purple-600)] [--glass-alpha:0.4] border-purple-500/60 hover:[--glass-tint:var(--color-purple-500)] hover:[--glass-alpha:0.6]'
                      : '[--glass-alpha:0.2] hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1]',
                  )}
                  iconTrigger={
                    <>
                      <Icon name="IC-filter" className="inline h-7 w-7 fill-white" />
                      {sortBy !== 'default' ? (
                        <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3 rounded-full bg-purple-500 shadow" />
                      ) : null}
                    </>
                  }
                  options={[
                    { value: 'default', label: lang?.pulse_sort_default || 'По умолчанию' },
                    { value: 'popular', label: lang?.pulse_sort_popular || 'По популярности' },
                    { value: 'title', label: lang?.pulse_sort_title || 'По названию' },
                    { value: 'artist', label: lang?.pulse_sort_artist || 'По исполнителю' },
                  ]}
                  value={sortBy}
                  onChange={(next) => setSortBy(next as PlaylistSortOption)}
                />
              </div>
            ) : null}

            {!isLoading && !error && filteredTracks.length > 0 ? (
              <div ref={setTrackListElement} className="flex flex-col gap-3">
                {tracksSpacerBefore > 0 ? <div aria-hidden style={{ height: tracksSpacerBefore }} /> : null}
                {visibleTracks.map((track, visibleIndex) => {
                  const index = tracksWindowStart + visibleIndex;
                  const originalIndex = originalIndexByTrack.get(track) ?? index;
                  return (
                    <PulseTrackRow
                      currentSongId={currentSongId}
                      isAuthenticated={isAuthenticated}
                      key={`${playlistId}-${track.sid ?? originalIndex}`}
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
                      trackIndex={originalIndex}
                      user={user}
                      userCountry={userCountry}
                    />
                  );
                })}
                {tracksSpacerAfter > 0 ? <div aria-hidden style={{ height: tracksSpacerAfter }} /> : null}
              </div>
            ) : null}

            {!isLoading && !error && listTracks.length > 0 && filteredTracks.length === 0 ? (
              <ZippyEmptyState
                image={EMPTY_MUSIC_IMAGE}
                title={lang?.nothing_found || 'Ничего не найдено'}
                description={lang?.pulse_playlist_search_empty || 'Попробуйте другой запрос'}
                action={
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-sm text-zinc-100 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
                  >
                    {lang?.filter_reset || 'Сбросить'}
                  </button>
                }
              />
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
            onDeleted={handlePlaylistDeleted}
            onSaved={handlePlaylistSaved}
            playlist={playlist}
            showNote={showPulseNote}
          />
        ) : null}
      </div>
    </div>
  );
}
