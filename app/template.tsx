'use client';

import { useLivePathname as usePathname } from './lib/use-live-pathname';
import { gameCatalogViewPath } from './apps/game-details-route';
import SettingsHeaderShell from './settings/settings-header-shell';

export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = gameCatalogViewPath(usePathname() ?? '');
  const isSettingsOrAbout = pathname.startsWith('/settings') || pathname.startsWith('/about');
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
            : pathname.startsWith('/feed')
              ? 'feed'
              : pathname.startsWith('/wallet') && !pathname.startsWith('/wallet/qr')
                ? 'wallet'
                : isSettingsOrAbout
                  ? 'settings'
                  : pathname;

  return (
    <div key={animationKey} className="flex-1 flex flex-col animate-page-enter">
      {isSettingsOrAbout ? (
        <SettingsHeaderShell>{children}</SettingsHeaderShell>
      ) : (
        children
      )}
    </div>
  );
}
