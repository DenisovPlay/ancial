'use client';

import { SkeletonRows } from '../components/skeletons';
import { useAuth } from '../context/AuthContext';
import CreatorOverview from './creator-overview';

export default function CreatorsHome() {
  const { lang, user, isAuthenticated, isLoading } = useAuth();
  if (!isLoading && (!isAuthenticated || !user?.id)) return null;
  return (
    <main className="flex w-full flex-col gap-3">
      <h1 className="text-2xl font-bold text-zinc-100">{lang?.creator_projects || 'Проекты'}</h1>
      {isLoading ? <SkeletonRows rows={5} mediaClassName="h-14 w-14" /> : <CreatorOverview key={user?.id} />}
    </main>
  );
}
