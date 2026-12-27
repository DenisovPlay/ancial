'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from '@/app/components/app-link';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { PulseLogo, cn } from './pulse-components';

const EASE_HEADER = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none';

export type PulseHeaderBackMode = 'none' | 'all' | 'mobile' | 'desktop';

export function PulseHeader({
  className,
  isAuthenticated,
  lang,
  onBack,
  backMode = 'none',
  pageTitle,
  onLogoClick,
  onOpenMyPulse,
  onSubmitSearch,
  searchValue,
  setSearchValue,
  placeholder,
  hideSearch,
  hideSearchOnMobile,
  hideProfile,
  hideProfileOnMobile,
  centerLogoOnMobile,
  showCreators,
  autoFocusSearch,
  aside,
}: {
  className?: string;
  isAuthenticated: boolean;
  lang?: Record<string, string> | null;
  onBack?: () => void;
  backMode?: PulseHeaderBackMode;
  /** Если передан — плавно заменяет логотип на текстовый заголовок (например, «Не интересно»). */
  pageTitle?: string;
  onLogoClick: () => void;
  onOpenMyPulse: () => void;
  onSubmitSearch: (event: React.FormEvent<HTMLFormElement>) => void;
  searchValue: string;
  setSearchValue: (val: string) => void;
  placeholder?: string;
  hideSearch?: boolean;
  hideSearchOnMobile?: boolean;
  hideProfile?: boolean;
  hideProfileOnMobile?: boolean;
  centerLogoOnMobile?: boolean;
  showCreators?: boolean;
  autoFocusSearch?: boolean;
  aside?: React.ReactNode;
}) {
  const [isSearchFocused, setIsSearchFocused] = useState(Boolean(autoFocusSearch));
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [renderedAside, setRenderedAside] = useState<React.ReactNode>(aside);
  const [renderedTitle, setRenderedTitle] = useState<string>(pageTitle ?? '');
  const asideTimerRef = useRef<number | null>(null);
  const titleTimerRef = useRef<number | null>(null);

  // Сохраняем предыдущее содержимое aside / pageTitle на время плавного ухода (300 мс),
  // чтобы правые кнопки и заголовки исчезали так же плавно, как и появляются.
  useEffect(() => {
    if (asideTimerRef.current !== null) {
      window.clearTimeout(asideTimerRef.current);
      asideTimerRef.current = null;
    }
    if (aside) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- буфер последнего слота для анимации ухода
      setRenderedAside(aside);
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
  }, [aside, renderedAside]);

  useEffect(() => {
    if (titleTimerRef.current !== null) {
      window.clearTimeout(titleTimerRef.current);
      titleTimerRef.current = null;
    }
    if (pageTitle) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- буфер последнего заголовка для кроссфейда
      setRenderedTitle(pageTitle);
    } else if (renderedTitle) {
      titleTimerRef.current = window.setTimeout(() => {
        setRenderedTitle('');
        titleTimerRef.current = null;
      }, 300);
    }
    return () => {
      if (titleTimerRef.current !== null) {
        window.clearTimeout(titleTimerRef.current);
        titleTimerRef.current = null;
      }
    };
  }, [pageTitle, renderedTitle]);

  useEffect(() => {
    if (!autoFocusSearch) return undefined;
    const focusAtEnd = () => {
      const el = inputRef.current;
      if (!el) return;
      if (document.activeElement !== el) {
        el.focus({ preventScroll: true });
      }
      const len = el.value.length;
      try {
        el.setSelectionRange(len, len);
      } catch {
        // ignore selection errors on unsupported inputs
      }
    };
    focusAtEnd();
    const raf = window.requestAnimationFrame(focusAtEnd);
    const timer = window.setTimeout(focusAtEnd, 60);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [autoFocusSearch]);

  const effectiveHideSearch = Boolean(hideSearch);
  const effectiveHideSearchOnMobile = Boolean(effectiveHideSearch || hideSearchOnMobile);
  const effectiveSearchFocused = Boolean(isSearchFocused && !effectiveHideSearch);
  const showBack = Boolean(onBack && backMode !== 'none');
  const shouldCenterLogoMobile = Boolean(centerLogoOnMobile && effectiveHideSearchOnMobile && !effectiveSearchFocused && !showBack && !pageTitle);
  const isBackMode = showBack && backMode !== 'mobile';
  const showProfile = isAuthenticated && !hideProfile;
  const searchVisibleMobile = !effectiveHideSearch && !hideSearchOnMobile;
  const searchVisibleDesktop = !effectiveHideSearch;
  const showTitle = Boolean(pageTitle);
  const creatorsVisible = Boolean(showCreators);
  const asideVisible = Boolean(aside);

  return (
    <div
      className={cn('sticky top-0 flex w-full justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3', className)}
      style={{ zIndex: 1300 }}
    >
      <div className="relative flex h-12 w-full max-w-screen-2xl items-center px-3 lg:px-0">
        {/* Мобильный левый спейсер: плавно центрирует логотип на /pulse и уводит влево при поиске или «Назад» */}
        <div
          aria-hidden="true"
          className={cn(
            'lg:hidden transition-[flex-grow]',
            EASE_HEADER,
            shouldCenterLogoMobile ? 'grow' : 'grow-0',
          )}
        />

        {/* Постоянная группа «Назад + логотип / заголовок» (одни и те же DOM-узлы на всём /pulse/*) */}
        <button
          type="button"
          onClick={isBackMode ? onBack : onLogoClick}
          tabIndex={effectiveSearchFocused ? -1 : undefined}
          aria-hidden={effectiveSearchFocused || undefined}
          aria-label={isBackMode ? (lang?.back || 'Назад') : 'Pulse home'}
          className={cn(
            'relative z-20 flex shrink-0 cursor-pointer items-center overflow-hidden transition-[max-width,margin,opacity,scale,transform]',
            EASE_HEADER,
            'hover:opacity-80 active:scale-95',
            effectiveSearchFocused
              ? 'mr-0 max-w-0 opacity-0 scale-95 pointer-events-none'
              : cn('max-w-full opacity-100 scale-100', shouldCenterLogoMobile ? 'mr-0 lg:mr-3' : 'mr-3'),
          )}
        >
          {/* Шеврон «Назад» */}
          <span
            aria-hidden={!showBack || undefined}
            onClick={showBack && backMode === 'mobile' ? (event) => { event.stopPropagation(); onBack?.(); } : undefined}
            className={cn(
              'flex h-8 shrink-0 items-center justify-center overflow-hidden transition-[width,margin,opacity,scale,transform]',
              EASE_HEADER,
              backMode === 'all'
                ? 'mr-3 w-8 opacity-100 scale-100'
                : backMode === 'mobile'
                  ? 'mr-3 w-8 opacity-100 scale-100 md:mr-0 md:w-0 md:opacity-0 md:scale-75'
                  : backMode === 'desktop'
                    ? 'mr-0 w-0 opacity-0 scale-75 lg:mr-3 lg:w-8 lg:opacity-100 lg:scale-100'
                    : 'mr-0 w-0 opacity-0 scale-75',
            )}
          >
            <Icon name="IC-chevron-left" className="inline h-8 w-8 shrink-0 fill-current" />
          </span>

          {/* Логотип и текстовый заголовок в одном слоте с плавным кроссфейдом (grid, чтобы длинный заголовок не обрезался шириной логотипа) */}
          <span className="relative grid items-center">
            <span
              aria-hidden={showTitle || undefined}
              className={cn(
                'col-start-1 row-start-1 flex items-center transition-[opacity,scale,transform]',
                EASE_HEADER,
                showTitle ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100',
              )}
            >
              <PulseLogo className="w-32 sm:w-48" />
            </span>
            {renderedTitle ? (
              <span
                aria-hidden={!showTitle || undefined}
                className={cn(
                  'col-start-1 row-start-1 whitespace-nowrap text-3xl font-extralight leading-tight text-white transition-[opacity,translate,transform]',
                  EASE_HEADER,
                  showTitle ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none',
                )}
              >
                {renderedTitle}
              </span>
            ) : null}
          </span>
        </button>

        {/* Правый блок (поиск + профиль): сохраняет свою полную геометрию и плавно тает по opacity/translate */}
        <div
          aria-hidden={effectiveHideSearch && !showProfile ? true : undefined}
          className={cn(
            'min-w-0 items-center transition-[opacity,transform,translate,left]',
            EASE_HEADER,
            searchVisibleMobile
              ? 'absolute inset-y-0 right-3 left-[152px] flex pointer-events-auto opacity-100 translate-x-0 sm:left-[216px] lg:static lg:flex-1 lg:left-auto lg:right-auto'
              : 'pointer-events-none absolute inset-y-0 right-3 left-[152px] flex opacity-0 translate-x-2 sm:left-[216px] lg:static lg:flex-1 lg:left-auto lg:right-auto',
            effectiveSearchFocused && 'left-3! sm:left-3!',
            searchVisibleDesktop
              ? 'lg:pointer-events-auto lg:opacity-100 lg:translate-x-0'
              : 'lg:pointer-events-none lg:opacity-0 lg:translate-x-2',
          )}
        >
          <form
            onSubmit={onSubmitSearch}
            className="glass-input [--glass-sat:2] flex h-12 w-full min-w-0 items-center justify-center rounded-full border border-zinc-600/30 p-1"
            style={{ zIndex: 11 }}
          >
            <input
              ref={inputRef}
              autoFocus={autoFocusSearch}
              tabIndex={effectiveHideSearch ? -1 : undefined}
              value={searchValue}
              onBlur={() => setIsSearchFocused(false)}
              onChange={(event) => setSearchValue(event.target.value)}
              onFocus={() => setIsSearchFocused(true)}
              className="w-full min-w-0 bg-transparent pl-2 text-white placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
              placeholder={placeholder || lang?.pulse_search || 'Поиск по Pulse'}
              autoComplete="off"
            />
            <button
              type="submit"
              tabIndex={effectiveHideSearch ? -1 : undefined}
              aria-label={placeholder || lang?.pulse_search || 'Поиск'}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 motion-reduce:transition-none"
            >
              <Icon name="IC-search" className="inline fill-current h-8 w-8 cursor-pointer" />
            </button>
          </form>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={onOpenMyPulse}
              tabIndex={showProfile ? undefined : -1}
              aria-hidden={!showProfile || undefined}
              className={cn(
                'glass-panel [--glass-alpha:0.2] [--glass-sat:2] ml-3 h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 transition-[background-color,opacity,scale,transform,--glass-tint,--glass-alpha] ease-[ease] duration-300 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95 motion-reduce:transition-none',
                hideProfileOnMobile ? 'hidden lg:flex' : 'flex',
                !showProfile && 'pointer-events-none opacity-0',
              )}
              aria-label="My Pulse"
            >
              <Icon name="IC-user" className="inline fill-current h-8 w-8 shrink-0" />
            </button>
          ) : null}
        </div>

        {/* Мобильный правый спейсер: держит логотип строго по центру экрана на /pulse */}
        <div
          aria-hidden="true"
          className={cn(
            'lg:hidden transition-[flex-grow]',
            EASE_HEADER,
            shouldCenterLogoMobile ? 'grow' : 'grow-0',
          )}
        />

        {/* Постоянная кнопка Creators (/pulse/my): ВСЕГДА смонтирована — плавно появляется и исчезает */}
        <div
          aria-hidden={!creatorsVisible || undefined}
          className={cn(
            'absolute inset-y-0 right-3 z-20 flex items-center transition-[opacity,translate,scale,transform] lg:right-0',
            EASE_HEADER,
            creatorsVisible
              ? 'pointer-events-auto opacity-100 translate-x-0 scale-100'
              : 'pointer-events-none opacity-0 translate-x-2 scale-95',
          )}
        >
          <Link
            href="/creators/pulse"
            tabIndex={creatorsVisible ? undefined : -1}
            aria-label="Pulse Creators"
            className="block cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-900/20 p-1 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 motion-reduce:transition-none"
          >
            <AppImage skeleton={false} width={190} height={32} src="/img/logos/creators.svg" alt="" className="h-6 w-auto lg:h-8" />
          </Link>
        </div>

        {/* Правый динамический слот (кнопка «Не интересно» на /pulse/library, «запрос» в расширенном поиске и т.п.) */}
        {renderedAside ? (
          <div
            aria-hidden={!asideVisible || undefined}
            className={cn(
              'absolute inset-y-0 right-3 z-20 flex items-center transition-[opacity,translate,scale,transform] lg:right-0',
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
    </div>
  );
}
