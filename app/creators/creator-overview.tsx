'use client';

import Link from "@/app/components/app-link";
import { useEffect, useState } from 'react';
import AppImage from '../components/app-image';
import ErrorState from '../components/error-state';
import { SkeletonRows } from '../components/skeletons';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { listCreatorProjects } from './creator-projects';

type Projects = Awaited<ReturnType<typeof listCreatorProjects>>;

export default function CreatorOverview({ scope = 'all' }: { scope?: 'all' | 'games' }) {
  const { lang } = useAuth();
  const [snapshot, setSnapshot] = useState<Projects>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void listCreatorProjects(controller.signal, scope).then(result => {
      if (!controller.signal.aborted) setSnapshot(result);
    }).catch(() => {
      if (!controller.signal.aborted) setSnapshot({ items: [], failed: true });
    });
    return () => controller.abort();
  }, [attempt, scope]);

  if (!snapshot) return <SkeletonRows rows={5} mediaClassName="h-14 w-14" />;
  const { items, failed } = snapshot;
  const retry = () => { setSnapshot(undefined); setAttempt(value => value + 1); };
  if (!items.length) {
    return failed ? <ErrorState onRetry={retry} /> : (
      <p className="rounded-3xl border border-zinc-600/30 bg-zinc-800/30 p-6 text-center text-sm text-zinc-400">
        {lang?.creator_projects_empty || 'Здесь появятся ваши проекты.'}
      </p>
    );
  }

  const types = {
    game: [lang?.creator_game_type || 'Игра', 'IC-app-gamepad'],
    track: [lang?.creator_track_type || 'Трек', 'IC-music'],
    client: ['OAuth', 'IC-link'],
  };
  const states = {
    approved: [lang?.creator_games_approved || 'Одобрено', 'bg-emerald-500/10 text-emerald-400'],
    pending: [lang?.creator_games_pending || 'На проверке', 'bg-amber-500/10 text-amber-400'],
    rejected: [lang?.creator_games_rejected || 'Отклонено', 'bg-rose-500/10 text-rose-400'],
    active: [lang?.active || 'Активен', 'bg-emerald-500/10 text-emerald-400'],
    public: [lang?.creators_status_public || 'Публичный', 'bg-emerald-500/10 text-emerald-400'],
    hidden: [lang?.creators_status_hidden || 'Скрытый', 'bg-zinc-700/30 text-zinc-300'],
  };
  return (
    <>
      <ul className="flex w-full flex-col gap-3">
        {items.map(item => {
          const [type, icon] = types[item.type];
          const [status, color] = states[item.status];
          return (
            <li key={item.key}>
              <Link href={item.href} className="flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800/50 pr-3 text-start transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800/80 active:scale-95">
                {item.image ? (
                  <AppImage width={56} height={56} src={item.image} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-zinc-700">
                    <Icon name={icon} className="inline h-6 w-6 fill-zinc-400" />
                  </span>
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-base font-semibold text-white">{item.title}</span>
                  <span className="truncate text-xs text-zinc-400">{type}{item.subtitle ? ` · ${item.subtitle}` : ''}</span>
                </span>
                <span className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-medium', color)}>{status}</span>
                <Icon name="IC-chevron-right" className="hidden h-5 w-5 shrink-0 fill-zinc-400 sm:inline" />
              </Link>
            </li>
          );
        })}
      </ul>
      {failed && <ErrorState variant="inline" title={lang?.creator_projects_partial || 'Не все проекты удалось загрузить.'} onRetry={retry} />}
    </>
  );
}
