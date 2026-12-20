'use client';

import { useCallback, useEffect, useState } from 'react';
import { goBackOr } from '../../../lib/go-back';
import { useRouter } from 'next/navigation';

import { Dropdown, DropdownItem } from '../../../components/navigation';
import { useAuth } from '../../../context/AuthContext';
import { usePulsePlayer } from '../../../context/PulsePlayerContext';
import ReportModal from '../../../components/report-modal';
import { usePulseNote } from '../../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../../hooks/use-pulse-track-report';
import { buildPulseTrackReportReasons } from '../../../lib/report-reasons';
import { useRequireAuth } from '../../../hooks/use-require-auth';
import { AncialAPI, getApiMessage } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../../pulse-image';
import { usePulseFavoriteIds } from '../../player/use-pulse-favorite-ids';
import { isTrackMarkedItself, matchingDislikedArtists } from '../../dislikes/dislike-utils';
import { useDislikeActions } from '../../dislikes/use-dislike-actions';
import { usePulseDislikes } from '../../dislikes/use-pulse-dislikes';
import {
  DEFAULT_TRACK_IMAGE,
  PulseEmptyState,
  PulseLegalFooter,
  PulseArtistsModal,
  PulsePageHeader,
  PulseTrack,
  PulseTrackFooterActions,
  type PulseTrackFooterAction,
  PulseTrackRow,
  TrackCollectionPanel,
  cn,
  decodeHtmlEntities,
  getArtistIds,
  getImageUrl,
  isTrackAvailable,
  normalizeText,
  toNumber,
} from '../../pulse-components';
import { usePulseTrackShare } from '../../../hooks/use-pulse-track-share';
import { PulseHeader } from '../../pulse-header';
import { useUserCountry } from '../../../lib/user-geo';
import Icon from '../../../components/svg-icon';

type PulseTrackPageTrack = {
  artist?: string | null;
  artists_ids?: string[] | string | null;
  blockedin?: string[] | string | null;
  id?: number | string | null;
  img?: string | null;
  listens?: number | string | null;
  name?: string | null;
  src?: string | null;
  status?: number | string | null;
};

type PulseTrackPageResponse = {
  is_liked?: boolean;
  track?: PulseTrackPageTrack | null;
};


/** Пункты «Вернуть исполнителя: …» в меню трека (по одному на каждого отмеченного исполнителя). */
function ArtistUndislikeItems({ artists, label, onUnmark }: { artists: ReturnType<typeof matchingDislikedArtists>; label: string; onUnmark: (artist: ReturnType<typeof matchingDislikedArtists>[number]) => unknown }) {
  return (
    <>
      {artists.map((artist) => (
        <DropdownItem key={artist.key} icon="IC-user" onClick={() => void onUnmark(artist)}>
          {`${label}: ${artist.label || artist.key}`}
        </DropdownItem>
      ))}
    </>
  );
}

export default function PulseTrackContent({ trackId: rawTrackId }: { trackId: string }) {
  const router = useRouter();
  const { isAuthenticated, lang, user } = useAuth();
  const dislikes = usePulseDislikes();
  const { markTrack, unmarkArtist, unmarkTrack } = useDislikeActions();
  const {
    currentSongId,
    isPlaying,
    openAddToPlaylist,
    openBlockedTrackModal,
    playNextTrack,
    playTrack,
    startRadio,
    togglePlay,
  } = usePulsePlayer();
  const trackId = normalizeText(rawTrackId) || '0';
  const [isLiked, setIsLiked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [track, setTrack] = useState<PulseTrackPageTrack | null>(null);

  const [searchValue, setSearchValue] = useState('');
  const [similarTracks, setSimilarTracks] = useState<PulseTrack[] | null>(() => {
    const cached = cache.get<PulseTrack[]>(`similar_tracks_${trackId}`, { category: 'pulse' });
    return Array.isArray(cached) ? cached : null;
  });
  const [isSimilarLoading, setIsSimilarLoading] = useState(!similarTracks);

  const { favoriteIds, getFavoriteIdsSnapshot, updateFavoriteIds } = usePulseFavoriteIds();

  // Страна пользователя: мгновенно из кэша, затем обновляем из GetCountry.php
  const userCountry = useUserCountry();

  const trackNumericId = toNumber(track?.id ?? trackId);
  const available = isTrackAvailable(track, userCountry);
  const title = decodeHtmlEntities(track?.name) || (lang?.untitled || 'Неизвестный трек');
  const artist = decodeHtmlEntities(track?.artist) || (lang?.unknown_artist || 'Неизвестный исполнитель');
  const image = getImageUrl(track?.img, DEFAULT_TRACK_IMAGE);
  const active = trackNumericId > 0 && currentSongId === trackNumericId && isPlaying;

  const showPulseNote = usePulseNote();
  const { copyTrackLink, shareModal } = usePulseTrackShare(showPulseNote);
  const requireAuth = useRequireAuth(showPulseNote);
  const { closeReportModal, handleTrackReport, isReportModalOpen, reportTrack } = usePulseTrackReport<PulseTrack>(showPulseNote);
  const [isArtistsOpen, setIsArtistsOpen] = useState(false);

  // Трек страницы в формате карточки — для «поделиться» и жалобы.
  const trackCard: PulseTrack | null = track ? {
    sid: trackNumericId,
    title: track.name,
    artist: track.artist,
    artists_ids: track.artists_ids,
    artwork: track.img ? [{ src: track.img }] : null,
  } : null;
  const artistIds = trackCard ? getArtistIds(trackCard) : [];
  const openArtist = (artistId: string) => router.push(`/pulse/artist/${encodeURIComponent(artistId)}`);
  const footerActions: PulseTrackFooterAction[] = [];
  if (artistIds.length > 0) {
    footerActions.push({
      icon: 'IC-user',
      key: 'artist',
      label: artistIds.length > 1 ? (lang?.pulse_artists || 'Исполнители') : (lang?.artist || 'Исполнитель'),
      onClick: () => (artistIds.length > 1 ? setIsArtistsOpen(true) : openArtist(artistIds[0])),
    });
  }
  const markedItself = trackCard ? isTrackMarkedItself(trackCard, dislikes) : false;
  const dislikedArtists = trackCard ? matchingDislikedArtists(trackCard, dislikes.artists) : [];
  // «Не интересно» в меню скрыто, пока отмечен исполнитель: сначала его возвращают (пункт «Вернуть исполнителя»).
  const canToggleDislike = Boolean(trackCard && isAuthenticated && (markedItself || dislikedArtists.length === 0));
  if (trackCard) {
    footerActions.push(
      { icon: 'IC-share', key: 'share', label: lang?.share || 'Поделиться', onClick: () => void copyTrackLink(trackNumericId, trackCard) },
      { icon: 'IC-report', key: 'report', label: lang?.report || 'Пожаловаться', onClick: () => void reportTrack(trackCard) },
    );
  }

  useEffect(() => {
    let cancelled = false;
    const favoriteIdsSnapshot = getFavoriteIdsSnapshot();

    void AncialAPI.pulseGetTrack<PulseTrackPageResponse>(trackId)
      .then((result) => {
        if (cancelled) return;
        setTrack(result.track ?? null);
        const currentFavoriteIdsSnapshot = getFavoriteIdsSnapshot();
        setIsLiked(
          favoriteIdsSnapshot.revision === currentFavoriteIdsSnapshot.revision
            ? Boolean(result.is_liked)
            : currentFavoriteIdsSnapshot.ids.includes(toNumber(result.track?.id ?? trackId)),
        );
      })
      .catch(() => {
        // При ошибке сети (офлайн) сохраняем загруженные/кэшированные данные
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    void AncialAPI.pulseGetPlaylist<PulseTrack[]>({ gid: `Track_${trackId}` })
      .then((result) => {
        if (cancelled) return;
        setSimilarTracks(result || []);
        cache.set(`similar_tracks_${trackId}`, result || [], { category: 'pulse' });
      })
      .catch(() => {
        // При ошибке сети (офлайн) оставляем кэшированные похожие треки
      })
      .finally(() => {
        if (!cancelled) setIsSimilarLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [getFavoriteIdsSnapshot, trackId]);

  useEffect(() => {
    if (!trackNumericId) return undefined;

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setIsLiked(favoriteIds.includes(trackNumericId));
    });

    return () => {
      cancelled = true;
    };
  }, [favoriteIds, trackNumericId]);

  const handleSearchSubmit = useCallback((event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(`/pulse/search?q=${encodeURIComponent(searchValue)}`);
  }, [router, searchValue]);

  const likeTrack = useCallback(async () => {
    if (!requireAuth(lang?.logintoaddfavorites || 'Войдите, чтобы добавить трек в Избранное')) return;

    if (!trackNumericId) return;

    try {
      const response = await AncialAPI.pulseTrackAction<{ message?: string }>('add_favorite', trackNumericId);
      const result = response.message || '';

      if (result === 'ADDED' || result === 'CREATED_ADDED') {
        updateFavoriteIds((ids) => ids.includes(trackNumericId) ? ids : [...ids, trackNumericId]);
        setIsLiked(true);
        showPulseNote(result === 'CREATED_ADDED' ? (lang?.pulse_fav_playlist_created || 'Плейлист с избранными треками создан. Трек добавлен в ваш плейлист!') : (lang?.pulse_track_added || 'Трек добавлен в ваш плейлист!'), 'success');
        return;
      }

      if (result === 'REMOVED') {
        updateFavoriteIds((ids) => ids.filter((id) => id !== trackNumericId));
        setIsLiked(false);
        showPulseNote(lang?.pulse_track_removed || 'Трек удалён из вашего плейлиста!', 'success');
        return;
      }

      showPulseNote(lang?.pulse_error_happened || 'Произошла ошибка =(', 'error');
    } catch (err) {
      showPulseNote(getApiMessage(err instanceof Error ? err.message : null, lang, lang?.pulse_error_happened || 'Произошла ошибка =('), 'error');
    }
  }, [lang, requireAuth, showPulseNote, trackNumericId, updateFavoriteIds]);

  const addToPlaylist = useCallback(() => {
    if (!requireAuth(lang?.logintoaddtoplaylists || 'Войдите, чтобы добавлять треки в плейлисты')) return;

    if (trackNumericId) {
      openAddToPlaylist(trackNumericId);
    }
  }, [lang, openAddToPlaylist, requireAuth, trackNumericId]);

  return (
    <div className="flex flex-col items-center justify-center gap-3 pb-0 transition-[padding] ease-[ease] duration-300 lg:pb-64">
      <PulseHeader
        className="hidden md:flex"
        isAuthenticated={isAuthenticated}
        lang={lang}
        onLogoClick={() => router.push('/pulse')}
        onOpenMyPulse={() => router.push('/pulse/my')}
        onSubmitSearch={handleSearchSubmit}
        searchValue={searchValue}
        setSearchValue={setSearchValue}
        hideSearchOnMobile={true}
        hideProfileOnMobile={true}
      />
      <PulsePageHeader className="block md:hidden" onBack={() => goBackOr(router, '/pulse', { internalOnly: true })} />

      {loading ? (
        <div className="flex w-full max-w-screen-2xl flex-col items-center justify-center gap-6 lg:flex-row lg:justify-start">
          <div className="relative flex h-72 w-72 shrink-0 rounded-3xl shadow lg:h-96 lg:w-96">
            <div className="cover-glow h-full w-full animate-pulse rounded-2xl bg-zinc-800 blur-xl" />
            <div className="absolute inset-x-0 h-full w-full animate-pulse rounded-2xl bg-zinc-800" />
          </div>
          <div className="flex flex-col gap-3">
            <div className="h-14 w-64 animate-pulse rounded-full bg-zinc-800" />
            <div className="grid w-fit grid-cols-3 gap-6">
              {Array.from({ length: 3 }).map((_, index) => (
                <span key={index} className="h-16 w-16 animate-pulse rounded-full bg-zinc-800" />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {!loading && !track ? (
        <PulseEmptyState description={lang?.nopostsdesc || 'Трек недоступен или удалён'} title={lang?.emptytopic || 'Пусто'} />
      ) : null}

      {!loading && track ? (
        <>
          <div className="flex w-full max-w-screen-2xl flex-col items-center justify-center gap-6 px-3 lg:flex-row lg:justify-start lg:px-0">
            <div
              onClick={() => {
                if (!available) openBlockedTrackModal();
              }}
              className={cn(
                'relative flex h-72 w-72 shrink-0 rounded-3xl shadow lg:h-96 lg:w-96 overflow-hidden',
                !available && 'cursor-pointer active:scale-95 duration-300'
              )}
            >
              <PulseCoverImage
                alt=""
                className={cn('cover-glow rounded-2xl blur-xl', !available && 'opacity-30')}
                sizes={PULSE_COVER_IMAGE_SIZES.hero}
                src={image}
              />
              <PulseCoverImage
                alt={title}
                className={cn('rounded-2xl', !available && 'opacity-30')}
                sizes={PULSE_COVER_IMAGE_SIZES.hero}
                src={image}
              />
              {!available && (
                <div className="glass-panel [--glass-tint:var(--color-black)] [--glass-alpha:0.6] [--glass-blur:2px] absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl gap-3 p-3 text-center">
                  <Icon name="IC-lock" className="inline h-14 w-14 fill-zinc-300" />
                  <span className="text-base font-semibold text-rose-400">
                    {lang?.track_unavailable || 'Трек недоступен'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center gap-3 lg:items-start">
              <div className="flex flex-col gap-1.5 text-center lg:text-left">
                <h1 className="flex max-w-[92vw] flex-col break-words text-2xl font-black leading-none md:text-4xl lg:max-w-4xl lg:text-7xl">
                  {title}
                  <span className="text-sm font-thin text-content-600 lg:text-lg">{artist}</span>
                  {!available && (
                    <span className="mt-2 text-sm font-semibold text-rose-400">
                      {lang?.track_unavailable || 'Трек недоступен'}
                    </span>
                  )}
                </h1>
                <span className="flex w-full items-center justify-center gap-1 text-zinc-300 lg:justify-start">
                  <Icon name="IC-speaker" className="inline h-8 w-8 fill-zinc-300" />
                  <span>{toNumber(track?.listens)}</span>
                </span>
              </div>

              <div className="grid w-fit grid-cols-3 gap-3 sm:gap-6">
                <div className="flex flex-col items-center justify-center">
                  <Dropdown
                    align="start"
                    menuClassName="min-w-[13rem]"
                    position="bottom"
                    triggerClassName="h-16 w-16 rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow hover:bg-zinc-700"
                    triggerIcon="IC-more"
                    triggerNode={<Icon name="IC-more" className="inline fill-current h-10 w-10 text-white" />}
                    triggerSize="sm"
                  >
                    {isAuthenticated ? (
                      <DropdownItem icon="IC-plus" onClick={addToPlaylist}>
                        {lang?.add_to_playlist || 'В плейлист'}
                      </DropdownItem>
                    ) : null}
                    {track?.src && available ? (
                      <DropdownItem icon="IC-download" onClick={() => window.open(`${normalizeText(track.src)}&download=1`, '_blank', 'noopener,noreferrer')}>
                        {lang?.download || 'Скачать'}
                      </DropdownItem>
                    ) : null}
                    {available && trackNumericId > 0 ? (
                      <DropdownItem icon="IC-chart-hor" onClick={() => void playNextTrack(trackNumericId)}>
                        {lang?.play_next || 'Следующим'}
                      </DropdownItem>
                    ) : null}
                    {available ? (
                      <DropdownItem icon="IC-radio" onClick={() => { if (trackCard) void startRadio(trackCard); }}>
                        {lang?.pulse_start_radio || 'Радио по треку'}
                      </DropdownItem>
                    ) : null}
                    {canToggleDislike && trackCard ? (
                      <DropdownItem icon="IC-dislike" onClick={() => void (markedItself ? unmarkTrack(trackCard) : markTrack(trackCard))}>
                        {markedItself ? (lang?.pulse_undislike || 'Вернуть в рекомендации') : (lang?.pulse_dislike || 'Не интересно')}
                      </DropdownItem>
                    ) : null}
                    {isAuthenticated ? <ArtistUndislikeItems artists={dislikedArtists} label={lang?.pulse_undislike_artist || 'Вернуть исполнителя'} onUnmark={unmarkArtist} /> : null}
                    <PulseTrackFooterActions actions={footerActions} />
                  </Dropdown>
                  <span className="text-sm text-content-500">{lang?.save || 'Сохранить'}</span>
                </div>

                <div className="flex flex-col items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (!available) {
                        openBlockedTrackModal();
                        return;
                      }
                      if (active) {
                        togglePlay();
                        return;
                      }

                      if (trackNumericId) void playTrack(trackNumericId);
                    }}
                    className={cn(
                      'flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-zinc-600/30 shadow duration-300 cursor-pointer active:scale-95',
                      available
                        ? 'bg-purple-500 hover:bg-purple-600'
                        : 'bg-zinc-800/80 opacity-60 hover:bg-zinc-700',
                    )}
                  >
                    <Icon name={active ? 'IC-pause' : 'IC-play'} className="inline h-10 w-10 fill-white" />
                  </button>
                  <span className="text-sm text-content-500">{lang?.listen || 'Слушать'}</span>
                </div>


                <div className="flex flex-col items-center justify-center">
                  <button
                    type="button"
                    disabled={!isAuthenticated}
                    onClick={() => void likeTrack()}
                    className={cn(
                      'flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-900/20 shadow duration-300',
                      isAuthenticated ? 'cursor-pointer hover:bg-zinc-700 active:scale-95' : 'cursor-not-allowed opacity-30',
                    )}
                  >
                    <Icon name={isLiked ? 'IC-heart-filled' : 'IC-heart'} className="inline fill-current h-10 w-10" />
                  </button>
                  <span className="text-sm text-content-500">{lang?.favorites || 'Избранное'}</span>
                </div>
              </div>
            </div>
          </div>

          {isSimilarLoading || (similarTracks && similarTracks.length > 0) ? (
            <div className="w-full max-w-screen-2xl mt-6">
              <TrackCollectionPanel
                collectionId={`Track_${trackId}`}
                currentCollectionId={currentSongId ? `Track_${trackId}` : ''}
                isAuthenticated={isAuthenticated}
                isLoading={isSimilarLoading}
                isPlaying={isPlaying && Boolean(currentSongId)}
                buttonVisible={false}
                titleClickable={false}
                title={lang?.similar || 'Похожее'}
                tracks={similarTracks}
                onRenderTrack={(t, index) => (
                  <PulseTrackRow
                    currentSongId={currentSongId}
                    isAuthenticated={isAuthenticated}
                    onAddToPlaylist={(id) => openAddToPlaylist(toNumber(id))}
                    onCopyTrackLink={copyTrackLink}
                    onOpenArtist={(id) => router.push(`/pulse/artist/${id}`)}
                    onPlayTrack={(clickedTrack) => {
                      if (clickedTrack.sid) void playTrack(toNumber(clickedTrack.sid));
                    }}
                    onQueueTrackNext={playNextTrack}
                    onReportTrack={reportTrack}
                    track={t}
                    trackIndex={index}
                    user={user}
                    userCountry={userCountry}
                  />
                )}
              />
            </div>
          ) : null}
        </>
      ) : null}

      {shareModal}
      <ReportModal
        isOpen={isReportModalOpen}
        onClose={closeReportModal}
        onReport={handleTrackReport}
        reasons={buildPulseTrackReportReasons(lang)}
        title={lang?.report || 'Пожаловаться'}
      />
      {isArtistsOpen ? (
        <PulseArtistsModal artistIds={artistIds} isOpen onClose={() => setIsArtistsOpen(false)} onOpenArtist={openArtist} />
      ) : null}

      <PulseLegalFooter className="mt-3" />
    </div>
  );
}
