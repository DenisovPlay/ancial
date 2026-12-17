'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import CreatorsWorkspace from '../../creators/creators-workspace';

export default function PulseCreateLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated === false) return null;
  return <CreatorsWorkspace>{children}</CreatorsWorkspace>;
}
