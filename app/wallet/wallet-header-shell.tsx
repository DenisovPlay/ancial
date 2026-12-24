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
import Link from '@/app/components/app-link';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { useLivePathname } from '../lib/use-live-pathname';
import WalletLogo from './wallet-logo';

const EASE_HEADER = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none';

type WalletHeaderContextValue = {
  setAside: (pathname: string, node: ReactNode | null) => void;
  setTitleOverride: (pathname: string, title: string | null) => void;
  setHidden: (pathname: string, hidden: boolean) => void;
};

const WalletHeaderContext = createContext<WalletHeaderContextValue>({
  setAside: () => {},
  setTitleOverride: () => {},
  setHidden: () => {},
});

/** Регистрирует правый слот (кнопки действий, фильтры) в общем хедере кошелька. */
export function useWalletHeaderSlot(node: ReactNode | null) {
  const pathname = useLivePathname() ?? '';
  const { setAside } = useContext(WalletHeaderContext);

  useEffect(() => {
    if (!pathname) return undefined;
    setAside(pathname, node);
    return () => setAside(pathname, null);
  }, [pathname, node, setAside]);
}

/** Задаёт динамический заголовок для подстраницы кошелька (например, название мерчанта). */
export function useWalletHeaderTitle(title: string | null | undefined) {
  const pathname = useLivePathname() ?? '';
  const { setTitleOverride } = useContext(WalletHeaderContext);

  useEffect(() => {
    if (!pathname) return undefined;
    setTitleOverride(pathname, title || null);
    return () => setTitleOverride(pathname, null);
  }, [pathname, title, setTitleOverride]);
}

/** Временно скрывает общий хедер кошелька (например, на интро-экране без счетов). */
export function useWalletHeaderHidden(hidden: boolean) {
  const pathname = useLivePathname() ?? '';
  const { setHidden } = useContext(WalletHeaderContext);

  useEffect(() => {
    if (!pathname) return undefined;
    setHidden(pathname, hidden);
    return () => setHidden(pathname, false);
  }, [pathname, hidden, setHidden]);
}

type WalletBackMode = 'none' | 'all' | 'desktop';

function resolveWalletMeta(
  pathname: string,
  lang: Record<string, string> | null,
): {
  isHome: boolean;
  backMode: WalletBackMode;
  title: string;
  backHref: string;
  maxWidth: 'max-w-screen-2xl' | 'max-w-screen-md' | 'max-w-3xl';
  ambientClass: string;
  surfaceClass: string;
} {
  if (pathname === '/wallet') {
    return {
      isHome: true,
      backMode: 'none',
      title: '',
      backHref: '/wallet',
      maxWidth: 'max-w-screen-2xl',
      ambientClass: 'from-lime-800/50 lg:from-transparent',
      surfaceClass: 'bg-black',
    };
  }
  if (pathname === '/wallet/history') {
    return {
      isHome: false,
      backMode: 'desktop',
      title: lang?.history || 'История',
      backHref: '/wallet',
      maxWidth: 'max-w-screen-2xl',
      ambientClass: '',
      surfaceClass: 'bg-black',
    };
  }
  if (pathname.startsWith('/wallet/qr')) {
    return {
      isHome: false,
      backMode: 'desktop',
      title: lang?.qrscanner || 'QR Сканер',
      backHref: '/wallet',
      maxWidth: 'max-w-screen-md',
      ambientClass: '',
      surfaceClass: 'bg-black',
    };
  }
  if (pathname === '/wallet/merchant') {
    return {
      isHome: false,
      backMode: 'all',
      title: lang?.merchant || 'Мерчант',
      backHref: '/wallet',
      maxWidth: 'max-w-screen-2xl',
      ambientClass: 'from-lime-800/50 lg:from-transparent',
      surfaceClass: 'bg-black',
    };
  }
  if (pathname.startsWith('/wallet/merchant/about')) {
    return {
      isHome: false,
      backMode: 'all',
      title: lang?.merchant || 'Мерчант',
      backHref: '/wallet/merchant',
      maxWidth: 'max-w-screen-2xl',
      ambientClass: 'from-lime-800/50 lg:from-transparent',
      surfaceClass: 'bg-black',
    };
  }
  if (pathname.startsWith('/wallet/account/')) {
    return {
      isHome: false,
      backMode: 'all',
      title: lang?.bankaccount || 'Банковский счёт',
      backHref: '/wallet',
      maxWidth: 'max-w-screen-2xl',
      ambientClass: '',
      surfaceClass: 'bg-black',
    };
  }
  if (pathname.startsWith('/wallet/form')) {
    return {
      isHome: false,
      backMode: 'all',
      title: lang?.payment_form || 'Платёжная форма',
      backHref: '/wallet',
      maxWidth: 'max-w-3xl',
      ambientClass: '',
      surfaceClass: 'bg-zinc-950',
    };
  }
  return {
    isHome: false,
    backMode: 'all',
    title: lang?.wallet || 'Кошелёк',
    backHref: '/wallet',
    maxWidth: 'max-w-screen-2xl',
    ambientClass: '',
    surfaceClass: 'bg-black',
  };
}

export default function WalletHeaderShell({ children }: { children: ReactNode }) {
  const { lang } = useAuth();
  const pathname = useLivePathname() ?? '/wallet';

  const [embededForm, setEmbededForm] = useState(false);
  useEffect(() => {
    if (!pathname.startsWith('/wallet/form')) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- синхронизация режима iframe при смене маршрута
      setEmbededForm(false);
      return;
    }
    try {
      setEmbededForm(new URLSearchParams(window.location.search).get('embeded') === '1');
    } catch {
      setEmbededForm(false);
    }
  }, [pathname]);

  const [asides, setAsides] = useState<Record<string, ReactNode>>({});
  const [titleOverrides, setTitleOverrides] = useState<Record<string, string>>({});
  const [hiddenMap, setHiddenMap] = useState<Record<string, boolean>>({});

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

  const setTitleOverride = useCallback((route: string, title: string | null) => {
    setTitleOverrides((prev) => {
      if (!title) {
        if (!(route in prev)) return prev;
        const copy = { ...prev };
        delete copy[route];
        return copy;
      }
      if (prev[route] === title) return prev;
      return { ...prev, [route]: title };
    });
  }, []);

  const setHidden = useCallback((route: string, hidden: boolean) => {
    setHiddenMap((prev) => {
      if (!hidden) {
        if (!(route in prev)) return prev;
        const copy = { ...prev };
        delete copy[route];
        return copy;
      }
      if (prev[route] === true) return prev;
      return { ...prev, [route]: true };
    });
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

  const contextValue = useMemo<WalletHeaderContextValue>(
    () => ({ setAside, setTitleOverride, setHidden }),
    [setAside, setTitleOverride, setHidden],
  );

  if (embededForm) {
    return (
      <WalletHeaderContext.Provider value={contextValue}>
        {children}
      </WalletHeaderContext.Provider>
    );
  }

  const meta = resolveWalletMeta(pathname, lang);
  const resolvedTitle = titleOverrides[pathname] ?? meta.title;
  const isHidden = Boolean(hiddenMap[pathname]);
  const showBack = meta.backMode !== 'none';
  const asideVisible = Boolean(currentAside);

  const headerFade = meta.surfaceClass === 'bg-zinc-950'
    ? 'from-zinc-950 via-zinc-950/90 to-transparent'
    : 'from-black via-black/90 to-transparent';

  return (
    <WalletHeaderContext.Provider value={contextValue}>
      <div className={cn('relative flex flex-1 flex-col text-white', meta.surfaceClass)}>
        {meta.ambientClass && !isHidden ? (
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-[70dvh] bg-gradient-to-b via-transparent to-transparent',
              meta.ambientClass,
            )}
          />
        ) : null}

        {!isHidden ? (
          <header
            className={cn(
              'sticky top-0 flex w-full items-center justify-center bg-gradient-to-b px-3 pt-3 lg:px-0',
              headerFade,
            )}
            style={{ zIndex: 99 }}
          >
            <div
              className={cn(
                'relative z-10 flex h-11 w-full items-center justify-between gap-3 transition-[max-width]',
                EASE_HEADER,
                meta.maxWidth,
              )}
            >
              <Link
                href={meta.backHref}
                tabIndex={showBack ? undefined : -1}
                aria-disabled={!showBack || undefined}
                onClick={(event) => {
                  if (!showBack) event.preventDefault();
                }}
                className={cn(
                  'relative flex min-w-0 items-center text-3xl font-extralight leading-tight transition-[color,scale,transform]',
                  EASE_HEADER,
                  meta.backMode === 'all'
                    ? 'cursor-pointer hover:text-zinc-300 active:scale-95'
                    : meta.backMode === 'desktop'
                      ? 'pointer-events-none cursor-default lg:pointer-events-auto lg:cursor-pointer lg:hover:text-zinc-300 lg:active:scale-95'
                      : 'pointer-events-none cursor-default',
                )}
              >
                <span
                  aria-hidden={!showBack || undefined}
                  className={cn(
                    'flex h-8 shrink-0 items-center justify-center overflow-hidden transition-[width,margin,opacity,scale,transform]',
                    EASE_HEADER,
                    meta.backMode === 'all'
                      ? 'mr-2 w-8 opacity-100 scale-100'
                      : meta.backMode === 'desktop'
                        ? 'mr-0 w-0 opacity-0 scale-75 lg:mr-2 lg:w-8 lg:opacity-100 lg:scale-100'
                        : 'mr-0 w-0 opacity-0 scale-75',
                  )}
                >
                  <Icon name="IC-chevron-left" className="inline h-8 w-8 shrink-0 fill-white" />
                </span>

                {meta.isHome ? (
                  <WalletLogo className="h-6 shrink-0 sm:h-8" />
                ) : (
                  <span key={pathname} className="truncate animate-opacity-fade-in [animation-duration:250ms]">
                    {resolvedTitle}
                  </span>
                )}
              </Link>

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
        ) : null}

        <div className="relative z-10 flex flex-1 flex-col">
          <div key={pathname} className="flex flex-1 flex-col animate-page-enter">
            {children}
          </div>
        </div>
      </div>
    </WalletHeaderContext.Provider>
  );
}
