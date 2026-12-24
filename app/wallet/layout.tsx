import type { ReactNode } from 'react';
import WalletHeaderShell from './wallet-header-shell';

export default function WalletLayout({ children }: { children: ReactNode }) {
  return <WalletHeaderShell>{children}</WalletHeaderShell>;
}
