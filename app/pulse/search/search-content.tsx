'use client';

import ZippyEmptyState from '../../components/zippy-empty-state';
import { pulsePlaylistHref } from '../playlist/playlist-model';

import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import ErrorState from '../../components/error-state';
import ReportModal from '../../components/report-modal';
import { useAuth } from '../../context/AuthContext';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePulseNote } from '../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../hooks/use-pulse-track-report';
import { useRequireAuth } from '../../hooks/use-require-auth';
import { AncialAPI } from '../../lib/api-v2';
import { registerResolvedExternalId } from '../player/external-track-ids';
import { buildPulseTrackReportReasons } from '../../lib/report-reasons';
import { useUserCountry } from '../../lib/user-geo';
import PulseUploadTrackModal, { PulseDeleteTrackModal } from '../pulse-upload-track-modal';
import { PulseHeader } from '../pulse-header';
import { usePulseHeaderSearch } from '../pulse-search-shell';
import { readPulseJsonCache, writePulseJsonCache } from '../pulse-cache';
import {
  PulseArtistTile,
  PulsePlaylistTile,
  PulseScrollSection,
  PulseSectionHeader,
  PulseTrackRow,
  cn,
  normalizeText,
  toNumber,
  type PulseArtistCardData,
  type PulsePlaylistCardData,
  type PulseTrack,
} from '../pulse-components';
import { usePulseTrackShare } from '../../hooks/use-pulse-track-share';
import { savePulseSearchQuery } from './search-history';

type PulseSearchResponse = {
  artists?: PulseArtistCardData[] | null;
  playlists?: PulsePlaylistCardData[] | null;
  tracks?: PulseTrack[] | null;
};


function getPulseSearchCacheKey(query: string) {
  return `pulse_search:${encodeURIComponent(query || '__empty__')}`;
}

function isGenlistPlaylist(card: PulsePlaylistCardData) {
  return String(card.type ?? '') === '4';
}

function getCardPlayableId(card: PulsePlaylistCardData) {
  return isGenlistPlaylist(card)
    ? normalizeText(card.genlist)
    : normalizeText(String(card.id ?? ''));
}


export default function PulseSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSearchValue = searchParams.get('q') ?? '';
  const urlQuery = normalizeText(urlSearchValue);
  const [query, setQuery] = useState(urlQuery);
  const [searchOutcome, setSearchOutcome] = useState<{ query: string; failed: boolean } | null>(null);
  const resultQuery = searchOutcome?.query ?? urlQuery;
  const loading = searchOutcome?.query !== query;
  const failed = !loading && searchOutcome?.failed === true;
  const { isAuthenticated, lang, user } = useAuth();
  const {
    currentCollectionId,
    currentSongId,
    isPlaying,
    openAddToPlaylist,
    playGenlist,
    playNextTrack,
    playPlaylist,
    playTrack,
  } = usePulsePlayer();

  const [artists, setArtists] = useState<PulseArtistCardData[]>([]);
  const artistsScrollRef = useDragScroll({ speed: 2 });
  const playlistsScrollRef = useDragScroll({ speed: 2 });
  const [playlists, setPlaylists] = useState<PulsePlaylistCardData[]>([]);
  const [searchReloadToken, setSearchReloadToken] = useState(0);
  const { searchValue: sharedSearchValue, setSearchValue: setSharedSearchValue, hasSharedHeader } = usePulseHeaderSearch();
  const [localSearchValue, setLocalSearchValue] = useState(urlSearchValue);
  const searchValue = hasSharedHeader ? sharedSearchValue : localSearchValue;
  const setSearchValue = hasSharedHeader ? setSharedSearchValue : setLocalSearchValue;
  const lastUrlSearchRef = useRef(urlSearchValue);
  const [trackToDelete, setTrackToDelete] = useState<PulseTrack | null>(null);
  const [trackToEdit, setTrackToEdit] = useState<PulseTrack | null>(null);
  const [tracks, setTracks] = useState<PulseTrack[]>([]);

  const userCountry = useUserCountry();

  const showPulseNote = usePulseNote();
  const requireAuth = useRequireAuth(showPulseNote);

  useEffect(() => {
    if (lastUrlSearchRef.current === urlSearchValue) return;
    lastUrlSearchRef.current = urlSearchValue;
    if (!hasSharedHeader) {
      // Синхронизация при навигации назад и вперёд (при общем хедере этим управляет PulseSearchShell).
      setSearchValue(urlSearchValue);
    }
    setQuery(urlQuery);
  }, [hasSharedHeader, setSearchValue, urlQuery, urlSearchValue]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = normalizeText(searchValue);
      setQuery(next);
      savePulseSearchQuery(searchValue);
      // Тихо синхронизируем ?q= в адресной строке без router.push, чтобы не дёргать рендер и не затирать ввод.
      if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/pulse/search') {
        const params = new URLSearchParams(window.location.search);
        if (next) params.set('q', next);
        else params.delete('q');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
        if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
          window.history.replaceState(window.history.state, '', nextUrl);
        }
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchValue]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const searchCacheKey = getPulseSearchCacheKey(query);
    const cachedSearch = readPulseJsonCache<PulseSearchResponse>(searchCacheKey);

    const showResult = (result: PulseSearchResponse) => {
      setArtists(Array.isArray(result.artists) ? result.artists : []);
      setPlaylists(Array.isArray(result.playlists) ? result.playlists : []);
      setTracks(Array.isArray(result.tracks) ? result.tracks : []);
      setSearchOutcome({ query, failed: false });
    };

    const runSearch = async () => {
      if (cachedSearch) showResult(cachedSearch);
      try {
        const result = await AncialAPI.pulseSearch<PulseSearchResponse>(query, undefined, { signal });
        if (signal.aborted) return;
        writePulseJsonCache(searchCacheKey, result);
        showResult(result);
      } catch (error) {
        if (signal.aborted || cachedSearch) return;
        console.error('Pulse search failed', error);
        setSearchOutcome({ query, failed: true });
      }
    };

    void runSearch();

    return () => {
      controller.abort();
    };
  }, [query, searchReloadToken]);

  const playPlaylistCard = useCallback((card: PulsePlaylistCardData) => {
    const playableId = getCardPlayableId(card);
    if (!playableId) return;

    if (isGenlistPlaylist(card)) {
      void playGenlist(playableId);
      return;
    }

    void playPlaylist(playableId);
  }, [playGenlist, playPlaylist]);

  const getResolvedId = useCallback(async (idValue: number | string | null | undefined): Promise<number> => {
    const rawId = String(idValue ?? '').trim();
    if (!rawId) return 0;
    const num = toNumber(rawId);
    if (num > 0) return num;
    if (rawId.startsWith('ext_')) {
      try {
        const res = await AncialAPI.pulseGetTrack<{ track?: { id?: number | string } }>(rawId);
        if (res?.track?.id) {
          const resolvedId = toNumber(res.track.id);
          registerResolvedExternalId(rawId, resolvedId);
          return resolvedId;
        }
      } catch {
        return 0;
      }
    }
    return 0;
  }, []);

  const { copyTrackLink, shareModal } = usePulseTrackShare(showPulseNote, getResolvedId);

  const openAddTrackToPlaylist = useCallback((trackId: number | string) => {
    if (!requireAuth(lang?.logintoaddtoplaylists || 'Войдите, чтобы добавлять треки в плейлисты')) return;

    openAddToPlaylist(trackId);
  }, [lang, openAddToPlaylist, requireAuth]);

  const refreshSearchAfterMutation = useCallback(() => {
    writePulseJsonCache(getPulseSearchCacheKey(resultQuery), {
      artists,
      playlists,
      tracks,
    });
    setSearchReloadToken((token) => token + 1);
  }, [artists, playlists, resultQuery, tracks]);

  const {
    closeReportModal,
    handleTrackReport,
    isReportModalOpen,
    reportTrack,
  } = usePulseTrackReport<PulseTrack>(showPulseNote, getResolvedId);


  const openEditTrack = useCallback((track: PulseTrack) => {
    setTrackToEdit(track);
  }, []);

  const closeEditTrack = useCallback(() => {
    setTrackToEdit(null);
  }, []);

  const openDeleteTrack = useCallback((track: PulseTrack) => {
    setTrackToDelete(track);
  }, []);

  const empty = !loading && !failed && !artists.length && !playlists.length && !tracks.length;

  const submitSearch = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(`/pulse/search?q=${encodeURIComponent(searchValue)}`);
  }, [router, searchValue]);

  const openSearchResult = useCallback((href: string) => {
    savePulseSearchQuery(searchValue);
    router.push(href);
  }, [router, searchValue]);

  const sectionHeader = (text: string, href: string) => (
    <PulseSectionHeader allLabel={lang?.all || 'Все'} onAll={() => openSearchResult(href)} title={text} />
  );

  return (
    <div className={cn('relative isolate flex flex-col items-center justify-center gap-3 bg-black pb-64', hasSharedHeader && 'pt-3')}>
      {!hasSharedHeader ? (
        <PulseHeader
          autoFocusSearch={searchParams.get('focus') === '1'}
          isAuthenticated={isAuthenticated}
          lang={lang}
          onLogoClick={() => router.push('/pulse')}
          onOpenMyPulse={() => router.push('/pulse/my')}
          onSubmitSearch={submitSearch}
          searchValue={searchValue}
          setSearchValue={setSearchValue}
          placeholder={lang?.pulse_search || 'Поиск'}
          hideProfileOnMobile
        />
      ) : null}

      <div className="relative flex flex-col gap-3 items-center w-full max-w-screen-2xl" style={{ zIndex: 19 }}>
        {loading ? (
          <div className="flex flex-col gap-3 px-3 lg:px-0 animate-pulse w-full">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 rounded-2xl w-full">
                <div className="h-16 w-16 shrink-0 rounded-2xl bg-zinc-800" />
                <div className="flex flex-grow flex-col gap-2 w-full">
                  <div className="h-4 w-2/3 rounded-full bg-zinc-800" />
                  <div className="h-3 w-1/3 rounded-full bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {!loading && !failed && artists.length ? (
          <>
            {sectionHeader(lang?.artists || 'Артисты', `/pulse/search/artists?q=${encodeURIComponent(resultQuery)}`)}
            <PulseScrollSection scrollRef={artistsScrollRef}>
              {artists.map((artist) => (
                <PulseArtistTile
                  artist={artist}
                  key={`search-artist-${artist.id ?? artist.name}`}
                  onOpen={() => openSearchResult(`/pulse/artist/${encodeURIComponent(normalizeText(String(artist.id ?? '0')) || '0')}`)}
                />
              ))}
            </PulseScrollSection>
          </>
        ) : null}

        {!loading && !failed && playlists.length ? (
          <>
            {sectionHeader(lang?.playlists || 'Плейлисты', `/pulse/search/playlists?q=${encodeURIComponent(resultQuery)}`)}
            <PulseScrollSection scrollRef={playlistsScrollRef}>
              {playlists.map((card) => {
                const playableId = getCardPlayableId(card);
                return (
                  <PulsePlaylistTile
                    card={card}
                    isPlaying={Boolean(playableId && currentCollectionId === playableId && isPlaying)}
                    key={`search-playlist-${card.id ?? card.genlist ?? card.name}`}
                    onOpen={() => openSearchResult(pulsePlaylistHref(card.id))}
                    onPlay={() => playPlaylistCard(card)}
                    showAlbumArtist={false}
                  />
                );
              })}
            </PulseScrollSection>
          </>
        ) : null}

        {!loading && !failed && tracks.length ? (
          <>
            {sectionHeader(lang?.tracks || 'Треки', `/pulse/search/tracks?q=${encodeURIComponent(resultQuery)}`)}
            <div className="flex h-full w-full flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
              {tracks.map((track, index) => (
                <PulseTrackRow
                  currentSongId={currentSongId}
                  isAuthenticated={isAuthenticated}
                  key={`search-track-${track.sid ?? index}`}
                  onAddToPlaylist={openAddTrackToPlaylist}
                  onCopyTrackLink={copyTrackLink}
                  onDeleteTrack={openDeleteTrack}
                  onEditTrack={openEditTrack}
                  onOpenArtist={(artistId) => openSearchResult(`/pulse/artist/${encodeURIComponent(artistId)}`)}
                  onPlayTrack={(nextTrack) => {
                    void playTrack(nextTrack.sid ?? 0);
                  }}
                  onQueueTrackNext={(trackId) => playNextTrack(trackId)}
                  onReportTrack={reportTrack}
                  track={track}
                  trackIndex={index}
                  user={user}
                  userCountry={userCountry}
                />
              ))}
            </div>
          </>
        ) : null}

        {failed ? (
          <ErrorState variant="inline" onRetry={() => {
            setSearchOutcome(null);
            setSearchReloadToken((token) => token + 1);
          }} />
        ) : null}

        {empty ? (
          <ZippyEmptyState
            image="/img/zippy/zippy-nomusic.webp"
            title={lang?.noposts || 'Ничего не найдено'}
            description={lang?.nopostsdesc || 'Попробуйте другой запрос'}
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
        onClose={closeEditTrack}
        onUploaded={refreshSearchAfterMutation}
        showNote={showPulseNote}
        track={trackToEdit}
      />
      <PulseDeleteTrackModal
        isOpen={Boolean(trackToDelete)}
        onClose={() => setTrackToDelete(null)}
        onDeleted={refreshSearchAfterMutation}
        showNote={showPulseNote}
        track={trackToDelete}
      />
    </div>
  );
}
