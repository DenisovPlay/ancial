'use client';

import React, { useState } from 'react';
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
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  return (
    <div
      className={cn("sticky top-0 flex w-full justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3", className)}
      style={{ zIndex: 1300 }}
    >
      <div className="flex min-h-[48px] w-full max-w-screen-2xl items-center justify-between px-3 lg:px-0">
        <button
          type="button"
          onClick={onLogoClick}
          className={cn(
            'shrink-0 overflow-hidden duration-300 active:scale-95',
            isSearchFocused ? 'w-0 opacity-0 scale-95' : 'w-32 sm:w-48 opacity-100 scale-100 mr-3',
            centerLogoOnMobile && "absolute left-1/2 -translate-x-1/2 lg:static lg:translate-x-0 lg:left-auto"
          )}
          aria-label="Pulse home"
        >
          <PulseLogo className="w-32 sm:w-48 hover:opacity-80 transition-[opacity,width] ease-[ease] duration-300 cursor-pointer" />
        </button>

        <form
          onSubmit={onSubmitSearch}
          className={cn(
            "glass-input [--glass-sat:2] h-12 w-full items-center justify-center rounded-full border border-zinc-600/30 p-1",
            hideSearchOnMobile ? "hidden lg:flex" : "flex"
          )}
          style={{ zIndex: 11 }}
        >
          <input
            autoFocus={autoFocusSearch}
            value={searchValue}
            onBlur={() => setIsSearchFocused(false)}
            onChange={(event) => setSearchValue(event.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            className="w-full bg-transparent pl-2 text-white placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
            placeholder={placeholder || lang?.pulse_search || 'Поиск по Pulse'}
            autoComplete="off"
          />
          <button className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95" type="submit">
            <Icon name="IC-search" className="inline fill-current h-8 w-8 cursor-pointer" />
          </button>
        </form>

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
