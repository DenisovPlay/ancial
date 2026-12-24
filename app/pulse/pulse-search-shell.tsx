'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { useLivePathname } from '../lib/use-live-pathname';
import { PulseHeader } from './pulse-header';
import { getPulseNavigationTarget } from './pulse-navigation';

type PulseHeaderSearchContextValue = {
  searchValue: string;
  setSearchValue: (value: string) => void;
  /** true, когда общий PulseHeader уже смонтирован в layout (главная Pulse и /pulse/search). */
  hasSharedHeader: boolean;
};

const PulseHeaderSearchContext = createContext<PulseHeaderSearchContextValue>({
  searchValue: '',
  setSearchValue: () => {},
  hasSharedHeader: false,
});

export function usePulseHeaderSearch() {
  return useContext(PulseHeaderSearchContext);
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
  const pathname = useLivePathname();
  const { isAuthenticated, lang } = useAuth();

  const isHome = pathname === '/pulse';
  const isSearchPage = pathname === '/pulse/search';
  const showSharedHeader = isHome || isSearchPage;

  const [searchValue, setSearchValueState] = useState(() => (isSearchPage ? readUrlQuery() : ''));
  const lastRouteRef = useRef(pathname);
  const lastUrlQueryRef = useRef(isSearchPage ? readUrlQuery() : '');

  const setSearchValue = useCallback((value: string) => {
    setSearchValueState(value);
  }, []);

  // Синхронизируем строку поиска при переходах Назад/Вперёд и уходе с /pulse/search на главную.
  useEffect(() => {
    const prevRoute = lastRouteRef.current;
    lastRouteRef.current = pathname;
    if (isSearchPage) {
      const nextUrlQuery = readUrlQuery();
      if (prevRoute === '/pulse' && nextUrlQuery !== searchValue && searchValue.trim()) {
        // Автопереход с главной: сохраняем актуальный ввод, который мог успеть вырасти во время перехода.
        lastUrlQueryRef.current = nextUrlQuery;
        return;
      }
      if (nextUrlQuery !== lastUrlQueryRef.current) {
        lastUrlQueryRef.current = nextUrlQuery;
        setSearchValueState(nextUrlQuery);
      }
    } else if (isHome && prevRoute === '/pulse/search') {
      lastUrlQueryRef.current = '';
      setSearchValueState('');
    }
  }, [isHome, isSearchPage, pathname, searchValue]);

  // Реагируем на popstate (Назад/Вперёд внутри /pulse/search?q=...).
  useEffect(() => {
    if (!isSearchPage) return undefined;
    const onPopState = () => {
      const q = readUrlQuery();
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

  const value = useMemo<PulseHeaderSearchContextValue>(() => ({
    searchValue,
    setSearchValue,
    hasSharedHeader: showSharedHeader,
  }), [searchValue, setSearchValue, showSharedHeader]);

  return (
    <PulseHeaderSearchContext.Provider value={value}>
      {showSharedHeader ? (
        <PulseHeader
          className="bg-gradient-to-b from-black via-black/90 to-transparent"
          isAuthenticated={isAuthenticated}
          lang={lang}
          onLogoClick={() => {
            setSearchValueState('');
            router.push('/pulse');
          }}
          onOpenMyPulse={() => openPulseSubpage('/pulse/my')}
          onSubmitSearch={handleSubmit}
          searchValue={searchValue}
          setSearchValue={setSearchValue}
          placeholder={isSearchPage ? (lang?.pulse_search || 'Поиск') : (lang?.pulse_search || 'Поиск по Pulse')}
          hideSearchOnMobile={isHome}
          hideProfileOnMobile
          centerLogoOnMobile={isHome}
        />
      ) : null}
      {children}
    </PulseHeaderSearchContext.Provider>
  );
}
