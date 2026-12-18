'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, type ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import { loginHref } from '../lib/login-return';

export default function AccountRouteGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isLoading || isAuthenticated || !pathname) return;
    const { search, hash } = window.location;
    router.replace(loginHref(pathname + search + hash));
  }, [isAuthenticated, isLoading, pathname, router]);

  if (isLoading || !isAuthenticated || !user?.id) return null;
  return <Fragment key={user.id}>{children}</Fragment>;
}
