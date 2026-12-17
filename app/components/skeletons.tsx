import type { ReactNode } from 'react';

import { cn } from '../lib/cn';

/**
 * Скелетоны для мест, где заранее известно, что появится (списки, строки, формы, сетки).
 * BrandLoader остаётся для экранов, где ждём всё приложение или не знаем, что покажем.
 * Без хуков — подходят и для серверных заглушек Suspense.
 */

const BAR = 'animate-pulse rounded-full bg-zinc-800';

/** Строки списка: аватар/обложка и две полосы текста. */
export function SkeletonRows({
  rows = 6,
  media = 'circle',
  mediaClassName,
  className,
  rowClassName,
}: {
  rows?: number;
  media?: 'circle' | 'square';
  mediaClassName?: string;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <div aria-busy="true" className={cn('flex w-full flex-col gap-3', className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className={cn('flex w-full items-center gap-3', rowClassName)}>
          <div
            className={cn(
              'shrink-0 animate-pulse bg-zinc-800',
              media === 'circle' ? 'rounded-full' : 'rounded-3xl',
              mediaClassName ?? 'h-12 w-12',
            )}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className={cn('h-4', BAR, index % 2 ? 'w-1/3' : 'w-1/2')} />
            <div className={cn('h-3 w-1/4', BAR)} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Пузыри диалога разной ширины: свои справа, собеседника слева. */
export function SkeletonBubbles({ count = 6, className }: { count?: number; className?: string }) {
  const widths = ['w-2/3', 'w-1/2', 'w-3/5', 'w-2/5', 'w-1/2', 'w-3/4'];
  const heights = ['h-14', 'h-20', 'h-14', 'h-24', 'h-14', 'h-20'];
  return (
    <div aria-busy="true" className={cn('flex w-full flex-col gap-3', className)}>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={cn(
            'animate-pulse rounded-3xl lg:max-w-[30rem]',
            index % 2 ? 'self-start bg-zinc-800' : 'self-end bg-zinc-700/60',
            widths[index % widths.length],
            heights[index % heights.length],
          )}
        />
      ))}
    </div>
  );
}

/** Форма: поля-пилюли и кнопка отправки. */
export function SkeletonFields({ fields = 3, button = true, className }: { fields?: number; button?: boolean; className?: string }) {
  return (
    <div aria-busy="true" className={cn('flex w-full flex-col gap-3', className)}>
      {Array.from({ length: fields }).map((_, index) => (
        <div key={index} className="flex w-full flex-col gap-3">
          <div className={cn('h-3 w-1/4', BAR)} />
          <div className={cn('h-12 w-full', BAR)} />
        </div>
      ))}
      {button ? <div className={cn('h-12 w-full', BAR)} /> : null}
    </div>
  );
}

/** Окно проверки ссылки: карточка результата и две кнопки. withLink — ещё строка адреса сверху (пока грузится само окно). */
export function SkeletonLinkGuard({ withLink = false }: { withLink?: boolean }) {
  return (
    <div aria-busy="true" className="flex w-full flex-col gap-3">
      {withLink ? <div className={cn('h-4 w-3/4', BAR)} /> : null}
      <div className="flex w-full items-center gap-3 rounded-3xl border border-zinc-600/30 p-3">
        <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-zinc-800" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className={cn('h-4 w-1/3', BAR)} />
          <div className={cn('h-3 w-2/3', BAR)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className={cn('h-12', BAR)} />
        <div className={cn('h-12', BAR)} />
      </div>
    </div>
  );
}

/** Сетка плиток (приложения, плейлисты, артисты). */
export function SkeletonGrid({
  count = 12,
  shape = 'square',
  label = true,
  className,
}: {
  count?: number;
  shape?: 'circle' | 'square';
  label?: boolean;
  className?: string;
}) {
  return (
    <div aria-busy="true" className={cn('grid w-full grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6', className)}>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="flex min-w-0 flex-col items-center gap-3">
          <div className={cn('aspect-square w-full animate-pulse bg-zinc-800', shape === 'circle' ? 'rounded-full' : 'rounded-3xl')} />
          {label ? <div className={cn('h-3 w-2/3', BAR)} /> : null}
        </div>
      ))}
    </div>
  );
}

/** Каркас страницы-списка вместо BrandLoader page: заголовок и содержимое по ширине контента. */
export function SkeletonPage({ children, title = true, narrow = false }: { children: ReactNode; title?: boolean; narrow?: boolean }) {
  return (
    <div aria-busy="true" className="flex min-h-[calc(100dvh-5rem)] w-full justify-center lg:min-h-dvh">
      {/* narrow — колонка max-w-3xl по центру, как у самих страниц друзей, сообществ, уведомлений и настроек. */}
      <div className={cn('flex w-full flex-col gap-3 p-3 lg:px-0', narrow ? 'max-w-3xl' : 'max-w-screen-2xl')}>
        {title ? <div className={cn('h-9 w-48', BAR)} /> : null}
        {children}
      </div>
    </div>
  );
}

/** Строки настроек: блоки rounded-3xl во всю ширину. */
export function SkeletonSettings({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex w-full flex-col gap-3">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="h-16 w-full animate-pulse rounded-3xl bg-zinc-900" />
      ))}
    </div>
  );
}
