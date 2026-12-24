'use client';

import { useLivePathname as usePathname } from './lib/use-live-pathname';
import { gameCatalogViewPath } from './apps/game-details-route';

export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = gameCatalogViewPath(usePathname() ?? '');
  const animationKey = pathname.startsWith('/messages')
    ? 'messages'
    : pathname.startsWith('/cinema')
      ? 'cinema'
      : pathname === '/apps' || pathname === '/apps/' || pathname.startsWith('/apps/category/')
        ? 'apps-catalog'
        : pathname === '/pulse' || pathname === '/pulse/' || pathname === '/pulse/search' || pathname === '/pulse/search/'
          ? 'pulse-search'
          : pathname;

  return (
    <div key={animationKey} className="flex-1 flex flex-col animate-page-enter">
      {children}
    </div>
  );
}
