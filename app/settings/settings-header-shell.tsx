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
import { useIsNotFoundPage } from '../lib/not-found-state';
import { useLivePathname } from '../lib/use-live-pathname';
import { LEGAL_CATALOG } from '../about/legal/documents/catalog';

const EASE_HEADER = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none';

type SettingsHeaderContextValue = {
  setAside: (pathname: string, node: ReactNode | null) => void;
};

const SettingsHeaderContext = createContext<SettingsHeaderContextValue>({
  setAside: () => {},
});

/** Регистрирует правое действие в общем хедере настроек (например, шестерёнка в `/settings/cache`). */
export function useSettingsHeaderAside(node: ReactNode | null) {
  const pathname = useLivePathname() ?? '';
  const { setAside } = useContext(SettingsHeaderContext);

  useEffect(() => {
    if (!pathname) return undefined;
    setAside(pathname, node);
    return () => setAside(pathname, null);
  }, [pathname, node, setAside]);
}

function resolveSettingsMeta(pathname: string, lang: Record<string, string> | null): {
  title: string;
  backHref: string | null;
  accentClass: string;
  maxWidth: 'max-w-3xl' | 'max-w-4xl';
} | null {
  if (pathname.startsWith('/about/legal/') && pathname !== '/about/legal/') {
    const slug = pathname.slice('/about/legal/'.length);
    const doc = LEGAL_CATALOG.find((item) => item.slug === slug);
    if (!doc) return null;
    const isRu = doc.lang === 'ru';
    return {
      title: isRu ? (lang?.documents || 'Документы') : 'Documents',
      backHref: '/about/legal',
      accentClass: '',
      maxWidth: 'max-w-3xl',
    };
  }

  switch (pathname) {
    case '/settings':
      return { title: lang?.settings || 'Настройки', backHref: null, accentClass: 'from-blue-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/account':
      return { title: lang?.account || 'Аккаунт', backHref: '/settings', accentClass: 'from-pink-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/cache':
      return { title: lang?.cache_settings || 'Память', backHref: '/settings', accentClass: 'from-purple-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/notifications':
      return { title: lang?.notif || 'Уведомления', backHref: '/settings', accentClass: 'from-amber-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/socials':
      return { title: lang?.socialnetworks || 'Социальные сети', backHref: '/settings', accentClass: 'from-lime-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/ui':
      return { title: lang?.interface_settings || 'Интерфейс', backHref: '/settings', accentClass: 'from-cyan-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security':
      return { title: lang?.security || 'Безопасность', backHref: '/settings', accentClass: 'from-blue-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security/2fa':
      return { title: lang?.twofa_title || 'Двухфакторная защита', backHref: '/settings/security', accentClass: 'from-rose-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security/contacts':
      return { title: lang?.phoneandnumber || 'Телефон и почта', backHref: '/settings/security', accentClass: 'from-emerald-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security/passkeys':
      return { title: lang?.passkeys_title || 'Passkeys', backHref: '/settings/security', accentClass: 'from-teal-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security/password':
      return { title: lang?.password || 'Пароль', backHref: '/settings/security', accentClass: 'from-amber-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security/privacy':
      return { title: lang?.confidentiality || 'Конфиденциальность', backHref: '/settings/security', accentClass: 'from-purple-400/25', maxWidth: 'max-w-3xl' };
    case '/settings/security/privacy/blocked':
      return { title: lang?.blocked_users_title || 'Чёрный список', backHref: '/settings/security/privacy', accentClass: '', maxWidth: 'max-w-3xl' };
    case '/settings/security/services':
      return { title: lang?.connected_services || 'Подключённые сервисы', backHref: '/settings/security', accentClass: '', maxWidth: 'max-w-3xl' };
    case '/settings/security/sessions':
      return { title: lang?.active_sessions || 'Активные сессии', backHref: '/settings/security', accentClass: 'from-sky-400/25', maxWidth: 'max-w-3xl' };
    case '/about':
      return { title: `${lang?.about || 'О'} Zypo`, backHref: '/settings', accentClass: '', maxWidth: 'max-w-3xl' };
    case '/about/contacts':
      return { title: lang?.contacts || 'Контакты', backHref: '/about', accentClass: '', maxWidth: 'max-w-4xl' };
    case '/about/doodles':
      return { title: lang?.doodles || 'Дудлы', backHref: '/about', accentClass: '', maxWidth: 'max-w-3xl' };
    case '/about/guides':
      return { title: lang?.guides || 'Гайды', backHref: '/about', accentClass: '', maxWidth: 'max-w-4xl' };
    case '/about/guides/app':
      return { title: lang?.guides || 'Гайды', backHref: '/about/guides', accentClass: '', maxWidth: 'max-w-4xl' };
    case '/about/guides/publish-song':
      return { title: lang?.guides || 'Гайды', backHref: '/about/guides', accentClass: '', maxWidth: 'max-w-4xl' };
    case '/about/legal':
      return { title: lang?.documents || 'Документы', backHref: '/about', accentClass: '', maxWidth: 'max-w-4xl' };
    default:
      return null;
  }
}

export default function SettingsHeaderShell({ children }: { children: ReactNode }) {
  const { lang } = useAuth();
  const isNotFound = useIsNotFoundPage();
  const pathname = useLivePathname() ?? '/settings';
  const meta = useMemo(() => resolveSettingsMeta(pathname, lang), [pathname, lang]);
  const [asides, setAsides] = useState<Record<string, ReactNode>>({});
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

  const currentAside = asides[pathname] ?? null;
  const [renderedAside, setRenderedAside] = useState<ReactNode>(currentAside);
  const asideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (asideTimerRef.current !== null) {
      window.clearTimeout(asideTimerRef.current);
      asideTimerRef.current = null;
    }
    if (currentAside) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- буфер последнего правого слота на время анимации ухода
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

  const contextValue = useMemo<SettingsHeaderContextValue>(() => ({ setAside }), [setAside]);

  if (!meta || isNotFound) {
    return (
      <SettingsHeaderContext.Provider value={contextValue}>
        {children}
      </SettingsHeaderContext.Provider>
    );
  }

  const showBack = Boolean(meta.backHref);
  const asideVisible = Boolean(currentAside);

  return (
    <SettingsHeaderContext.Provider value={contextValue}>
      <div className="relative flex flex-1 flex-col">
        {meta.accentClass ? (
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-[70dvh] bg-gradient-to-b via-transparent to-transparent md:hidden',
              meta.accentClass,
            )}
          />
        ) : null}

        <header
          className={cn(
            'sticky top-0 flex w-full items-center justify-center px-3 pt-3 lg:px-0',
            pathname === '/about' ? 'bg-black' : 'bg-gradient-to-b from-black via-black/90 to-transparent',
          )}
          style={{ zIndex: 99 }}
        >
          <div className={cn('relative z-10 flex h-10 w-full items-center justify-between gap-3 transition-[max-width]', EASE_HEADER, meta.maxWidth)}>
            <Link
              href={meta.backHref ?? '/settings'}
              tabIndex={showBack ? undefined : -1}
              aria-disabled={!showBack || undefined}
              onClick={(event) => {
                if (!showBack) event.preventDefault();
              }}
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

        <div className="relative z-10 flex flex-1 flex-col">
          <div key={pathname} className="flex flex-1 flex-col animate-page-enter">
            {children}
          </div>
        </div>
      </div>
    </SettingsHeaderContext.Provider>
  );
}
