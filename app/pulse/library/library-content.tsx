'use client';

import { pulsePlaylistHref } from '../playlist/playlist-model';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';

import { useAuth } from '../../context/AuthContext';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { AncialAPI } from '../../lib/api-v2';
import { readPulseJsonCache, removePulseCache, writePulseJsonCache } from '../pulse-cache';
import {
  PulseEmptyState,
  PulseLogo,
  PulsePlaylistTile,
  PulsePlaylistTileSkeleton,
  normalizeText,
  type PulsePlaylistCardData,
} from '../pulse-components';
import Icon from '../../components/svg-icon';

type PulseLibraryResponse = {
  favorite_playlist?: PulsePlaylistCardData | null;
  playlists?: PulsePlaylistCardData[] | null;
};

const LIBRARY_BIG_CACHE_KEY = 'pulse_library_big';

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

export default function PulseLibraryContent() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading, lang } = useAuth();
  const {
    currentCollectionId,
    isPlaying,
    playGenlist,
    playPlaylist,
  } = usePulsePlayer();
  const [library, setLibrary] = useState<PulseLibraryResponse | null>(() => readPulseJsonCache<PulseLibraryResponse>(LIBRARY_BIG_CACHE_KEY));
  const [loading, setLoading] = useState(!library);

  const libraryItems = useMemo(() => getLibraryItems(library), [library]);

  useEffect(() => {
    if (authLoading) return;

    if (!isAuthenticated) {
      router.replace('/login?backurl=/pulse/');
      return;
    }

    let cancelled = false;

    void AncialAPI.pulseGetLibrary<PulseLibraryResponse>('all')
      .then((result) => {
        if (cancelled) return;

        const nextItems = getLibraryItems(result);
        if (nextItems.length) {
          writePulseJsonCache(LIBRARY_BIG_CACHE_KEY, result);
          setLibrary(result);
        } else {
          removePulseCache(LIBRARY_BIG_CACHE_KEY);
          setLibrary(null);
        }
      })
      .catch(() => {
        // При ошибке сети (офлайн) сохраняем кэшированную библиотеку
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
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
    router.push(pulsePlaylistHref(card.id));
  }, [router]);

  return (
    <div className="flex flex-col items-center justify-center gap-3 pb-64 transition ease-[ease] duration-300">
      <div className="sticky top-0 z-[101] flex w-full items-center justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3">
        <div className="flex w-full max-w-screen-2xl items-center px-3 lg:px-0">
          <Link
            href="/pulse/my"
            className="flex w-fit cursor-pointer items-center gap-3 transition-[opacity,scale,transform] ease-[ease] duration-300 hover:opacity-80 active:scale-95"
          >
            <Icon name="IC-chevron-left" className="inline fill-current h-8 w-8" />
            <PulseLogo className="w-32 sm:w-48" />
          </Link>
          <Link
            href="/pulse/library/dislikes"
            className="ml-auto flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-600/30 bg-zinc-900 px-4 py-2 text-sm text-zinc-200 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800 active:scale-95"
          >
            <Icon name="IC-dislike" className="inline h-5 w-5 fill-current" />
            {lang?.pulse_dislikes_library || 'Не интересно'}
          </Link>
        </div>
      </div>

      <div className="grid w-full max-w-screen-2xl grid-cols-2 gap-3 overflow-x-hidden px-3 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 lg:px-0">
        {loading && !libraryItems.length ? Array.from({ length: 6 }).map((_, index) => <PulsePlaylistTileSkeleton key={index} variant="big" />) : null}

        {libraryItems.map((card) => {
          const playableId = getCardPlayableId(card);
          return (
            <PulsePlaylistTile
              card={card}
              isPlaying={Boolean(playableId && currentCollectionId === playableId && isPlaying)}
              key={`library-${card.id ?? card.genlist ?? card.name}`}
              onOpen={() => openPlaylistCard(card)}
              onPlay={() => playPlaylistCard(card)}
              variant="big"
            />
          );
        })}
      </div>

      {!loading && !libraryItems.length ? (
        <PulseEmptyState
          description={lang?.nopostsdesc || 'Здесь пока ничего нет'}
          title={lang?.emptytopic || 'Пусто'}
        />
      ) : null}
    </div>
  );
}
