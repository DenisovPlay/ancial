import type { ReactNode } from 'react';
import AccountRouteGate from '../components/account-route-gate';
import CreatorsWorkspace from './creators-workspace';

export default function CreatorsLayout({ children }: { children: ReactNode }) {
  return <AccountRouteGate><CreatorsWorkspace>{children}</CreatorsWorkspace></AccountRouteGate>;
}
