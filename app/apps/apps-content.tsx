'use client';


import ZippyEmptyState from '../components/zippy-empty-state';
import { FormEvent, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Link from "@/app/components/app-link";
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '../context/AuthContext';
import { useDragScroll } from '../hooks/useDragScroll';
import { cn } from '../lib/cn';
import { appsSearchHref } from '../lib/search-query';
import { PlatformRouteAction } from '../components/platform-route-action';
import { APP_CATEGORIES, appCategoryHref, appCategoryLabel, appCategorySlugFromPath, getAppCategory } from './app-categories';
import type { LegacyAppSummary } from './apps-model';
import { AppCatalogGrid, AppCatalogHeading, AppCatalogGridSkeleton } from './app-catalog-grid';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import { AppsHomeFeatured, AppsHomeFeaturedSkeleton, AppsHomeRecent } from './apps-home-discovery';
import { gameCatalogViewPath, gameDetailsCloseTarget, gameDetailsIdFromPath, gameDetailsNavigation } from './game-details-route';
import AppImage from '../components/app-image';
import { AnimatedCategoryIcon } from './animated-category-icon';
import ZyntLogo from './zynt-logo';
import { useZyntHeaderSearch } from './zynt-header-shell';
import Icon from '../components/svg-icon';
import ErrorState from '../components/error-state';


const AppInfoModal = dynamic(() => import('./app-info-modal'), { ssr: false });

function AppsContentInner() {
  const router = useRouter();
  const { lang, isAuthenticated, isLoading: authLoading } = useAuth();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const modalAppId = gameDetailsIdFromPath(pathname);
  const categorySlug = appCategorySlugFromPath(gameCatalogViewPath(pathname));

  const category = getAppCategory(categorySlug);
  const initialQuery = searchParams.get('q') ?? '';
  const invalidCategory = categorySlug !== undefined && category === null;
  const mode = initialQuery ? 'search' : category ? 'category' : 'home';

  const categoryScrollRef = useDragScroll({ speed: 1.4 });
  const [apps, setApps] = useState<LegacyAppSummary[]>([]);
  const [homeApps, setHomeApps] = useState<LegacyAppSummary[]>([]);
  const [error, setError] = useState('');
  const { hasSharedHeader } = useZyntHeaderSearch();
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalMounted, setModalMounted] = useState(modalAppId !== null);
  const [query, setQuery] = useState(initialQuery);
  const openApp = (id: number | string) => {
    const next = gameDetailsNavigation(id, window.location);
    if (!next) return;
    setModalMounted(true);
    // Next synchronizes usePathname with pushState, retaining the mounted catalog,
    // selected category, scroll position and Back/Forward entries.
    window.history.pushState(next.state, '', next.href);
  };
  const closeApp = () => {
    const { pathname: currentPath, search, hash } = window.location;
    if (gameDetailsIdFromPath(currentPath) === null) return;
    const target = gameDetailsCloseTarget(window.history.state, search, hash);
    if (target.back) window.history.back();
    else router.replace(target.href, { scroll: false });
  };
  const showHomeDiscovery = mode === 'home' && !invalidCategory && homeApps.length > 0;
  const navigateCatalog = (href: string) => {
    if (window.location.pathname + window.location.search === href) return;
    // Next syncs usePathname/useSearchParams without replacing the catalogue page.
    window.history.pushState(null, '', href);
  };

  const loadApps = useCallback(async (signal: AbortSignal) => {
    if (invalidCategory) return;
    // Формируем ключ кэша в зависимости от режима
    const cacheKey =
      mode === 'search'
        ? `apps_cache_search_${initialQuery}`
        : mode === 'category' && category
          ? `apps_cache_category_${category.apiValue}`
          : 'apps_cache_home';

    const subcategoryId: 'home' | 'category' | 'search' =
      mode === 'search' ? 'search' : mode === 'category' ? 'category' : 'home';

    // Немедленно показываем данные из кэша (Stale-While-Revalidate)
    const cachedApps = cache.get<{ apps?: { id: unknown; name?: string; desk?: string; cover?: string; red_chois?: unknown }[] }>(cacheKey, { category: 'apps', subcategory: subcategoryId });
    if (cachedApps?.apps && cachedApps.apps.length > 0) {
      const cachedList = cachedApps.apps as typeof apps;
      setApps(cachedList);
      if (mode === 'home') setHomeApps(cachedList);
      setLoading(false);
    } else {
      setLoading(true);
    }

    setError('');

    try {
      let data: { apps?: LegacyAppSummary[] };
      if (mode === 'search') {
        data = await AncialAPI.searchApps<{ apps?: LegacyAppSummary[] }>(initialQuery, signal);
      } else if (mode === 'category' && category) {
        data = await AncialAPI.getAppsCategory<{ apps?: LegacyAppSummary[] }>(category.apiValue, signal);
      } else {
        data = await AncialAPI.getAppsHomePage<{ apps?: LegacyAppSummary[] }>(signal);
      }

      // Each catalog entry has its own signal, even if the same query is revisited.
      if (signal.aborted) return;
      const freshApps = data.apps ?? [];
      setApps(freshApps);
      if (mode === 'home') setHomeApps(freshApps);

      // Сохраняем свежие данные в кэш
      if (freshApps.length > 0) {
        cache.set(cacheKey, data, { category: 'apps', subcategory: subcategoryId });
      }
    } catch (caughtError) {
      if (signal.aborted) return;
      // Если кэш уже показан — не обнуляем список, просто убираем спиннер
      if (!cachedApps?.apps?.length) {
        setError(getApiMessage(caughtError instanceof Error ? caughtError.message : null, lang, lang?.loading_error || 'Ошибка загрузки'));
        setApps([]);
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [category, initialQuery, invalidCategory, lang, mode]);

  useLayoutEffect(() => {
    // Invalidate the previous route at commit, before stale promise callbacks can
    // update the new view. Cached content and its loading state switch before paint.
    const request = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadApps(request.signal);
    return () => request.abort();
  }, [loadApps]);

  useEffect(() => {
    // Проп → стейт поискового запроса: источник правды здесь, альтернативы без каскада нет.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const container = categoryScrollRef.current;
      const activeButton = container?.querySelector<HTMLElement>('[data-category-active="true"]');

      if (!container || !activeButton) return;

      const viewport = container.getBoundingClientRect();
      const active = activeButton.getBoundingClientRect();
      const left = Math.max(0, Math.min(
        container.scrollWidth - container.clientWidth,
        container.scrollLeft + active.left + active.width / 2 - viewport.left - viewport.width / 2,
      ));
      if (Math.abs(left - container.scrollLeft) < 1) return;

      container.scrollTo({
        left,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [category]); // eslint-disable-line react-hooks/exhaustive-deps -- ref стабилен

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(appsSearchHref(query.trim()));
  };

  const heading = useMemo(() => {
    if (mode === 'category' && category) {
      return appCategoryLabel(category, lang);
    }

    if (mode === 'search') {
      return query ? `«${query}»` : '';
    }

    return lang?.popular ?? 'Популярное';
  }, [category, lang, mode, query]);

  return (
    <div className={cn('flex flex-col jusitify-center items-center gap-3 pb-64 transition ease-[ease] duration-300', hasSharedHeader && 'pt-3')}>
      {!hasSharedHeader ? (
        <div
          className="w-full max-w-screen-2xl flex items-center px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent"
          style={{ zIndex: 99 }}
        >
          <Link
            aria-label="Zynt"
            className={`shrink-0 overflow-hidden duration-300 active:scale-95 ${focused ? 'w-0 opacity-0 scale-95' : 'mr-3 w-28 opacity-100 scale-100'}`}
            href="/apps"
            prefetch={false}
            data-zynt-touch-chrome
            onNavigate={(event) => {
              event.preventDefault();
              navigateCatalog('/apps');
            }}
          >
            <ZyntLogo className="cursor-pointer transition-opacity ease-[ease] duration-300 hover:opacity-80" />
          </Link>
          <form
            className="glass-input [--glass-sat:2] flex items-center justify-center border border-zinc-600/30 rounded-full w-full p-1 h-12"
            onSubmit={handleSearch}
            style={{ zIndex: 11 }}
          >
            <input
              autoComplete="off"
              className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600"
              id="SC_INP"
              onBlur={() => setFocused(false)}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => setFocused(true)}
              placeholder={lang?.appssearchplaceholder ?? 'Найти игру'}
              value={query}
            />
            <button data-zynt-touch-chrome className="cursor-pointer shrink-0 w-10 h-10 flex items-center justify-center active:scale-95 transition-[background-color,scale,transform] ease-[ease] duration-300 rounded-full hover:bg-zinc-700" type="submit">
              <Icon name="IC-search" className="inline w-8 h-8 fill-white" />
            </button>
          </form>
          {!authLoading && isAuthenticated ? <Link
            className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] ml-3 cursor-pointer shrink-0 h-12 w-12 flex items-center justify-center border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95 transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 rounded-full"
            aria-label={lang?.apps_library || 'Игровой профиль'}
            href="/apps/library"
            data-zynt-touch-chrome
          >
            <Icon name="IC-user" className="inline w-8 h-8 fill-white" />
          </Link> : null}
        </div>
      ) : null}

      {homeApps.length ? (
        <div className={showHomeDiscovery ? 'contents' : 'hidden'}>
          <AppsHomeFeatured apps={homeApps} onOpen={openApp} />
        </div>
      ) : mode === 'home' && !invalidCategory && loading ? <AppsHomeFeaturedSkeleton /> : null}

      <div ref={categoryScrollRef} className="overflow-auto flex lg:rounded-box viewport dragscroll w-full px-3 lg:px-0 max-w-screen-2xl" data-zynt-touch-chrome>
        <div className="flex flex-row flex-nowrap gap-3 accounts-content justify-center items-center">
          {APP_CATEGORIES.map((item) => {
            const isActive = category?.slug === item.slug;
            const href = appCategoryHref(item.slug, searchParams.toString());
            const props = {
              className: cn(
                'animationClass' in item ? item.animationClass : '',
                'relative flex h-24 min-w-36 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden rounded-3xl border border-zinc-600/30 px-4 py-2 shadow duration-300 group active:scale-95',
                isActive ? 'bg-zinc-800/50 shadow-md' : 'bg-zinc-900/20 hover:bg-zinc-800/50',
              ),
              'data-category-active': isActive ? 'true' : 'false',
              'aria-current': isActive ? 'page' as const : undefined,
            };
            const partAnimation = item.key === 'adventure' || item.key === 'arcade' ? item.key : null;
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute left-1/2 z-0 -translate-x-1/2 rounded-full duration-500 group-hover:top-1/2 group-hover:h-64 group-hover:w-64 group-hover:-translate-y-1/2',
                    categoryGlowClass(item.key, isActive),
                  )}
                />
                <div className="relative z-10 flex h-14 w-20 items-center justify-center">
                  <span
                    className={cn(
                      'relative block h-14 w-[72px] duration-300',
                      !partAnimation && `${categoryAnimationIconClass(item.key)} group-hover:scale-110`,
                      isActive && 'scale-110',
                    )}
                  >
                    {[false, true].map((filled) => {
                      const iconClass = cn(
                        'absolute inset-0 h-14 w-[72px] object-contain transition-opacity duration-300',
                        isActive === filled ? 'opacity-100' : 'opacity-0',
                      );
                      return partAnimation ? (
                        <AnimatedCategoryIcon key={String(filled)} category={partAnimation} filled={filled} className={iconClass} />
                      ) : (
                        <AppImage
                          key={String(filled)}
                          skeleton={false}
                          width={180}
                          height={140}
                          src={`/img/apps/categories/${item.key}${filled ? '-filled.svg' : '.svg?v=3'}`}
                          alt=""
                          className={iconClass}
                        />
                      );
                    })}
                  </span>
                </div>
                <span
                  className={cn(
                    'relative z-10 whitespace-nowrap text-sm font-medium leading-tight duration-300',
                    isActive ? 'text-white' : 'text-zinc-200 group-hover:text-white',
                  )}
                >
                  {appCategoryLabel(item, lang)}
                </span>
              </>
            );
            return (
              <PlatformRouteAction {...props} key={item.key} href={href} onActivate={() => navigateCatalog(href)}>
                {content}
              </PlatformRouteAction>
            );
          })}
        </div>
      </div>

      {homeApps.length ? (
        <div className={showHomeDiscovery ? 'contents' : 'hidden'}>
          <AppsHomeRecent apps={homeApps} onOpen={openApp} />
        </div>
      ) : null}
      <AppCatalogHeading touchChrome={mode !== 'search'}>{heading}</AppCatalogHeading>

      {invalidCategory && (
        <div className="w-full max-w-screen-2xl px-3 py-12">
          <ErrorState title={lang?.pagenotfound || 'Страница не найдена'} actionHref="/apps" actionLabel={lang?.back || 'Назад'} />
        </div>
      )}

      {!invalidCategory && loading ? <AppCatalogGridSkeleton /> : null}

      {!invalidCategory && !loading && error && (
        <div className="w-full max-w-screen-2xl px-3 py-12">
          <ErrorState
            image="/img/status/sponge.webp"
            title={lang?.connection_lost || 'Связь потеряна!'}
            description={`${lang?.try_refresh || 'Попробуйте обновить страницу'} · ${error}`}
            onRetry={() => window.location.reload()}
          />
        </div>
      )}

      {!invalidCategory && !loading && !error && apps.length === 0 && (
        <ZippyEmptyState
          image="/img/zippy/zippy-nogames.webp"
          title={lang?.apps_empty_title ?? 'Игры не найдены'}
          description={lang?.apps_empty_desc ?? 'Попробуйте выбрать другую категорию или изменить запрос.'}
        />
      )}

      {!invalidCategory && !loading && !error && apps.length > 0 && (
        <AppCatalogGrid apps={apps} onOpen={openApp} />
      )}

      {modalMounted || modalAppId !== null ? (
        <AppInfoModal
          appId={modalAppId}
          isOpen={modalAppId !== null}
          onClose={closeApp}
        />
      ) : null}
    </div>
  );
}

export default function AppsContent({ categorySlug }: { categorySlug?: string }) {
  const { hasSharedHeader } = useZyntHeaderSearch();
  return (
    <Suspense fallback={
      <div aria-busy="true" className={cn('flex flex-col items-center gap-3 pb-64', hasSharedHeader && 'pt-3')}>
        {!hasSharedHeader ? (
          <div aria-hidden="true" className="flex w-full max-w-screen-2xl items-center gap-3 px-3 pt-3 lg:px-0">
            <ZyntLogo />
            <div className="h-12 flex-1 rounded-full bg-zinc-800 motion-safe:animate-pulse" />
            <div className="size-12 rounded-full bg-zinc-800 motion-safe:animate-pulse" />
          </div>
        ) : null}
        {!categorySlug ? <AppsHomeFeaturedSkeleton /> : null}
        <div aria-hidden="true" className="flex w-full max-w-screen-2xl gap-3 overflow-hidden px-3 lg:px-0">
          {APP_CATEGORIES.map(item => <div key={item.key} className="h-24 w-36 shrink-0 rounded-3xl border border-zinc-600/30 bg-zinc-800 motion-safe:animate-pulse" />)}
        </div>
        <div aria-hidden="true" className="flex w-full max-w-screen-2xl px-3 lg:px-0">
          <div className="h-8 w-40 rounded-full bg-zinc-800 motion-safe:animate-pulse lg:h-9 xl:h-10" />
        </div>
        <AppCatalogGridSkeleton />
      </div>
    }>
      <AppsContentInner />
    </Suspense>
  );
}

function categoryGlowClass(key: string, isActive: boolean) {
  const base = isActive ? 'top-1/2 h-64 w-64 -translate-y-1/2' : 'top-2.5 h-12 w-12 bg-transparent';
  switch (key) {
    case 'adventure':
      return cn(base, 'group-hover:bg-sky-500/20', isActive && 'bg-sky-500/20');
    case 'sandbox':
      return cn(base, 'group-hover:bg-amber-500/20', isActive && 'bg-amber-500/20');
    case 'racing':
      return cn(base, 'group-hover:bg-rose-500/20', isActive && 'bg-rose-500/20');
    case 'arcade':
      return cn(base, 'group-hover:bg-purple-500/20', isActive && 'bg-purple-500/20');
    case 'roleplay':
      return cn(base, 'group-hover:bg-indigo-500/20', isActive && 'bg-indigo-500/20');
    case 'classic':
      return cn(base, 'group-hover:bg-emerald-500/20', isActive && 'bg-emerald-500/20');
    case 'social':
      return cn(base, 'group-hover:bg-pink-500/20', isActive && 'bg-pink-500/20');
    default:
      return cn(base, 'group-hover:bg-white/10', isActive && 'bg-white/10');
  }
}

function categoryAnimationIconClass(key: string) {
  switch (key) {
    case 'sandbox':
      return 'shovelanim';
    case 'racing':
      return 'caranim';
    case 'roleplay':
      return 'roleplayanim';
    case 'classic':
      return 'classicanim';
    case 'social':
      return 'socialanim';
    default:
      return '';
  }
}
