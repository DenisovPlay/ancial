'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppImage from '../../components/app-image';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import { AppsHomeRecent } from '../apps-home-discovery';
import { parseRecentAppIds, readRecentAppStore, recentAppStorageKey } from '../app-home-model';
import type { LegacyAppSummary } from '../apps-model';
import GameAchievementsList from '../game-achievements-list';
import { readGameAchievements, type GameAchievement } from '../game-achievements-model';
import { gameDetailsHref } from '../game-details-route';

const HOME_CACHE = { category: 'apps', subcategory: 'home' } as const;
type PrivateProgress = { achievements: GameAchievement[]; publicAchievements: boolean };

export default function GameLibraryContent() {
  const { isLoading, isAuthenticated, user, lang } = useAuth();
  const router = useRouter();
  const [catalog, setCatalog] = useState<LegacyAppSummary[]>([]);
  const recentKey = recentAppStorageKey(user?.id, isLoading || (isAuthenticated && !user?.id));
  const login = user?.login || user?.username;
  const displayName = [user?.fname, user?.lname].filter(Boolean).join(' ') || login;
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
    }).catch(() => undefined);
    return () => { live = false; };
  }, [recentKey]);

  const openGame = (appId: string | number) => {
    const href = gameDetailsHref(appId);
    if (href) router.push(href);
  };

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-3 text-white">
      <Link href="/apps" className="flex w-fit items-center gap-3 text-sm text-zinc-300 hover:text-white">
        <Icon name="IC-chevron-left" className="h-5 w-5 fill-current" />
        ZYNT
      </Link>
      <header className="flex min-w-0 items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6">
        {!isLoading && isAuthenticated && user?.img ? (
          <AppImage src={user.img} alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-full object-cover" />
        ) : <Icon name="IC-app-gamepad" className="h-12 w-12 shrink-0 fill-purple-300" />}
        <div className="flex min-w-0 flex-col gap-3">
          <h1 className="break-words text-2xl font-semibold sm:text-3xl">{title}</h1>
          {!isLoading && isAuthenticated && login ? <Link href={`/profile/${encodeURIComponent(login)}`} className="w-fit break-all text-sm text-zinc-300 hover:text-white">{displayName}</Link> : null}
        </div>
      </header>

      {isLoading ? <div className="flex justify-center p-6"><BrandLoader /></div> : null}
      {!isLoading && recentKey ? <AppsHomeRecent apps={catalog} onOpen={openGame} /> : null}
      {!isLoading && isAuthenticated && user?.id ? <PrivateAchievements key={user.id} /> : null}
      {!isLoading && !isAuthenticated ? (
        <section className="flex flex-col items-start gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6">
          <h2 className="text-xl font-semibold">{lang?.apps_achievements || 'Достижения'}</h2>
          <p className="text-sm text-zinc-400">{lang?.apps_achievements_login || 'Войдите, чтобы увидеть свои достижения.'}</p>
          <Link href="/login?backurl=%2Fapps%2Flibrary" className="rounded-full bg-purple-600 px-4 py-2 text-sm font-semibold hover:bg-purple-500">
            {lang?.log_in || 'Войти'}
          </Link>
        </section>
      ) : null}
    </main>
  );
}

function PrivateAchievements() {
  const { lang } = useAuth();
  const [progress, setProgress] = useState<PrivateProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const [updateFailed, setUpdateFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void AncialAPI.request<{ achievements: unknown; public_achievements: boolean }>('/apps/GameProgress.php', {
      signal: controller.signal, cache: 'no-store',
    }).then(data => {
      if (controller.signal.aborted) return;
      if (typeof data.public_achievements !== 'boolean') {
        setFailed(true);
        return;
      }
      setProgress({
        achievements: readGameAchievements(data.achievements),
        publicAchievements: data.public_achievements,
      });
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  const updatePrivacy = async (value: boolean) => {
    if (!progress || busy) return;
    setBusy(true);
    setUpdateFailed(false);
    try {
      const updated = await AncialAPI.request<{ public_achievements: boolean }>('/apps/GameProgress.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ public_achievements: value }),
        cache: 'no-store',
      });
      if (updated.public_achievements !== value) {
        setUpdateFailed(true);
        return;
      }
      setProgress({ ...progress, publicAchievements: value });
    } catch {
      setUpdateFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 sm:p-6">
      <h2 className="text-xl font-semibold">{lang?.apps_achievements || 'Достижения'}</h2>
      {!progress && !failed ? <div className="flex justify-center p-3"><BrandLoader size="sm" /></div> : null}
      {!progress && failed ? <ErrorState variant="inline" onRetry={() => { setFailed(false); setAttempt(value => value + 1); }} /> : null}
      {progress ? (
        <>
          <label className="flex items-center gap-3 text-sm text-zinc-200">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-purple-500" checked={progress.publicAchievements} disabled={busy} onChange={event => void updatePrivacy(event.target.checked)} />
            {lang?.apps_achievements_publish || 'Показывать достижения в публичном профиле'}
          </label>
          {updateFailed ? <p role="alert" className="text-sm text-rose-300">{lang?.somethingwrong || 'Что-то пошло не так'}</p> : null}
          {progress.achievements.length ? (
            <GameAchievementsList achievements={progress.achievements} />
          ) : <p className="text-sm text-zinc-400">{lang?.apps_achievements_empty || 'Пока нет полученных достижений.'}</p>}
        </>
      ) : null}
    </section>
  );
}
