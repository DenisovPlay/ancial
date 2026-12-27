'use client';

import React, { useEffect, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { gameCatalogViewPath } from '../apps/game-details-route';
import { createRouteScrollController, scrollAppToTop } from '../lib/route-scroll';
import { cn } from '../lib/cn';
import { ensureHtmlImageLoading } from '../lib/image-loading';
import { isRestoreNavigation } from '../lib/entry-nav';
import { toInternalPath } from '../lib/internal-link';
import { isUnmodifiedPrimaryClick, nativeHtmlRouteHref } from '../lib/html-route-actions';
import { getTrustedExternalUrl, openLinkGuard, parseRedirectHref } from '../lib/link-guard-store';
import { IS_NATIVE_APP } from '../lib/platform';
import EmailConfirmationModal from './email-confirmation-modal';
import LinkGuardHost from './link-guard-host';
import NotificationToaster from './notification-toaster';
import { installScrollRestore } from '../lib/scroll-restore';
import { useLivePathname } from '../lib/use-live-pathname';
import { useScrollHideBars } from '../lib/use-scroll-hide-bars';
import SettingsHeaderShell from '../settings/settings-header-shell';

export default function MainContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const livePathname = useLivePathname() ?? '';
  const isSettingsOrAbout = /^\/(settings|about)(\/|$)/.test(livePathname);
  const isPulsePlaylistPage = /^\/pulse\/playlist\/[^/]+\/?$/.test(pathname || '');
  const isCinemaPage = pathname?.startsWith('/cinema');
  const routeKey = pathname.startsWith('/messages') ? '/messages' : gameCatalogViewPath(pathname);
  const routeScrollController = useMemo(
    () =>
      createRouteScrollController({
        schedule: (callback) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(callback);
          });
        },
        scrollToTop: () => {
          scrollAppToTop('instant');
        },
      }),
    []
  );

  useEffect(() => {
    routeScrollController.syncRoute(routeKey, isRestoreNavigation());
  }, [routeKey, routeScrollController]);

  // Возврат на то же место при «Назад/Вперёд» (позиция хранится по записи истории).
  useEffect(() => installScrollRestore(), []);

  // Ссылки в тексте постов и сообщений без перезагрузки страницы:
  //  - button[data-native-html-route] — внутрисайтовые действия из очищенного HTML в приложении;
  //  - a[data-internal] — наш же сайт, обычный SPA-переход;
  //  - a[href^="/redirect?"] — внешний сайт, проверка открывается окном на месте (страница /redirect остаётся запасной:
  //    средняя кнопка, Ctrl/Cmd/Shift-клик и «открыть в новой вкладке» работают как раньше).
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!isUnmodifiedPrimaryClick(event)) return;
      const nativeHref = nativeHtmlRouteHref(event.target);
      if (nativeHref) {
        event.preventDefault();
        router.push(nativeHref);
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest<HTMLAnchorElement>('a[data-internal], a[href^="/redirect?"]');
      const href = anchor?.getAttribute('href');
      if (!anchor || !href || anchor.closest('[contenteditable="true"]')) return;

      if (anchor.hasAttribute('data-internal')) {
        if (!href.startsWith('/') || anchor.target === '_blank') return;
        event.preventDefault();
        router.push(href);
        return;
      }

      const link = parseRedirectHref(href);
      if (!link) return;
      event.preventDefault();
      const internalPath = toInternalPath(link);
      if (internalPath) {
        router.push(internalPath);
        return;
      }
      const trustedUrl = getTrustedExternalUrl(link);
      if (trustedUrl) {
        if (IS_NATIVE_APP) {
          void import('../lib/native-browser').then(({ openExternalUrl }) => openExternalUrl(trustedUrl));
        } else {
          window.open(trustedUrl, '_blank', 'noopener,noreferrer');
        }
        return;
      }
      openLinkGuard(link);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [router]);

  useScrollHideBars();

  // Прелоадер картинок внутри HTML-строк (посты, комментарии, стикеры) — один раз на приложение.
  useEffect(() => {
    ensureHtmlImageLoading();
  }, []);

  return (
    <div
      id="main-content"
      className={cn(
        'flex-1 flex flex-col duration-300 bg-black',
        !isCinemaPage && 'lg:pl-24',
        !isPulsePlaylistPage && !isCinemaPage && 'pb-20 lg:pb-0',
      )}
    >
      {isSettingsOrAbout ? <SettingsHeaderShell>{children}</SettingsHeaderShell> : children}
      <LinkGuardHost />
      <EmailConfirmationModal />
      <NotificationToaster />
    </div>
  );
}
