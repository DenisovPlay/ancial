'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { SkeletonFields, SkeletonRows } from '../../components/skeletons';
import { useAuth } from '../../context/AuthContext';

export default function GameCreatorsLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, lang, user } = useAuth();
  const pathname = usePathname();
  if (isLoading) return pathname === '/creators/games' ? <SkeletonRows media="square" /> : <SkeletonFields />;
  if (!isAuthenticated || !user?.id) {
    return (
      <Link href={`/login?backurl=${encodeURIComponent(pathname)}`} className="w-fit rounded-full bg-white px-4 py-2 text-sm font-semibold text-black duration-300 hover:bg-zinc-200 active:scale-95">
        {lang?.creator_games_login}
      </Link>
    );
  }
  return <main className="flex w-full min-w-0 flex-col gap-3 text-zinc-100" key={user.id}>{children}</main>;
}
