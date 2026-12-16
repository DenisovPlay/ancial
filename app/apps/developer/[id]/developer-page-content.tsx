'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppImage from '../../../components/app-image';
import BrandLoader from '../../../components/brand-loader';
import ErrorState from '../../../components/error-state';
import { useAuth } from '../../../context/AuthContext';
import { gameDetailsHref, parseGameDetailsId } from '../../game-details-route';
import { developerApi } from '../api';

export default function DeveloperPageContent({ developerId }: { developerId: string }) {
  const id = parseGameDetailsId(developerId);
  return id ? <Profile key={id} id={id} /> : <ErrorState variant="page" actionHref="/apps" actionLabel="ZYNT" />;
}

function Profile({ id }: { id: number }) {
  const { lang } = useAuth();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof developerApi.read>> | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let current = true;
    const cached = developerApi.cached(id);
    void Promise.resolve().then(() => {
      if (current && cached) setProfile(cached);
    });
    void developerApi.read(id).then((page) => {
      if (current) setProfile(page);
    }).catch((reason: unknown) => {
      if (current) setError(reason instanceof Error ? reason.message || 'error' : 'error');
    });
    return () => { current = false; };
  }, [id, attempt]);

  if (error) return <ErrorState variant="page" title={error === 'pagenotfound' ? lang?.pagenotfound : undefined}
    actionHref="/apps" actionLabel="ZYNT" onRetry={() => { setError(''); setProfile(null); retry(attempt + 1); }} />;
  if (!profile) return <BrandLoader page />;
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-3 text-white">
      <Link href="/apps" className="w-fit font-bold hover:underline">ZYNT</Link>
      <section className="overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">
        {profile.cover && <AppImage alt="" src={profile.cover} width={1200} height={360} className="aspect-[10/3] w-full object-cover" />}
        <div className="flex flex-wrap items-center gap-3 p-6">
          {profile.logo && <AppImage alt="" src={profile.logo} width={84} height={84} className="size-21 shrink-0 rounded-full object-cover" />}
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-bold">{profile.name}</h1>
            {profile.description && <p className="whitespace-pre-wrap break-words text-zinc-300">{profile.description}</p>}
          </div>
          {profile.community && /^[a-z0-9_]{1,32}$/.test(profile.community) && (
            <Link href={`/$${profile.community}`} className="cursor-pointer rounded-full bg-white px-4 py-2 font-semibold text-black transition duration-300 active:scale-95">
              {lang?.developer_page_visit}
            </Link>
          )}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{lang?.games}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {profile.games.map((game) => (
            <Link key={game.id} href={gameDetailsHref(game.id) ?? '/apps'} className="cursor-pointer overflow-hidden rounded-3xl bg-zinc-900 transition duration-300 hover:bg-zinc-800 active:scale-95">
              {game.cover && <AppImage alt="" src={game.cover} width={480} height={270} loading="lazy" className="aspect-video w-full object-cover" />}
              <p className="truncate p-3 font-semibold">{game.name}</p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
