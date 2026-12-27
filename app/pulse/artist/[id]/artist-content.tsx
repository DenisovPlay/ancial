'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sanitizeUserHtml } from '../../../lib/sanitize-html';

import ReportModal from '../../../components/report-modal';
import { useAuth, type User } from '../../../context/AuthContext';
import { usePulsePlayer } from '../../../context/PulsePlayerContext';
import { useDragScroll } from '../../../hooks/useDragScroll';
import { usePulseNote } from '../../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../../hooks/use-pulse-track-report';
import { useRequireAuth } from '../../../hooks/use-require-auth';
import { AncialAPI } from '../../../lib/api-v2';
import { buildPulseTrackReportReasons } from '../../../lib/report-reasons';
import { useListWindow } from '../../../lib/use-list-window';
import { useUserCountry } from '../../../lib/user-geo';
import PulseUploadTrackModal, { PulseDeleteTrackModal } from '../../pulse-upload-track-modal';
import { pulsePlaylistHref, getPulsePlaylistTracksCacheKey } from '../../playlist/playlist-model';
import { readPulseJsonCache, removePulseCache, writePulseJsonCache } from '../../pulse-cache';
import { usePulseFavoriteIds } from '../../player/use-pulse-favorite-ids';
import {
  DEFAULT_ARTIST_IMAGE,
  DEFAULT_TRACK_IMAGE,
  PulseArtistTile,
  PulseArtistTileSkeleton,
  PulseEmptyState,
  PulseLegalFooter,
  PulsePlaylistTile,
  PulsePlaylistTileSkeleton,
  PulseScrollSection,
  PulseSectionTitle,
  PulseTrackRow,
  TracksPanelSkeleton,
  cn,
  decodeHtmlEntities,
  getImageUrl,
  normalizeText,
  toNumber,
  type PulseArtistCardData,
  type PulsePlaylistCardData,
  type PulseTrack,
} from '../../pulse-components';
import { usePulseTrackShare } from '../../../hooks/use-pulse-track-share';
import AppImage from '../../../components/app-image';
import Icon from '../../../components/svg-icon';

type PulseArtistOwner = Pick<User, 'fname' | 'img' | 'lname' | 'username'>;

type PulseArtist = {
  desk?: string | null;
  id?: number | string | null;
  img?: string | null;
  listens?: number | string | null;
  name?: string | null;
  owner?: PulseArtistOwner | null;
  verify?: number | string | null;
};

type PulseArtistResponse = {
  artist?: PulseArtist | null;
};

type PulseArtistPlaylistsResponse = {
  playlists?: PulsePlaylistCardData[] | null;
};

type PulseArtistTracksResponse = {
  popular_tracks?: PulseTrack[] | null;
};

type PulseSimilarArtistsResponse = {
  similar_artists?: PulseArtistCardData[] | null;
};

function isGenlistPlaylist(card: PulsePlaylistCardData) {
  return String(card.type ?? '') === '4';
}

function getCardPlayableId(card: PulsePlaylistCardData) {
  return isGenlistPlaylist(card)
    ? normalizeText(card.genlist)
    : normalizeText(String(card.id ?? ''));
}

function formatTracksCount(count: number, lang?: Record<string, string> | null) {
  const abs = Math.abs(count);
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  const word = mod100 >= 11 && mod100 <= 19
    ? (lang?.pulse_track_many || 'треков')
    : mod10 === 1
      ? (lang?.pulse_track_one || 'трек')
      : mod10 >= 2 && mod10 <= 4
        ? (lang?.pulse_track_few || 'трека')
        : (lang?.pulse_track_many || 'треков');
  return `${count} ${word}`;
}


export default function PulseArtistContent({ artistId }: { artistId: string }) {
  const cacheId = normalizeText(artistId) || '0';
  return <PulseArtistContentInner key={cacheId} cacheId={cacheId} />;
}

function PulseArtistContentInner({ cacheId }: { cacheId: string }) {
  const router = useRouter();
  const { isAuthenticated, lang, user } = useAuth();
  const {
    currentCollectionId,
    currentSongId,
    isPlaying,
    openAddToPlaylist,
    playArtistPlaylist,
    playGenlist,
    playNextTrack,
    playPlaylist,
    startArtistWave,
    togglePlay,
  } = usePulsePlayer();

  const artistTracksCacheKey = getPulsePlaylistTracksCacheKey(cacheId, { genlist: '', type: '5' }, cacheId);
  const cachedTracks = readPulseJsonCache<PulseTrack[]>(artistTracksCacheKey) ?? [];
  const cachedSimilar = readPulseJsonCache<PulseSimilarArtistsResponse>(`artist_similar_${cacheId}`)?.similar_artists ?? [];
  const [artist, setArtist] = useState<PulseArtist | null>(() => readPulseJsonCache<PulseArtistResponse>(`artist_${cacheId}`)?.artist ?? null);
  const playlistsScrollRef = useDragScroll({ speed: 2 });
  const similarScrollRef = useDragScroll({ speed: 2 });
  const { favoriteIds, replaceFavoriteIds } = usePulseFavoriteIds();
  const [trackToDelete, setTrackToDelete] = useState<PulseTrack | null>(null);
  const [trackToEdit, setTrackToEdit] = useState<PulseTrack | null>(null);
  const [tracksReloadToken, setTracksReloadToken] = useState(0);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [waveStarting, setWaveStarting] = useState(false);
  const [loadingArtist, setLoadingArtist] = useState(!artist);
  const [loadingPlaylists, setLoadingPlaylists] = useState(true);
  const [loadingTracks, setLoadingTracks] = useState(!cachedTracks.length);
  const [loadingSimilar, setLoadingSimilar] = useState(!cachedSimilar.length);
  const [playlists, setPlaylists] = useState<PulsePlaylistCardData[]>(() => readPulseJsonCache<PulseArtistPlaylistsResponse>(`artist_playlists_${cacheId}`)?.playlists ?? []);
  const [tracks, setTracks] = useState<PulseTrack[]>(cachedTracks);
  const [similarArtists, setSimilarArtists] = useState<PulseArtistCardData[]>(cachedSimilar);

  const userCountry = useUserCountry();

  const artistName = decodeHtmlEntities(artist?.name) || (lang?.artist || 'Артист');
  const artistDescription = decodeHtmlEntities(artist?.desk);
  const artistImage = getImageUrl(artist?.img, DEFAULT_ARTIST_IMAGE);
  const listensTotal = useMemo(() => tracks.reduce((sum, track) => sum + toNumber(track.listens), 0), [tracks]);
  const verifyStatus = String(artist?.verify ?? '');
  const owner = artist?.owner ?? null;

  const showPulseNote = usePulseNote();
  const { copyTrackLink, shareModal } = usePulseTrackShare(showPulseNote);
  const requireAuth = useRequireAuth(showPulseNote);

  useEffect(() => {
    let cancelled = false;

    void AncialAPI.pulseGetArtist<PulseArtistResponse & PulseArtistPlaylistsResponse & PulseArtistTracksResponse & PulseSimilarArtistsResponse>(cacheId)
      .then((result) => {
        if (cancelled) return;

        if (result.artist) {
          writePulseJsonCache(`artist_${cacheId}`, { artist: result.artist });
          setArtist(result.artist);
        } else {
          setArtist(null);
        }
        
        const nextPlaylists = Array.isArray(result.playlists) ? result.playlists : [];
        if (nextPlaylists.length) {
          writePulseJsonCache(`artist_playlists_${cacheId}`, { playlists: nextPlaylists });
        }
        setPlaylists(nextPlaylists);

        const nextTracks = Array.isArray(result.popular_tracks) ? result.popular_tracks : [];
        if (nextTracks.length) {
          writePulseJsonCache(artistTracksCacheKey, nextTracks);
        }
        setTracks(nextTracks);
        setLoadingTracks(false);

        const nextSimilar = Array.isArray(result.similar_artists) ? result.similar_artists : [];
        if (nextSimilar.length) {
          writePulseJsonCache(`artist_similar_${cacheId}`, { similar_artists: nextSimilar });
        }
        setSimilarArtists(nextSimilar);
        setLoadingSimilar(false);
      })
      .catch(() => {
        // При ошибке сети (офлайн) оставляем кэшированные данные артиста, плейлистов и треков
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingArtist(false);
          setLoadingPlaylists(false);
          setLoadingSimilar(false);
        }
      });

    void AncialAPI.pulseGetLibrary<{ ids?: Array<number | string> }>('favorites')
      .then((favoritesResult) => {
        if (cancelled) return;

        const nextIds = Array.isArray(favoritesResult.ids)
          ? favoritesResult.ids.map((id) => toNumber(id)).filter(Boolean)
          : [];
        replaceFavoriteIds(nextIds);
      })
      .catch(() => {
        // ignore
      });

    return () => {
      cancelled = true;
    };
  }, [artistTracksCacheKey, cacheId, tracksReloadToken, replaceFavoriteIds]);

  const playPlaylistCard = useCallback((card: PulsePlaylistCardData) => {
    const playableId = getCardPlayableId(card);
    if (!playableId) return;

    if (isGenlistPlaylist(card)) {
      void playGenlist(playableId);
      return;
    }

    void playPlaylist(playableId);
  }, [playGenlist, playPlaylist]);

  const openPlaylistCard = useCallback((card: PulsePlaylistCardData) => {
    router.push(pulsePlaylistHref(card.id));
  }, [router]);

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

  const openEditTrack = useCallback((track: PulseTrack) => {
    setTrackToEdit(track);
  }, []);

  const closeEditTrack = useCallback(() => {
    setTrackToEdit(null);
  }, []);

  const openDeleteTrack = useCallback((track: PulseTrack) => {
    setTrackToDelete(track);
  }, []);

  const missing = !loadingArtist && !artist;
  const artistCollectionActive = currentCollectionId === `artist_${cacheId}` && isPlaying;
  const artistWaveCollectionId = `artist_wave_${cacheId}`;
  const artistWaveActive = currentCollectionId === artistWaveCollectionId && isPlaying;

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

  const handleStartArtistWave = useCallback(async () => {
    if (waveStarting) return;
    if (currentCollectionId === artistWaveCollectionId) {
      togglePlay();
      return;
    }
    setWaveStarting(true);
    try {
      const ok = await startArtistWave(cacheId, artistName);
      if (!ok) {
        showPulseNote(lang?.pulse_wave_empty || 'Не нашли треков для Вейва', 'info');
      }
    } catch {
      showPulseNote(lang?.errorhappend || 'Произошла ошибка', 'error');
    } finally {
      setWaveStarting(false);
    }
  }, [artistName, artistWaveCollectionId, cacheId, currentCollectionId, lang, showPulseNote, startArtistWave, togglePlay, waveStarting]);

  const {
    end: tracksWindowEnd,
    setListElement: setTrackListElement,
    spacerAfter: tracksSpacerAfter,
    spacerBefore: tracksSpacerBefore,
    start: tracksWindowStart,
  } = useListWindow(displayedTracks.length, `${cacheId}:${showOnlyFavorites ? 'fav' : 'all'}`);
  const visibleTracks = useMemo(
    () => displayedTracks.slice(tracksWindowStart, tracksWindowEnd),
    [displayedTracks, tracksWindowEnd, tracksWindowStart],
  );

  return (
    <div className="relative isolate flex flex-col items-center justify-center gap-3 bg-black pt-3 pb-40 lg:pb-64">

      {!missing ? (
        <div className="flex w-full max-w-screen-2xl flex-col items-center justify-center gap-6 px-3 lg:flex-row lg:justify-start lg:px-0">
          <div className="relative flex h-64 w-64 shrink-0 rounded-full border border-zinc-600/30 shadow lg:h-72 lg:w-72">
            {loadingArtist ? (
              <>
                <div className="cover-glow h-full w-full animate-pulse rounded-full bg-zinc-800 blur-xl" />
                <div className="absolute inset-x-0 h-full w-full animate-pulse rounded-full bg-zinc-800" />
              </>
            ) : (
              <>
                <AppImage width={288} height={288} skeleton={false} className="cover-glow h-full w-full rounded-full object-cover blur-xl" src={artistImage} fallbackSrc={DEFAULT_ARTIST_IMAGE} alt="" />
                <AppImage width={288} height={288} className="absolute inset-x-0 z-[9] h-full w-full rounded-full object-cover" src={artistImage} fallbackSrc={DEFAULT_ARTIST_IMAGE} alt={artistName} />
              </>
            )}
          </div>

          <div className="flex flex-col items-center gap-3 lg:items-start">
            <div className="flex flex-col items-center gap-1.5 text-center lg:items-start lg:text-left">
              {loadingArtist ? (
                <>
                  <div className="h-14 w-64 animate-pulse rounded-2xl bg-zinc-800" />
                  <div className="h-6 w-48 animate-pulse rounded-2xl bg-zinc-800" />
                </>
              ) : (
                <>
                  <h1 className="flex max-w-[92vw] items-center gap-1.5 break-words text-2xl font-black leading-none md:text-4xl lg:max-w-4xl lg:text-7xl">
                    {artistName}
                    {verifyStatus === '0' || verifyStatus === '1' ? (
                      <span
                        data-tip={verifyStatus === '1' ? (lang?.badge_verify_artist || 'Подтверждённый артист') : (lang?.badge_unverified_artist || 'Данные настоящие, владелец не подключён')}
                        aria-label={verifyStatus === '1' ? (lang?.badge_verify_artist || 'Подтверждённый артист') : (lang?.badge_unverified_artist || 'Данные настоящие, владелец не подключён')}
                        role="img"
                        className="inline-flex shrink-0"
                      >
                        <Icon name="IC-verify" className={cn('inline', cn('h-5 w-5 md:h-8 md:w-8 lg:h-12 lg:w-12', verifyStatus === '1' ? 'fill-blue-500' : 'fill-amber-500'))} />
                      </span>
                    ) : null}
                  </h1>
                  {artistDescription ? (
                    <span
                      className="text-base text-zinc-200 md:text-lg lg:text-xl select-text"
                      dangerouslySetInnerHTML={{ __html: sanitizeUserHtml(artistDescription.replace(/\n/g, '<br>'), { preloadImages: true, nativeLinkMode: 'navigation' }) }}
                    />
                  ) : null}
                  <div className="flex w-full flex-wrap items-center justify-center gap-3 text-zinc-300 lg:justify-start">
                    <span className="flex items-center gap-1">
                      <Icon name="IC-speaker" className="inline h-8 w-8 fill-zinc-300" />
                      <span>{loadingTracks ? <Icon name="IC-loader" className="inline h-6 w-6 animate-spin fill-purple-500" /> : listensTotal}</span>
                      <span className="text-xs text-zinc-400 transition-[font-size,line-height] ease-[ease] duration-300 hover:text-lg">{lang?.pulse_all_time || 'за всё время'}</span>
                    </span>
                    {!loadingTracks && favoriteTracksCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setOnlyFavorites((prev) => !prev)}
                        data-tip={showOnlyFavorites ? (lang?.pulse_show_all_tracks || 'Показать все треки') : (lang?.pulse_artist_favorites_filter || 'Показать только из избранного')}
                        aria-pressed={showOnlyFavorites}
                        className={cn(
                          'flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-[background-color,border-color,color,scale,transform] ease-[ease] duration-300 active:scale-95',
                          showOnlyFavorites
                            ? 'border-pink-400/50 bg-pink-500/20 text-pink-200'
                            : 'border-transparent text-zinc-300 hover:border-zinc-600/30 hover:bg-zinc-800/80',
                        )}
                      >
                        <Icon name="IC-heart-filled" className="inline h-5 w-5 fill-pink-400" />
                        <span>{formatTracksCount(favoriteTracksCount, lang)}</span>
                        <span className="text-xs text-zinc-400">{lang?.pulse_in_favorites || 'в избранном'}</span>
                      </button>
                    ) : null}
                  </div>
                  {verifyStatus === '0' ? (
                    <span className="w-fit rounded-box bg-content-100 px-2 py-1 text-xs text-zinc-300 opacity-95 shadow transition ease-[ease] duration-300">
                      <Icon name="IC-verify" className="inline inline h-5 w-5 fill-amber-500" /> - {lang?.pulse_unverified_note || 'данные настоящие, но оригинальный владелец не имеет доступа к публикуемым трекам.'}
                    </span>
                  ) : null}
                  {verifyStatus === '1' && owner ? (
                    <button
                      type="button"
                      onClick={() => router.push(`/@${encodeURIComponent(normalizeText(owner.username) || 'id' + normalizeText(String(artist?.id ?? '')))}`)}
                      className="flex w-fit cursor-pointer items-center gap-2 rounded-full border border-zinc-600/30 bg-zinc-800 p-0.5 text-zinc-300 opacity-95 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/80 active:scale-95"
                    >
                      <AppImage width={40} height={40} src={getImageUrl(owner.img, DEFAULT_TRACK_IMAGE)} fallbackSrc={DEFAULT_TRACK_IMAGE} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                      <span className="text-left text-sm text-zinc-200 lg:text-base">
                        {decodeHtmlEntities(`${owner.fname ?? ''} ${owner.lname ?? ''}`) || (lang?.user || 'Пользователь')} {lang?.manages_page || 'управляет данной страницей'}
                      </span>
                    </button>
                  ) : null}
                </>
              )}
            </div>

            {!loadingArtist && tracks.length ? (
              <div className="relative flex items-center justify-center">
                <button
                  type="button"
                  disabled={waveStarting}
                  onClick={() => void handleStartArtistWave()}
                  data-tip={lang?.pulse_artist_wave || 'Вейв по артисту'}
                  aria-label={lang?.pulse_artist_wave || 'Вейв по артисту'}
                  className="absolute top-0 -left-3 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-pink-500 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-pink-600 active:scale-95 disabled:cursor-wait"
                >
                  {waveStarting ? (
                    <Icon name="IC-loader" className="inline h-4 w-4 animate-spin fill-white" />
                  ) : (
                    <Icon name={artistWaveActive ? 'IC-pause' : 'IC-wave'} className="inline h-5 w-5 fill-white" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (artistCollectionActive) {
                      togglePlay();
                    } else {
                      void playArtistPlaylist(cacheId);
                    }
                  }}
                  className={cn('flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500 shadow duration-300 hover:bg-purple-600 active:scale-95')}
                  aria-label={artistCollectionActive ? 'Pause artist' : 'Play artist'}
                >
                  <Icon name={artistCollectionActive ? 'IC-pause' : 'IC-play'} className="inline fill-current h-10 w-10" />
                </button>
                <button
                  type="button"
                  onClick={() => void playArtistPlaylist(cacheId, true, 1)}
                  data-tip={lang?.shuffle || 'Перемешать'}
                  className="absolute bottom-0 -right-3 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-lime-500 shadow transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-lime-600 active:scale-95"
                  aria-label="Shuffle artist"
                >
                  <Icon name="IC-shuffle" className="inline h-5 w-5 fill-white" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <PulseEmptyState description={lang?.nopostsdesc || 'Артист не найден'} title={lang?.emptytopic || 'Пусто'} />
      )}

      {!missing && (loadingPlaylists || playlists.length > 0) ? (
        <>
          <PulseSectionTitle>{lang?.playlists || 'Плейлисты'}</PulseSectionTitle>
          <PulseScrollSection scrollRef={playlistsScrollRef}>
            {loadingPlaylists && !playlists.length ? Array.from({ length: 6 }).map((_, index) => <PulsePlaylistTileSkeleton key={index} />) : null}
            {playlists.map((card) => {
              const playableId = getCardPlayableId(card);
              return (
                <PulsePlaylistTile
                  card={card}
                  isPlaying={Boolean(playableId && currentCollectionId === playableId && isPlaying)}
                  key={`artist-playlist-${card.id ?? card.genlist ?? card.name}`}
                  onOpen={() => openPlaylistCard(card)}
                  onPlay={() => playPlaylistCard(card)}
                />
              );
            })}
          </PulseScrollSection>
        </>
      ) : null}

      {!missing ? (
        <>
          <PulseSectionTitle>{lang?.tracks || 'Треки'}</PulseSectionTitle>
          <div className="w-full max-w-screen-2xl rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
            {loadingTracks ? <TracksPanelSkeleton rows={6} /> : null}
            {!loadingTracks && displayedTracks.length ? (
              <div ref={setTrackListElement} className="flex flex-col gap-3">
                {tracksSpacerBefore > 0 ? <div aria-hidden style={{ height: tracksSpacerBefore }} /> : null}
                {visibleTracks.map((track, visibleIndex) => {
                  const index = tracksWindowStart + visibleIndex;
                  const originalIndex = originalIndexByTrack.get(track) ?? index;
                  return (
                    <PulseTrackRow
                      currentSongId={currentSongId}
                      isAuthenticated={isAuthenticated}
                      key={`artist-track-${track.sid ?? originalIndex}`}
                      onAddToPlaylist={openAddTrackToPlaylist}
                      onCopyTrackLink={copyTrackLink}
                      onDeleteTrack={openDeleteTrack}
                      onEditTrack={openEditTrack}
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
            ) : null}
            {!loadingTracks && !tracks.length ? (
              <PulseEmptyState description={lang?.hope_not_long || 'Надеемся, что это не на долго'} title={lang?.empty_here || 'Здесь пока пусто'} />
            ) : null}
          </div>
        </>
      ) : null}

      {!missing && (loadingSimilar || similarArtists.length > 0) ? (
        <>
          <PulseSectionTitle>{lang?.similar || 'Похожие'}</PulseSectionTitle>
          <PulseScrollSection scrollRef={similarScrollRef}>
            {loadingSimilar && !similarArtists.length
              ? Array.from({ length: 6 }).map((_, index) => <PulseArtistTileSkeleton key={index} />)
              : null}
            {similarArtists.map((similarArtist) => (
              <PulseArtistTile
                key={`similar-artist-${similarArtist.id ?? similarArtist.name}`}
                artist={similarArtist}
                onOpen={() => router.push(`/pulse/artist/${encodeURIComponent(normalizeText(String(similarArtist.id ?? '')) || '0')}`)}
              />
            ))}
          </PulseScrollSection>
        </>
      ) : null}

      <PulseLegalFooter className="mt-3" />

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
        onClose={closeEditTrack}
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
