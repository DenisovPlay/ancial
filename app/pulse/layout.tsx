import type { ReactNode } from 'react';
import PulseSearchShell from './pulse-search-shell';

export default function PulseLayout({ children }: { children: ReactNode }) {
  return <PulseSearchShell>{children}</PulseSearchShell>;
}
