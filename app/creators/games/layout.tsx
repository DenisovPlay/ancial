'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { SkeletonFields, SkeletonRows } from '../../components/skeletons';
import { useAuth } from '../../context/AuthContext';

export default function GameCreatorsLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const pathname = usePathname();
  if (isLoading) return pathname === '/creators/games' ? <SkeletonRows media="square" /> : <SkeletonFields />;
  if (!isAuthenticated || !user?.id) return null;
  return <main className="flex w-full min-w-0 flex-col gap-3 text-zinc-100" key={user.id}>{children}</main>;
}
