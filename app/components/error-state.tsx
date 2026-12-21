'use client';

import type { ReactNode } from 'react';

import Link from "@/app/components/app-link";

import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import AppImage from './app-image';
import Icon from './svg-icon';
import ZippyEmptyState from './zippy-empty-state';

const NOTHING_IMAGE = '/img/zippy/zippy-noposts.webp';

/**
 * Единое состояние «не удалось загрузить»: иллюстрация, заголовок, пояснение и действия.
 * `page` — по центру экрана (страница целиком), `block` — карточка внутри страницы,
 * `inline` — компактно (выпадающие панели, окна). Действия: «Повторить» (`onRetry`) и ссылка (`actionHref`).
 */
export default function ErrorState({
  actionHref,
  actionLabel,
  description,
  image = NOTHING_IMAGE,
  onRetry,
  retryLabel,
  title,
  variant = 'block',
}: {
  actionHref?: string;
  actionLabel?: string;
  description?: ReactNode;
  /** Иллюстрация; по умолчанию — общая «ничего не найдено». */
  image?: string;
  onRetry?: () => void;
  retryLabel?: string;
  title?: string;
  variant?: 'block' | 'inline' | 'page';
}) {
  const { lang } = useAuth();
  const heading = title || lang?.load_failed || 'Не удалось загрузить';
  const compact = variant === 'inline';
  const zippy = !compact && image.startsWith('/img/zippy/');
  const actions = onRetry || actionHref ? (
    <div className={cn('flex flex-wrap items-center justify-center gap-3', zippy && 'text-sm leading-snug font-medium')}>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="cursor-pointer rounded-full border border-zinc-600/30 bg-purple-700 px-4 py-2 text-zinc-100 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95"
        >
          {retryLabel || lang?.retry || 'Повторить'}
        </button>
      ) : null}
      {actionHref ? (
        <Link
          href={actionHref}
          className="cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-zinc-100 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  ) : null;

  return (
    <div
      role="alert"
      className={cn(
        'flex w-full flex-col items-center justify-center gap-3 text-center text-zinc-100',
        // 5rem — нижняя навигация (pb-20 у main-content до lg), иначе страница выше экрана и появляется прокрутка
        variant === 'page' && 'min-h-[calc(100dvh-5rem)] lg:min-h-dvh py-3',
        variant === 'page' && !zippy && 'px-3',
        variant === 'block' && 'rounded-3xl border border-zinc-600/30 bg-zinc-900 p-6',
        compact && 'p-3',
      )}
    >
      {zippy ? <ZippyEmptyState image={image} title={heading} description={description} action={actions} /> : (
        <>
          {compact ? (
            <Icon name="IC-warning" className="h-8 w-8 fill-zinc-500" />
          ) : (
            <AppImage skeleton={false} src={image} alt="" width={224} height={224} className="h-56 w-auto" />
          )}
          <span className={cn('w-full font-black', compact ? 'text-sm' : 'text-base')}>{heading}</span>
          {description ? <span className="w-full text-sm font-medium text-zinc-300">{description}</span> : null}
          {actions}
        </>
      )}
    </div>
  );
}

export function UnavailablePageState({ homeLabel, blocked, description }: { homeLabel: string; blocked?: boolean; description?: string }) {
  const { lang } = useAuth();
  return (
    <ErrorState
      variant="page"
      image={blocked ? '/img/zippy/zippy-blocked.webp' : undefined}
      title={lang?.page_unavailable_title || 'Ой!'}
      description={
        <span className="max-[360px]:text-xs">
          {description || lang?.page_unavailable_description || 'Страница не существует или заблокирована.'}
        </span>
      }
      actionHref="/"
      actionLabel={homeLabel}
    />
  );
}
