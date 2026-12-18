'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';

export default function PulseCreateLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated === false) return null;
  return children;
}
