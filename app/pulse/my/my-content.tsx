'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

import ReportModal from '../../components/report-modal';
import { useAuth } from '../../context/AuthContext';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { useDragScroll } from '../../hooks/useDragScroll';
import { usePulseNote } from '../../hooks/use-pulse-note';
import { usePulseTrackReport } from '../../hooks/use-pulse-track-report';
import { usePulseTrackShare } from '../../hooks/use-pulse-track-share';
import { useRequireAuth } from '../../hooks/use-require-auth';
import { buildPulseTrackReportReasons } from '../../lib/report-reasons';
import { useUserCountry } from '../../lib/user-geo';
import { registerResolvedExternalId } from '../player/external-track-ids';
import PulseUploadTrackModal, { PulseDeleteTrackModal } from '../pulse-upload-track-modal';
import { AncialAPI } from '../../lib/api-v2';
import { formatDayLabel } from '../../lib/format-day-label';
import { readPulseJsonCache, removePulseCache, writePulseJsonCache } from '../pulse-cache';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../pulse-image';
import { resolvePulsePlaylistTitle } from '../playlist/playlist-model';
import {
  DEFAULT_TRACK_IMAGE,
  PulseLogo,
  PulsePlaylistTile,
  PulsePlaylistTileSkeleton,
  PulseScrollSection,
  PulseTrackRow,
  cn,
  decodeHtmlEntities,
  getImageUrl,
  normalizeText,
  toNumber,
  type PulsePlaylistCardData,
  type PulseTrack,
} from '../pulse-components';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';

type PulseLibraryResponse = {
  favorite_playlist?: PulsePlaylistCardData | null;
  playlists?: PulsePlaylistCardData[] | null;
};

type PulseHistoryItem = {
  HTYPE?: number | string | null;
  artist?: string | null;
  date?: string | null;
  explicit?: boolean | number | string | null;
  id?: number | string | null;
  img?: string | null;
  name?: string | null;
};

type PulseHistoryResponse = {
  history?: PulseHistoryItem[] | null;
};

const LIBRARY_CACHE_KEY = 'pulse_library';
const HISTORY_CACHE_KEY = 'pulse_history';

function getLibraryItems(data: PulseLibraryResponse | null) {
  const items: PulsePlaylistCardData[] = [];

  if (data?.favorite_playlist) {
    items.push(data.favorite_playlist);
  }

  if (Array.isArray(data?.playlists)) {
    items.push(...data.playlists);
  }

  return items;
}

function isGenlistPlaylist(card: PulsePlaylistCardData) {
  return String(card.type ?? '') === '4';
}

function getCardPlayableId(card: PulsePlaylistCardData) {
  return isGenlistPlaylist(card)
    ? normalizeText(card.genlist)
    : normalizeText(String(card.id ?? ''));
}

/** Трек истории в формате строки трека (как в поиске и плейлистах). */
function historyItemToTrack(item: PulseHistoryItem): PulseTrack {
  return {
    sid: item.id,
    title: item.name,
    artist: item.artist,
    explicit: item.explicit,
    artwork: item.img ? [{ src: item.img }] : [],
    // История не отдаёт статус — трек уже играл, значит доступен (иначе строка показывает «Трек недоступен»).
    status: 1,
  };
}

function PulseHistoryRow({
  item,
  lang,
  onOpenPlaylist,
  onPlayTrack,
}: {
  item: PulseHistoryItem;
  lang?: Record<string, string> | null;
  onOpenPlaylist: () => void;
  onPlayTrack: () => void;
}) {
  const isTrack = String(item.HTYPE ?? '') === '1';
  const imageUrl = getImageUrl(item.img, DEFAULT_TRACK_IMAGE);
  const title = isTrack
    ? (decodeHtmlEntities(item.name) || (lang?.untitled || 'Без названия'))
    : resolvePulsePlaylistTitle(item, lang);
  const artist = decodeHtmlEntities(item.artist) || 'Pulse';
  const explicit = item.explicit === true || String(item.explicit ?? '') === '1';

  return (
    <button
      type="button"
      onClick={isTrack ? onPlayTrack : onOpenPlaylist}
      className="group flex w-full cursor-pointer items-center gap-3 rounded-3xl text-left duration-300 hover:bg-zinc-800 hover:pr-3 active:scale-[0.99]"
    >
      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl">
        <PulseCoverImage
          alt={title}
          sizes={PULSE_COVER_IMAGE_SIZES.trackRow}
          src={imageUrl}
        />
      </div>
      <div className="min-w-0 flex-grow">
        <span className="flex items-center gap-3 truncate text-sm font-medium text-white md:text-base lg:text-lg">
          <span className="truncate">{title}</span>
          {explicit ? (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-3xl bg-zinc-800/60 p-1 text-xs text-white">
              E
            </span>
          ) : null}
        </span>
        <span className="block truncate text-xs text-zinc-300 lg:text-sm">{artist}</span>
      </div>
    </button>
  );
}

/** Подпись дня для разделителя истории: «Сегодня», «Вчера» или «5 октября 2026» (как в чатах); не дата — как есть. */
function historyDayLabel(rawDate: string | null | undefined, lang: Record<string, string> | null | undefined) {
  const text = decodeHtmlEntities(rawDate);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return text;
  return formatDayLabel(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])), lang ?? null);
}

export default function PulseMyContent() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, lang, user } = useAuth();
  const {
    currentCollectionId,
    isPlaying,
    playGenlist,
    playPlaylist,
    currentSongId,
    openAddToPlaylist,
    playNextTrack,
    playTrack,
  } = usePulsePlayer();

  const [library, setLibrary] = useState<PulseLibraryResponse | null>(() => readPulseJsonCache<PulseLibraryResponse>(LIBRARY_CACHE_KEY));
  const libraryScrollRef = useDragScroll({ speed: 2 });
  const [history, setHistory] = useState<PulseHistoryItem[] | null>(() => readPulseJsonCache<PulseHistoryResponse>(HISTORY_CACHE_KEY)?.history ?? null);
  const [libraryLoading, setLibraryLoading] = useState(!library);
  const [historyLoading, setHistoryLoading] = useState(!history);

  const libraryItems = useMemo(() => getLibraryItems(library), [library]);

  const showPulseNote = usePulseNote();
  const requireAuth = useRequireAuth(showPulseNote);
  const userCountry = useUserCountry();
  const [trackToDelete, setTrackToDelete] = useState<PulseTrack | null>(null);
  const [trackToEdit, setTrackToEdit] = useState<PulseTrack | null>(null);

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
  const { closeReportModal, handleTrackReport, isReportModalOpen, reportTrack } = usePulseTrackReport<PulseTrack>(showPulseNote, getResolvedId);
  const openAddTrackToPlaylist = useCallback((trackId: number | string) => {
    if (!requireAuth(lang?.logintoaddtoplaylists || 'Войдите, чтобы добавлять треки в плейлисты')) return;
    openAddToPlaylist(trackId);
  }, [lang, openAddToPlaylist, requireAuth]);

  useEffect(() => {
    if (authLoading) return;

    if (!isAuthenticated) {
      router.replace('/login?backurl=/pulse/');
      return;
    }

    let cancelled = false;

    void AncialAPI.pulseGetLibrary<PulseLibraryResponse>('my')
      .then((result) => {
        if (cancelled) return;

        const nextItems = getLibraryItems(result);
        if (nextItems.length) {
          writePulseJsonCache(LIBRARY_CACHE_KEY, result);
          setLibrary(result);
        } else {
          removePulseCache(LIBRARY_CACHE_KEY);
          setLibrary(null);
        }
      })
      .catch(() => {
        // При ошибке сети (офлайн) сохраняем кэшированную библиотеку
      })
      .finally(() => {
        if (!cancelled) setLibraryLoading(false);
      });

    void AncialAPI.pulseGetLibrary<PulseHistoryResponse>('history')
      .then((result) => {
        if (cancelled) return;

        const nextHistory = Array.isArray(result.history) ? result.history : [];
        if (nextHistory.length) {
          writePulseJsonCache(HISTORY_CACHE_KEY, { history: nextHistory });
          setHistory(nextHistory);
        } else {
          removePulseCache(HISTORY_CACHE_KEY);
          setHistory([]);
        }
      })
      .catch(() => {
        // При ошибке сети (офлайн) сохраняем кэшированную историю
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, router]);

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
    const id = normalizeText(String(card.id ?? '0')) || '0';
    router.push(`/pulse/playlist/${encodeURIComponent(id)}`);
  }, [router]);

  const deleteHistory = useCallback(async () => {
    try {
      const response = await AncialAPI.pulseTrackAction<{ message?: string }>('clear_history', 0);
      const result = response.message || '';

      if (result === 'CL') {
        removePulseCache(HISTORY_CACHE_KEY);
        setHistory([]);
        showPulseNote(lang?.history_cleared || 'История очищена!', 'success');
      }
    } catch {
      showPulseNote(lang?.pulse_error_happened || 'Произошла ошибка =(', 'error');
    }
  }, [lang, showPulseNote]);

  const isEmpty = !libraryLoading && !historyLoading && !libraryItems.length && !history?.length;

  return (
    <div className="flex flex-col items-center justify-center gap-3 pb-64 duration-300">
      <div className="sticky top-0 z-20 flex w-full items-center justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3">
        <div className="flex w-full max-w-screen-2xl items-center px-3 lg:px-0">
          <Link
            href="/pulse"
            className="flex w-fit cursor-pointer items-center gap-3 duration-300 hover:opacity-80 active:scale-95"
          >
            <div className="hidden lg:block">
              <Icon name="IC-chevron-left" className="inline fill-current h-8 w-8" />
            </div>
            <PulseLogo className="w-32 md:w-48" />
          </Link>
          <div className="flex-grow" />
          <Link
            href="/pulse/create"
            className="cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-900/20 p-1 duration-300 hover:bg-zinc-700 active:scale-95 block"
            aria-label="Pulse Creators"
          >
            <PulseCreatorsLogo />
          </Link>
        </div>
      </div>

      <div className="flex w-full max-w-screen-2xl flex-col gap-3">
        <div className="flex flex-col items-center justify-center gap-3 px-3 duration-300 lg:flex-row lg:justify-start lg:px-0" style={{ zIndex: 10 }}>
          <div className="relative flex h-48 w-48 shrink-0 rounded-full border border-zinc-600/30 shadow lg:h-64 lg:w-64">
            {user?.img ? (
              <>
                <AppImage width={256} height={256} skeleton={false} className="cover-glow h-48 w-48 rounded-full object-cover blur-xl lg:h-64 lg:w-64" src={user.img} alt="" />
                <AppImage width={256} height={256} className="absolute inset-x-0 z-[9] h-48 w-48 rounded-full object-cover lg:h-64 lg:w-64" src={user.img} alt={decodeHtmlEntities(`${user?.fname ?? ''} ${user?.lname ?? ''}`)} />
              </>
            ) : (
              <>
                <div className="cover-glow h-48 w-48 animate-pulse rounded-full bg-zinc-800 blur-xl lg:h-64 lg:w-64" />
                <div className="absolute inset-x-0 z-[9] h-48 w-48 animate-pulse rounded-full bg-zinc-800 lg:h-64 lg:w-64" />
              </>
            )}
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 text-center lg:text-left">
              <span className="text-2xl font-bold text-zinc-100 md:text-4xl lg:text-7xl">
                {decodeHtmlEntities(`${user?.fname ?? ''} ${user?.lname ?? ''}`) || user?.username || 'Pulse'}
              </span>
              <span className="text-base text-zinc-300 md:text-lg lg:text-xl">{lang?.myuserhello || 'Рады видеть вас снова'}</span>
            </div>
          </div>
        </div>

        <div className="flex w-full flex-col gap-3">
          <div className={cn('flex w-full items-center justify-center gap-3 px-3 lg:px-0', !libraryItems.length && !libraryLoading && 'hidden')}>
            <span className="cutetext flex-grow text-2xl font-black lg:text-3xl xl:text-4xl">{lang?.mylibrary || 'Моя библиотека'}</span>
            <Link
              href="/pulse/library"
              className="flex shrink-0 cursor-pointer items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900/20 px-3 py-1.5 text-zinc-300 shadow duration-300 hover:bg-zinc-700 hover:text-white active:scale-95"
            >
              <Icon name="IC-chevron-right" className="inline fill-current h-5 w-5" />
              <span>{lang?.all || 'Все'}</span>
            </Link>
          </div>

          <PulseScrollSection
            scrollRef={libraryScrollRef}
            wrapperClassName={cn(!libraryItems.length && !libraryLoading && 'hidden')}
          >
            <div className="flex flex-row flex-nowrap gap-3">
              {libraryLoading && !libraryItems.length ? Array.from({ length: 6 }).map((_, index) => <PulsePlaylistTileSkeleton key={index} />) : null}
              {libraryItems.map((card) => {
                const playableId = getCardPlayableId(card);
                return (
                  <PulsePlaylistTile
                    card={card}
                    isPlaying={Boolean(playableId && currentCollectionId === playableId && isPlaying)}
                    key={`my-library-${card.id ?? card.genlist ?? card.name}`}
                    onOpen={() => openPlaylistCard(card)}
                    onPlay={() => playPlaylistCard(card)}
                  />
                );
              })}
            </div>
          </PulseScrollSection>

          <div className={cn('flex w-full items-center justify-center gap-3 px-3 lg:px-0', !history?.length && !historyLoading && 'hidden')}>
            <span className="cutetext flex-grow text-2xl font-black lg:text-3xl xl:text-4xl">{lang?.mylistened || 'Вы слушали'}</span>
            <button
              type="button"
              onClick={() => void deleteHistory()}
              className="flex shrink-0 cursor-pointer items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900/20 px-3 py-1.5 text-zinc-300 shadow duration-300 hover:bg-zinc-700 hover:text-white active:scale-95"
            >
              {lang?.clear || 'Очистить'}
            </button>
          </div>

          <div className={cn('flex h-full w-full flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 duration-300', !history?.length && !historyLoading && 'hidden')}>
            {historyLoading && !history?.length ? (
              <div className="flex flex-col gap-3 animate-pulse">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-3 rounded-3xl">
                    <div className="h-16 w-16 shrink-0 rounded-2xl bg-zinc-800" />
                    <div className="flex flex-grow flex-col gap-3">
                      <div className="h-4 w-2/3 rounded-full bg-zinc-800" />
                      <div className="h-3 w-1/3 rounded-full bg-zinc-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {history?.length ? (
              <div className={cn('flex flex-col gap-3', historyLoading && 'opacity-70')}>
                {history.map((item, index) => (
                  <Fragment key={`history-${item.HTYPE}-${item.id}-${index}`}>
                    {index === 0 || history[index - 1].date !== item.date ? (
                      <span className="mt-3 text-lg font-semibold text-zinc-400 first:mt-0 lg:text-xl">
                        {historyDayLabel(item.date, lang)}
                      </span>
                    ) : null}
                  {String(item.HTYPE ?? '') === '1' ? (
                    <PulseTrackRow
                      currentSongId={currentSongId}
                      isAuthenticated={isAuthenticated}
                      onAddToPlaylist={openAddTrackToPlaylist}
                      onCopyTrackLink={copyTrackLink}
                      onDeleteTrack={setTrackToDelete}
                      onEditTrack={setTrackToEdit}
                      onOpenArtist={(artistId) => router.push(`/pulse/artist/${encodeURIComponent(artistId)}`)}
                      onPlayTrack={(nextTrack) => {
                        if (!toNumber(nextTrack.sid)) {
                          showPulseNote(lang?.pulse_unknown_song || 'Неизвестная песня...', 'error');
                          return;
                        }
                        void playTrack(nextTrack.sid ?? 0);
                      }}
                      onQueueTrackNext={(trackId) => playNextTrack(trackId)}
                      onReportTrack={reportTrack}
                      track={historyItemToTrack(item)}
                      trackIndex={index}
                      user={user}
                      userCountry={userCountry}
                    />
                  ) : (
                    <PulseHistoryRow
                      item={item}
                      lang={lang}
                      onOpenPlaylist={() => router.push(`/pulse/playlist/${encodeURIComponent(normalizeText(String(item.id ?? '0')) || '0')}`)}
                      onPlayTrack={() => undefined}
                    />
                  )}
                  </Fragment>
                ))}
              </div>
            ) : null}
          </div>

          {isEmpty ? (
            <div className="flex w-full flex-col items-center justify-center gap-1 text-center">
              <PulseLogo className="w-48" />
              <span className="text-xl text-zinc-300">{lang?.emptytopic || 'Пусто'}</span>
              <span className="text-lg text-zinc-500">{lang?.nopostsdesc || 'Здесь пока ничего нет'}</span>
            </div>
          ) : null}
        </div>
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
        onUploaded={() => undefined}
        showNote={showPulseNote}
        track={trackToEdit}
      />
      <PulseDeleteTrackModal
        isOpen={Boolean(trackToDelete)}
        onClose={() => setTrackToDelete(null)}
        onDeleted={() => undefined}
        showNote={showPulseNote}
        track={trackToDelete}
      />
    </div>
  );
}

function PulseCreatorsLogo() {
  return (
    <AppImage width={190} height={32} src="/img/logos/creators.svg" alt="Pulse Creators Logo" className={cn('h-6 w-auto lg:h-8')} />
  );
}
