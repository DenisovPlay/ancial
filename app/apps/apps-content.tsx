'use client';


import { FormEvent, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '../context/AuthContext';
import { useDragScroll } from '../hooks/useDragScroll';
import { cn } from '../lib/cn';
import { APP_CATEGORIES, appCategoryHref, appCategoryLabel, getAppCategory } from './app-categories';
import {
  type LegacyAppSummary,
  type LegacyAppsResponse,
  toBooleanFlag,
} from './apps-model';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';
import { AppsHomeFeatured, AppsHomeRecent } from './apps-home-discovery';
import { gameDetailsCloseTarget, gameDetailsIdFromPath, gameDetailsNavigation } from './game-details-route';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { SkeletonGrid, SkeletonPage } from '../components/skeletons';
import ErrorState from '../components/error-state';


const AppInfoModal = dynamic(() => import('./app-info-modal'), { ssr: false });

function AppsContentInner({ categorySlug }: { categorySlug?: string }) {
  const router = useRouter();
  const { lang } = useAuth();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const modalAppId = gameDetailsIdFromPath(pathname);

  const category = getAppCategory(categorySlug);
  const initialQuery = searchParams.get('q') ?? '';
  const invalidCategory = categorySlug !== undefined && category === null;
  const mode = initialQuery ? 'search' : category ? 'category' : 'home';

  const categoryScrollRef = useDragScroll({ speed: 1.4 });
  const [apps, setApps] = useState<LegacyAppSummary[]>([]);
  const [homeApps, setHomeApps] = useState<LegacyAppSummary[]>([]);
  const [error, setError] = useState('');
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

      const scrollLeft =
        activeButton.offsetLeft - container.offsetWidth / 2 + activeButton.offsetWidth / 2;

      container.scrollTo({
        left: scrollLeft,
        behavior: 'smooth',
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [category]); // eslint-disable-line react-hooks/exhaustive-deps -- ref стабилен

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (query.trim()) {
      router.push(`/apps?q=${encodeURIComponent(query.trim())}`);
    } else {
      router.push('/apps');
    }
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
    <div className="flex flex-col jusitify-center items-center gap-3 pb-64 duration-300">
      <div
        className="w-full max-w-screen-2xl flex items-center px-3 lg:px-0 sticky top-0 pt-3 bg-gradient-to-b from-black via-black/90 to-transparent"
        style={{ zIndex: 99 }}
      >
        <Link
          aria-label="Zynt"
          className={`shrink-0 overflow-hidden duration-300 active:scale-95 ${focused ? 'w-0 opacity-0 scale-95' : 'mr-3 w-28 opacity-100 scale-100'}`}
          href="/apps"
        >
          <AppImage width={358} height={154} alt="Zynt" className="w-28 hover:opacity-80 duration-300 cursor-pointer" src="/img/logos/zynt.svg" />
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
          <button className="cursor-pointer shrink-0 w-10 h-10 flex items-center justify-center active:scale-95 duration-300 rounded-full hover:bg-zinc-700" type="submit">
            <Icon name="IC-search" className="inline w-8 h-8 fill-white" />
          </button>
        </form>
        <Link
          className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] ml-3 cursor-pointer shrink-0 h-12 w-12 flex items-center justify-center border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95 duration-300 rounded-full"
          aria-label={lang?.apps_library || 'Игровой профиль'}
          href="/apps/library"
        >
          <Icon name="IC-user" className="inline w-8 h-8 fill-white" />
        </Link>
      </div>

      {showHomeDiscovery ? <AppsHomeFeatured apps={homeApps} onOpen={openApp} /> : null}

      <div ref={categoryScrollRef} className="overflow-auto flex lg:rounded-box viewport dragscroll w-full px-3 lg:px-0 max-w-screen-2xl">
        <div className="flex flex-row flex-nowrap gap-3 accounts-content justify-center items-center">
          {APP_CATEGORIES.map((item) => {
            const isActive = category?.slug === item.slug;
            return (
              <Link
                className={cn(
                  'animationClass' in item ? item.animationClass : '',
                  "bg-zinc-900/20 border border-zinc-600/30 rounded-3xl p-1.5 flex flex-col gap-0.5 cursor-pointer duration-300 w-36 h-24 overflow-hidden justify-center items-center shadow group active:scale-95 shrink-0",
                  isActive ? "bg-zinc-800/50 shadow-md" : "hover:bg-zinc-800/50"
                )}
                data-category-active={isActive ? "true" : "false"}
                key={item.key}
                href={appCategoryHref(item.slug, searchParams.toString())}
                aria-current={isActive ? 'page' : undefined}
              >
                <div className="flex justify-center items-center relative z-0">
                  <div className={cn(
                    "border border-zinc-600/30 fill-purple-500 bg-purple-500/25 flex justify-center items-center rounded-full p-1.5 shadow duration-500 group-hover:w-44 group-hover:h-44",
                    isActive ? "w-44 h-44" : "w-14 h-14"
                  )}>
                    <Icon
                      className={cn(
                        `${categoryAnimationIconClass(item.key)} duration-300 group-hover:h-16 group-hover:w-16`,
                        isActive ? "w-16 h-16" : "w-12 h-12"
                      )}
                      name={`IC-app-category-${item.key}`}
                    />
                  </div>
                </div>
                <span className={cn(
                  "text-lg font-bold max-w-32 truncate z-10 duration-300",
                  isActive ? "text-white" : "text-content-700 group-hover:text-white"
                )}>
                  {appCategoryLabel(item, lang)}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {showHomeDiscovery ? <AppsHomeRecent apps={homeApps} onOpen={openApp} /> : null}
      {mode === 'home' && !invalidCategory ? (
        <div className="w-full max-w-screen-2xl px-3 lg:px-0">
          <Link href="/creators" className="inline-flex items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-900 px-4 py-2 text-sm text-zinc-100 hover:bg-zinc-800">
            {lang?.creator_hub_title || 'Центр авторов'}
            <Icon name="IC-chevron-right" className="h-5 w-5 fill-current" />
          </Link>
        </div>
      ) : null}


      <span className="text-2xl lg:text-3xl xl:text-4xl w-full max-w-screen-2xl font-black px-3 lg:px-0">
        {heading}
      </span>

      {invalidCategory && (
        <div className="w-full max-w-screen-2xl px-3 py-12">
          <ErrorState title={lang?.pagenotfound || 'Страница не найдена'} actionHref="/apps" actionLabel={lang?.back || 'Назад'} />
        </div>
      )}

      {!invalidCategory && loading && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 w-full px-3 lg:px-0 max-w-screen-2xl">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="border border-zinc-600/30 bg-zinc-900/20 w-full rounded-3xl overflow-hidden relative aspect-square animate-pulse"
            >
              <div className="w-full h-full bg-zinc-800"></div>
            </div>
          ))}
        </div>
      )}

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
        <div className="text-center w-full max-w-screen-2xl flex flex-col gap-0.5 justify-center items-center py-20 px-3">
          <AppImage skeleton={false} width={224} height={224} alt="" className="h-56 w-auto" src="/img/load-placeholders/nothingfound.webp" />
          <span className="text-base text-zinc-100 w-full text-center font-black">
            {lang?.emptycomments ?? 'Ничего не найдено'}
          </span>
          <span className="text-sm text-zinc-300 w-full text-center font-medium">
            {lang?.emptymessagesdesc ?? 'Попробуйте изменить запрос'}
          </span>
        </div>
      )}

      {!invalidCategory && !loading && !error && apps.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 w-full px-3 lg:px-0 max-w-screen-2xl">
          {apps.map((app) => (
            <button
              className="group border border-zinc-600/30 bg-zinc-900/20 hover:bg-zinc-900 w-full rounded-3xl overflow-hidden hover:-translate-y-1 active:scale-95 duration-300 cursor-pointer relative text-left"
              key={String(app.id)}
              onClick={() => openApp(app.id)}
              type="button"
            >
              <AppImage width={611} height={785} sizes="(max-width: 768px) 50vw, 256px" alt={app.name} className="rounded-3xl w-full" src={app.cover} />
              <div className="glass-panel [--glass-blur:0px] group-hover:[--glass-blur:12px] w-full h-full absolute top-0 left-0 opacity-0 group-hover:opacity-100 scale-0 group-hover:scale-100 duration-300 rounded-3xl flex flex-col">
                <span className="text-2xl text-white font-bold pt-3 pl-3 shrink-0 pr-8 break-words">
                  {app.name}
                </span>
                <div className="h-full flex p-3 overflow-hidden relative rounded-3xl">
                  <span className="text-lg text-zinc-200">{app.desk}</span>
                  <div className="w-full h-full absolute top-0 left-0 bg-gradient-to-b from-transparent via-transparent to-zinc-900 rounded-3xl" />
                </div>
                {toBooleanFlag(app.red_chois) && (
                  <div className="absolute top-1 right-1 bg-zinc-700 rounded-full p-1 w-8 h-8 flex items-center justify-center">
                    <Icon name="IC-app-star" className="w-5 h-5 fill-white" />
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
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
  return (
    <Suspense fallback={
      <SkeletonPage><SkeletonGrid count={12} /></SkeletonPage>
    }>
      <AppsContentInner categorySlug={categorySlug} />
    </Suspense>
  );
}

function categoryAnimationIconClass(key: string) {
  switch (key) {
    case 'adventure':
      return 'mananim';
    case 'sandbox':
      return 'shovelanim';
    case 'racing':
      return 'caranim';
    case 'arcade':
      return 'retroanim';
    default:
      return '';
  }
}
