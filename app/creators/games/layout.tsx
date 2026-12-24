'use client';

import { useLivePathname as usePathname } from '../../lib/use-live-pathname';
import type { ReactNode } from 'react';
import { SkeletonFields, SkeletonRows } from '../../components/skeletons';
import { useAuth } from '../../context/AuthContext';
import { normalizePathname } from '../../lib/pathname';

export default function GameCreatorsLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const pathname = normalizePathname(usePathname());
  if (isLoading) return pathname === '/creators/games' ? <SkeletonRows media="square" /> : <SkeletonFields />;
  if (!isAuthenticated || !user?.id) return null;
  return <main className="flex w-full min-w-0 flex-col gap-3 text-zinc-100" key={user.id}>{children}</main>;
}
