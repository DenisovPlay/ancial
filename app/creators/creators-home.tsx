'use client';

import Link from 'next/link';
import { SkeletonRows } from '../components/skeletons';
import { useAuth } from '../context/AuthContext';
import CreatorOverview from './creator-overview';

export default function CreatorsHome() {
  const { lang, user, isAuthenticated, isLoading } = useAuth();
  return (
    <main className="flex w-full flex-col gap-3">
      <h1 className="text-2xl font-bold text-zinc-100">{lang?.creator_projects || 'Проекты'}</h1>
      {isLoading ? <SkeletonRows rows={5} mediaClassName="h-14 w-14" /> : isAuthenticated && user?.id ? (
        <CreatorOverview key={user.id} />
      ) : (
        <Link href="/login?backurl=%2Fcreators" className="w-fit rounded-full bg-white px-4 py-2 text-sm font-semibold text-black duration-300 hover:bg-zinc-200 active:scale-95">
          {lang?.log_in || 'Войти'}
        </Link>
      )}
    </main>
  );
}
