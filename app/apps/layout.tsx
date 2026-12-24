import type { ReactNode } from 'react';
import ZyntHeaderShell from './zynt-header-shell';

export default function AppsLayout({ children }: { children: ReactNode }) {
  return <ZyntHeaderShell>{children}</ZyntHeaderShell>;
}
