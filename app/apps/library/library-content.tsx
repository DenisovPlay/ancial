'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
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
import { useIsClient } from '../../lib/use-is-client';
import { decodeBrowserEntities } from '../../lib/convert';
import { AppsHomeRecent } from '../apps-home-discovery';
import { parseRecentAppIds, readRecentAppStore, recentAppStorageKey } from '../app-home-model';
import type { LegacyAppSummary } from '../apps-model';
import GameAchievementsList, { GameAchievementsSkeleton } from '../game-achievements-list';
import { readGameProgress, type GameProgress } from '../game-progress-client';
import { gameDetailsHref } from '../game-details-route';
import ZyntLogo from '../zynt-logo';
import { ACHIEVEMENT_CACHE, shouldDiscardGameSnapshot } from '../game-view-cache';

const HOME_CACHE = { category: 'apps', subcategory: 'home' } as const;
export default function GameLibraryContent() {
  const { isLoading, isAuthenticated, user, lang } = useAuth();
  const router = useRouter();
  const [catalog, setCatalog] = useState<LegacyAppSummary[]>([]);
  const [loadedRecentKey, setLoadedRecentKey] = useState<string | null>(null);
  const recentKey = recentAppStorageKey(user?.id, isLoading || (isAuthenticated && !user?.id));
  const login = user?.login || user?.username;
  const isClient = useIsClient();
  const fullName = `${user?.fname ?? ''} ${user?.lname ?? ''}`.trim();
  const displayName = (isClient && fullName.includes('&') ? decodeBrowserEntities(fullName) : fullName) || login;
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
      hideHeader
      as="main"
      homeHref="/apps"
      backLabel={`${lang?.back || 'Назад'} · ZYNT`}
      logo={<ZyntLogo />}
      creatorsHref="/creators/games/overview"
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
      {!isLoading && recentKey ? <AppsHomeRecent apps={catalog} onOpen={openGame} pending={loadedRecentKey !== recentKey} /> : null}
      {!isLoading && isAuthenticated && user?.id ? <PrivateAchievements key={user.id} accountId={user.id} /> : null}
    </PersonalCollectionLayout>
  );
}

function PrivateAchievements({ accountId }: { accountId: string }) {
  const { lang } = useAuth();
  const cacheKey = String(accountId);
  const [progress, setProgress] = useState<GameProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useLayoutEffect(() => {
    const controller = new AbortController();
    if (attempt === 0) {
      const previous = cache.get<GameProgress>(cacheKey, ACHIEVEMENT_CACHE);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Read the browser-only cache before the first paint.
      if (Array.isArray(previous?.achievements)) setProgress(previous);
    }
    void readGameProgress(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      cache.set(cacheKey, data, ACHIEVEMENT_CACHE);
      setProgress(data);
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

  if (progress?.achievements.length === 0) return null;
  return (
    <section className="flex w-full flex-col gap-3 px-3 lg:px-0">
      <h2 className={personalCollectionSectionTitleClass}>{lang?.apps_achievements || 'Достижения'}</h2>
      {failed ? <ErrorState variant="inline" onRetry={retryProgress} /> : null}
      {progress ? <GameAchievementsList achievements={progress.achievements} />
        : !failed ? <GameAchievementsSkeleton /> : null}
    </section>
  );
}
