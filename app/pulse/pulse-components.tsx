'use client';

import ZippyEmptyState from '../components/zippy-empty-state';
import { PlatformRouteAction } from '../components/platform-route-action';
import { DropdownIconActions } from '../components/dropdown-icon-actions';
import { decodeHtmlEntities, normalizeText } from '../lib/convert';
import { cn } from '../lib/cn';
export { cn };

import Link from "@/app/components/app-link";
import React, { useEffect, useState } from 'react';

import { Dropdown, DropdownItem } from '../components/navigation';
import { useAuth, type User } from '../context/AuthContext';
import { usePulsePlayer } from '../context/PulsePlayerContext';
import { useDragScroll } from '../hooks/useDragScroll';
import { cache } from '../lib/cache.ts';
import {
  canManagePulseTrack,
  getPulseTrackDropdownZIndex,
  pulsePlaylistHref,
  resolvePulsePlaylistDescription,
  resolvePulsePlaylistTitle,
} from './playlist/playlist-model';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from './pulse-image';
import { PULSE_ARTIST_DISLIKE_MENU, isTrackDisliked, isTrackMarkedItself, matchingDislikedArtists } from './dislikes/dislike-utils';
import { useDislikeActions } from './dislikes/use-dislike-actions';
import { guardPlayDisliked, usePulseDislikes } from './dislikes/use-pulse-dislikes';
import AppImage from '../components/app-image';
import Modal from '../components/modal';
import { AncialAPI } from '../lib/api-v2';
import { readPulseJsonCache } from './pulse-cache';
import Icon from '../components/svg-icon';
import { useResolvedExternalIds } from './player/external-track-ids';
import { FavoriteIcon } from './favorite-icon';
import { useTrackFavorite } from './use-track-favorite';
import { useRowSwipe } from '../lib/use-row-swipe';
import { apiUrl } from '../lib/api-url';

export type PulseTrackArtwork = {
  src?: string | null;
};

/** Вложение для ShareModal (карточка-превью + виджеты) — раньше дублировалось по 6 pulse-файлам. */
export type PulseShareAttachment = {
  preview: {
    authorImg: string;
    authorName: string;
    contentSnippet: string;
    firstImage?: string;
  };
  widgets: Array<Record<string, unknown>>;
};

export type PulseTrack = {
  album?: string | null;
  albumid?: number | string | null;
  artist?: string | null;
  artists_ids?: string[] | string | null;
  artwork?: PulseTrackArtwork[] | null;
  blockedin?: string[] | string | null;
  explicit?: boolean | number | string | null;
  lang?: string | null;
  genre?: string | null;
  listens?: number | string | null;
  mood?: string | null;
  sid?: number | string | null;
  src?: string | null;
  status?: number | string | null;
  title?: string | null;
  uploaded_by?: number | string | null;
};

export type PulsePlaylistCardData = {
  artist?: string | null;
  creator?: string | null;
  desk?: string | null;
  genlist?: string | null;
  id?: number | string | null;
  img?: string | null;
  name?: string | null;
  type?: number | string | null;
};

/** Полка главной: плейлисты с одинаковым music_playlists.shelf (жанры, вайб, сезон…). */
export type PulseShelf = {
  items: PulsePlaylistCardData[];
  key: string;
  total: number;
};

export type PulseArtistCardData = {
  desk?: string | null;
  id?: number | string | null;
  img?: string | null;
  name?: string | null;
  verify?: number | string | null;
};

/** Своё действие свайпа строки (очередь: влево — убрать, вправо — следующим). Без него — «следующим» вправо и избранное влево. */
export type PulseTrackSwipe = { icon: string; onTrigger: () => void; tone: 'purple' | 'rose' | 'sky' };

const SWIPE_TONE_CLASSES = {
  purple: 'bg-purple-500/25 data-[armed]:bg-purple-500/50',
  rose: 'bg-rose-500/25 data-[armed]:bg-rose-500/50',
  sky: 'bg-sky-500/25 data-[armed]:bg-sky-500/50',
} as const;

export type PulseTrackRowProps = {
  currentSongId: number;
  /** Свои кнопки вместо сердечка (очередь: выше, ниже, убрать). */
  trailing?: React.ReactNode;
  /** Телефон: не показывать сердечко (плейлист «Избранное»). На ПК оно видно всегда. */
  hideLike?: boolean;
  /** Скрыть меню «три точки» у строки (например, в модалке очереди). */
  hideMenu?: boolean;
  /** Отключить content-visibility: auto (внутри модальных скроллов на iOS вызывает пропадание и лаги). */
  disableContentVisibility?: boolean;
  /** Выделить строку (трек очереди), даже если он на паузе. */
  highlighted?: boolean;
  /** Рендерить меню трека через портал поверх модалок, чтобы оно не растягивало внутренний скролл. */
  dropdownPortal?: boolean;
  swipeLeft?: PulseTrackSwipe;
  swipeRight?: PulseTrackSwipe;
  isAuthenticated: boolean;
  onAddToPlaylist: (trackId: number | string) => void;
  onCopyTrackLink: (trackId: number | string, track?: PulseTrack) => Promise<void>;
  onDeleteTrack?: (track: PulseTrack) => void;
  onEditTrack?: (track: PulseTrack) => void;
  onOpenArtist: (artistId: string) => void;
  onPlayTrack: (track: PulseTrack, index: number) => void;
  onQueueTrackNext: (trackId: number | string) => Promise<void>;
  onReportTrack?: (track: PulseTrack) => Promise<void> | void;
  track: PulseTrack;
  trackIndex: number;
  user: User | null;
  userCountry: string;
};

export const DEFAULT_TRACK_IMAGE = '/img/pulse/track.png';
/** Заглушка артиста: нет картинки или она не загрузилась. */
export const DEFAULT_ARTIST_IMAGE = '/img/pulse/artist.png';

export function toNumber(value: number | string | null | undefined) {
  const nextValue = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(nextValue) ? nextValue : 0;
}

// Реализации в app/lib/convert.ts
export { decodeHtmlEntities, normalizeText };

export function getImageUrl(value: string | null | undefined, fallback = DEFAULT_TRACK_IMAGE) {
  const nextValue = normalizeText(value);
  return nextValue || fallback;
}

export function getTrackArtwork(track: PulseTrack) {
  const artwork = Array.isArray(track.artwork) ? track.artwork : [];
  const cover = artwork.find((item) => normalizeText(item?.src));
  return getImageUrl(cover?.src, DEFAULT_TRACK_IMAGE);
}

export function getArtistIds(track: PulseTrack) {
  if (Array.isArray(track.artists_ids)) {
    return track.artists_ids.map((artistId) => normalizeText(artistId)).filter(Boolean);
  }

  return normalizeText(String(track.artists_ids ?? ''))
    .split(/[|,]/)
    .map((artistId) => normalizeText(artistId))
    .filter(Boolean);
}

export function isTrackExplicit(track: PulseTrack) {
  return track.explicit === true || String(track.explicit ?? '') === '1';
}

export function getBlockedCountries(blockedIn: unknown): string[] {
  if (Array.isArray(blockedIn)) {
    return blockedIn.map((item) => normalizeText(String(item)).toUpperCase()).filter(Boolean);
  }

  return normalizeText(String(blockedIn ?? ''))
    .toUpperCase()
    .split(/[|,\s]+/)
    .map((item) => normalizeText(item))
    .filter(Boolean);
}

export function isTrackAvailable(track: PulseTrack | { status?: string | number | null; blockedin?: unknown } | null | undefined, userCountry: string) {
  if (!track || String(track.status ?? '0') !== '1') {
    return false;
  }

  const blockedCountries = getBlockedCountries(track.blockedin);
  if (!blockedCountries.length) {
    return true;
  }

  // '*' or 'ALL' means completely blocked worldwide across all regions
  if (blockedCountries.includes('*') || blockedCountries.includes('ALL')) {
    return false;
  }

  const normalizedUserCountry = normalizeText(userCountry).toUpperCase();
  return !blockedCountries.includes(normalizedUserCountry);
}

export function PulseLogo({ className }: { className?: string }) {
  return (
    <AppImage skeleton={false} width={821} height={157} src="/img/branding/pulse.svg" alt="Pulse Logo" className={cn('shrink-0', className)} />
  );
}

export function PulsePageHeader({
  className,
  onBack,
}: {
  className?: string;
  onBack: () => void;
}) {
  return (
    // z-[1300]: выше всего контента страницы — заголовков секций (z-20) и меню треков, у которых z-index
    // до 1200 (getPulseTrackDropdownZIndex, чтобы меню перекрывало соседние строки), — но ниже модалок (z-[9999]).
    <div className={cn("sticky top-0 z-[1300] flex w-full items-center justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3", className)}>
      <div className="w-full max-w-screen-2xl px-3 lg:px-0">
        <button
          type="button"
          onClick={onBack}
          className="flex w-fit cursor-pointer items-center gap-3 transition-[opacity,scale,transform] ease-[ease] duration-300 hover:opacity-80 active:scale-95"
        >
          <Icon name="IC-chevron-left" className="inline fill-current h-8 w-8" />
          <PulseLogo className="w-32 sm:w-48" />
        </button>
      </div>
    </div>
  );
}

export function PulseSectionTitle({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn('relative z-20 w-full max-w-screen-2xl px-3 text-2xl font-black cutetext lg:px-0 lg:text-3xl xl:text-4xl', className)}>
      {children}
    </span>
  );
}

/** Заголовок секции с кнопкой «Все» — провалиться в полный список (поиск, полки главной). */
export function PulseSectionHeader({
  allLabel,
  className,
  onAll,
  title,
}: {
  allLabel: string;
  className?: string;
  onAll: () => void;
  title: React.ReactNode;
}) {
  return (
    <div className={cn('relative z-20 flex w-full items-center justify-between gap-3 px-3 lg:px-0', className)}>
      <span className="cutetext text-2xl font-black lg:text-3xl xl:text-4xl">
        {title}
      </span>
      <button
        type="button"
        onClick={onAll}
        className="flex shrink-0 cursor-pointer items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900/20 px-3 py-1.5 text-zinc-300 shadow transition-[background-color,color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95"
      >
        <Icon name="IC-chevron-right" className="inline fill-current h-5 w-5" />
        <span>{allLabel}</span>
      </button>
    </div>
  );
}

export function PulsePlaylistTileSkeleton({
  variant = 'compact',
}: {
  variant?: 'big' | 'compact';
}) {
  return (
    <div
      className={cn(
        'shrink-0 animate-pulse overflow-hidden rounded-2xl border border-zinc-600/30 bg-zinc-800 shadow',
        variant === 'big' ? 'aspect-square w-full' : 'h-32 w-32 lg:h-48 lg:w-48',
      )}
    />
  );
}

export function PulseArtistTileSkeleton({
  variant = 'compact',
}: {
  variant?: 'big' | 'compact';
}) {
  // big — ячейка сетки (размер от колонки), compact — фиксированный круг для горизонтального ряда.
  if (variant === 'big') {
    return (
      <div className="flex w-full min-w-0 flex-col items-center gap-3">
        <div className="aspect-square w-full animate-pulse rounded-full border border-zinc-600/30 bg-zinc-800 shadow" />
        <div className="h-4 w-2/3 animate-pulse rounded-full bg-zinc-800" />
      </div>
    );
  }

  return (
    <div className="h-32 w-32 shrink-0 animate-pulse overflow-hidden rounded-full border border-zinc-600/30 bg-zinc-800 shadow lg:h-48 lg:w-48" />
  );
}

export function PulseEmptyState({
  description,
  title,
}: {
  description?: string;
  title?: string;
}) {
  const { lang } = useAuth();
  return (
    <ZippyEmptyState
      image="/img/zippy/zippy-nomusic.webp"
      title={title || lang?.empty || 'Пусто'}
      description={description}
      className="min-h-72"
    />
  );
}

export function PulseCoverCaption({ title, hero = false }: { title: string; hero?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 z-10 block bg-linear-to-t from-black via-black/65 to-transparent text-left leading-tight font-bold text-white',
        hero ? 'px-4 pt-14 pb-4 text-2xl lg:px-5 lg:pt-20 lg:pb-5 lg:text-3xl' : 'px-3 pt-8 pb-3 text-sm lg:pt-12 lg:text-lg',
      )}
    >
      {title}
    </span>
  );
}

export function PulsePlaylistTile({
  card,
  isPlaying,
  onOpen,
  onPlay,
  variant = 'compact',
  covers,
  showCoverTitle = false,
  showAlbumArtist = true,
}: {
  card: PulsePlaylistCardData;
  isPlaying: boolean;
  onOpen: () => void;
  onPlay: () => void;
  variant?: 'big' | 'compact';
  /** Подборки дня: вместо одной обложки — коллаж 2×2 из обложек первых треков. */
  covers?: string[];
  showCoverTitle?: boolean;
  showAlbumArtist?: boolean;
}) {
  const { lang } = useAuth();
  const coverUrl = getImageUrl(card.img, DEFAULT_TRACK_IMAGE);
  const title = resolvePulsePlaylistTitle(card, lang);
  const description = resolvePulsePlaylistDescription(card, lang, { showAlbumArtist });
  const playButtonSize = variant === 'big' ? 'h-10 w-10 lg:h-14 lg:w-14' : 'h-10 w-10';
  const playIconSize = variant === 'big' ? 'h-6 w-6' : 'h-6 w-6';
  const titleTextClass = variant === 'big' ? 'text-sm lg:text-lg' : 'text-sm';
  const descriptionTextClass = variant === 'big' ? 'hidden text-xs text-zinc-300 lg:flex lg:text-base' : 'hidden text-xs text-zinc-300 lg:flex';
  const singleLineDescriptionClass = variant === 'big' ? 'hidden truncate text-xs text-zinc-300 lg:block lg:text-base' : 'hidden truncate text-xs text-zinc-300 lg:block';

  return (
    <div
      className={cn(
        'group relative shrink-0 overflow-hidden rounded-2xl border shadow duration-300 active:scale-95',
        showCoverTitle ? '@container isolate border-zinc-900 bg-black' : 'border-zinc-600/30',
        variant === 'big' ? 'aspect-square w-full' : 'h-32 w-32 lg:h-48 lg:w-48',
      )}
    >
      <PlatformRouteAction href={pulsePlaylistHref(card.id)} onActivate={onOpen} aria-label={showCoverTitle ? title : undefined} className="block h-full w-full cursor-pointer">
        {covers && covers.length > 0 ? (
          <div className="grid h-full w-full grid-cols-2 grid-rows-2 transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-105">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="relative overflow-hidden">
                <PulseCoverImage
                  alt={!showCoverTitle && index === 0 ? title : ''}
                  sizes={PULSE_COVER_IMAGE_SIZES.playlistPill}
                  src={covers[index] ?? covers[0]}
                />
              </div>
            ))}
          </div>
        ) : (
          <PulseCoverImage
            alt={showCoverTitle ? '' : title}
            className="transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-105"
            sizes={variant === 'big' ? PULSE_COVER_IMAGE_SIZES.playlistTileBig : PULSE_COVER_IMAGE_SIZES.playlistTile}
            src={coverUrl}
          />
        )}
      </PlatformRouteAction>

      <div className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 flex w-full bg-gradient-to-t from-black via-black/90 to-transparent',
        showCoverTitle || description ? 'items-end' : 'items-center',
        showCoverTitle
          ? 'gap-0 px-3 pt-8 pb-3 transition-[padding,gap] duration-300 group-hover:gap-1 group-hover:p-1 group-has-[:focus-visible]:gap-1 group-has-[:focus-visible]:p-1 motion-reduce:transition-none lg:pt-12 lg:group-hover:gap-3 lg:group-hover:p-3 lg:group-has-[:focus-visible]:gap-3 lg:group-has-[:focus-visible]:p-3'
          : 'gap-1 p-1 opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none lg:gap-3 lg:p-3',
      )}>
        <div className={showCoverTitle ? 'relative h-10 w-0 shrink-0 transition-[width] duration-300 group-hover:w-10 group-has-[:focus-visible]:w-10 motion-reduce:transition-none' : 'contents'}>
          <button
            type="button"
            onClick={onPlay}
            className={cn(
              'glass-panel [--glass-tint:var(--color-purple-500)] [--glass-sat:2] flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 shadow duration-300 hover:[--glass-tint:var(--color-purple-600)] hover:[--glass-alpha:1] active:scale-95',
              showCoverTitle
                ? 'pointer-events-none absolute bottom-0 left-0 size-10 translate-x-[calc(-100%_-_0.75rem)] transition-[translate,scale] duration-300 group-hover:pointer-events-auto group-hover:translate-x-0 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:translate-x-0 motion-reduce:transition-none'
                : cn('pointer-events-auto', playButtonSize),
            )}
            aria-label={isPlaying ? 'Pause playlist' : 'Play playlist'}
          >
            <Icon name={isPlaying ? 'IC-pause' : 'IC-play'} className={cn('inline shrink-0 fill-current', playIconSize)} />
          </button>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0 text-left">
          <span className={cn(
            'truncate text-white',
            showCoverTitle
              ? 'text-sm leading-tight font-bold transition-[font-size,font-weight] duration-300 group-hover:font-medium group-has-[:focus-visible]:font-medium motion-reduce:transition-none lg:text-lg lg:group-hover:text-sm lg:group-has-[:focus-visible]:text-sm'
              : cn('font-medium', titleTextClass),
          )}>{title}</span>
          {showCoverTitle ? (
            <div className="hidden grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-300 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-has-[:focus-visible]:grid-rows-[1fr] group-has-[:focus-visible]:opacity-100 motion-reduce:transition-none lg:grid">
              {/* Start below the card edge, not at the inset clip line. Keep wrapping fixed during the reveal. */}
              <div className="min-h-0 w-[calc(100cqw_-_4.75rem)]">
                <span className={cn(
                  descriptionTextClass,
                  'translate-y-3 transition-[translate] duration-300 group-hover:translate-y-0 group-has-[:focus-visible]:translate-y-0 motion-reduce:transition-none',
                )}>{description}</span>
              </div>
            </div>
          ) : (
            description ? <span className={singleLineDescriptionClass}>{description}</span> : null
          )}
        </div>
      </div>
    </div>
  );
}

export function PulseArtistTile({
  artist,
  onOpen,
  variant = 'compact',
}: {
  artist: PulseArtistCardData;
  onOpen: () => void;
  variant?: 'big' | 'compact';
}) {
  const { lang } = useAuth();
  const imageUrl = getImageUrl(artist.img, DEFAULT_ARTIST_IMAGE);
  const name = decodeHtmlEntities(artist.name) || lang?.artist || 'Артист';

  // big — ячейка сетки: круг тянется на ширину колонки, подпись под ним. Эффект compact с прячущейся
  // под круг подписью завязан на фиксированный размер 192px и в сетке разъезжается.
  if (variant === 'big') {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="group flex w-full min-w-0 cursor-pointer flex-col items-center gap-3 transition-transform ease-[ease] duration-300 active:scale-95"
      >
        <div className="aspect-square w-full overflow-hidden rounded-full border border-zinc-600/30 shadow">
          <AppImage width={192} height={192} src={imageUrl} fallbackSrc={DEFAULT_ARTIST_IMAGE} alt="" className="block h-full w-full object-cover transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-110" />
        </div>
        <span className="w-full truncate text-center text-sm font-medium text-zinc-100 lg:text-base">{name}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex shrink-0 cursor-pointer flex-col items-center justify-center transition-transform ease-[ease] duration-300 active:scale-95"
    >
      <div className="relative z-[2] h-32 w-32 overflow-hidden rounded-full opacity-0 blur-sm transition-[height,opacity,width] ease-[ease] duration-300 group-hover:opacity-100 lg:h-48 lg:w-48">
        <div className="h-full w-full bg-cover bg-center transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-110" style={{ backgroundImage: `url(${apiUrl(imageUrl)})` }} />
      </div>

      <div className="absolute top-0 z-[4] h-32 w-32 overflow-hidden rounded-full border border-zinc-600/30 shadow lg:h-48 lg:w-48">
        <AppImage width={192} height={192} src={imageUrl} fallbackSrc={DEFAULT_ARTIST_IMAGE} alt="" className="block h-full w-full object-cover transition-[opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-110" />
      </div>

      <span className="z-[1] flex max-w-32 items-center gap-1 truncate text-sm font-medium text-zinc-100 transition-[max-width,opacity,transform,translate] ease-[ease] duration-300 lg:-translate-y-24 lg:max-w-48 lg:group-hover:translate-y-0">
        <span className="truncate">{name}</span>
      </span>
    </button>
  );
}

type PulseArtistSummary = { id: string; img?: string | null; name?: string | null; verify?: number | string | null };

/**
 * Выбор артиста, когда к треку привязано несколько: список с переходом на профиль.
 * Имена и фото — из кэша страницы артиста, иначе догружаем (GetArtist.php).
 */
export function PulseArtistsModal({
  artistIds,
  isOpen,
  onClose,
  onOpenArtist,
}: {
  artistIds: string[];
  isOpen: boolean;
  onClose: () => void;
  onOpenArtist: (artistId: string) => void;
}) {
  const { lang } = useAuth();
  const idsKey = artistIds.join(',');
  const [loaded, setLoaded] = useState<Record<string, PulseArtistSummary | null>>({});

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    const ids = idsKey.split(',').filter(Boolean);
    void Promise.all(ids.map(async (id): Promise<[string, PulseArtistSummary | null]> => {
      const cached = readPulseJsonCache<{ artist?: PulseArtistSummary | null }>(`artist_${id}`)?.artist;
      if (cached) return [id, cached];
      try {
        const result = await AncialAPI.pulseGetArtist<{ artist?: PulseArtistSummary | null }>(id);
        return [id, result?.artist ?? null];
      } catch {
        return [id, null];
      }
    })).then((entries) => {
      if (!cancelled) setLoaded(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [idsKey, isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={lang?.pulse_artists || 'Исполнители'} width="sm">
      <div className="flex flex-col gap-3">
        {artistIds.map((id) => {
          const artist = loaded[id];
          const isLoading = !(id in loaded);
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onClose();
                onOpenArtist(id);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-full border border-transparent p-0 text-left transition-[background-color,border-color,padding,scale,transform] ease-[ease] duration-300 hover:border-zinc-600/30 hover:bg-zinc-800/70 hover:pr-3 active:scale-95"
            >
              <AppImage
                width={40}
                height={40}
                src={getImageUrl(artist?.img, DEFAULT_ARTIST_IMAGE)}
                fallbackSrc={DEFAULT_ARTIST_IMAGE}
                alt=""
                className="h-10 w-10 shrink-0 rounded-full object-cover"
              />
              {isLoading ? (
                <span className="h-4 w-32 animate-pulse rounded-full bg-zinc-800" />
              ) : (
                <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-white">
                  <span className="truncate">{decodeHtmlEntities(artist?.name) || lang?.artist || 'Исполнитель'}</span>
                  {String(artist?.verify ?? '') === '1' ? <Icon name="IC-verify" className="h-4 w-4 shrink-0 fill-blue-500" /> : null}
                </span>
              )}
              <Icon name="IC-chevron-right" className="ml-auto h-5 w-5 shrink-0 fill-zinc-500" />
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export { DropdownIconActions as PulseTrackFooterActions };
export type { DropdownIconAction as PulseTrackFooterAction } from '../components/dropdown-icon-actions';

export function TracksPanelSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 animate-pulse">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-2xl">
          <div className="h-16 w-16 shrink-0 rounded-2xl bg-zinc-800" />
          <div className="flex flex-grow flex-col gap-2">
            <div className="h-4 w-2/3 rounded-full bg-zinc-800" />
            <div className="h-3 w-1/3 rounded-full bg-zinc-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function getPulseBackgroundColorByMood(mood: string | null | undefined): string {
  const normalizedMood = mood?.toLowerCase().trim() || '';

  switch (normalizedMood) {
    case 'happy':
      return 'bg-amber-500/25';
    case 'sad':
      return 'bg-blue-500/25';
    case 'funny':
      return 'bg-orange-500/25';
    case 'energetic':
      return 'bg-red-500/25';
    case 'calm':
      return 'bg-teal-500/25';
    case 'romantic':
      return 'bg-rose-500/25';
    case 'dark':
      return 'bg-zinc-500/25';
    case 'aggressive':
      return 'bg-red-600/25';
    case 'dreamy':
      return 'bg-indigo-500/25';
    case 'chill':
      return 'bg-cyan-500/25';
    case 'sexy':
      return 'bg-fuchsia-500/25';
    case 'scary':
      return 'bg-stone-600/25';
    default:
      return 'bg-pink-500/25';
  }
}

export const PulseTrackRow = React.memo(function PulseTrackRow({
  currentSongId,
  trailing,
  hideLike = false,
  hideMenu = false,
  disableContentVisibility = false,
  highlighted = false,
  dropdownPortal = false,
  swipeLeft,
  swipeRight,
  isAuthenticated,
  onAddToPlaylist,
  onCopyTrackLink,
  onDeleteTrack,
  onEditTrack,
  onOpenArtist,
  onPlayTrack,
  onQueueTrackNext,
  onReportTrack,
  track,
  trackIndex,
  user,
  userCountry,
}: PulseTrackRowProps) {
  const { lang } = useAuth();
  const { currentTrackObj, isPlaying, openBlockedTrackModal, startRadio } = usePulsePlayer();

  const rawSid = String(track.sid ?? '').trim();
  // Виртуальный трек Яндекса после первого взаимодействия получает id в базе — дальше строка ведёт себя как обычная.
  const resolvedExternal = useResolvedExternalIds();
  const numSid = toNumber(rawSid) || resolvedExternal[rawSid] || 0;
  const trackId = numSid;

  const isCurrentSong = Boolean(
    isPlaying && (
      (numSid > 0 && currentSongId === numSid) ||
      (Boolean(rawSid) && currentTrackObj?.sid && String(currentTrackObj.sid) === rawSid) ||
      (numSid > 0 && currentTrackObj?.sid && toNumber(currentTrackObj.sid) === numSid)
    )
  );
  const isOwnTrack = canManagePulseTrack(track, user);
  const { isFavorite, toggleFavorite } = useTrackFavorite();
  const isLiked = isFavorite(track);

  const isAvailable = isTrackAvailable(track, userCountry);
  const swipe = useRowSwipe({
    enabled: isAvailable,
    onFavorite: () => (swipeLeft ? swipeLeft.onTrigger() : void toggleFavorite(track)),
    onQueue: () => (swipeRight ? swipeRight.onTrigger() : void onQueueTrackNext(track.sid ?? 0)),
  });
  // «Не интересно»: строка видна, но приглушена; автоматическая очередь такой трек пропускает.
  const dislikes = usePulseDislikes();
  const isDisliked = isTrackDisliked(track, dislikes);
  const { markTrack, startArtistDislike, unmarkArtist, unmarkTrack } = useDislikeActions();
  const markedItself = isTrackMarkedItself(track, dislikes);
  const dislikedArtists = matchingDislikedArtists(track, dislikes.artists);
  const artistIds = getArtistIds(track);
  const [isArtistsOpen, setIsArtistsOpen] = useState(false);
  const coverUrl = getTrackArtwork(track);
  const title = decodeHtmlEntities(track.title) || lang?.untitled || 'Без названия';
  const artist = decodeHtmlEntities(track.artist) || lang?.unknown_artist || 'Неизвестный исполнитель';
  const [isTrackMenuOpen, setIsTrackMenuOpen] = useState(false);
  const syncCached = trackId > 0 ? cache.audio.hasSync(trackId) : false;
  const [asyncCached, setAsyncCached] = useState(false);
  const isCached = syncCached ?? asyncCached;
  const [isSavingOffline, setIsSavingOffline] = useState(false);
  const [isDeletingOffline, setIsDeletingOffline] = useState(false);
  const trackMenuZIndex = getPulseTrackDropdownZIndex(trackIndex, isTrackMenuOpen);

  useEffect(() => {
    if (trackId <= 0 || cache.audio.hasSync(trackId) !== null) return;
    let isMounted = true;
    cache.audio.has(trackId).then((cached) => {
      if (isMounted) setAsyncCached(cached);
    }).catch(() => { });
    return () => { isMounted = false; };
  }, [trackId]);

  const handleSaveOffline = async () => {
    if (isSavingOffline || isDeletingOffline) return;

    if (isCached) {
      // Track is cached — delete it
      setIsDeletingOffline(true);
      try {
        await cache.audio.remove(trackId);
        setAsyncCached(false);
      } catch (e) {
        console.error('Failed to delete offline track:', e);
      } finally {
        setIsDeletingOffline(false);
      }
      return;
    }

    setIsSavingOffline(true);
    try {
      const src = normalizeText(track.src);
      if (src && trackId) {
        const success = await cache.audio.save(
          trackId,
          src,
          { title: track.title || undefined, artist: track.artist || undefined },
          undefined,
          true
        );
        if (success) setAsyncCached(true);
      }
    } catch (e) {
      console.error('Failed to save offline:', e);
    } finally {
      setIsSavingOffline(false);
    }
  };

  const handlePlay = () => {
    if (!isAvailable) {
      openBlockedTrackModal();
      return;
    }
    // Отмеченный трек: сначала вопрос «Всё равно включить?» (если не запомнено «играть сразу»).
    if (!guardPlayDisliked(track, () => onPlayTrack(track, trackIndex))) onPlayTrack(track, trackIndex);
  };

  const manageActions = [
    isAuthenticated && isOwnTrack && onEditTrack
      ? {
        icon: 'IC-edit',
        key: 'edit',
        label: lang?.edit || 'Изменить',
        onClick: () => onEditTrack(track),
      }
      : null,
    isAuthenticated && isOwnTrack && onDeleteTrack
      ? {
        icon: 'IC-trash',
        key: 'delete',
        label: lang?.delete || 'Удалить',
        onClick: () => onDeleteTrack(track),
      }
      : null,
  ].filter(Boolean) as Array<{
    icon: string;
    key: string;
    label: string;
    onClick: () => void;
  }>;
  const footerActions = [
    artistIds.length > 0
      ? {
        icon: 'IC-user',
        key: 'artist',
        // Несколько артистов — выбор в окне, один — сразу в профиль.
        label: artistIds.length > 1 ? (lang?.pulse_artists || 'Исполнители') : (lang?.artist || 'Исполнитель'),
        onClick: () => (artistIds.length > 1 ? setIsArtistsOpen(true) : onOpenArtist(artistIds[0])),
      }
      : null,
    {
      icon: 'IC-share',
      key: 'share',
      label: lang?.share || 'Поделиться',
      onClick: () => onCopyTrackLink(track.sid ?? trackId, track),
    },

    onReportTrack
      ? {
        icon: 'IC-report',
        key: 'report',
        label: lang?.report || 'Пожаловаться',
        onClick: () => void onReportTrack(track),
      }
      : null,
  ].filter(Boolean) as Array<{
    icon: string;
    key: string;
    label: string;
    onClick: () => void;
  }>;

  return (
    // Обёртка для content-visibility: длинный плейлист не раскладывает и не рисует строки за экраном.
    // p-1.5/-m-1.5 — граница обрезки на 6px шире строки (значки на обложке вылезают за край),
    // раскладка прежняя; pointer-events-none — поля обёртки не перехватывают наведение соседей.
    // --cv-size — высота содержимого (строка h-16) без полей: поля добавляются к ней, как и у отрисованной строки,
    // иначе неотрисованные строки выходили на 12px выше и страница «худела» по мере прокрутки.
    // data-list-row — строка для окна рендера длинных списков (use-list-window.ts).
    <div data-list-row={disableContentVisibility ? undefined : ''} className={cn(!disableContentVisibility && 'cv-auto', 'relative [--cv-size:64px] pointer-events-none -m-1.5 p-1.5')}>
    {/* Свайп на телефоне: подложки под строкой (вправо — «следующим», влево — в избранное), открываются за пальцем. */}
    <div aria-hidden className="pointer-events-none absolute inset-1.5 overflow-hidden rounded-3xl lg:hidden">
      <div data-swipe-side="queue" className={cn('track-swipe-side duration-200', SWIPE_TONE_CLASSES[swipeRight?.tone ?? 'purple'])}>
        <span className="track-swipe-icon absolute inset-y-0 left-0 flex w-20 items-center justify-center"><Icon name={swipeRight?.icon ?? 'IC-chart-hor'} className="h-7 w-7 fill-white" /></span>
      </div>
      <div data-swipe-side="favorite" className={cn('track-swipe-side duration-200', swipeLeft ? SWIPE_TONE_CLASSES[swipeLeft.tone] : 'bg-pink-500/25 data-[armed]:bg-pink-500/50')}>
        <span className="track-swipe-icon absolute inset-y-0 right-0 flex w-20 items-center justify-center">
          {swipeLeft ? (
            <Icon name={swipeLeft.icon} className="h-7 w-7 fill-white" />
          ) : (
            <span className="track-swipe-heart relative h-7 w-7" data-liked={isLiked ? '' : undefined}><Icon name="IC-heart" className="heart-line fill-white" /><Icon name="IC-heart-filled" className="heart-fill fill-pink-200" /></span>
          )}
        </span>
      </div>
    </div>
    <div
      {...swipe.handlers}
      // Сразу после жеста нажатия по обложке и названию не должны запускать трек.
      onClickCapture={(event) => {
        if (!swipe.wasSwipe()) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      className={cn('pointer-events-auto relative touch-pan-y rounded-3xl flex items-center gap-3 duration-300 group cursor-pointer hover:bg-zinc-800 hover:pr-3', isCurrentSong && 'bg-lime-500/10 pr-3', highlighted && !isCurrentSong && 'bg-purple-500/15 pr-3')}
    >
      <button
        type="button"
        onClick={handlePlay}
        // isolate: z-20 значков (корона, офлайн, 18+) действует только внутри обложки и не лезет поверх липкого хедера.
        className="relative isolate h-16 w-16 shrink-0 cursor-pointer active:scale-95 transition-transform ease-[ease] duration-300"
      >
        {isOwnTrack ? (
          <Icon name="IC-crown" className="glass-panel [--glass-tint:var(--color-pink-500)] [--glass-blur:8px] [--glass-sat:2] inline fill-current absolute -left-1.5 -top-1.5 z-20 h-6 w-6 rounded-full border border-zinc-600/30 stroke-white p-1" />
        ) : null}

        {isCached ? (
          <div
            className="glass-panel [--glass-tint:var(--color-emerald-500)] [--glass-alpha:1] [--glass-blur:8px] absolute -right-1.5 -top-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-600/30 text-white shadow-md"
            data-tip={lang?.pulse_already_saved_offline || 'Сохранено офлайн'}
          >
            <Icon name="IC-check-material" className="h-3.5 w-3.5 fill-white" />
          </div>
        ) : null}

        <PulseCoverImage
          alt={`${title} cover`}
          className={cn('rounded-2xl', !isAvailable && 'opacity-40', isAvailable && isDisliked && 'opacity-50')}
          sizes={PULSE_COVER_IMAGE_SIZES.trackRow}
          src={coverUrl}
        />

        {/* Geo-block overlay */}
        {!isAvailable && (
          <div className="glass-panel [--glass-tint:var(--color-black)] [--glass-alpha:0.6] [--glass-blur:1px] absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl">
            <Icon name="IC-lock" className="h-5 w-5 fill-zinc-300" />
          </div>
        )}

        {isDisliked ? (
          <div
            data-tip={lang?.pulse_disliked_badge || 'Вы отметили этот трек как неинтересный'}
            className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-blur:8px] [--glass-sat:2] absolute -bottom-1.5 -left-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-600/30 shadow"
          >
            <Icon name="IC-dislike" className="h-4 w-4 fill-zinc-200" />
          </div>
        ) : null}

        {isTrackExplicit(track) ? (
          <div className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-blur:8px] [--glass-sat:2] group absolute -bottom-1.5 -right-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-zinc-600/30 p-1 text-xs text-white transition-[var(--glass-filter-transition,backdrop-filter),background-color,opacity,width] ease-[ease] duration-300 group-hover:duration-300 group-hover:w-7">
            <div className="relative flex items-center justify-center">
              <span className="group-hover:opacity-0 transition-opacity ease-[ease] duration-300">E</span>
              <span className="absolute opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300">18+</span>
            </div>
          </div>
        ) : null}
      </button>

      <button
        type="button"
        onClick={handlePlay}
        className={cn('min-w-0 flex-grow text-left', isAvailable ? 'cursor-pointer' : 'cursor-pointer opacity-60', isAvailable && isDisliked && 'opacity-60')}
      >
        <span className="block truncate text-sm font-medium text-white md:text-base lg:text-lg">
          {isAvailable ? title : (artist ? `${title} - ${artist}` : title)}
        </span>
        <span className="block truncate text-xs lg:text-sm">
          {isAvailable
            ? <span className="text-zinc-300">{artist}</span>
            : <span className="text-rose-400 font-medium">{lang?.track_unavailable || 'Трек недоступен'}</span>
          }
        </span>
      </button>

      {/* ПК: сердечко рядом с меню; на телефоне избранное — свайпом влево и пунктом «В плейлист». */}
      {trailing ?? (isAuthenticated ? (
        <button
          type="button"
          aria-label={isLiked ? (lang?.pulse_unlike || 'Убрать из избранного') : (lang?.pulse_like || 'В избранное')}
          onClick={() => void toggleFavorite(track)}
          className={cn('shrink-0 cursor-pointer items-center justify-center active:scale-95 lg:flex', hideLike ? 'hidden' : 'flex', !isAvailable && 'opacity-60')}
        >
          <FavoriteIcon trackId={rawSid} liked={isLiked} size="h-8 w-8" likedClassName="fill-pink-400" />
        </button>
      ) : null)}

      {!hideMenu ? (
      <Dropdown
        position="bottom"
        align="end"
        portal={dropdownPortal}
        triggerSize="sm"
        menuClassName="min-w-[12rem] !gap-1.5"
        onOpenChange={setIsTrackMenuOpen}
        open={isTrackMenuOpen}
        wrapperClassName="relative"
        wrapperStyle={{ zIndex: trackMenuZIndex }}
      >
        {manageActions.length ? (
          <div className="grid w-full grid-cols-2 gap-1.5">
            {manageActions.map((action) => (
              <button
                key={action.key}
                type="button"
                aria-label={action.label}
                onClick={action.onClick}
                className="flex h-10 w-full cursor-pointer items-center justify-center rounded-3xl border border-transparent bg-zinc-700/0 text-white transition-[background-color,border-color,box-shadow,scale,transform] ease-[ease] duration-150 hover:border-zinc-600/30 hover:bg-zinc-700/95 hover:shadow active:scale-95"
              >
                <Icon name={action.icon} className="inline fill-current h-6 w-6" />
              </button>
            ))}
          </div>
        ) : null}
        {isAvailable ? (
          <DropdownItem icon="IC-chart-hor" onClick={() => void onQueueTrackNext(track.sid ?? 0)}>
            {lang?.play_next || 'Следующим'}
          </DropdownItem>
        ) : null}
        {isAvailable ? (
          <DropdownItem icon="IC-radio" onClick={() => void startRadio(track)}>
            {lang?.pulse_start_radio || 'Радио по треку'}
          </DropdownItem>
        ) : null}
        {isAuthenticated ? (
          <DropdownItem icon="IC-plus" onClick={() => onAddToPlaylist(track.sid ?? 0)}>
            {lang?.add_to_playlist || 'В плейлист'}
          </DropdownItem>
        ) : null}
        {isAuthenticated && (markedItself || dislikedArtists.length === 0) ? (
          <DropdownItem icon="IC-dislike" onClick={() => void (markedItself ? unmarkTrack(track) : markTrack(track))}>
            {markedItself ? (lang?.pulse_undislike || 'Вернуть в рекомендации') : (lang?.pulse_dislike || 'Не интересно')}
          </DropdownItem>
        ) : null}
        {isAuthenticated
          ? dislikedArtists.map((artist) => (
            <DropdownItem key={artist.key} icon="IC-user" onClick={() => void unmarkArtist(artist)}>
              {`${lang?.pulse_undislike_artist || 'Вернуть исполнителя'}: ${artist.label || artist.key}`}
            </DropdownItem>
          ))
          : null}
        {PULSE_ARTIST_DISLIKE_MENU && isAuthenticated && dislikedArtists.length === 0 && normalizeText(track.artist) ? (
          <DropdownItem icon="IC-user" onClick={() => startArtistDislike(track)}>
            {lang?.pulse_dislike_artist || 'Не рекомендовать исполнителя'}
          </DropdownItem>
        ) : null}
        {isAvailable && track?.src ? (
          <DropdownItem
            icon="IC-download"
            onClick={() => {
              const src = normalizeText(track.src);
              if (!src) return;
              const a = document.createElement('a');
              a.href = src;
              a.download = `${artist} - ${title}.mp3`;
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            }}
          >
            {lang?.pulse_download_mp3 || 'Скачать MP3'}
          </DropdownItem>
        ) : null}
        {isAvailable ? (
          <DropdownItem
            icon={isCached ? 'IC-bookmark-filled' : 'IC-bookmark'}
            onClick={handleSaveOffline}
          >
            {isDeletingOffline
              ? (lang?.pulse_removing_offline || 'Удаляется...')
              : isSavingOffline
                ? (lang?.pulse_saving_offline || 'Сохраняется...')
                : isCached
                  ? (lang?.pulse_already_saved_offline || 'Уже сохранено')
                  : (lang?.pulse_save_offline || 'Сохранить офлайн')}
          </DropdownItem>
        ) : null}
        <DropdownIconActions actions={footerActions} />
      </Dropdown>
      ) : null}
      {/* Монтируем только открытым: окно на каждую строку длинного списка — лишняя работа. */}
      {isArtistsOpen ? (
        <PulseArtistsModal
          artistIds={artistIds}
          isOpen
          onClose={() => setIsArtistsOpen(false)}
          onOpenArtist={onOpenArtist}
        />
      ) : null}
    </div>
    </div>
  );
});

export function PulseLegalFooter({ className }: { className?: string }) {
  return (
    <div className={cn('flex w-full max-w-screen-2xl flex-col items-center justify-center gap-1.5 px-3 lg:px-0', className)}>
      <div className="flex w-full flex-col items-center justify-center gap-1.5 lg:flex-row">
        <span className="cutetext text-4xl font-bold text-white">18+</span>
        <span className="text-center text-sm text-zinc-400">
          <span className="font-bold text-purple-500">Pulse </span> - информационный посредник (ст. 15.1 Федерального закона № 149-ФЗ), платформа для загрузки и прослушивания аудиофайлов пользователями. Может содержаться контент с возрастным ограничением 18+, отмечен символом &quot;E&quot;.
          <br />
          Администрация не размещает контент самостоятельно, не модерирует его заранее и не несёт ответственности за правомерность материалов.
          <br />
          Уведомления о нарушениях авторских прав, пропаганде наркотиков или иной противоправной информации направляйте на{' '}
          <a
            className="cursor-pointer text-sm text-zinc-200 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-zinc-300 active:scale-95"
            href="mailto:contact@zypo.cc?subject=[Авторские права]"
          >
            contact@zypo.cc
          </a>{' '}
          с темой &quot;[Авторские права]&quot; или &quot;[Противоправный контент]&quot; - блокируем в течение 24 часов с момента получения обоснованного требования, если нам не требуются пояснения. Подробнее — в{' '}
          <Link
            href="/about/legal/pulse-rules"
            className="cursor-pointer text-sm text-zinc-200 transition-[color,scale,transform] ease-[ease] duration-300 hover:text-zinc-300 active:scale-95"
          >
            Правилах публикации в Pulse
          </Link>.
          <br />
          <span className="uppercase text-amber-400">
            Публичная информация о наркотических средствах и/или их использовании опасна и незаконна: пропаганда и/или употребление наркотических средств причиняет вред здоровью, незаконный оборот наркотических средств запрещён и влечёт установленную законодательством Российской Федерации ответственность.
            <br />
            С 1 марта 2026 года действует Федеральный закон от 08.08.2024 №224-ФЗ &quot;О внесении изменений в статьи 1 и 46 Федерального закона &quot;О наркотических средствах и психотропных веществах&quot; и отдельные законодательные акты Российской Федерации&quot;. Закон ужесточает нормы о запрете пропаганды незаконных оборота и потребления наркотиков, психотропных веществ, их аналогов и прекурсоров, а также культивирования наркосодержащих растений.
          </span>
        </span>
      </div>
    </div>
  );
}

export function TrackCollectionPanel({
  buttonVisible = true,
  collectionId,
  currentCollectionId,
  isAuthenticated,
  isLoading,
  isPlaying,
  onOpenCollection,
  onPlayCollection,
  onRenderTrack,
  title,
  titleClickable = true,
  tracks,
}: {
  buttonVisible?: boolean;
  collectionId: string;
  currentCollectionId: string;
  isAuthenticated?: boolean;
  isLoading: boolean;
  isPlaying: boolean;
  onOpenCollection?: () => void;
  onPlayCollection?: () => void;
  onRenderTrack: (track: PulseTrack, index: number) => React.ReactNode;
  title: React.ReactNode;
  titleClickable?: boolean;
  tracks: PulseTrack[] | null;
}) {
  const { lang } = useAuth();
  const panelIsActive = currentCollectionId === collectionId && isPlaying;
  const canClickTitle = titleClickable && Boolean(onOpenCollection);

  return (
    <div className="flex flex-col justify-center gap-3 rounded-3xl shadow">
      <div className="flex items-center gap-3 px-3 lg:px-0">
        {canClickTitle ? (
          <button type="button" onClick={onOpenCollection} className="flex-grow cursor-pointer text-left text-2xl font-black cutetext transition-[color,font-size,line-height,scale,transform] ease-[ease] duration-300 hover:text-zinc-300 active:scale-95 lg:text-3xl xl:text-4xl">
            {title}
          </button>
        ) : (
          <span className="flex-grow text-left text-2xl font-black cutetext lg:text-3xl xl:text-4xl">
            {title}
          </span>
        )}
        {buttonVisible && isAuthenticated !== false ? (
          <button
            type="button"
            onClick={onPlayCollection}
            className={cn(
              // relative z-20: боковые затемнения карусели выше (-bottom-6, z-10) заходят на заголовок панели.
              'relative z-20 shrink-0 cursor-pointer rounded-full border border-zinc-600/30 bg-purple-500 p-2 shadow duration-300 hover:bg-purple-600 active:scale-95',
              panelIsActive && 'bg-purple-600',
            )}
            aria-label={panelIsActive ? `Pause ${collectionId}` : `Play ${collectionId}`}
          >
            <Icon name={panelIsActive ? 'IC-pause' : 'IC-play'} className="inline fill-current h-8 w-8" />
          </button>
        ) : null}
      </div>

      <div className="relative h-full rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 transition ease-[ease] duration-300">
        {isLoading ? <TracksPanelSkeleton /> : null}
        {!isLoading && tracks?.length ? (
          <div className="flex flex-col gap-3">
            {tracks.slice(0, 5).map((track, index) => (
              <React.Fragment key={`${collectionId}-${track.sid ?? index}`}>
                {onRenderTrack(track, index)}
              </React.Fragment>
            ))}
          </div>
        ) : null}
        {!isLoading && !tracks?.length ? (
          <div className="flex h-full min-h-72 flex-col items-center justify-center gap-3 text-center text-zinc-300">
            <Icon name="IC-music" className="inline h-12 w-12 fill-white" />
            <span className="text-sm text-zinc-400">{lang?.empty || 'Пока пусто'}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function PulseScrollSection({
  children,
  className,
  wrapperClassName,
  scrollRef: externalRef,
}: {
  children: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const internalRef = useDragScroll({ speed: 2 });
  const ref = externalRef ?? internalRef;
  const leftGradRef = React.useRef<HTMLDivElement>(null);
  const rightGradRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const updateGradients = () => {
      const canScrollLeft = el.scrollLeft > 4;
      const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      if (leftGradRef.current) {
        leftGradRef.current.style.opacity = canScrollLeft ? '1' : '0';
      }
      if (rightGradRef.current) {
        rightGradRef.current.style.opacity = canScrollRight ? '1' : '0';
      }
    };

    updateGradients();

    el.addEventListener('scroll', updateGradients, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateGradients) : null;
    ro?.observe(el);
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(updateGradients) : null;
    mo?.observe(el, { childList: true, subtree: true });

    return () => {
      el.removeEventListener('scroll', updateGradients);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, [ref]);

  return (
    <div className={cn('relative w-full max-w-screen-2xl', wrapperClassName)}>
      <div
        ref={leftGradRef}
        className="pointer-events-none absolute -top-6 -bottom-6 left-0 z-10 hidden w-16 bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity duration-300 lg:-left-3 lg:block"
      />
      <div
        ref={rightGradRef}
        className="pointer-events-none absolute -top-6 -bottom-6 right-0 z-10 hidden w-16 bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity duration-300 lg:-right-3 lg:block"
      />
      <div
        ref={ref}
        className={cn('viewport dragscroll flex w-full max-w-screen-2xl flex-nowrap gap-3 overflow-x-auto px-3 py-6 -my-6 lg:-mx-3 lg:w-[calc(100%_+_1.5rem)] lg:max-w-[calc(100%_+_1.5rem)]', className)}
      >
        {children}
      </div>
    </div>
  );
}

