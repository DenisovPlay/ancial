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
import { useAuth } from '../context/AuthContext';
import { goBackOr } from '../lib/go-back';
import { useIsNotFoundPage } from '../lib/not-found-state';
import { useLivePathname } from '../lib/use-live-pathname';
import { PulseHeader, type PulseHeaderBackMode } from './pulse-header';
import { getPulseNavigationTarget } from './pulse-navigation';

type HeaderOverride = {
  aside?: ReactNode;
  onBack?: () => void;
  title?: string;
};

type PulseHeaderSearchContextValue = {
  searchValue: string;
  setSearchValue: (value: string) => void;
  hasSharedHeader: boolean;
  setHeaderOverride: (pathname: string, override: HeaderOverride | null) => void;
};

const PulseHeaderSearchContext = createContext<PulseHeaderSearchContextValue>({
  searchValue: '',
  setSearchValue: () => {},
  hasSharedHeader: false,
  setHeaderOverride: () => {},
});

export function usePulseHeaderSearch() {
  return useContext(PulseHeaderSearchContext);
}

/** Регистрирует правый слот / кнопку «Назад» / заголовок для текущего маршрута в общем PulseHeader. */
export function usePulseHeaderSlot(override: HeaderOverride) {
  const pathname = useLivePathname() ?? '';
  const { setHeaderOverride } = usePulseHeaderSearch();
  const onBackRef = useRef(override.onBack);
  useEffect(() => {
    onBackRef.current = override.onBack;
  }, [override.onBack]);

  useEffect(() => {
    if (!pathname) return undefined;
    setHeaderOverride(pathname, {
      aside: override.aside,
      title: override.title,
      onBack: override.onBack ? () => onBackRef.current?.() : undefined,
    });
    return () => setHeaderOverride(pathname, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callback держим в ref, чтобы не дёргать layout на каждый рендер
  }, [pathname, override.aside, override.title, setHeaderOverride]);
}

function readUrlQuery() {
  if (typeof window === 'undefined') return '';
  try {
    return new URLSearchParams(window.location.search).get('q') ?? '';
  } catch {
    return '';
  }
}

export default function PulseSearchShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const isNotFound = useIsNotFoundPage();
  const pathname = useLivePathname() ?? '';
  const { isAuthenticated, lang } = useAuth();

  const isHome = pathname === '/pulse';
  const isTvPage = pathname === '/pulse/tv';
  const isSearchPage = pathname === '/pulse/search';
  const isMyPage = pathname === '/pulse/my';
  const isLibraryPage = pathname === '/pulse/library';
  const isDislikesPage = pathname === '/pulse/library/dislikes';
  const isTrackPage = pathname.startsWith('/pulse/track/');
  const isPlaylistPage = pathname.startsWith('/pulse/playlist/');
  const isArtistPage = pathname.startsWith('/pulse/artist/');
  const isSearchSubPage = pathname.startsWith('/pulse/search/');
  const isShelfPage = pathname.startsWith('/pulse/shelf/');
  const isUserPage = pathname.startsWith('/pulse/user/');

  const isBackOnlyHeader =
    isPlaylistPage || isArtistPage || isMyPage || isLibraryPage || isDislikesPage || isSearchSubPage || isShelfPage || isUserPage;
  const contentKey = isHome || isSearchPage ? 'pulse-search' : pathname;

  const [overrides, setOverrides] = useState<Record<string, HeaderOverride>>({});
  const setHeaderOverride = useCallback((route: string, next: HeaderOverride | null) => {
    setOverrides((prev) => {
      if (!next) {
        if (!(route in prev)) return prev;
        const copy = { ...prev };
        delete copy[route];
        return copy;
      }
      return { ...prev, [route]: next };
    });
  }, []);

  const currentOverride = overrides[pathname];

  const [searchValue, setSearchValueState] = useState(() => (isSearchPage ? readUrlQuery() : ''));
  const lastRouteRef = useRef(pathname);
  const lastUrlQueryRef = useRef(isSearchPage ? readUrlQuery() : '');
  const userEditedRef = useRef(false);

  const setSearchValue = useCallback((value: string) => {
    userEditedRef.current = true;
    lastUrlQueryRef.current = readUrlQuery();
    setSearchValueState(value);
  }, []);

  useEffect(() => {
    const prevRoute = lastRouteRef.current;
    lastRouteRef.current = pathname;
    if (isSearchPage) {
      const nextUrlQuery = readUrlQuery();
      // При переходе с /pulse или во время ручного ввода никогда не затираем поле устаревшим ?q= из URL.
      if (prevRoute === '/pulse' || userEditedRef.current) {
        lastUrlQueryRef.current = nextUrlQuery;
        userEditedRef.current = false;
        return;
      }
      if (nextUrlQuery !== lastUrlQueryRef.current) {
        lastUrlQueryRef.current = nextUrlQuery;
        setSearchValueState(nextUrlQuery);
      }
    } else if (isHome && prevRoute === '/pulse/search') {
      userEditedRef.current = false;
      lastUrlQueryRef.current = '';
      setSearchValueState('');
    } else {
      userEditedRef.current = false;
    }
  }, [isHome, isSearchPage, pathname]);

  useEffect(() => {
    if (!isSearchPage) return undefined;
    const onPopState = () => {
      const q = readUrlQuery();
      userEditedRef.current = false;
      lastUrlQueryRef.current = q;
      setSearchValueState(q);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isSearchPage]);

  const openPulseSubpage = useCallback((path: string) => {
    const target = getPulseNavigationTarget(path);
    if (target.type === 'internal') {
      router.push(target.href);
      return;
    }
    window.location.assign(target.href);
  }, [router]);

  const handleSubmit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const target = `/pulse/search?q=${encodeURIComponent(searchValue)}`;
    if (isSearchPage) {
      router.push(target);
      return;
    }
    openPulseSubpage(target);
  }, [isSearchPage, openPulseSubpage, router, searchValue]);

  const handleBack = useCallback(() => {
    if (currentOverride?.onBack) {
      currentOverride.onBack();
      return;
    }
    if (isMyPage) {
      router.push('/pulse');
      return;
    }
    if (isLibraryPage) {
      router.push('/pulse/my');
      return;
    }
    if (isDislikesPage) {
      router.push('/pulse/library');
      return;
    }
    goBackOr(router, '/pulse', { internalOnly: true });
  }, [currentOverride, isDislikesPage, isLibraryPage, isMyPage, router]);

  const backMode: PulseHeaderBackMode = isTrackPage
    ? 'mobile'
    : isMyPage
      ? 'desktop'
      : isBackOnlyHeader
        ? 'all'
        : 'none';

  const value = useMemo<PulseHeaderSearchContextValue>(() => ({
    searchValue,
    setSearchValue,
    hasSharedHeader: true,
    setHeaderOverride,
  }), [searchValue, setSearchValue, setHeaderOverride]);

  if (isTvPage || isNotFound) {
    return <>{children}</>;
  }

  return (
    <PulseHeaderSearchContext.Provider value={value}>
      <PulseHeader
        className="bg-gradient-to-b from-black via-black/90 to-transparent"
        isAuthenticated={isAuthenticated}
        lang={lang}
        onBack={backMode !== 'none' ? handleBack : undefined}
        backMode={backMode}
        pageTitle={isDislikesPage ? (currentOverride?.title || lang?.pulse_dislikes_library || 'Не интересно') : currentOverride?.title}
        onLogoClick={() => {
          setSearchValueState('');
          router.push('/pulse');
        }}
        onOpenMyPulse={() => openPulseSubpage('/pulse/my')}
        onSubmitSearch={handleSubmit}
        searchValue={searchValue}
        setSearchValue={setSearchValue}
        placeholder={isSearchPage ? (lang?.pulse_search || 'Поиск') : (lang?.pulse_search || 'Поиск по Pulse')}
        hideSearch={isBackOnlyHeader}
        hideSearchOnMobile={isHome || isTrackPage}
        hideProfile={isBackOnlyHeader}
        hideProfileOnMobile
        centerLogoOnMobile={isHome}
        showCreators={isMyPage}
        aside={isMyPage ? undefined : currentOverride?.aside}
      />
      <div key={contentKey} className="flex flex-1 flex-col animate-page-enter">
        {children}
      </div>
    </PulseHeaderSearchContext.Provider>
  );
}
