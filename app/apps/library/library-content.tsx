'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ErrorState from '../../components/error-state';
import PersonalCollectionLayout, {
  PersonalCollectionAvatar,
  personalCollectionNameClass,
  personalCollectionSectionTitleClass,
} from '../../components/personal-collection-layout';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import { decodeHtmlEntities } from '../../lib/convert';
import { AppsHomeRecent } from '../apps-home-discovery';
import { parseRecentAppIds, readRecentAppStore, recentAppStorageKey } from '../app-home-model';
import type { LegacyAppSummary } from '../apps-model';
import GameAchievementsList, { GameAchievementsSkeleton } from '../game-achievements-list';
import { readGameAchievements, type GameAchievement } from '../game-achievements-model';
import { gameDetailsHref } from '../game-details-route';
import ZyntLogo from '../zynt-logo';
import { ACHIEVEMENT_CACHE, shouldDiscardGameSnapshot } from '../game-view-cache';

const HOME_CACHE = { category: 'apps', subcategory: 'home' } as const;
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400';
const privacyRowClass = 'flex w-fit max-w-full items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-sm text-zinc-200';
type PrivateProgress = { achievements: GameAchievement[]; publicAchievements: boolean };

export default function GameLibraryContent() {
  const { isLoading, isAuthenticated, user, lang } = useAuth();
  const router = useRouter();
  const [catalog, setCatalog] = useState<LegacyAppSummary[]>([]);
  const [loadedRecentKey, setLoadedRecentKey] = useState<string | null>(null);
  const recentKey = recentAppStorageKey(user?.id, isLoading || (isAuthenticated && !user?.id));
  const login = user?.login || user?.username;
  const displayName = decodeHtmlEntities(`${user?.fname ?? ''} ${user?.lname ?? ''}`) || login;
  const title = lang?.apps_library || 'Игровой профиль';

  useEffect(() => {
    if (!parseRecentAppIds(readRecentAppStore(recentKey)).length) return;
    let live = true;
    const previous = cache.get<{ apps?: LegacyAppSummary[] }>('apps_cache_home', HOME_CACHE);
    if (previous?.apps?.length) {
      // Hydrate the same public catalog cache used by the home screen.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCatalog(previous.apps);
    }
    void AncialAPI.getAppsHomePage<{ apps?: LegacyAppSummary[] }>().then(data => {
      if (!live || !Array.isArray(data.apps)) return;
      setCatalog(data.apps);
      if (data.apps.length > 0) cache.set('apps_cache_home', data, HOME_CACHE);
    }).catch(() => undefined).finally(() => { if (live) setLoadedRecentKey(recentKey); });
    return () => { live = false; };
  }, [recentKey]);

  const openGame = (appId: string | number) => {
    const href = gameDetailsHref(appId);
    if (href) router.push(href);
  };

  return (
    <PersonalCollectionLayout
      as="main"
      homeHref="/apps"
      backLabel={`${lang?.back || 'Назад'} · ZYNT`}
      logo={<ZyntLogo />}
      creatorsHref="/creators"
      creatorsLabel="Creators"
      avatar={<PersonalCollectionAvatar src={!isLoading && isAuthenticated ? user?.img : undefined} pending={isLoading} />}
      profile={
        isLoading ? (
          <div aria-busy="true" className="flex h-8 items-center md:h-10 lg:h-18">
            <h1 className="sr-only">{title}</h1>
            <div className="h-6 w-32 animate-pulse rounded-full bg-zinc-800 md:h-8 md:w-48 lg:h-12 lg:w-64" />
          </div>
        ) : (
          <h1 className={`wrap-break-word ${personalCollectionNameClass}`}>
            {isAuthenticated && displayName ? displayName : 'ZYNT'}
          </h1>
        )
      }
    >
      {!isLoading && recentKey ? <AppsHomeRecent apps={catalog} onOpen={openGame} profile pending={loadedRecentKey !== recentKey} /> : null}
      <section className="flex w-full flex-col gap-3 px-3 lg:px-0">
        <h2 className={personalCollectionSectionTitleClass}>{lang?.apps_achievements || 'Достижения'}</h2>
        {isLoading ? <PrivateAchievementsSkeleton /> : null}
        {!isLoading && isAuthenticated && !user?.id ? <ErrorState variant="inline" /> : null}
        {!isLoading && isAuthenticated && user?.id ? <PrivateAchievements key={user.id} accountId={user.id} /> : null}
        {!isLoading && !isAuthenticated ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
            <p className="text-sm text-zinc-300">{lang?.apps_achievements_login || 'Войдите, чтобы увидеть свои достижения.'}</p>
            <Link href="/login?backurl=%2Fapps%2Flibrary" className={`rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold duration-300 hover:bg-purple-500 active:scale-95 ${FOCUS}`}>
              {lang?.log_in || 'Войти'}
            </Link>
          </div>
        ) : null}
      </section>
    </PersonalCollectionLayout>
  );
}

function PrivateAchievementsSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <div aria-hidden="true" className={privacyRowClass}>
        <span className="h-5 w-5 shrink-0 animate-pulse rounded-full bg-zinc-800" />
        <span className="h-3 w-36 animate-pulse rounded-full bg-zinc-800 sm:w-64" />
      </div>
      <GameAchievementsSkeleton />
    </div>
  );
}

function PrivateAchievements({ accountId }: { accountId: string }) {
  const { lang } = useAuth();
  const cacheKey = String(accountId);
  const viewAbortRef = useRef<AbortController | null>(null);
  const writeLock = useRef(false);
  const [fresh, setFresh] = useState(false);
  const [progress, setProgress] = useState<PrivateProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const [updateFailed, setUpdateFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useLayoutEffect(() => {
    const controller = new AbortController();
    viewAbortRef.current = controller;
    if (attempt === 0) {
      const previous = cache.get<PrivateProgress>(cacheKey, ACHIEVEMENT_CACHE);
      // Restore account-scoped data before showing an empty loading state.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Read the browser-only cache before the first paint.
      if (Array.isArray(previous?.achievements) && typeof previous.publicAchievements === 'boolean') setProgress(previous);
    }
    void AncialAPI.request<{ achievements: unknown; public_achievements: boolean }>('/apps/GameProgress.php', {
      signal: controller.signal, cache: 'no-store',
    }).then(data => {
      if (controller.signal.aborted) return;
      if (typeof data.public_achievements !== 'boolean') {
        setFailed(true);
        return;
      }
      const updated = {
        achievements: readGameAchievements(data.achievements),
        publicAchievements: data.public_achievements,
      };
      cache.set(cacheKey, updated, ACHIEVEMENT_CACHE);
      setProgress(updated);
      setFresh(true);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (shouldDiscardGameSnapshot(error)) {
        cache.remove(cacheKey, ACHIEVEMENT_CACHE);
        setProgress(null);
      }
      setFailed(true);
    });
    return () => controller.abort();
  }, [attempt, cacheKey]);

  const retryProgress = () => {
    setFailed(false);
    setAttempt(value => value + 1);
  };

  const updatePrivacy = async (value: boolean) => {
    const signal = viewAbortRef.current?.signal;
    if (!signal || signal.aborted || !progress || !fresh || writeLock.current) return;
    writeLock.current = true;
    setBusy(true);
    setUpdateFailed(false);
    cache.remove(cacheKey, ACHIEVEMENT_CACHE);
    try {
      const updated = await AncialAPI.request<{ achievements?: unknown; public_achievements: boolean }>('/apps/GameProgress.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ public_achievements: value }),
        cache: 'no-store',
        signal,
      });
      if (signal.aborted) return;
      if (updated.public_achievements !== value) {
        setUpdateFailed(true);
        return;
      }
      const next = {
        achievements: Array.isArray(updated.achievements) ? readGameAchievements(updated.achievements) : progress.achievements,
        publicAchievements: value,
      };
      cache.set(cacheKey, next, ACHIEVEMENT_CACHE);
      setProgress(next);
    } catch (error) {
      if (signal.aborted) return;
      if (shouldDiscardGameSnapshot(error)) {
        setProgress(null);
        setFresh(false);
        setFailed(true);
      } else {
        setUpdateFailed(true);
      }
    } finally {
      writeLock.current = false;
      if (!signal.aborted) setBusy(false);
    }
  };

  if (!progress) {
    return failed
      ? <ErrorState variant="inline" onRetry={retryProgress} />
      : <PrivateAchievementsSkeleton />;
  }

  return (
    <>
      <label className={`cursor-pointer ${privacyRowClass}`}>
        <input type="checkbox" className="h-5 w-5 shrink-0 accent-purple-500" checked={progress.publicAchievements} disabled={!fresh || busy} onChange={event => void updatePrivacy(event.target.checked)} />
        {lang?.apps_achievements_publish || 'Показывать достижения в публичном профиле'}
      </label>
      {failed ? <ErrorState variant="inline" onRetry={retryProgress} /> : null}
      {updateFailed ? <p role="alert" className="text-sm text-rose-300">{lang?.somethingwrong || 'Что-то пошло не так'}</p> : null}
      {progress.achievements.length ? (
        <GameAchievementsList achievements={progress.achievements} />
      ) : <p className="text-sm text-zinc-400">{lang?.apps_achievements_empty || 'Пока нет полученных достижений.'}</p>}
    </>
  );
}
