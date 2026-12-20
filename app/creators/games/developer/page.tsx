'use client';

import Link from "@/app/components/app-link";
import { useEffect, useState } from 'react';
import { developerApi, type EditorProfile } from '../../../apps/developer/api';
import AppImage from '../../../components/app-image';
import ErrorState from '../../../components/error-state';
import { SkeletonRows } from '../../../components/skeletons';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { creatorPageHeading } from '../../account-form-style';

export default function DeveloperWorkspacePage() {
  const { lang } = useAuth();
  const [profile, setProfile] = useState<EditorProfile | null>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void developerApi.mine().then(({ profile }) => {
      if (current) setProfile(profile);
    }).catch(() => {
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [attempt]);

  return (
    <section className="flex w-full min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={creatorPageHeading}>{lang?.developer_page_title || 'Страница разработчика'}</h1>
        {profile ? (
          <Link href="/creators/games/developer/edit" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-200 active:scale-95">
            {lang?.edit || 'Изменить'}
          </Link>
        ) : null}
      </header>
      {failed ? <ErrorState variant="inline" onRetry={() => { setFailed(false); setAttempt(n => n + 1); }} /> : profile === undefined ? <SkeletonRows rows={1} /> : null}
      {profile === null ? <p className="text-sm text-zinc-400">{lang?.developer_page_empty || 'Страница разработчика ещё не создана.'}</p> : null}
      {profile ? (
        <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/40 p-3">
          {profile.logo ? <AppImage width={56} height={56} src={profile.logo} alt="" className="size-14 shrink-0 rounded-full object-cover" /> : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-zinc-700/50"><Icon name="IC-user" className="size-6 fill-current" /></span>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="break-words font-semibold">{profile.name}</h2>
            {profile.description ? <p className="break-words text-sm text-zinc-400">{profile.description}</p> : null}
          </div>
          {profile.live ? <Link href={`/apps/developer/${profile.id}`} className="rounded-full bg-zinc-800 px-4 py-2 hover:bg-zinc-700">{lang?.developer_page_view}</Link>
            : <span className="text-sm text-zinc-400">{lang?.developer_page_pending}</span>}
        </div>
      ) : null}
    </section>
  );
}
