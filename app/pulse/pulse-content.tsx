'use client';

import ZippyEmptyState from '../components/zippy-empty-state';
import { PlatformRouteAction } from '../components/platform-route-action';

import { usePulsePageTint } from './player/use-pulse-tint';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import ReportModal from '../components/report-modal';
import { useAuth } from '../context/AuthContext';
import { DOWNLOADS_COLLECTION_ID, usePulsePlayer } from '../context/PulsePlayerContext';
import { useDragScroll } from '../hooks/useDragScroll';
import { usePulseNote } from '../hooks/use-pulse-note';
import { usePulseTrackReport } from '../hooks/use-pulse-track-report';
import { useRequireAuth } from '../hooks/use-require-auth';
import { AncialAPI } from '../lib/api-v2';
import { registerResolvedExternalId } from './player/external-track-ids';
import { cache } from '../lib/cache.ts';
import { buildPulseTrackReportReasons } from '../lib/report-reasons';
import {
  cn,
  decodeHtmlEntities,
  DEFAULT_ARTIST_IMAGE,
  DEFAULT_TRACK_IMAGE,
  getArtistIds,
  getImageUrl,
  PulseLegalFooter,
  PulseLogo,
  PulsePlaylistTile,
  PulsePlaylistTileSkeleton,
  PulseScrollSection,
  PulseSectionHeader,
  PulseSectionTitle,
  PulseTrackRow,
  normalizeText,
  toNumber,
  TrackCollectionPanel,
  type PulseShelf,
} from './pulse-components';
import PulseDailyRow from './daily/pulse-daily-row';
import PulseWaveCard from './wave/pulse-wave-card';
import { usePulseTrackShare } from '../hooks/use-pulse-track-share';
import {
  canManagePulseTrack,
  getPulseShelfTitle,
  getPulseTrackDropdownZIndex,
  pulsePlaylistHref,
  resolvePulsePlaylistTitle,
} from './playlist/playlist-model';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from './pulse-image';
import { usePulseFavoriteIds } from './player/use-pulse-favorite-ids';
import { isTrackDisliked } from './dislikes/dislike-utils';
import { usePulseDislikes } from './dislikes/use-pulse-dislikes';
import { getDownloadedAudioCount } from './player/offline-audio';
import { getPulseNavigationTarget } from './pulse-navigation';
import PulseUploadTrackModal, { PulseDeleteTrackModal } from './pulse-upload-track-modal';
import { PulseHeader } from './pulse-header';
import { usePulseHeaderSearch } from './pulse-search-shell';
import { useUserCountry } from '../lib/user-geo';
import type { UserPresence } from '../lib/presence';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { apiUrl } from '../lib/api-url';

type FriendListening = {
  presence: UserPresence;
  user: {
    fname?: string | null;
    id: number;
    img?: string | null;
    lname?: string | null;
    username?: string | null;
  };
};

const FRIENDS_LISTENING_REFRESH_MS = 60_000;
const FRIENDS_LISTENING_STALE_MS = 5 * 60_000;

type FriendsListeningCache = {
  userId: string;
  listeners: FriendListening[];
  signature: string;
  updatedAt: number;
};

let friendsListeningCache: FriendsListeningCache | null = null;

function friendsListeningSignature(listeners: FriendListening[]): string {
  return listeners
    .map((item) => {
      const meta = item.presence.activity_meta;
      const coListeners = meta?.listen_listeners?.map((listener) => listener.id).join(',') ?? '';
      return `${item.user.id}:${meta?.song_id ?? ''}:${meta?.title ?? ''}:${meta?.artist ?? ''}:${meta?.cover ?? ''}:${coListeners}`;
    })
    .join('|');
}

/** Плитка «Друзья слушают»: обложка трека запускает его, аватарка ведёт в профиль друга. */
/**
 * Плитка «Друзья слушают»: два действия без лишних кнопок — нажатие по аватарке открывает профиль,
 * нажатие по всей остальной плитке подключает к совместному прослушиванию.
 * Кнопка подключения лежит слоем под аватаркой: вложенные кнопки в разметке недопустимы.
 */
function FriendListeningTile({
  item,
  onListenAlong,
  onOpenProfile,
}: {
  item: FriendListening;
  onListenAlong: () => void;
  onOpenProfile: () => void;
}) {
  const { lang } = useAuth();
  const meta = item.presence.activity_meta;
  const friendName = decodeHtmlEntities([item.user.fname, item.user.lname].filter(Boolean).join(' ')) || item.user.username || '';
  const trackTitle = meta?.title || 'Pulse';
  const coListeners = (meta?.listen_listeners || []).slice(0, 3);

  return (
    <div className="group relative h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-zinc-600/30 shadow transition-[height,scale,transform,width] ease-[ease] duration-300 active:scale-95 lg:h-48 lg:w-48">
      <PulseCoverImage
        alt={trackTitle}
        className="transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-105"
        sizes={PULSE_COVER_IMAGE_SIZES.playlistTile}
        src={getImageUrl(meta?.cover, DEFAULT_TRACK_IMAGE)}
      />

      <button
        type="button"
        onClick={onListenAlong}
        title={`${lang?.listen_along || 'Слушать вместе'}: ${trackTitle}`}
        aria-label={`${lang?.listen_along || 'Слушать вместе'}: ${trackTitle}`}
        className="absolute inset-0 z-[1] cursor-pointer"
      />

      <button
        type="button"
        onClick={onOpenProfile}
        title={friendName}
        aria-label={friendName}
        className="absolute left-1.5 top-1.5 z-[3] h-10 w-10 cursor-pointer overflow-hidden rounded-full border border-zinc-600/30 shadow transition-transform ease-[ease] duration-300 active:scale-95"
      >
        <AppImage width={40} height={40} fallbackSrc="/img/placeholders/user.png" src={getImageUrl(item.user.img, '/img/placeholders/user.png')} alt="" className="h-full w-full object-cover" />
      </button>

      {/* Кто слушает вместе с ним: видно, что человек не один. */}
      {coListeners.length > 0 ? (
        <span className="pointer-events-none absolute right-1.5 top-1.5 z-[2] flex items-center">
          {coListeners.map((listener, index) => (
            <AppImage
              width={24}
              height={24}
              fallbackSrc="/img/placeholders/user.png"
              key={listener.id}
              src={getImageUrl(listener.img, '/img/placeholders/user.png')}
              alt=""
              className={cn('h-6 w-6 rounded-full object-cover ring-1 ring-black/60', index > 0 && '-ml-1.5')}
            />
          ))}
        </span>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] flex flex-col bg-gradient-to-t from-black via-black/90 to-transparent p-3 text-left">
        <span className="truncate text-sm font-medium text-white">{trackTitle}</span>
        <span className="truncate text-xs text-zinc-300">{friendName}</span>
      </div>
    </div>
  );
}

type PulseHomePlaylistCard = {
  artist?: string | null;
  creator?: string | null;
  desk?: string | null;
  genlist?: string | null;
  id?: number | string | null;
  img?: string | null;
  name?: string | null;
  type?: number | string | null;
};

type PulseHomeArtist = {
  desk?: string | null;
  id?: number | string | null;
  img?: string | null;
  name?: string | null;
  verify?: number | string | null;
};

type PulseTrackArtwork = {
  src?: string | null;
};

type PulseTrack = {
  album?: string | null;
  albumid?: number | string | null;
  artist?: string | null;
  artists_ids?: string[] | string | null;
  artwork?: PulseTrackArtwork[] | null;
  blockedin?: string[] | string | null;
  explicit?: boolean | number | string | null;
  lang?: string | null;
  listens?: number | string | null;
  mood?: string | null;
  sid?: number | string | null;
  src?: string | null;
  status?: number | string | null;
  title?: string | null;
  uploaded_by?: number | string | null;
};

type RecentlyListenedState = PulseHomePlaylistCard[] | 'empty' | null;
type HomeTrackCollectionId = 'New' | 'Top' | 'Your';



const HOME_CACHE_KEYS = {
  artists: 'pulse_home_artists',
  fromPulse: 'pulse_home_frompulse',
  listened: 'pulse_home_listened',
  newFromArtists: 'pulse_home_new_from_artists',
  nowListen: 'pulse_home_nowlisten',
  shelves: 'pulse_home_shelves',
  weLike: 'pulse_home_welike',
} as const;

const TRACK_CACHE_KEYS: Record<HomeTrackCollectionId, string> = {
  New: 'playlist_tracks_gid_New',
  Top: 'playlist_tracks_gid_Top',
  Your: 'playlist_tracks_gid_Your',
};

const FAVORITES_CACHE_KEY = 'pulse_fav_ids';
const EMPTY_MUSIC_IMAGE = '/img/zippy/zippy-nomusic.webp';

function readJsonCache<T>(key: string): T | null {
  return cache.get<T>(key, { category: 'pulse' });
}

function writeJsonCache(key: string, value: unknown) {
  cache.set(key, value, { category: 'pulse' });
}

function readListenedCache(): RecentlyListenedState {
  const cached = cache.get<unknown>(HOME_CACHE_KEYS.listened, { category: 'pulse', subcategory: 'listened' });
  if (cached === 'empty') return 'empty';
  return Array.isArray(cached) ? cached as PulseHomePlaylistCard[] : null;
}

function writeListenedCache(value: RecentlyListenedState) {
  cache.set(HOME_CACHE_KEYS.listened, value, { category: 'pulse', subcategory: 'listened' });
}



function isGenlistCard(card: PulseHomePlaylistCard) {
  return String(card.type ?? '') === '4';
}

function getPlayableCardId(card: PulseHomePlaylistCard) {
  return isGenlistCard(card)
    ? normalizeText(card.genlist)
    : normalizeText(String(card.id ?? ''));
}

function getArtistPath(artistId: number | string) {
  return `/pulse/artist/${encodeURIComponent(normalizeText(String(artistId)) || '0')}`;
}


function ArtistCardSkeleton() {
  return (
    <div className="h-32 w-32 shrink-0 overflow-hidden rounded-full border border-zinc-600/30 bg-zinc-800 shadow duration-300 animate-pulse lg:h-48 lg:w-48" />
  );
}

function ListenedPillSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('flex w-full items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-900/80 shadow', className)}>
      <div className="h-14 w-14 rounded-full bg-zinc-700/80 xl:h-16 xl:w-16 2xl:h-20 2xl:w-20" />
    </div>
  );
}

function PulseArtistCard({
  artist,
  onOpen,
}: {
  artist: PulseHomeArtist;
  onOpen: () => void;
}) {
  const { lang } = useAuth();
  const imageUrl = getImageUrl(artist.img, DEFAULT_ARTIST_IMAGE);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex shrink-0 cursor-pointer flex-col items-center justify-center transition-transform ease-[ease] duration-300 active:scale-95"
    >
      <div className="relative z-[2] h-32 w-32 overflow-hidden rounded-full opacity-0 blur-sm transition-[height,opacity,width] ease-[ease] duration-300 group-hover:opacity-100 lg:h-48 lg:w-48">
        <div className="h-full w-full bg-cover bg-center transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-110" style={{ backgroundImage: `url(${apiUrl(imageUrl)})` }} />
      </div>

      <div className="absolute top-0 z-[4] h-32 w-32 overflow-hidden rounded-full border border-zinc-600/30 shadow lg:h-48 lg:w-48">
        <AppImage width={192} height={192} src={imageUrl} fallbackSrc={DEFAULT_ARTIST_IMAGE} alt="" className="block h-full w-full object-cover transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-110" />
      </div>

      <span className="z-[1] flex max-w-32 items-center gap-1 truncate text-sm font-medium text-zinc-100 transition-[max-width,opacity,transform,translate] ease-[ease] duration-300 lg:-translate-y-24 lg:group-hover:translate-y-0 lg:max-w-48">
        <span className="truncate">{decodeHtmlEntities(artist.name) || (lang?.artist || 'Артист')}</span>
      </span>
    </button>
  );
}

function RecentlyListenedPill({
  card,
  className,
  isPlaying,
  onOpen,
  onPlay,
}: {
  card: PulseHomePlaylistCard;
  className?: string;
  isPlaying: boolean;
  onOpen: () => void;
  onPlay: () => void;
}) {
  const { lang } = useAuth();
  const title = resolvePulsePlaylistTitle(card, lang);
  return (
    <div className={cn('flex w-full items-center rounded-full border border-zinc-600/30 bg-zinc-900/80 shadow duration-300 hover:bg-zinc-700 active:scale-95', className)}>
      <button type="button" onClick={onPlay} className="relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-full xl:h-16 xl:w-16 2xl:h-20 2xl:w-20">
        <PulseCoverImage
          alt={title || 'Playlist cover'}
          className="rounded-full"
          sizes={PULSE_COVER_IMAGE_SIZES.playlistPill}
          src={getImageUrl(card.img, DEFAULT_TRACK_IMAGE)}
        />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/0 transition-colors ease-[ease] duration-300 hover:bg-black/20">
          <Icon name={isPlaying ? 'IC-pause' : 'IC-play'} className="inline fill-current h-7 w-7 opacity-0 transition-opacity ease-[ease] duration-300 hover:opacity-100" />
        </span>
      </button>

      <PlatformRouteAction href={pulsePlaylistHref(card.id)} onActivate={onOpen} className="flex min-w-0 flex-1 cursor-pointer items-center self-stretch pr-3 pl-1.5 text-left">
        <span className="block min-w-0 truncate text-base font-medium text-white lg:text-lg 2xl:text-xl">
          {title}
        </span>
      </PlatformRouteAction>
    </div>
  );
}

function OfflineDownloadsPill({
  className,
  isPlaying,
  lang,
  onPlay,
}: {
  className?: string;
  isPlaying: boolean;
  lang: Record<string, string> | null;
  onPlay: () => void;
}) {
  return (
    <div className={cn('flex w-full items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-900/80 shadow duration-300 hover:bg-zinc-700 active:scale-95', className)}>
      <button type="button" onClick={onPlay} className="relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-full xl:h-16 xl:w-16 2xl:h-20 2xl:w-20">
        <span className="flex h-full w-full items-center justify-center bg-zinc-800">
          <Icon name="IC-bookmark-filled" className="inline fill-current h-7 w-7" />
        </span>
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/0 transition-colors ease-[ease] duration-300 hover:bg-black/20">
          <Icon name={isPlaying ? 'IC-pause' : 'IC-play'} className="inline fill-current h-7 w-7 opacity-0 transition-opacity ease-[ease] duration-300 hover:opacity-100" />
        </span>
      </button>

      <button type="button" onClick={onPlay} className="min-w-0 flex-grow cursor-pointer text-left">
        <span className="block truncate text-base font-medium text-white lg:text-lg 2xl:text-xl">
          {lang?.subcategory_offline_audio || 'Скачанные треки (офлайн)'}
        </span>
      </button>
    </div>
  );
}

export default function PulseContent() {
  const router = useRouter();
  const { isAuthenticated, isLoading, lang, user } = useAuth();
  const {
    currentCollectionId,
    currentSongId,
    currentTrackObj,
    isPlaying,
    openAddToPlaylist,
    playDownloadedTracks,
    playGenlist,
    playNextTrack,
    playPlaylist,
    joinListenAlong,
  } = usePulsePlayer();
  const pageTint = usePulsePageTint(currentTrackObj);

  const friendsListeningScrollRef = useDragScroll({ speed: 2 });
  const userKey = user?.id != null ? String(user.id) : '';
  const [friendsListeningState, setFriendsListeningState] = useState<{ userId: string; listeners: FriendListening[] }>(() => (
    isAuthenticated && userKey && friendsListeningCache?.userId === userKey
      ? { userId: userKey, listeners: friendsListeningCache.listeners }
      : { userId: '', listeners: [] }
  ));
  const friendsListening = isAuthenticated && userKey && friendsListeningState.userId === userKey
    ? friendsListeningState.listeners
    : [];

  useEffect(() => {
    if (!isAuthenticated || !userKey) {
      friendsListeningCache = null;
      return;
    }
    let active = true;
    const cached = friendsListeningCache?.userId === userKey ? friendsListeningCache : null;
    const now = Date.now();
    const isFresh = Boolean(cached && now - cached.updatedAt < FRIENDS_LISTENING_REFRESH_MS);
    const isExpired = Boolean(cached && now - cached.updatedAt > FRIENDS_LISTENING_STALE_MS);

    let lastLoadedAt = cached && !isExpired ? cached.updatedAt : 0;

    const loadFriendsListening = () => AncialAPI.getFriendsListening<{ listeners?: FriendListening[] }>()
      .then((result) => {
        if (!active) return;
        const nextListeners = result?.listeners ?? [];
        const nextSignature = friendsListeningSignature(nextListeners);
        lastLoadedAt = Date.now();
        friendsListeningCache = {
          userId: userKey,
          listeners: nextListeners,
          signature: nextSignature,
          updatedAt: lastLoadedAt,
        };
        setFriendsListeningState((prev) => (
          prev.userId === userKey && friendsListeningSignature(prev.listeners) === nextSignature
            ? prev
            : { userId: userKey, listeners: nextListeners }
        ));
      })
      .catch(() => { });

    if (!isFresh) {
      void loadFriendsListening();
    }
    // Скрытая вкладка ничего не показывает — не опрашиваем; вернулись на экран — сразу освежаем.
    const timer = window.setInterval(() => {
      if (document.hidden || Date.now() - lastLoadedAt < FRIENDS_LISTENING_REFRESH_MS) return;
      void loadFriendsListening();
    }, FRIENDS_LISTENING_REFRESH_MS);
    const handleVisibility = () => {
      if (document.hidden || Date.now() - lastLoadedAt < FRIENDS_LISTENING_REFRESH_MS) return;
      void loadFriendsListening();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAuthenticated, userKey]);

  const fromPulseScrollRef = useDragScroll({ speed: 2 });
  const artistsScrollRef = useDragScroll({ speed: 2 });
  const newFromArtistsScrollRef = useDragScroll({ speed: 2 });
  const weLikeScrollRef = useDragScroll({ speed: 2 });
  const nowListenScrollRef = useDragScroll({ speed: 2 });

  const { searchValue: sharedSearchValue, setSearchValue: setSharedSearchValue, hasSharedHeader } = usePulseHeaderSearch();
  const [localSearchValue, setLocalSearchValue] = useState('');
  const searchValue = hasSharedHeader ? sharedSearchValue : localSearchValue;
  const setSearchValue = hasSharedHeader ? setSharedSearchValue : setLocalSearchValue;
  const [trackToDelete, setTrackToDelete] = useState<PulseTrack | null>(null);
  const [trackToEdit, setTrackToEdit] = useState<PulseTrack | null>(null);
  const [tracksReloadToken, setTracksReloadToken] = useState(0);
  const { replaceFavoriteIds } = usePulseFavoriteIds();
  const [listened, setListened] = useState<RecentlyListenedState>(() => readListenedCache());
  const [downloadedCount, setDownloadedCount] = useState(0);
  const [fromPulse, setFromPulse] = useState<PulseHomePlaylistCard[] | null>(() => readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.fromPulse));
  const [artists, setArtists] = useState<PulseHomeArtist[] | null>(() => readJsonCache<PulseHomeArtist[]>(HOME_CACHE_KEYS.artists));
  const [newFromArtists, setNewFromArtists] = useState<PulseHomePlaylistCard[]>(() => readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.newFromArtists) ?? []);
  const [weLike, setWeLike] = useState<PulseHomePlaylistCard[] | null>(() => readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.weLike));
  const [nowListen, setNowListen] = useState<PulseHomePlaylistCard[] | null>(() => readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.nowListen));
  const [shelves, setShelves] = useState<PulseShelf[] | null>(() => readJsonCache<PulseShelf[]>(HOME_CACHE_KEYS.shelves));
  const [topTracks, setTopTracks] = useState<PulseTrack[] | null>(() => readJsonCache<PulseTrack[]>(TRACK_CACHE_KEYS.Top));
  const [newTracks, setNewTracks] = useState<PulseTrack[] | null>(() => readJsonCache<PulseTrack[]>(TRACK_CACHE_KEYS.New));
  const [yourTracks, setYourTracks] = useState<PulseTrack[] | null>(() => readJsonCache<PulseTrack[]>(TRACK_CACHE_KEYS.Your));

  const guestYourPulseMessage = lang?.guestyourpulsemsg || 'Я не знаю кто ты... Создашь аккаунт?';

  // Страна пользователя: мгновенно из кэша, затем обновляем из GetCountry.php
  const userCountry = useUserCountry();

  const showPulseNote = usePulseNote();
  const requireAuth = useRequireAuth(showPulseNote);

  const openPulseSubpage = useCallback((path: string) => {
    const target = getPulseNavigationTarget(path);

    if (target.type === 'internal') {
      router.push(target.href);
      return;
    }

    window.location.assign(target.href);
  }, [router]);

  useEffect(() => {
    if (!searchValue.trim()) return;
    const timer = window.setTimeout(() => {
      router.push(`/pulse/search?q=${encodeURIComponent(searchValue)}`);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [router, searchValue]);

  const handleSearchSubmit = useCallback((event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    openPulseSubpage(`/pulse/search?q=${encodeURIComponent(searchValue)}`);
  }, [openPulseSubpage, searchValue]);

  const playPlaylistCard = useCallback((card: PulseHomePlaylistCard) => {
    const playableId = getPlayableCardId(card);
    if (!playableId) return;

    if (isGenlistCard(card)) {
      void playGenlist(playableId);
      return;
    }

    void playPlaylist(playableId);
  }, [playGenlist, playPlaylist]);

  const openPlaylistCard = useCallback((card: PulseHomePlaylistCard) => {
    openPulseSubpage(pulsePlaylistHref(card.id));
  }, [openPulseSubpage]);

  const openArtistPage = useCallback((artistId: number | string) => {
    openPulseSubpage(getArtistPath(artistId));
  }, [openPulseSubpage]);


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

  const queueTrackNext = useCallback(async (trackId: number | string) => {
    await playNextTrack(trackId);
  }, [playNextTrack]);

  const {
    closeReportModal,
    handleTrackReport,
    isReportModalOpen,
    reportTrack,
  } = usePulseTrackReport<PulseTrack>(showPulseNote, getResolvedId);

  const openAddTrackToPlaylist = useCallback((trackId: number | string) => {
    if (!requireAuth(lang?.logintoaddtoplaylists || 'Войдите, чтобы добавлять треки в плейлисты')) return;

    openAddToPlaylist(trackId);
  }, [lang, openAddToPlaylist, requireAuth]);

  const refreshHomeTracksAfterMutation = useCallback(() => {
    Object.values(TRACK_CACHE_KEYS).forEach((key) => cache.remove(key, { category: 'pulse', subcategory: 'tracks' }));

    setTracksReloadToken((token) => token + 1);
  }, []);

  const openEditTrack = useCallback((track: PulseTrack) => {
    setTrackToEdit(track);
  }, []);

  const closeEditTrack = useCallback(() => {
    setTrackToEdit(null);
  }, []);

  const openDeleteTrack = useCallback((track: PulseTrack) => {
    setTrackToDelete(track);
  }, []);

  useEffect(() => {
    const cachedFavoriteIds = readJsonCache<number[]>(FAVORITES_CACHE_KEY);

    let cancelled = false;

    void AncialAPI.pulseGetLibrary<{ ids?: Array<number | string> }>('favorites')
      .then((result) => {
        if (cancelled) return;

        const nextFavoriteIds = Array.isArray(result.ids)
          ? result.ids.map((id) => toNumber(id)).filter(Boolean)
          : [];

        replaceFavoriteIds(nextFavoriteIds);
      })
      .catch(() => {
        if (!cachedFavoriteIds && !cancelled) {
          replaceFavoriteIds([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, replaceFavoriteIds]);

  useEffect(() => {
    const cachedArtists = readJsonCache<PulseHomeArtist[]>(HOME_CACHE_KEYS.artists);

    let cancelled = false;

    void AncialAPI.pulseGetHomePage<PulseHomeArtist[]>('artists')
      .then((result) => {
        if (cancelled) return;
        if (Array.isArray(result)) {
          writeJsonCache(HOME_CACHE_KEYS.artists, result);
          setArtists(result);
        } else if (!cachedArtists) {
          setArtists([]);
        }
      })
      .catch(() => {
        if (!cancelled && !cachedArtists) {
          setArtists([]);
        }
      });

    if (isAuthenticated) {
      void AncialAPI.pulseGetHomePage<PulseHomePlaylistCard[]>('new_from_artists')
        .then((result) => {
          if (cancelled) return;
          if (Array.isArray(result)) {
            writeJsonCache(HOME_CACHE_KEYS.newFromArtists, result);
            setNewFromArtists(result);
          }
        })
        .catch(() => {
          // При ошибке сети оставляем кэшированную полку
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    const cachedFromPulse = readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.fromPulse);
    const cachedWeLike = readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.weLike);
    const cachedNowListen = readJsonCache<PulseHomePlaylistCard[]>(HOME_CACHE_KEYS.nowListen);

    let cancelled = false;

    const requests = [
      AncialAPI.pulseGetHomePage<PulseHomePlaylistCard[]>('from_pulse'),
      AncialAPI.pulseGetHomePage<PulseHomePlaylistCard[]>('welike'),
      AncialAPI.pulseGetHomePage<PulseHomePlaylistCard[]>('nowlisten'),
      AncialAPI.pulseGetHomePage<PulseShelf[]>('shelves'),
    ] as const;

    void Promise.allSettled(requests).then(([fromPulseResult, weLikeResult, nowListenResult, shelvesResult]) => {
      if (cancelled) return;

      // Полки без кэша и без ответа просто не рисуются — пустой заголовок хуже, чем ничего.
      if (shelvesResult.status === 'fulfilled' && Array.isArray(shelvesResult.value)) {
        writeJsonCache(HOME_CACHE_KEYS.shelves, shelvesResult.value);
        setShelves(shelvesResult.value);
      }

      if (fromPulseResult.status === 'fulfilled' && Array.isArray(fromPulseResult.value)) {
        writeJsonCache(HOME_CACHE_KEYS.fromPulse, fromPulseResult.value);
        setFromPulse(fromPulseResult.value);
      } else if (!cachedFromPulse) {
        setFromPulse([]);
      }

      if (weLikeResult.status === 'fulfilled' && Array.isArray(weLikeResult.value)) {
        writeJsonCache(HOME_CACHE_KEYS.weLike, weLikeResult.value);
        setWeLike(weLikeResult.value);
      } else if (!cachedWeLike) {
        setWeLike([]);
      }

      if (nowListenResult.status === 'fulfilled' && Array.isArray(nowListenResult.value)) {
        writeJsonCache(HOME_CACHE_KEYS.nowListen, nowListenResult.value);
        setNowListen(nowListenResult.value);
      } else if (!cachedNowListen) {
        setNowListen([]);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const cachedTopTracks = readJsonCache<PulseTrack[]>(TRACK_CACHE_KEYS.Top);
    const cachedNewTracks = readJsonCache<PulseTrack[]>(TRACK_CACHE_KEYS.New);

    let cancelled = false;

    const requests = [
      AncialAPI.pulseGetPlaylist<PulseTrack[]>({ gid: 'Top' }),
      AncialAPI.pulseGetPlaylist<PulseTrack[]>({ gid: 'New' }),
    ] as const;

    void Promise.allSettled(requests).then(([topResult, newResult]) => {
      if (cancelled) return;

      if (topResult.status === 'fulfilled' && Array.isArray(topResult.value)) {
        writeJsonCache(TRACK_CACHE_KEYS.Top, topResult.value);
        setTopTracks(topResult.value);
      } else if (!cachedTopTracks) {
        setTopTracks([]);
      }

      if (newResult.status === 'fulfilled' && Array.isArray(newResult.value)) {
        writeJsonCache(TRACK_CACHE_KEYS.New, newResult.value);
        setNewTracks(newResult.value);
      } else if (!cachedNewTracks) {
        setNewTracks([]);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tracksReloadToken]);

  useEffect(() => {
    let cancelled = false;

    const refreshDownloadedCount = () => {
      void getDownloadedAudioCount()
        .then((count) => {
          if (!cancelled) setDownloadedCount(count);
        })
        .catch(() => {
          if (!cancelled) setDownloadedCount(0);
        });
    };

    refreshDownloadedCount();

    // Refresh when tab becomes visible or network returns (user may have saved offline tracks)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshDownloadedCount();
    };
    window.addEventListener('focus', refreshDownloadedCount);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshDownloadedCount);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [tracksReloadToken, currentCollectionId]);

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      return;
    }

    const cachedListened = readListenedCache();
    const cachedYourTracks = readJsonCache<PulseTrack[]>(TRACK_CACHE_KEYS.Your);

    let cancelled = false;

    const requests = [
      AncialAPI.pulseGetHomePage<PulseHomePlaylistCard[] | { error?: boolean; message?: string }>('listened'),
      AncialAPI.pulseGetPlaylist<PulseTrack[]>({ gid: 'Your' }),
    ] as const;

    void Promise.allSettled(requests).then(([listenedResult, yourTracksResult]) => {
      if (cancelled) return;

      if (listenedResult.status === 'fulfilled') {
        if (Array.isArray(listenedResult.value) && listenedResult.value.length > 0) {
          writeListenedCache(listenedResult.value);
          setListened(listenedResult.value);
        } else {
          writeListenedCache('empty');
          setListened('empty');
        }
      } else if (!cachedListened) {
        setListened('empty');
      }

      if (yourTracksResult.status === 'fulfilled' && Array.isArray(yourTracksResult.value)) {
        writeJsonCache(TRACK_CACHE_KEYS.Your, yourTracksResult.value);
        setYourTracks(yourTracksResult.value);
      } else if (!cachedYourTracks) {
        setYourTracks([]);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isLoading, tracksReloadToken]);

  const topCollectionActive = currentCollectionId === 'Top' && isPlaying;
  const newCollectionActive = currentCollectionId === 'New' && isPlaying;
  const yourCollectionActive = currentCollectionId === 'Your' && isPlaying;
  const downloadsCollectionActive = currentCollectionId === DOWNLOADS_COLLECTION_ID && isPlaying;
  // Always show "Continue?)" section if there are offline downloads, even for guests
  const shouldShowRecentListened = isLoading || isAuthenticated || downloadedCount > 0;

  // Топ / Новое / Твой — генерируемые списки: отмеченное «не интересно» в них не показываем (сразу после отметки тоже).
  const dislikes = usePulseDislikes();
  const renderTrackRow = useCallback((collectionId: HomeTrackCollectionId, track: PulseTrack, index: number) => isTrackDisliked(track, dislikes) ? null : (
    <PulseTrackRow
      currentSongId={currentSongId}
      isAuthenticated={isAuthenticated}
      key={`${collectionId}-${track.sid ?? index}`}
      onAddToPlaylist={openAddTrackToPlaylist}
      onCopyTrackLink={copyTrackLink}
      onDeleteTrack={openDeleteTrack}
      onEditTrack={openEditTrack}
      onOpenArtist={openArtistPage}
      onPlayTrack={() => {
        void playGenlist(collectionId, true, 0, index, track.sid);
      }}
      onQueueTrackNext={queueTrackNext}
      onReportTrack={reportTrack}
      track={track}
      trackIndex={index}
      user={user}
      userCountry={userCountry}
    />
  ), [dislikes, copyTrackLink, currentSongId, isAuthenticated, openAddTrackToPlaylist, openArtistPage, openDeleteTrack, openEditTrack, playGenlist, queueTrackNext, reportTrack, user, userCountry]);

  const topTitle = useMemo(() => (
    <>
      {lang?.top || 'Топ'} <PulseLogo className="ml-1 inline w-30 align-middle" />
    </>
  ), [lang?.top]);

  const yourTitle = useMemo(() => (
    <>
      {lang?.your || 'Ваш'} <PulseLogo className="ml-1 inline w-30 align-middle" />
    </>
  ), [lang?.your]);

  return (
    <div className={cn('relative isolate flex flex-col items-center justify-center gap-3 bg-black pb-40 lg:pb-28', hasSharedHeader && 'pt-3')}>
      {!hasSharedHeader ? (
        <PulseHeader
          isAuthenticated={isAuthenticated}
          lang={lang}
          onLogoClick={() => router.push('/pulse')}
          onOpenMyPulse={() => openPulseSubpage('/pulse/my')}
          onSubmitSearch={handleSearchSubmit}
          searchValue={searchValue}
          setSearchValue={setSearchValue}
          placeholder={lang?.pulse_search || 'Поиск по Pulse'}
          hideSearchOnMobile
          hideProfileOnMobile
          centerLogoOnMobile
        />
      ) : null}

      {shouldShowRecentListened ? (
        <>
          <PulseSectionTitle>{lang?.recentlis || 'Недавно слушали'}</PulseSectionTitle>

          <div className="grid w-full max-w-screen-2xl grid-cols-2 gap-3 px-3 lg:px-0 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {isLoading || (isAuthenticated && listened === null) ? (
              Array.from({ length: 10 }).map((_, index) => (
                <ListenedPillSkeleton
                  key={index}
                  className={index >= 6 ? 'hidden sm:flex' : ''}
                />
              ))
            ) : null}

            {!isLoading && isAuthenticated && listened === 'empty' && downloadedCount === 0 ? (
              <ZippyEmptyState
                image={EMPTY_MUSIC_IMAGE}
                description={lang?.startlistening || 'Начните уже что-нибудь слушать...'}
                className="col-span-full"
              />
            ) : null}

            {!isLoading && Array.isArray(listened) ? (() => {
              const hasDownloads = downloadedCount > 0;
              const desktopMaxCards = hasDownloads ? 9 : 10;
              const mobileMaxCards = hasDownloads ? 5 : 6;
              const displayedCards = listened.slice(0, desktopMaxCards);

              return displayedCards.map((card, index) => {
                const cardPlayId = getPlayableCardId(card);
                const isHiddenOnMobile = index >= mobileMaxCards;

                return (
                  <RecentlyListenedPill
                    key={`listened-${card.id ?? card.genlist ?? card.name}`}
                    card={card}
                    className={isHiddenOnMobile ? 'hidden sm:flex' : ''}
                    isPlaying={Boolean(cardPlayId && currentCollectionId === cardPlayId && isPlaying)}
                    onOpen={() => openPlaylistCard(card)}
                    onPlay={() => playPlaylistCard(card)}
                  />
                );
              });
            })() : null}

            {!isLoading && downloadedCount > 0 ? (
              <OfflineDownloadsPill
                isPlaying={downloadsCollectionActive}
                lang={lang}
                onPlay={() => {
                  // forceReload=false → same collection toggles pause/play like other pills
                  void playDownloadedTracks(false);
                }}
              />
            ) : null}
          </div>
        </>
      ) : null}

      <PulseWaveCard pageTone={pageTint.tone} />

      {isAuthenticated && friendsListening.length > 0 ? (
        <>
          <PulseSectionTitle>{lang?.pulse_friends_listening || 'Друзья слушают'}</PulseSectionTitle>
          <PulseScrollSection scrollRef={friendsListeningScrollRef}>
            {friendsListening.map((item) => (
              <FriendListeningTile
                key={`friend-listening-${item.user.id}`}
                item={item}
                onListenAlong={() => joinListenAlong(item.user.id)}
                onOpenProfile={() => router.push(`/@${item.user.username || item.user.id}`)}
              />
            ))}
          </PulseScrollSection>
        </>
      ) : null}

      <PulseDailyRow />

      <PulseSectionTitle>
        {lang?.playlistsby || 'Плейлисты от'} <PulseLogo className="ml-1 inline w-30 align-middle" />
      </PulseSectionTitle>

      <PulseScrollSection scrollRef={fromPulseScrollRef}>
        {fromPulse === null ? Array.from({ length: 8 }).map((_, index) => <PulsePlaylistTileSkeleton key={index} />) : null}
        {Array.isArray(fromPulse) ? fromPulse.map((card) => {
          const cardPlayId = getPlayableCardId(card);
          return (
            <PulsePlaylistTile
              key={`from-pulse-${card.id ?? card.genlist ?? card.name}`}
              card={card}
              isPlaying={Boolean(cardPlayId && currentCollectionId === cardPlayId && isPlaying)}
              onOpen={() => openPlaylistCard(card)}
              onPlay={() => playPlaylistCard(card)}
            />
          );
        }) : null}
      </PulseScrollSection>

      <PulseSectionTitle>{lang?.artists || 'Артисты'}</PulseSectionTitle>

      <PulseScrollSection scrollRef={artistsScrollRef}>
        {artists === null ? Array.from({ length: 8 }).map((_, index) => <ArtistCardSkeleton key={index} />) : null}
        {Array.isArray(artists) ? artists.map((artist) => (
          <PulseArtistCard
            key={`artist-${artist.id ?? artist.name}`}
            artist={artist}
            onOpen={() => openArtistPage(artist.id ?? 0)}
          />
        )) : null}
      </PulseScrollSection>

      {isAuthenticated && newFromArtists.length > 0 ? (
        <>
          <PulseSectionTitle>{lang?.pulse_new_from_your_artists || 'Новое у ваших артистов'}</PulseSectionTitle>

          <PulseScrollSection scrollRef={newFromArtistsScrollRef}>
            {newFromArtists.map((card) => {
              const cardPlayId = getPlayableCardId(card);
              return (
                <PulsePlaylistTile
                  key={`new-from-artists-${card.id ?? card.genlist ?? card.name}`}
                  card={card}
                  isPlaying={Boolean(cardPlayId && currentCollectionId === cardPlayId && isPlaying)}
                  onOpen={() => openPlaylistCard(card)}
                  onPlay={() => playPlaylistCard(card)}
                />
              );
            })}
          </PulseScrollSection>
        </>
      ) : null}

      <PulseSectionTitle>{lang?.welove || 'Мы любим'}</PulseSectionTitle>

      <PulseScrollSection scrollRef={weLikeScrollRef}>
        {weLike === null ? Array.from({ length: 8 }).map((_, index) => <PulsePlaylistTileSkeleton key={index} />) : null}
        {Array.isArray(weLike) ? weLike.map((card) => {
          const cardPlayId = getPlayableCardId(card);
          return (
            <PulsePlaylistTile
              key={`we-like-${card.id ?? card.genlist ?? card.name}`}
              card={card}
              isPlaying={Boolean(cardPlayId && currentCollectionId === cardPlayId && isPlaying)}
              onOpen={() => openPlaylistCard(card)}
              onPlay={() => playPlaylistCard(card)}
            />
          );
        }) : null}
      </PulseScrollSection>

      <PulseSectionTitle>{lang?.nowlis || 'Сейчас слушают'}</PulseSectionTitle>

      <PulseScrollSection scrollRef={nowListenScrollRef}>
        {nowListen === null ? Array.from({ length: 8 }).map((_, index) => <PulsePlaylistTileSkeleton key={index} />) : null}
        {Array.isArray(nowListen) ? nowListen.map((card) => {
          const cardPlayId = getPlayableCardId(card);
          return (
            <PulsePlaylistTile
              key={`now-listen-${card.id ?? card.genlist ?? card.name}`}
              card={card}
              isPlaying={Boolean(cardPlayId && currentCollectionId === cardPlayId && isPlaying)}
              onOpen={() => openPlaylistCard(card)}
              onPlay={() => playPlaylistCard(card)}
            />
          );
        }) : null}
      </PulseScrollSection>

      <div className="grid w-full max-w-screen-2xl grid-cols-1 gap-3 xl:grid-cols-3">
        <TrackCollectionPanel
          collectionId="Top"
          currentCollectionId={currentCollectionId}
          isLoading={topTracks === null}
          isPlaying={topCollectionActive}
          onOpenCollection={() => openPulseSubpage('/pulse/playlist/-1')}
          onPlayCollection={() => void playGenlist('Top')}
          onRenderTrack={(track, index) => renderTrackRow('Top', track, index)}
          title={topTitle}
          tracks={topTracks}
        />

        <TrackCollectionPanel
          collectionId="New"
          currentCollectionId={currentCollectionId}
          isLoading={newTracks === null}
          isPlaying={newCollectionActive}
          onOpenCollection={() => openPulseSubpage('/pulse/playlist/-2')}
          onPlayCollection={() => void playGenlist('New')}
          onRenderTrack={(track, index) => renderTrackRow('New', track, index)}
          title={lang?.new || 'Новое'}
          tracks={newTracks}
        />

        {isLoading ? (
          <TrackCollectionPanel
            collectionId="Your"
            currentCollectionId={currentCollectionId}
            isLoading
            isPlaying={yourCollectionActive}
            onOpenCollection={() => undefined}
            onPlayCollection={() => undefined}
            onRenderTrack={(track, index) => renderTrackRow('Your', track, index)}
            title={yourTitle}
            tracks={null}
          />
        ) : null}

        {!isLoading && isAuthenticated ? (
          <TrackCollectionPanel
            collectionId="Your"
            currentCollectionId={currentCollectionId}
            isLoading={yourTracks === null}
            isPlaying={yourCollectionActive}
            onOpenCollection={() => openPulseSubpage('/pulse/playlist/-5')}
            onPlayCollection={() => void playGenlist('Your')}
            onRenderTrack={(track, index) => renderTrackRow('Your', track, index)}
            title={yourTitle}
            tracks={yourTracks}
          />
        ) : null}

        {!isLoading && !isAuthenticated ? (
          <div className="flex flex-col justify-center gap-3 rounded-2xl shadow">
            <div className="flex items-center gap-3 px-3 lg:px-0">
              <span className="w-full flex-grow text-2xl font-black cutetext lg:text-3xl xl:text-4xl">
                {yourTitle}
              </span>
            </div>
            <div className="relative flex h-full min-h-72 flex-col items-center justify-center rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-center text-zinc-300 transition ease-[ease] duration-300">
              <ZippyEmptyState
                image={EMPTY_MUSIC_IMAGE}
                title={lang?.whatareyoulistening || 'Что ты вообще слушаешь?'}
                description={guestYourPulseMessage}
              />
            </div>
          </div>
        ) : null}
      </div>

      {Array.isArray(shelves) ? shelves.filter((shelf) => shelf.items.length > 0).map((shelf) => (
        <React.Fragment key={`shelf-${shelf.key}`}>
          <PulseSectionHeader
            allLabel={lang?.all || 'Все'}
            className="max-w-screen-2xl"
            onAll={() => openPulseSubpage(`/pulse/shelf/${encodeURIComponent(shelf.key)}`)}
            title={getPulseShelfTitle(shelf.key, lang)}
          />
          <PulseScrollSection>
            {shelf.items.map((card) => {
              const cardPlayId = getPlayableCardId(card);
              return (
                <PulsePlaylistTile
                  key={`shelf-${shelf.key}-${card.id ?? card.genlist ?? card.name}`}
                  card={card}
                  isPlaying={Boolean(cardPlayId && currentCollectionId === cardPlayId && isPlaying)}
                  onOpen={() => openPlaylistCard(card)}
                  onPlay={() => playPlaylistCard(card)}
                />
              );
            })}
          </PulseScrollSection>
        </React.Fragment>
      )) : null}

      <PulseLegalFooter />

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
        onUploaded={refreshHomeTracksAfterMutation}
        showNote={showPulseNote}
        track={trackToEdit}
      />
      <PulseDeleteTrackModal
        isOpen={Boolean(trackToDelete)}
        onClose={() => setTrackToDelete(null)}
        onDeleted={refreshHomeTracksAfterMutation}
        showNote={showPulseNote}
        track={trackToDelete}
      />
    </div>
  );
}
