'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import ReportModal from '../../../../components/report-modal';
import Icon from '../../../../components/svg-icon';
import { useAuth } from '../../../../context/AuthContext';
import { usePulsePlayer } from '../../../../context/PulsePlayerContext';
import { usePulseNote } from '../../../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../../../hooks/use-pulse-track-report';
import { usePulseTrackShare } from '../../../../hooks/use-pulse-track-share';
import { useRequireAuth } from '../../../../hooks/use-require-auth';
import { AncialAPI } from '../../../../lib/api-v2';
import { goBackOr } from '../../../../lib/go-back';
import { buildPulseTrackReportReasons } from '../../../../lib/report-reasons';
import { useListWindow } from '../../../../lib/use-list-window';
import { useUserCountry } from '../../../../lib/user-geo';
import { formatPulseTracksCount, getPulsePlaylistTracksCacheKey } from '../../../playlist/playlist-model';
import { usePulseFavoriteIds } from '../../../player/use-pulse-favorite-ids';
import { readPulseJsonCache, removePulseCache, writePulseJsonCache } from '../../../pulse-cache';
import {
  PulseEmptyState,
  PulseTrackRow,
  TracksPanelSkeleton,
  cn,
  decodeHtmlEntities,
  normalizeText,
  toNumber,
  type PulseTrack,
} from '../../../pulse-components';
import { usePulseHeaderSlot } from '../../../pulse-search-shell';
import PulseUploadTrackModal, { PulseDeleteTrackModal } from '../../../pulse-upload-track-modal';

type PulseArtistTracksPayload = {
  artist?: { name?: string | null } | null;
  popular_tracks?: PulseTrack[] | null;
};

export default function PulseArtistTracksContent({ artistId }: { artistId: string }) {
  const cacheId = normalizeText(artistId) || '0';
  return <PulseArtistTracksContentInner key={cacheId} cacheId={cacheId} />;
}

function PulseArtistTracksContentInner({ cacheId }: { cacheId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialFavoritesOnly = searchParams.get('favorites') === '1';

  const { isAuthenticated, lang, user } = useAuth();
  const {
    currentSongId,
    openAddToPlaylist,
    playArtistPlaylist,
    playNextTrack,
  } = usePulsePlayer();

  const artistTracksCacheKey = getPulsePlaylistTracksCacheKey(cacheId, { genlist: '', type: '5' }, cacheId);
  const [artistName, setArtistName] = useState<string>(() => {
    const cached = readPulseJsonCache<{ artist?: { name?: string | null } | null }>(`artist_${cacheId}`);
    return decodeHtmlEntities(cached?.artist?.name);
  });
  const [tracks, setTracks] = useState<PulseTrack[]>(() => readPulseJsonCache<PulseTrack[]>(artistTracksCacheKey) ?? []);
  const [loading, setLoading] = useState(!tracks.length);
  const [onlyFavorites, setOnlyFavorites] = useState(initialFavoritesOnly);
  const [tracksReloadToken, setTracksReloadToken] = useState(0);
  const [trackToDelete, setTrackToDelete] = useState<PulseTrack | null>(null);
  const [trackToEdit, setTrackToEdit] = useState<PulseTrack | null>(null);

  const { favoriteIds, replaceFavoriteIds } = usePulseFavoriteIds();
  const userCountry = useUserCountry();
  const showPulseNote = usePulseNote();
  const requireAuth = useRequireAuth(showPulseNote);
  const { copyTrackLink, shareModal } = usePulseTrackShare(showPulseNote);

  useEffect(() => {
    let cancelled = false;

    void AncialAPI.pulseGetArtist<PulseArtistTracksPayload>(cacheId)
      .then((result) => {
        if (cancelled) return;
        if (result.artist) {
          writePulseJsonCache(`artist_${cacheId}`, { artist: result.artist });
          setArtistName(decodeHtmlEntities(result.artist.name));
        }
        const nextTracks = Array.isArray(result.popular_tracks) ? result.popular_tracks : [];
        if (nextTracks.length) {
          writePulseJsonCache(artistTracksCacheKey, nextTracks);
        }
        setTracks(nextTracks);
      })
      .catch(() => { /* остаёмся на кэше */ })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    void AncialAPI.pulseGetLibrary<{ ids?: Array<number | string> }>('favorites')
      .then((favoritesResult) => {
        if (cancelled) return;
        const nextIds = Array.isArray(favoritesResult.ids)
          ? favoritesResult.ids.map((id) => toNumber(id)).filter(Boolean)
          : [];
        replaceFavoriteIds(nextIds);
      })
      .catch(() => { /* ignore */ });

    return () => {
      cancelled = true;
    };
  }, [artistTracksCacheKey, cacheId, replaceFavoriteIds, tracksReloadToken]);

  const favoriteIdsSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const favoriteTracksCount = useMemo(
    () => (isAuthenticated ? tracks.reduce((sum, track) => sum + (favoriteIdsSet.has(toNumber(track.sid)) ? 1 : 0), 0) : 0),
    [favoriteIdsSet, isAuthenticated, tracks],
  );
  const originalIndexByTrack = useMemo(() => {
    const map = new Map<PulseTrack, number>();
    tracks.forEach((track, idx) => map.set(track, idx));
    return map;
  }, [tracks]);

  const showOnlyFavorites = onlyFavorites && favoriteTracksCount > 0;
  const displayedTracks = useMemo(
    () => (showOnlyFavorites ? tracks.filter((track) => favoriteIdsSet.has(toNumber(track.sid))) : tracks),
    [favoriteIdsSet, showOnlyFavorites, tracks],
  );

  const {
    end: tracksWindowEnd,
    setListElement: setTrackListElement,
    spacerAfter: tracksSpacerAfter,
    spacerBefore: tracksSpacerBefore,
    start: tracksWindowStart,
  } = useListWindow(displayedTracks.length, `artist-all:${cacheId}:${showOnlyFavorites ? 'fav' : 'all'}`);
  const visibleTracks = useMemo(
    () => displayedTracks.slice(tracksWindowStart, tracksWindowEnd),
    [displayedTracks, tracksWindowEnd, tracksWindowStart],
  );

  const openAddTrackToPlaylist = useCallback((trackId: number | string) => {
    if (!requireAuth(lang?.logintoaddtoplaylists || 'Войдите, чтобы добавлять треки в плейлисты')) return;
    openAddToPlaylist(trackId);
  }, [lang?.logintoaddtoplaylists, openAddToPlaylist, requireAuth]);

  const {
    closeReportModal,
    handleTrackReport,
    isReportModalOpen,
    reportTrack,
  } = usePulseTrackReport<PulseTrack>(showPulseNote);

  const refreshTracksAfterMutation = useCallback(() => {
    removePulseCache(artistTracksCacheKey);
    setTracksReloadToken((token) => token + 1);
  }, [artistTracksCacheKey]);

  const goBack = useCallback(() => {
    goBackOr(router, `/pulse/artist/${encodeURIComponent(cacheId)}`, { internalOnly: true });
  }, [cacheId, router]);

  const artistAside = useMemo(() => (
    artistName ? (
      <span className="max-w-xs truncate text-sm text-zinc-400">
        {artistName}
      </span>
    ) : null
  ), [artistName]);
  usePulseHeaderSlot({ aside: artistAside, onBack: goBack });

  return (
    <div className="relative isolate flex flex-col items-center justify-center gap-3 bg-black pt-3 pb-64">
      <div className="relative flex w-full max-w-screen-2xl flex-col gap-3" style={{ zIndex: 19 }}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 lg:px-0">
          <span className="cutetext text-2xl font-black lg:text-3xl xl:text-4xl">
            {lang?.tracks || 'Треки'}
          </span>
          {!loading && favoriteTracksCount > 0 ? (
            <button
              type="button"
              onClick={() => setOnlyFavorites((prev) => !prev)}
              data-tip={showOnlyFavorites ? (lang?.pulse_show_all_tracks || 'Показать все треки') : (lang?.pulse_artist_favorites_filter || 'Показать только из избранного')}
              aria-pressed={showOnlyFavorites}
              className={cn(
                'flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 active:scale-95',
                showOnlyFavorites
                  ? 'border-pink-400/50 bg-pink-500/20 text-pink-200'
                  : 'border-zinc-600/30 bg-zinc-900/20 text-zinc-300 hover:bg-zinc-800/80',
              )}
            >
              <Icon name="IC-heart-filled" className="inline h-5 w-5 shrink-0 fill-pink-400" />
              <span>
                {formatPulseTracksCount(favoriteTracksCount, lang)}{' '}
                <span className="text-xs text-zinc-400">{lang?.pulse_in_favorites || 'в избранном'}</span>
              </span>
            </button>
          ) : null}
        </div>

        {loading && !tracks.length ? (
          <div className="px-3 lg:px-0">
            <TracksPanelSkeleton rows={8} />
          </div>
        ) : null}

        {!loading && displayedTracks.length ? (
          <div className="w-full rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
            <div ref={setTrackListElement} className="flex flex-col gap-3">
              {tracksSpacerBefore > 0 ? <div aria-hidden style={{ height: tracksSpacerBefore }} /> : null}
              {visibleTracks.map((track, visibleIndex) => {
                const index = tracksWindowStart + visibleIndex;
                const originalIndex = originalIndexByTrack.get(track) ?? index;
                return (
                  <PulseTrackRow
                    currentSongId={currentSongId}
                    isAuthenticated={isAuthenticated}
                    key={`artist-all-track-${track.sid ?? originalIndex}`}
                    onAddToPlaylist={openAddTrackToPlaylist}
                    onCopyTrackLink={copyTrackLink}
                    onDeleteTrack={(t) => setTrackToDelete(t)}
                    onEditTrack={(t) => setTrackToEdit(t)}
                    onOpenArtist={(nextArtistId) => router.push(`/pulse/artist/${encodeURIComponent(nextArtistId)}`)}
                    onPlayTrack={(nextTrack, nextIndex) => {
                      void playArtistPlaylist(cacheId, true, 0, nextIndex, nextTrack.sid);
                    }}
                    onQueueTrackNext={(trackId) => playNextTrack(trackId)}
                    onReportTrack={reportTrack}
                    track={track}
                    trackIndex={originalIndex}
                    user={user}
                    userCountry={userCountry}
                  />
                );
              })}
              {tracksSpacerAfter > 0 ? <div aria-hidden style={{ height: tracksSpacerAfter }} /> : null}
            </div>
          </div>
        ) : null}

        {!loading && !displayedTracks.length ? (
          <PulseEmptyState
            description={lang?.hope_not_long || 'Надеемся, что это не на долго'}
            title={lang?.empty_here || 'Здесь пока пусто'}
          />
        ) : null}
      </div>

      {shareModal}
      <ReportModal
        isOpen={isReportModalOpen}
        onClose={closeReportModal}
        onReport={handleTrackReport}
        reasons={buildPulseTrackReportReasons(lang)}
        title={lang?.report || 'Пожаловаться'}
      />
      <PulseUploadTrackModal
        isOpen={Boolean(trackToEdit)}
        onClose={() => setTrackToEdit(null)}
        onUploaded={refreshTracksAfterMutation}
        showNote={showPulseNote}
        track={trackToEdit}
      />
      <PulseDeleteTrackModal
        isOpen={Boolean(trackToDelete)}
        onClose={() => setTrackToDelete(null)}
        onDeleted={refreshTracksAfterMutation}
        showNote={showPulseNote}
        track={trackToDelete}
      />
    </div>
  );
}
