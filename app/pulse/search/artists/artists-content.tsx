'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '../../../context/AuthContext';
import { AncialAPI } from '../../../lib/api-v2';
import { readPulseJsonCache, writePulseJsonCache } from '../../pulse-cache';
import { usePulseHeaderSlot } from '../../pulse-search-shell';
import {
  PulseArtistTile,
  PulseArtistTileSkeleton,
  PulseEmptyState,
  normalizeText,
  type PulseArtistCardData,
} from '../../pulse-components';

type PulseArtistsSearchResponse = {
  artists?: PulseArtistCardData[] | null;
};

function getPulseArtistSearchCacheKey(query: string) {
  return `pulse_search_artists:${encodeURIComponent(query || '__empty__')}`;
}

export default function PulseSearchArtistsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = normalizeText(searchParams.get('q'));
  const { lang } = useAuth();

  const [artists, setArtists] = useState<PulseArtistCardData[]>(() => {
    const cached = readPulseJsonCache<PulseArtistsSearchResponse>(getPulseArtistSearchCacheKey(query));
    return Array.isArray(cached?.artists) ? cached.artists : [];
  });
  const [loading, setLoading] = useState(!artists.length);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const cacheKey = getPulseArtistSearchCacheKey(query);
    const cached = readPulseJsonCache<PulseArtistsSearchResponse>(cacheKey);

    if (cached && Array.isArray(cached.artists)) {
      // SWR: гидратация из кэша до ответа API — сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setArtists(cached.artists);
      setLoading(false);
    } else {
      setArtists([]);
      setLoading(true);
    }

    AncialAPI.pulseSearch<PulseArtistsSearchResponse>(query, 'artists', { signal })
      .then((result) => {
        if (signal.aborted) return;
        const nextArtists = Array.isArray(result.artists) ? result.artists : [];
        writePulseJsonCache(cacheKey, { artists: nextArtists });
        setArtists(nextArtists);
      })
      .catch(() => {
        if (!signal.aborted && !cached?.artists?.length) setArtists([]);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [query]);

  const goBack = useCallback(() => {
    router.push(`/pulse/search?q=${encodeURIComponent(query)}`);
  }, [router, query]);

  const queryAside = useMemo(() => (
    query ? (
      <span className="truncate text-sm text-zinc-400 max-w-xs">
        «{query}»
      </span>
    ) : null
  ), [query]);
  usePulseHeaderSlot({ aside: queryAside, onBack: goBack });

  return (
    <div className="relative isolate flex flex-col items-center justify-center gap-3 bg-black pt-3 pb-64">
      <div className="relative flex w-full max-w-screen-2xl flex-col gap-3" style={{ zIndex: 19 }}>
        {/* Section title */}
        <span className="cutetext px-3 text-2xl font-black lg:px-0 lg:text-3xl xl:text-4xl">
          {lang?.artists || 'Артисты'}
        </span>

        {/* Skeleton */}
        {loading && !artists.length ? (
          <div className="grid grid-cols-3 gap-3 px-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 lg:px-0">
            {Array.from({ length: 12 }).map((_, index) => (
              <PulseArtistTileSkeleton key={index} variant="big" />
            ))}
          </div>
        ) : null}

        {/* Artists grid */}
        {artists.length ? (
          <div className="grid grid-cols-3 gap-3 px-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 lg:px-0">
            {artists.map((artist) => (
              <PulseArtistTile
                variant="big"
                artist={artist}
                key={`search-all-artist-${artist.id ?? artist.name}`}
                onOpen={() =>
                  router.push(
                    `/pulse/artist/${encodeURIComponent(normalizeText(String(artist.id ?? '0')) || '0')}`,
                  )
                }
              />
            ))}
          </div>
        ) : null}

        {/* Empty state */}
        {!loading && !artists.length ? (
          <PulseEmptyState
            description={lang?.nopostsdesc || 'Попробуйте другой запрос'}
            title={lang?.noposts || 'Ничего не найдено'}
          />
        ) : null}
      </div>
    </div>
  );
}
