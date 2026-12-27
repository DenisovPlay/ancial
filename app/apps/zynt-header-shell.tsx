'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import Link from '@/app/components/app-link';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { useIsNotFoundPage } from '../lib/not-found-state';
import { appsSearchHref } from '../lib/search-query';
import { useLivePathname } from '../lib/use-live-pathname';
import ZyntLogo from './zynt-logo';

const EASE_HEADER = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none';

type ZyntHeaderContextValue = {
  query: string;
  setQuery: (value: string) => void;
  hasSharedHeader: boolean;
};

const ZyntHeaderContext = createContext<ZyntHeaderContextValue>({
  query: '',
  setQuery: () => {},
  hasSharedHeader: false,
});

export function useZyntHeaderSearch() {
  return useContext(ZyntHeaderContext);
}

function readUrlQuery() {
  if (typeof window === 'undefined') return '';
  try {
    return new URLSearchParams(window.location.search).get('q') ?? '';
  } catch {
    return '';
  }
}

function isCatalogPath(pathname: string) {
  return pathname === '/apps'
    || /^\/apps\/category\/[^/]+$/.test(pathname)
    || pathname === '/apps/search'
    || /^\/apps\/game\/[^/]+$/.test(pathname);
}

function isShellExcluded(pathname: string) {
  return pathname.startsWith('/apps/overlay') || pathname.startsWith('/apps/included/');
}

export default function ZyntHeaderShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const isNotFound = useIsNotFoundPage();
  const pathname = useLivePathname() ?? '';
  const { lang, isAuthenticated, isLoading: authLoading } = useAuth();

  const inCatalog = isCatalogPath(pathname);
  const isLibrary = pathname === '/apps/library';
  const isDeveloper = /^\/apps\/developer\/[^/]+$/.test(pathname);
  const isSubpage = isLibrary || isDeveloper;
  const excluded = isNotFound || isShellExcluded(pathname) || (!inCatalog && !isSubpage);
  const contentKey = inCatalog ? 'apps-catalog' : pathname;

  const [query, setQueryState] = useState(() => (inCatalog ? readUrlQuery() : ''));
  const [focused, setFocused] = useState(false);
  const lastQueryRef = useRef(query);

  const setQuery = useCallback((value: string) => {
    setQueryState(value);
  }, []);

  useEffect(() => {
    if (!inCatalog) return undefined;
    const sync = () => {
      const next = readUrlQuery();
      if (next !== lastQueryRef.current) {
        lastQueryRef.current = next;
        setQueryState(next);
      }
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [inCatalog, pathname]);

  const handleSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = appsSearchHref(query);
    lastQueryRef.current = query;
    if (inCatalog) {
      if (window.location.pathname + window.location.search !== target) {
        window.history.pushState(null, '', target);
      }
      return;
    }
    router.push(target);
  }, [inCatalog, query, router]);

  const handleLogoClick = useCallback(() => {
    if (isSubpage) {
      router.push('/apps');
      return;
    }
    if (inCatalog) {
      lastQueryRef.current = '';
      setQueryState('');
      if (window.location.pathname + window.location.search !== '/apps') {
        window.history.pushState(null, '', '/apps');
      }
      return;
    }
    router.push('/apps');
  }, [inCatalog, isSubpage, router]);

  const contextValue = useMemo<ZyntHeaderContextValue>(() => ({
    query,
    setQuery,
    hasSharedHeader: !excluded,
  }), [excluded, query, setQuery]);

  if (excluded) {
    return (
      <ZyntHeaderContext.Provider value={contextValue}>
        {children}
      </ZyntHeaderContext.Provider>
    );
  }

  const effectiveFocused = Boolean(focused && inCatalog);
  const showProfile = !authLoading && isAuthenticated && inCatalog;
  const showCreators = isLibrary;

  return (
    <ZyntHeaderContext.Provider value={contextValue}>
      <div className="flex flex-1 flex-col">
        <header
          className="sticky top-0 flex w-full items-center justify-center bg-gradient-to-b from-black via-black/90 to-transparent px-3 pt-3 lg:px-0"
          style={{ zIndex: 99 }}
        >
          <div className="relative flex h-12 w-full max-w-screen-2xl items-center">
            {/* Постоянная группа «Назад + ZYNT» */}
            <button
              type="button"
              onClick={handleLogoClick}
              tabIndex={effectiveFocused ? -1 : undefined}
              aria-hidden={effectiveFocused || undefined}
              aria-label={isSubpage ? `${lang?.back || 'Назад'} · ZYNT` : 'Zynt'}
              data-zynt-touch-chrome
              className={cn(
                'relative z-20 flex shrink-0 cursor-pointer items-center overflow-hidden transition-[max-width,margin,opacity,scale,transform] hover:opacity-80 active:scale-95',
                EASE_HEADER,
                effectiveFocused
                  ? 'mr-0 max-w-0 opacity-0 scale-95 pointer-events-none'
                  : 'mr-3 max-w-44 opacity-100 scale-100',
              )}
            >
              <span
                aria-hidden={!isSubpage || undefined}
                className={cn(
                  'flex h-8 shrink-0 items-center justify-center overflow-hidden transition-[width,margin,opacity,scale,transform]',
                  EASE_HEADER,
                  isSubpage
                    ? 'mr-3 w-8 opacity-100 scale-100'
                    : 'mr-0 w-0 opacity-0 scale-75',
                )}
              >
                <Icon name="IC-chevron-left" className="inline h-8 w-8 shrink-0 fill-current" />
              </span>
              <ZyntLogo className="w-28" />
            </button>

            {/* Правый блок (Поиск + Профиль): сохраняет геометрию и плавно уходит на /apps/library и /apps/developer */}
            <div
              aria-hidden={!inCatalog || undefined}
              className={cn(
                'flex min-w-0 flex-1 items-center transition-[opacity,translate,transform]',
                EASE_HEADER,
                inCatalog
                  ? 'pointer-events-auto opacity-100 translate-x-0'
                  : 'pointer-events-none opacity-0 translate-x-2',
              )}
            >
              <form
                onSubmit={handleSubmit}
                className="glass-input [--glass-sat:2] flex h-12 w-full min-w-0 items-center justify-center rounded-full border border-zinc-600/30 p-1"
                style={{ zIndex: 11 }}
              >
                <input
                  id="SC_INP"
                  autoComplete="off"
                  tabIndex={inCatalog ? undefined : -1}
                  value={query}
                  onBlur={() => setFocused(false)}
                  onChange={(event) => setQuery(event.target.value)}
                  onFocus={() => setFocused(true)}
                  placeholder={lang?.appssearchplaceholder ?? 'Найти игру'}
                  className="w-full min-w-0 border-0 bg-transparent pl-2 placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
                />
                <button
                  type="submit"
                  tabIndex={inCatalog ? undefined : -1}
                  data-zynt-touch-chrome
                  aria-label={lang?.search || 'Поиск'}
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 motion-reduce:transition-none"
                >
                  <Icon name="IC-search" className="inline h-8 w-8 fill-white" />
                </button>
              </form>

              {!authLoading && isAuthenticated ? (
                <Link
                  href="/apps/library"
                  tabIndex={showProfile ? undefined : -1}
                  aria-hidden={!showProfile || undefined}
                  aria-label={lang?.apps_library || 'Игровой профиль'}
                  data-zynt-touch-chrome
                  className={cn(
                    'glass-panel [--glass-alpha:0.2] [--glass-sat:2] ml-3 flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 transition-[var(--glass-filter-transition,backdrop-filter),background-color,opacity,scale,transform] ease-[ease] duration-300 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95 motion-reduce:transition-none',
                    !showProfile && 'pointer-events-none opacity-0',
                  )}
                >
                  <Icon name="IC-user" className="inline h-8 w-8 fill-white" />
                </Link>
              ) : null}
            </div>

            {/* Постоянная кнопка Creators (/apps/library): всегда смонтирована — плавный вход и выход */}
            <div
              aria-hidden={!showCreators || undefined}
              className={cn(
                'absolute inset-y-0 right-0 z-20 flex items-center transition-[opacity,translate,scale,transform]',
                EASE_HEADER,
                showCreators
                  ? 'pointer-events-auto opacity-100 translate-x-0 scale-100'
                  : 'pointer-events-none opacity-0 translate-x-2 scale-95',
              )}
            >
              <Link
                href="/creators/games/overview"
                tabIndex={showCreators ? undefined : -1}
                aria-label="Creators"
                className="block cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-900/20 p-1 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 motion-reduce:transition-none"
              >
                <AppImage skeleton={false} width={190} height={32} src="/img/logos/creators.svg" alt="" className="h-6 w-auto lg:h-8" />
              </Link>
            </div>
          </div>
        </header>

        <div key={contentKey} className="flex flex-1 flex-col animate-page-enter">
          {children}
        </div>
      </div>
    </ZyntHeaderContext.Provider>
  );
}
