'use client';

import { useCallback, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type TouchEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import styles from './apps-home-discovery.module.css';
import { AppCatalogGrid, AppCatalogGridSkeleton, AppCatalogHeading } from './app-catalog-grid';
import {
  parseRecentAppIds,
  readRecentAppStore,
  RECENT_APP_CHANGE,
  recentAppStorageKey,
  resolveRecentApps,
  resolveHomeAppSample,
  sampleHomeApps,
} from './app-home-model';
import type { LegacyAppSummary } from './apps-model';

type Props = {
  apps: readonly LegacyAppSummary[];
  onOpen: (appId: number | string) => void;
};

const focusStyle = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400';
const arrowStyle = `flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 glass-panel [--glass-tint:var(--color-black)] [--glass-alpha:0.5] text-white duration-300 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:0.9] active:scale-95 ${focusStyle}`;
const featuredCoverSizes = '(min-width: 1536px) 240px, (min-width: 1024px) 224px, (min-width: 640px) 176px, 128px';
const featuredTitleStyle = 'line-clamp-2 max-w-full wrap-break-word text-2xl leading-tight font-black text-white sm:text-4xl lg:text-5xl';

const featuredLayout = 'relative isolate grid items-center gap-3 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3';
const featuredColumns = 'grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]';
const featuredPoster = 'relative row-start-1 flex aspect-[611/785] w-32 items-center justify-center justify-self-center overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800 shadow-xl shadow-black/30 sm:w-44 lg:w-56 2xl:w-60';
const featuredCopy = 'row-start-2 flex min-w-0 max-w-2xl flex-col items-start gap-3 sm:row-start-1';

export function AppsHomeFeaturedSkeleton() {
  const pulse = 'rounded-full bg-zinc-800 motion-safe:animate-pulse';
  return (
    <div aria-busy="true" className="w-full max-w-screen-2xl px-3 lg:px-0">
      <div aria-hidden="true" className={`${featuredLayout} ${featuredColumns}`}>
        <div className={`col-start-1 row-start-1 size-10 ${pulse}`} />
        <div className={`${featuredCopy} col-span-3 sm:col-span-1 sm:col-start-2`}>
          <div className={`h-8 w-2/3 sm:h-10 lg:h-12 ${pulse}`} />
          <div className={`h-4 w-full ${pulse}`} />
          <div className={`h-4 w-3/4 ${pulse}`} />
          <div className={`h-10 w-24 ${pulse}`} />
        </div>
        <div className={`${featuredPoster} col-start-2 motion-safe:animate-pulse sm:col-start-3`} />
        <div className={`col-start-3 row-start-1 size-10 sm:col-start-4 ${pulse}`} />
      </div>
    </div>
  );
}

function subscribeRecent(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(RECENT_APP_CHANGE, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(RECENT_APP_CHANGE, callback);
  };
}

const emptySnapshot = () => '';

export function AppsHomeFeatured({ apps, onOpen }: Props) {
  const { lang } = useAuth();
  const [activeId, setActiveId] = useState<number | string | null>(null);
  const startTouchRef = useRef<{ x: number; y: number } | null>(null);

  const [sampledIds] = useState(() => sampleHomeApps(apps).map((app) => String(app.id)));
  const featured = resolveHomeAppSample(apps, sampledIds);
  const index = Math.max(0, featured.findIndex((app) => activeId !== null && String(app.id) === String(activeId)));
  const active = featured[index];
  const multiple = featured.length > 1;
  const move = (offset: number) => {
    if (!multiple) return;
    setActiveId(featured[(index + offset + featured.length) % featured.length].id);
  };

  const handleKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (!multiple || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  };

  const handleTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    startTouchRef.current = multiple && event.touches.length === 1 && !(event.target as Element).closest('button')
      ? { x: touch.clientX, y: touch.clientY }
      : null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = startTouchRef.current;
    startTouchRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const x = touch.clientX - start.x;
    const y = touch.clientY - start.y;
    if (Math.abs(x) >= 55 && Math.abs(x) > Math.abs(y) * 1.5) move(x < 0 ? 1 : -1);
  };

  if (!active) return null;
  const fade = activeId !== null ? styles.fadeSlide : '';

  return (
    <div className="w-full max-w-screen-2xl px-3 lg:px-0">
      <section
        aria-label={lang?.apps_home_slider || 'Во что сыграть?'}
        onKeyDown={handleKeys}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { startTouchRef.current = null; }}
        className={`${featuredLayout} touch-pan-y ${multiple ? featuredColumns : 'grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto]'}`}
      >
        <div aria-hidden="true" className="apps-featured-glow pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          {/* Use the same srcset candidate as the poster, not a second high-resolution download. */}
          {active.cover ? <AppImage key={String(active.id)} src={active.cover} alt="" width={611} height={785} sizes={featuredCoverSizes} skeleton={false} loading="eager" className={`absolute inset-0 h-full w-full scale-125 object-cover object-[center_40%] apps-featured-cover blur-3xl [&.img-error]:hidden ${fade}`} /> : null}
          <div className="absolute inset-0 bg-linear-to-r from-black/90 via-black/70 to-black/20" />
        </div>
        {multiple ? (
          <button type="button" aria-label={lang?.apps_featured_previous || 'Предыдущая игра'} onClick={() => move(-1)} className={`${arrowStyle} col-start-1 row-start-1`}>
            <Icon name="IC-chevron-left" className="h-6 w-6 fill-current" />
          </button>
        ) : null}
        <div className={`${featuredCopy} ${multiple ? 'col-span-3 sm:col-span-1 sm:col-start-2' : 'col-start-1'}`}>
          {/* Stack the copy to reserve the longest slide's height; only the selected copy is exposed. */}
          <div className="grid w-full min-w-0" aria-live="polite" aria-atomic="true">
            {featured.map((game, position) => {
              const isActive = index === position;
              const Title = isActive ? 'h2' : 'span';
              return (
                <div key={String(game.id)} aria-hidden={isActive ? undefined : true} className={`col-start-1 row-start-1 flex min-w-0 flex-col gap-3 ${isActive ? fade : 'invisible'}`}>
                  <Title className={featuredTitleStyle}>{game.name}</Title>
                  {game.desk ? <p className="line-clamp-3 max-w-full wrap-break-word text-sm text-zinc-100 sm:text-base">{game.desk}</p> : null}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => onOpen(active.id)} className={`min-h-10 cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold text-zinc-950 duration-300 hover:bg-zinc-200 active:scale-95 ${focusStyle}`}>
            {lang?.apps_game_details || 'Об игре'}
          </button>
        </div>
        <div className={`${featuredPoster} ${multiple ? 'col-start-2 sm:col-start-3' : 'col-start-1 sm:col-start-2'}`}>
          {active.cover ? (
            // Fade the layer, not AppImage: its own animation drives the shared loading shimmer and reveal.
            <div key={String(active.id)} className={`absolute inset-0 ${fade}`}>
              <AppImage src={active.cover} alt="" fill sizes={featuredCoverSizes} loading="eager" className="object-cover" />
            </div>
          ) : <Icon name="IC-app-gamepad" className="h-12 w-12 fill-zinc-400" />}
        </div>
        {multiple ? (
          <button type="button" aria-label={lang?.apps_featured_next || 'Следующая игра'} onClick={() => move(1)} className={`${arrowStyle} col-start-3 row-start-1 sm:col-start-4`}>
            <Icon name="IC-chevron-right" className="h-6 w-6 fill-current" />
          </button>
        ) : null}
      </section>
    </div>
  );
}

export function AppsHomeRecent({ apps, onOpen, pending = false }: Props & { pending?: boolean }) {
  const { isLoading, isAuthenticated, lang, user } = useAuth();
  const key = recentAppStorageKey(user?.id, isLoading || (isAuthenticated && !user?.id));
  const headingId = useId();
  const snapshot = useCallback(() => readRecentAppStore(key), [key]);
  const recentIds = parseRecentAppIds(useSyncExternalStore(subscribeRecent, snapshot, emptySnapshot));
  const recent = resolveRecentApps(apps, recentIds);
  const showSkeleton = pending && !recent.length && recentIds.length > 0;
  if (!showSkeleton && !recent.length) return null;

  return (
    <section aria-labelledby={headingId} aria-busy={showSkeleton || undefined} className="flex w-full max-w-screen-2xl flex-col gap-3">
      <AppCatalogHeading id={headingId}>{lang?.apps_recent_launches || 'Играли недавно'}</AppCatalogHeading>
      {showSkeleton ? <AppCatalogGridSkeleton compact count={recentIds.length} /> : <AppCatalogGrid compact apps={recent} onOpen={onOpen} />}
    </section>
  );
}
