'use client';

import { useCallback, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type TouchEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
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
const arrowStyle = `flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800 text-white hover:bg-zinc-700 ${focusStyle}`;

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
  const headingId = useId();
  const [activeId, setActiveId] = useState<number | string | null>(null);
  const startTouchRef = useRef<{ x: number; y: number } | null>(null);

  const [sampledIds] = useState(() => sampleHomeApps(apps).map((app) => String(app.id)));
  const featured = resolveHomeAppSample(apps, sampledIds);
  const index = Math.max(0, featured.findIndex((app) => app.id === activeId));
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

  return (
    <div className="flex w-full max-w-screen-2xl flex-col gap-3 px-3 lg:px-0">
      <section
        aria-labelledby={headingId}
        onKeyDown={handleKeys}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { startTouchRef.current = null; }}
        className="relative touch-pan-y overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6"
      >
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          {active.cover ? (
            <AppImage
              src={active.cover}
              alt=""
              loading="lazy"
              width={611}
              height={785}
              sizes="(max-width: 640px) 96px, 144px"
              className="h-auto w-24 shrink-0 rounded-3xl border border-zinc-600/30 sm:w-36"
            />
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
            <h2 id={headingId} className="flex items-center gap-3 text-sm font-semibold text-purple-300">
              <Icon name="IC-app-gamepad" className="h-5 w-5 shrink-0 fill-current" />
              {lang?.apps_home_slider || 'Во что сыграть?'}
            </h2>
            <div aria-live="polite" aria-atomic="true" className="min-w-0">
              <h3 className="break-words text-2xl font-black text-white sm:text-4xl">{active.name}</h3>
              {active.desk ? <p className="line-clamp-2 text-sm text-zinc-300 sm:text-base">{active.desk}</p> : null}
            </div>
            <button type="button" onClick={() => onOpen(active.id)} className={`cursor-pointer rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-500 ${focusStyle}`}>
              {lang?.apps_game_details || 'Об игре'}
            </button>
          </div>
        </div>
        {multiple ? (
          <div className="mt-3 flex items-center justify-end gap-3">
            <span className="text-sm tabular-nums text-zinc-400">{index + 1} / {featured.length}</span>
            <button type="button" aria-label={lang?.apps_featured_previous || 'Предыдущая игра'} onClick={() => move(-1)} className={arrowStyle}>
              <Icon name="IC-chevron-left" className="h-6 w-6 fill-current" />
            </button>
            <button type="button" aria-label={lang?.apps_featured_next || 'Следующая игра'} onClick={() => move(1)} className={arrowStyle}>
              <Icon name="IC-chevron-right" className="h-6 w-6 fill-current" />
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export function AppsHomeRecent({ apps, onOpen }: Props) {
  const { isLoading, lang, user } = useAuth();
  const key = recentAppStorageKey(user?.id, isLoading);
  const headingId = useId();
  const snapshot = useCallback(() => readRecentAppStore(key), [key]);
  const recent = resolveRecentApps(apps, parseRecentAppIds(useSyncExternalStore(subscribeRecent, snapshot, emptySnapshot)));
  if (!recent.length) return null;

  return (
    <section aria-labelledby={headingId} className="flex w-full max-w-screen-2xl flex-col gap-3 px-3 lg:px-0">
      <div>
        <h2 id={headingId} className="text-xl font-black text-white sm:text-2xl">
          {lang?.apps_recent_launches || 'Недавно запускал'}
        </h2>
        <p className="text-sm text-zinc-400">{lang?.apps_recent_on_device || 'Только на этом устройстве'}</p>
      </div>
      <ul className="flex gap-3 overflow-x-auto px-1 pb-1">
        {recent.map((app) => (
          <li key={String(app.id)} className="w-32 shrink-0 sm:w-40">
            <button type="button" onClick={() => onOpen(app.id)} className={`flex w-full cursor-pointer flex-col items-start gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-left hover:bg-zinc-800 ${focusStyle}`}>
              {app.cover ? (
                <AppImage src={app.cover} alt="" loading="lazy" width={611} height={785} sizes="160px" className="aspect-[3/2] w-full rounded-3xl object-cover" />
              ) : null}
              <span className="max-w-full truncate text-sm font-semibold text-white">{app.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
