'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import CinemaHeader from '../components/cinema-header';
import MovieCard from '../components/movie-card';
import AdblockBanner from '../components/adblock-banner';
import { Movie } from '../types';
import { useTvNavigation } from '../use-tv-navigation';
import { fetchCinemaSearch, fetchCinemaUpdates, cacheCinemaSearchResults, deduplicateCinemaList } from '../cinema-api';
import { goToMovieInfo } from '../cinema-navigation';
import { getCinemaCache, setCinemaCache } from '../cinema-cache';
import { CacheManager } from '../../lib/cache';
import Icon from '../../components/svg-icon';
import ZippyEmptyState from '../../components/zippy-empty-state';

export default function SearchContent() {
  useTvNavigation();
  const { lang } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState<string>(initialQuery);
  const [searchResults, setSearchResults] = useState<Movie[]>(() => {
    if (typeof window === 'undefined' || !initialQuery.trim()) return [];
    const trimmed = initialQuery.trim();
    const cacheKey = `cinema_v2_videos_page=1&limit=20&sort=-rating_kp%2C-rating_imdb&filter%5Btitle%5D=${encodeURIComponent(trimmed)}`;
    return (
      getCinemaCache<Movie[]>('search', trimmed) ||
      CacheManager.get<Movie[]>(`cinema_search_${trimmed}_all_p1`, { category: 'cinema', subcategory: 'search' }) ||
      CacheManager.get<Movie[]>(cacheKey, { category: 'cinema', subcategory: 'video' }) ||
      []
    );
  });
  const [recommendedMovies, setRecommendedMovies] = useState<Movie[]>(() => {
    if (typeof window === 'undefined') return [];
    return getCinemaCache<Movie[]>('search', 'recommended') || [];
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!initialQuery.trim()) return false;
    return searchResults.length === 0;
  });

  // Update URL silently when query changes (без router.replace, чтобы не дёргать рендер и не мешать вводу)
  const syncUrlWithQuery = (newQuery: string) => {
    if (typeof window === 'undefined') return;
    const trimmed = newQuery.trim();
    const params = new URLSearchParams(window.location.search);
    if (trimmed) {
      params.set('q', trimmed);
    } else {
      params.delete('q');
    }
    const qs = params.toString();
    const nextUrl = qs ? `${pathname}?${qs}` : pathname;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  };

  const handleQueryChange = (newQuery: string) => {
    setQuery(newQuery);
  };

  const handleMovieClick = (movie: Movie) => {
    if (query.trim()) {
      cacheCinemaSearchResults(query.trim(), searchResults);
      setCinemaCache('search', query.trim(), searchResults);
    }
    goToMovieInfo(router, movie.id, movie);
  };

  // Initial Recommendations
  useEffect(() => {
    // Check cached recommendations first for instant render
    const cachedRecs = getCinemaCache<Movie[]>('search', 'recommended');
    if (cachedRecs && cachedRecs.length > 0) {
      // SWR-гидратация из кэша до ответа API — сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRecommendedMovies(deduplicateCinemaList(cachedRecs));
    }

    // Revalidate recommendations in background
    (async () => {
      try {
        const data = await fetchCinemaUpdates({ skipCache: true });
        const rawList = [...(data.serials || []), ...(data.movies || [])];
        const list = deduplicateCinemaList(rawList).slice(0, 15);
        if (list.length > 0) {
          setRecommendedMovies(list);
          setCinemaCache('search', 'recommended', list);
        }
      } catch (err) {
        console.error('Failed to load initial search recommendations:', err);
      }
    })();
  }, []);

  // Fetch search results on query change with SWR (Instant Cache -> Background Revalidate)
  useEffect(() => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      // Пустой запрос — терминальное состояние.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearchResults([]);
      setIsLoading(false);
      syncUrlWithQuery('');
      return;
    }

    // 1. Instantly apply cached search results if available
    const cacheKey = `cinema_v2_videos_page=1&limit=20&sort=-rating_kp%2C-rating_imdb&filter%5Btitle%5D=${encodeURIComponent(trimmedQuery)}`;
    const cachedSearch =
      getCinemaCache<Movie[]>('search', trimmedQuery) ||
      CacheManager.get<Movie[]>(cacheKey, { category: 'cinema', subcategory: 'search' });

    if (cachedSearch && cachedSearch.length > 0) {
      setSearchResults(deduplicateCinemaList(cachedSearch));
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }

    // 2. Background revalidate network fetch + debounced URL sync + отмена прошлых запросов
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      syncUrlWithQuery(trimmedQuery);
      try {
        const results = await fetchCinemaSearch(trimmedQuery, undefined, 1, {
          skipCache: true,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const cleanResults = deduplicateCinemaList(results);
        setSearchResults(cleanResults);
        if (cleanResults.length > 0) {
          setCinemaCache('search', trimmedQuery, cleanResults);
          cacheCinemaSearchResults(trimmedQuery, cleanResults);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Search fetch error:', err);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- syncUrlWithQuery зависит от searchParams/router, триггерить запрос нужно только на query
  }, [query]);

  const handleClear = () => {
    handleQueryChange('');
  };

  const displayMovies = query.trim() ? searchResults : recommendedMovies;

  return (
    <div className="min-h-screen bg-black text-white select-none pb-24 font-sans">
      <CinemaHeader searchQuery={query} onSearchChange={handleQueryChange} />
      <AdblockBanner />

      <main className="w-full p-3 lg:p-6 space-y-6">
        <div className="w-full space-y-6">
          {/* STICKY SEARCH INPUT BAR MATCHING /FRIENDS AND /GROUPS */}
          <div className="sticky top-14 lg:top-16 z-[90] bg-gradient-to-b from-transparent via-black/90 to-transparent -mx-3 px-3 lg:mx-0 lg:px-0">
            <div className="glass-panel [--glass-alpha:0.4] flex items-center justify-between border border-zinc-600/30 rounded-full w-full px-4 h-12">
              <input
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                tabIndex={0}
                data-search-page-input="true"
                className="bg-transparent w-full text-base font-medium text-white placeholder-zinc-500 focus:outline-none border-none outline-none focus:ring-0"
                placeholder={lang?.frame_search_placeholder || 'Введите название...'}
                autoComplete="off"
              />
              {query ? (
                <button
                  onClick={handleClear}
                  type="button"
                  className="cursor-pointer shrink-0 w-8 h-8 flex items-center justify-center rounded-full hover:bg-zinc-700/50"
                  aria-label="Очистить"
                >
                  <Icon name="IC-close-material" className="w-5 h-5 fill-zinc-400" />
                </button>
              ) : (
                <div className="shrink-0 w-8 h-8 flex items-center justify-center">
                  <Icon name="IC-search-material" className="w-5 h-5 fill-zinc-400" />
                </div>
              )}
            </div>
          </div>

          {/* RESULTS TITLE */}
          <div className="flex items-center justify-between pt-2">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              {query.trim()
                ? `${lang?.frame_search_results || 'Результаты'}: «${query}»`
                : (lang?.frame_search_recommended || 'Рекомендуем посмотреть')}
            </h2>
            {query.trim() && searchResults.length > 0 && (
              <span className="text-zinc-500 font-bold text-sm">
                {lang?.frame_search_found || 'Найдено'}: {searchResults.length}
              </span>
            )}
          </div>

          {/* RESULTS CONTAINER WITH DATA-SEARCH-RESULTS */}
          <div data-search-results="true">
            {isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 animate-pulse">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="aspect-[2/3] rounded-3xl bg-zinc-900/80 border border-white/5" />
                ))}
              </div>
            ) : query.trim() && searchResults.length === 0 ? (
              <div className="bg-zinc-950/50 border border-zinc-600/30 rounded-3xl">
                <ZippyEmptyState
                  image="/img/zippy/zippy-noposts.webp"
                  title={lang?.nothing_found || 'Ничего не найдено'}
                  description={lang?.frame_search_check_title || 'Проверьте название фильма или сериала'}
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                {displayMovies.map((movie, index) => (
                  <MovieCard
                    key={`${movie.id}-${index}`}
                    movie={movie}
                    onClick={() => handleMovieClick(movie)}
                    onPlay={() => handleMovieClick(movie)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
