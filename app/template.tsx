'use client';

import { useLivePathname as usePathname } from './lib/use-live-pathname';
import { gameCatalogViewPath } from './apps/game-details-route';

export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = gameCatalogViewPath(usePathname() ?? '');
  const animationKey = pathname.startsWith('/messages')
    ? 'messages'
    : pathname.startsWith('/cinema')
      ? 'cinema'
      : pathname === '/apps' || pathname === '/apps/' || pathname.startsWith('/apps/category/') || pathname.startsWith('/apps/search') || pathname.startsWith('/apps/library') || pathname.startsWith('/apps/developer/') || pathname.startsWith('/apps/game/')
        ? 'apps'
        : pathname.startsWith('/pulse')
          ? 'pulse'
          : pathname.startsWith('/creators')
            ? 'creators'
            : pathname.startsWith('/settings')
              ? 'settings'
              : pathname;

  return (
    <div key={animationKey} className="flex-1 flex flex-col animate-page-enter">
      {children}
    </div>
  );
}
