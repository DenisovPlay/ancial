import type { ReactNode } from 'react';
import SettingsHeaderShell from './settings-header-shell';

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsHeaderShell>{children}</SettingsHeaderShell>;
}
