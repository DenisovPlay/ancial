'use client';

import type { FormEvent, ReactNode } from 'react';
import Icon from './svg-icon';
import { cn } from '../lib/cn';

const EASE_HEADER = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none';

type SectionListHeaderProps = {
  title: string;
  isSearch: boolean;
  onResetSearch: () => void;
  query: string;
  onQueryChange: (value: string) => void;
  onSubmitSearch: (event: FormEvent<HTMLFormElement>) => void;
  placeholder: string;
  /** Дополнительные кнопки внутри строки поиска (например, фильтры в друзьях). */
  inputActions?: ReactNode;
  /** Дополнительные кнопки справа от строки поиска (например, «Создать» в сообществах). */
  trailingActions?: ReactNode;
};

/** Общая липкая шапка для списков с поиском (/friends, /groups). */
export function SectionListHeader({
  title,
  isSearch,
  onResetSearch,
  query,
  onQueryChange,
  onSubmitSearch,
  placeholder,
  inputActions,
  trailingActions,
}: SectionListHeaderProps) {
  return (
    <>
      <div className="flex h-10 w-full max-w-3xl items-center px-3 lg:px-0">
        <button
          type="button"
          onClick={onResetSearch}
          tabIndex={isSearch ? undefined : -1}
          aria-disabled={!isSearch || undefined}
          className={cn(
            'flex w-fit items-center text-3xl font-extralight leading-tight transition-[color,scale,transform]',
            EASE_HEADER,
            isSearch
              ? 'cursor-pointer hover:text-zinc-300 active:scale-95'
              : 'pointer-events-none cursor-default',
          )}
        >
          <span
            aria-hidden={!isSearch || undefined}
            className={cn(
              'flex h-8 shrink-0 items-center justify-center overflow-hidden transition-[width,margin,opacity,scale,transform]',
              EASE_HEADER,
              isSearch
                ? 'mr-3 w-8 opacity-100 scale-100'
                : 'mr-0 w-0 opacity-0 scale-75',
            )}
          >
            <Icon name="IC-chevron-left" className="inline h-8 w-8 shrink-0 fill-white" />
          </span>
          <span className="truncate">{title}</span>
        </button>
      </div>

      <div className="sticky top-0 z-[90] flex w-full max-w-3xl items-center gap-3 bg-gradient-to-b from-black via-black/90 to-transparent p-3 lg:px-0">
        <form
          onSubmit={onSubmitSearch}
          className="glass-input [--glass-sat:2] z-[11] flex h-12 w-full items-center justify-center rounded-full border border-zinc-600/30 p-1"
        >
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            className="w-full border-0 bg-transparent pl-2 text-white placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
            placeholder={placeholder}
            autoComplete="off"
          />
          <button
            type="submit"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent transition-[background-color,border-color,scale,transform] duration-300 ease-[ease] hover:border-zinc-600/30 hover:bg-zinc-700/50 active:scale-95"
          >
            <Icon name="IC-search" className="inline h-8 w-8 fill-white" />
          </button>
          {inputActions}
        </form>
        {trailingActions}
      </div>
    </>
  );
}
