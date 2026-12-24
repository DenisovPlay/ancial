'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { goBackOr } from '../lib/go-back';
import { useLivePathname } from '../lib/use-live-pathname';

const EASE_HEADER = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none';

type FeedHeaderContextValue = {
  setAside: (pathname: string, node: ReactNode | null) => void;
  setBadge: (pathname: string, node: ReactNode | null) => void;
  setBackHandler: (pathname: string, handler: (() => void) | null) => void;
};

const FeedHeaderContext = createContext<FeedHeaderContextValue>({
  setAside: () => {},
  setBadge: () => {},
  setBackHandler: () => {},
});

/** Регистрирует правое действие в общем хедере ленты (например, кнопка закладок на `/feed`). */
export function useFeedHeaderAside(node: ReactNode | null) {
  const pathname = useLivePathname() ?? '';
  const { setAside } = useContext(FeedHeaderContext);

  useEffect(() => {
    if (!pathname) return undefined;
    setAside(pathname, node);
    return () => setAside(pathname, null);
  }, [pathname, node, setAside]);
}

/** Регистрирует бейдж темы/раздела рядом с заголовком «Лента». */
export function useFeedHeaderBadge(node: ReactNode | null) {
  const pathname = useLivePathname() ?? '';
  const { setBadge } = useContext(FeedHeaderContext);

  useEffect(() => {
    if (!pathname) return undefined;
    setBadge(pathname, node);
    return () => setBadge(pathname, null);
  }, [pathname, node, setBadge]);
}

/** Регистрирует обработчик кнопки «Назад» для подстраниц ленты (создание/правка/пост). */
export function useFeedHeaderBack(handler: (() => void) | null) {
  const pathname = useLivePathname() ?? '';
  const { setBackHandler } = useContext(FeedHeaderContext);
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!pathname || !handler) return undefined;
    const stable = () => handlerRef.current?.();
    setBackHandler(pathname, stable);
    return () => setBackHandler(pathname, null);
  }, [pathname, Boolean(handler), setBackHandler]); // eslint-disable-line react-hooks/exhaustive-deps -- handler хранится в handlerRef
}

function resolveFeedMeta(pathname: string, lang: Record<string, string> | null): {
  isSubpage: boolean;
  title: string;
} {
  if (pathname === '/feed/create') {
    return { isSubpage: true, title: lang?.newpost || 'Новая запись' };
  }
  if (pathname.startsWith('/feed/edit')) {
    const edit = lang?.edit || 'Редактировать';
    const post = (lang?.post || 'пост').toLowerCase();
    return { isSubpage: true, title: `${edit} ${post}` };
  }
  if (pathname.startsWith('/feed/post/')) {
    return { isSubpage: true, title: lang?.post || 'Пост' };
  }
  return { isSubpage: false, title: lang?.feed || 'Лента' };
}

export default function FeedHeaderShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { lang } = useAuth();
  const pathname = useLivePathname() ?? '/feed';
  const meta = useMemo(() => resolveFeedMeta(pathname, lang), [pathname, lang]);

  const [asides, setAsides] = useState<Record<string, ReactNode>>({});
  const [badges, setBadges] = useState<Record<string, ReactNode>>({});
  const backHandlersRef = useRef<Record<string, () => void>>({});

  const setAside = useCallback((route: string, node: ReactNode | null) => {
    setAsides((prev) => {
      if (node === null || node === undefined) {
        if (!(route in prev)) return prev;
        const copy = { ...prev };
        delete copy[route];
        return copy;
      }
      return { ...prev, [route]: node };
    });
  }, []);

  const setBadge = useCallback((route: string, node: ReactNode | null) => {
    setBadges((prev) => {
      if (node === null || node === undefined) {
        if (!(route in prev)) return prev;
        const copy = { ...prev };
        delete copy[route];
        return copy;
      }
      return { ...prev, [route]: node };
    });
  }, []);

  const setBackHandler = useCallback((route: string, handler: (() => void) | null) => {
    if (!handler) {
      delete backHandlersRef.current[route];
      return;
    }
    backHandlersRef.current[route] = handler;
  }, []);

  const currentAside = asides[pathname] ?? null;
  const [renderedAside, setRenderedAside] = useState<ReactNode>(currentAside);
  const asideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (asideTimerRef.current !== null) {
      window.clearTimeout(asideTimerRef.current);
      asideTimerRef.current = null;
    }
    if (currentAside) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- буфер правого слота на время анимации ухода
      setRenderedAside(currentAside);
    } else if (renderedAside) {
      asideTimerRef.current = window.setTimeout(() => {
        setRenderedAside(null);
        asideTimerRef.current = null;
      }, 300);
    }
    return () => {
      if (asideTimerRef.current !== null) {
        window.clearTimeout(asideTimerRef.current);
        asideTimerRef.current = null;
      }
    };
  }, [currentAside, renderedAside]);

  const currentBadge = badges[pathname] ?? null;
  const [renderedBadge, setRenderedBadge] = useState<ReactNode>(currentBadge);
  const badgeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (badgeTimerRef.current !== null) {
      window.clearTimeout(badgeTimerRef.current);
      badgeTimerRef.current = null;
    }
    if (currentBadge) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- буфер бейджа темы на время анимации ухода
      setRenderedBadge(currentBadge);
    } else if (renderedBadge) {
      badgeTimerRef.current = window.setTimeout(() => {
        setRenderedBadge(null);
        badgeTimerRef.current = null;
      }, 300);
    }
    return () => {
      if (badgeTimerRef.current !== null) {
        window.clearTimeout(badgeTimerRef.current);
        badgeTimerRef.current = null;
      }
    };
  }, [currentBadge, renderedBadge]);

  const handleBack = useCallback(() => {
    const custom = backHandlersRef.current[pathname];
    if (custom) {
      custom();
      return;
    }
    goBackOr(router, '/feed');
  }, [pathname, router]);

  const contextValue = useMemo<FeedHeaderContextValue>(
    () => ({ setAside, setBadge, setBackHandler }),
    [setAside, setBadge, setBackHandler],
  );

  const showBack = meta.isSubpage;
  const asideVisible = Boolean(currentAside);
  const badgeVisible = Boolean(currentBadge);

  return (
    <FeedHeaderContext.Provider value={contextValue}>
      <div className="relative flex flex-1 flex-col">
        <header
          className={cn(
            'sticky top-0 flex w-full items-center justify-center px-3 pt-3 md:px-0',
            showBack ? 'bg-gradient-to-b from-black via-black/90 to-transparent' : 'bg-black',
          )}
          style={{ zIndex: 40 }}
        >
          <div className="relative z-10 flex h-10 w-full max-w-3xl items-center">
            <button
              type="button"
              onClick={handleBack}
              tabIndex={showBack ? undefined : -1}
              aria-disabled={!showBack || undefined}
              className={cn(
                'flex min-w-0 items-center text-3xl font-extralight leading-tight transition-[color,scale,transform]',
                EASE_HEADER,
                showBack
                  ? 'cursor-pointer hover:text-zinc-300 active:scale-95'
                  : 'pointer-events-none cursor-default',
              )}
            >
              <span
                aria-hidden={!showBack || undefined}
                className={cn(
                  'flex h-8 shrink-0 items-center justify-center overflow-hidden transition-[width,margin,opacity,scale,transform]',
                  EASE_HEADER,
                  showBack
                    ? 'mr-3 w-8 opacity-100 scale-100'
                    : 'mr-0 w-0 opacity-0 scale-75',
                )}
              >
                <Icon name="IC-chevron-left" className="inline h-8 w-8 shrink-0 fill-white" />
              </span>
              <span key={pathname} className="truncate animate-opacity-fade-in [animation-duration:250ms]">
                {meta.title}
              </span>
            </button>

            {renderedBadge ? (
              <div
                aria-hidden={!badgeVisible || undefined}
                className={cn(
                  'ml-1.5 shrink-0 transition-[opacity,scale,transform]',
                  EASE_HEADER,
                  badgeVisible ? 'opacity-100 scale-100' : 'pointer-events-none opacity-0 scale-95',
                )}
              >
                {renderedBadge}
              </div>
            ) : null}

            {renderedAside ? (
              <div
                aria-hidden={!asideVisible || undefined}
                className={cn(
                  'absolute inset-y-0 right-0 flex shrink-0 items-center transition-[opacity,translate,scale,transform]',
                  EASE_HEADER,
                  asideVisible
                    ? 'pointer-events-auto opacity-100 translate-x-0 scale-100'
                    : 'pointer-events-none opacity-0 translate-x-2 scale-95',
                )}
              >
                {renderedAside}
              </div>
            ) : null}
          </div>
        </header>

        <div className="relative z-10 flex flex-1 flex-col">
          <div key={pathname} className="flex flex-1 flex-col animate-page-enter">
            {children}
          </div>
        </div>
      </div>
    </FeedHeaderContext.Provider>
  );
}
