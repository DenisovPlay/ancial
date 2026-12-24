'use client';

import { useLivePathname as usePathname } from './lib/use-live-pathname';
import { gameCatalogViewPath } from './apps/game-details-route';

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
              : pathname.startsWith('/wallet')
                ? 'wallet'
                : isSettingsOrAbout
                  ? 'settings'
                  : pathname;

  // Разделы с постоянным хедером сами анимируют свой контент через animate-page-enter —
  // не дублируем анимацию на уровне Template, чтобы не было двойного translateY/слоя.
  const hasOwnShellEnter =
    animationKey === 'apps' ||
    animationKey === 'pulse' ||
    animationKey === 'creators' ||
    animationKey === 'feed' ||
    animationKey === 'wallet' ||
    animationKey === 'settings';

  return (
    <div key={animationKey} className={hasOwnShellEnter ? 'flex-1 flex flex-col' : 'flex-1 flex flex-col animate-page-enter'}>
      {children}
    </div>
  );
}
