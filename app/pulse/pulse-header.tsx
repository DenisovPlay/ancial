'use client';

import React, { useEffect, useRef, useState } from 'react';
import { PulseLogo, cn } from './pulse-components';
import Icon from '../components/svg-icon';

export function PulseHeader({
  className,
  isAuthenticated,
  lang,
  onLogoClick,
  onOpenMyPulse,
  onSubmitSearch,
  searchValue,
  setSearchValue,
  placeholder,
  hideSearchOnMobile,
  hideProfileOnMobile,
  centerLogoOnMobile,
  autoFocusSearch,
}: {
  className?: string;
  isAuthenticated: boolean;
  lang?: Record<string, string> | null;
  onLogoClick: () => void;
  onOpenMyPulse: () => void;
  onSubmitSearch: (event: React.FormEvent<HTMLFormElement>) => void;
  searchValue: string;
  setSearchValue: (val: string) => void;
  placeholder?: string;
  hideSearchOnMobile?: boolean;
  hideProfileOnMobile?: boolean;
  centerLogoOnMobile?: boolean;
  autoFocusSearch?: boolean;
}) {
  const [isSearchFocused, setIsSearchFocused] = useState(Boolean(autoFocusSearch));
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  const shouldCenterLogoMobile = Boolean(centerLogoOnMobile && hideSearchOnMobile && !isSearchFocused);

  return (
    <div
      className={cn("sticky top-0 flex w-full justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3", className)}
      style={{ zIndex: 1300 }}
    >
      <div className="flex min-h-[48px] w-full max-w-screen-2xl items-center px-3 lg:px-0">
        {/* Мобильный левый спейсер: плавно центрирует логотип на /pulse и схлопывается при появлении поиска */}
        <div
          aria-hidden="true"
          className={cn(
            'lg:hidden transition-[flex-grow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
            shouldCenterLogoMobile ? 'grow' : 'grow-0',
          )}
        />

        <button
          type="button"
          onClick={onLogoClick}
          className={cn(
            'shrink-0 overflow-hidden transition-[width,opacity,transform,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none active:scale-95',
            isSearchFocused
              ? 'w-0 opacity-0 scale-95 mr-0'
              : cn('w-32 sm:w-48 opacity-100 scale-100', shouldCenterLogoMobile ? 'mr-0 lg:mr-3' : 'mr-3'),
          )}
          aria-label="Pulse home"
        >
          <PulseLogo className="w-32 sm:w-48 hover:opacity-80 transition-[opacity,width] ease-[ease] duration-300 cursor-pointer" />
        </button>

        <form
          onSubmit={onSubmitSearch}
          className={cn(
            'glass-input [--glass-sat:2] flex h-12 min-w-0 items-center justify-center overflow-hidden rounded-full border transition-[flex-grow,max-width,opacity,transform,padding,border-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
            hideSearchOnMobile
              ? 'grow-0 max-w-0 opacity-0 scale-95 pointer-events-none px-0 border-transparent lg:grow lg:max-w-none lg:opacity-100 lg:scale-100 lg:pointer-events-auto lg:p-1 lg:border-zinc-600/30'
              : 'grow max-w-full opacity-100 scale-100 pointer-events-auto p-1 border-zinc-600/30',
          )}
          style={{ zIndex: 11 }}
        >
          <input
            ref={inputRef}
            autoFocus={autoFocusSearch}
            value={searchValue}
            onBlur={() => setIsSearchFocused(false)}
            onChange={(event) => setSearchValue(event.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            className="w-full min-w-0 bg-transparent pl-2 text-white placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
            placeholder={placeholder || lang?.pulse_search || 'Поиск по Pulse'}
            autoComplete="off"
          />
          <button
            aria-label={placeholder || lang?.pulse_search || 'Поиск'}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
            type="submit"
          >
            <Icon name="IC-search" className="inline fill-current h-8 w-8 cursor-pointer" />
          </button>
        </form>

        {/* Мобильный правый спейсер: держит логотип строго по центру экрана на /pulse */}
        <div
          aria-hidden="true"
          className={cn(
            'lg:hidden transition-[flex-grow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
            shouldCenterLogoMobile ? 'grow' : 'grow-0',
          )}
        />

        {isAuthenticated ? (
          <button
            type="button"
            onClick={onOpenMyPulse}
            className={cn(
              "glass-panel [--glass-alpha:0.2] [--glass-sat:2] ml-3 h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 duration-300 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95",
              hideProfileOnMobile ? "hidden lg:flex" : "flex"
            )}
            aria-label="My Pulse"
          >
            <Icon name="IC-user" className="inline fill-current h-8 w-8" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
