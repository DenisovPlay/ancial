'use client';


import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from "@/app/components/app-link";
import { useRouter } from 'next/navigation';

import ImageViewerModal, { type ImageViewerSlide } from '../components/image-viewer-modal';
import Modal from '../components/modal';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import {
  type LegacyAppInfo,
  splitScreenshots,
  toBooleanFlag,
} from './apps-model';
import { appPlayDestination, recentAppStorageKey, recordRecentAppLaunch } from './app-home-model';
import { cache } from '../lib/cache.ts';
import { GAME_CATALOG_HISTORY_KEY, gameDetailsShareUrl, parseGameDetailsId } from './game-details-route';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import ErrorState from '../components/error-state';
import GameReviews from './game-reviews';

type AppInfoModalProps = {
  appId: number | string | null;
  isOpen: boolean;
  onClose: () => void;
};

const APP_INFO_CACHE = { category: 'apps', subcategory: 'info' } as const;
const GameShareModal = dynamic(() => import('../components/share-modal'), { ssr: false });

export default function AppInfoModal({ appId, isOpen, onClose }: AppInfoModalProps) {
  const router = useRouter();
  const { lang, user, isLoading: authLoading } = useAuth();
  const { showNote } = useNotification();
  const gameId = parseGameDetailsId(appId);
  const [app, setApp] = useState<LegacyAppInfo | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedScreenshotIndex, setSelectedScreenshotIndex] = useState<number | null>(null);
  const [sharingGameId, setSharingGameId] = useState<number | null>(null);
  const currentApp = app && gameId !== null && parseGameDetailsId(app.id) === gameId ? app : null;
  const shareUrl = currentApp ? gameDetailsShareUrl(currentApp.id) : null;
  const isShareOpen = Boolean(isOpen && shareUrl && sharingGameId === gameId);

  useLayoutEffect(() => {
    if (!isOpen || gameId === null) {
      return;
    }

    let alive = true;
    const requestedId = gameId;

    async function loadApp() {
      const cacheKey = String(requestedId);
      const cached = cache.get<Omit<LegacyAppInfo, 'link_web'>>(cacheKey, APP_INFO_CACHE);
      setLoading(!cached);
      setApp(cached ? { ...cached, link_web: '' } : null);
      setError('');

      try {
        const data = await AncialAPI.getAppInfo<{ app?: LegacyAppInfo | LegacyAppInfo[] | null }>(requestedId);

        if (!alive) {
          return;
        }

        // The API might return an object with an app property that is an array or a single object.
        const appData = Array.isArray(data.app) ? data.app[0] : data.app;
        setApp(appData ?? null);
        if (appData) {
          const { id, name, developer, developer_id, img, cover, screenshots, desk, downloads, red_chois } = appData;
          cache.set(cacheKey, { id, name, developer, developer_id, img, cover, screenshots, desk, downloads, red_chois }, APP_INFO_CACHE);
        } else {
          cache.remove(cacheKey, APP_INFO_CACHE);
        }
      } catch (caughtError) {
        if (!alive) return;
        const code = caughtError instanceof Error ? caughtError.message : null;
        if (code === 'app_banned' || code === 'pagenotfound') {
          cache.remove(cacheKey, APP_INFO_CACHE);
          setApp(null);
        }
        // При сетевой ошибке публичное превью остаётся доступным, но запуск не включаем.
        if (code !== 'pagenotfound' && (!cached || code === 'app_banned')) {
          setError(getApiMessage(code, lang, lang?.loading_error || 'Ошибка загрузки'));
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    }

    void loadApp();

    return () => {
      alive = false;
    };
  }, [gameId, isOpen, lang]);

  const screenshots = useMemo(() => splitScreenshots(app?.screenshots), [app]);
  const screenshotSlides = useMemo<ImageViewerSlide[]>(
    () =>
      screenshots.map((url, index) => ({
        alt: `${app?.name ?? 'App'} screenshot ${index + 1}`,
        url,
      })),
    [app?.name, screenshots],
  );
  const selectedScreenshot =
    selectedScreenshotIndex === null ? null : screenshotSlides[selectedScreenshotIndex] ?? null;

  useEffect(() => {
    // Смена приложения/закрытие — терминальный сброс выбора скриншота.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedScreenshotIndex(null);
    setSharingGameId(null);
  }, [gameId, isOpen]);

  useEffect(() => {
    if (
      selectedScreenshotIndex !== null &&
      selectedScreenshotIndex >= screenshotSlides.length
    ) {
      // Индекс вне диапазона нового списка — терминальный сброс выбора.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedScreenshotIndex(null);
    }
  }, [selectedScreenshotIndex, screenshotSlides.length]);

  useEffect(() => {
    if (selectedScreenshotIndex === null || screenshotSlides.length <= 1) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setSelectedScreenshotIndex((current) =>
          current === null ? 0 : (current + 1) % screenshotSlides.length,
        );
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setSelectedScreenshotIndex((current) =>
          current === null ? 0 : (current - 1 + screenshotSlides.length) % screenshotSlides.length,
        );
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedScreenshotIndex, screenshotSlides.length]);

  const openScreenshot = (index: number) => {
    setSelectedScreenshotIndex(index);
  };

  const closeScreenshot = () => {
    setSelectedScreenshotIndex(null);
  };

  const handlePrevScreenshot = () => {
    setSelectedScreenshotIndex((current) => {
      if (screenshotSlides.length === 0) return current;
      return current === null
        ? screenshotSlides.length - 1
        : (current - 1 + screenshotSlides.length) % screenshotSlides.length;
    });
  };

  const handleNextScreenshot = () => {
    setSelectedScreenshotIndex((current) => {
      if (screenshotSlides.length === 0) return current;
      return current === null ? 0 : (current + 1) % screenshotSlides.length;
    });
  };

  const handleModalClose = () => {
    if (isShareOpen) {
      setSharingGameId(null);
      return;
    }
    if (selectedScreenshotIndex !== null) {
      closeScreenshot();
      return;
    }

    onClose();
  };

  const playDestination = currentApp ? appPlayDestination(currentApp.link_web) : null;
  const handlePlay = () => {
    if (!app || !playDestination) return;

    if (user?.id) void AncialAPI.trackAppLaunch(app.id).catch(() => undefined);
    recordRecentAppLaunch(recentAppStorageKey(user?.id, authLoading), app.id);

    // Replace the in-catalog detail entry with Play so Back returns to the
    // catalog; a directly opened detail entry remains available via Back.
    if (window.history.state?.[GAME_CATALOG_HISTORY_KEY] === true) router.replace(playDestination);
    else router.push(playDestination);
  };

  return (
    <>
      <Modal
        align="responsive"
        animation="sheet"
        bodyClassName="py-3 pt-0 sm:pt-3"
        isOpen={isOpen}
        onClose={handleModalClose}
        panelClassName="bg-zinc-900 border border-zinc-800 rounded-t-3xl sm:rounded-3xl shadow-2xl relative"
        showHeader={false}
        width="lg"
      >
        {/* Кнопка закрытия для ПК / десктопа */}
        <button
          className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.8] [--glass-blur:8px] hidden sm:flex absolute top-3 right-3 z-50 p-2 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] text-zinc-300 hover:text-white rounded-full cursor-pointer active:scale-95 border border-zinc-600/30 transition-[backdrop-filter,background-color,color,scale,transform] ease-[ease] duration-300 shadow-md"
          onClick={handleModalClose}
          type="button"
          aria-label={lang?.close ?? 'Закрыть'}
        >
          <Icon name="IC-close" className="w-5 h-5" fill="none" stroke="currentColor" />
        </button>

        {/* Драг-индикатор (стандартный хеддер/полоска) для мобильных устройств */}
        <div className="w-full flex justify-center pt-2 pb-2 sm:hidden cursor-grab active:cursor-grabbing shrink-0">
          <div className="w-12 h-1.5 bg-zinc-700/80 rounded-full" />
        </div>

        {loading && <AppInfoSkeleton />}
        {!loading && error && <AppInfoError error={error} />}
        {!loading && !error && !app && <AppInfoEmpty lang={lang} />}
        {!loading && !error && app && (
          <div className="flex flex-col w-full overflow-y-auto overflow-x-hidden">
            <div className="flex items-center w-full gap-3 px-3">
              <div className="flex flex-col flex-grow min-w-0">
                <span id="favTitle" className="text-3xl font-bold text-white break-words">
                  {app.name}
                </span>
                <span id="favDeveloper" className="text-xl text-zinc-300 break-words">
                  {parseGameDetailsId(app.developer_id) ? (
                    <Link href={`/apps/developer/${app.developer_id}`} className="cursor-pointer hover:underline">
                      {app.developer}
                    </Link>
                  ) : app.developer}
                </span>

                <div className="gap-3 w-full my-3 hidden lg:flex">
                  <StatItem icon={<Icon name="IC-app-gamepad" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />} label={app.downloads} />
                  {toBooleanFlag(app.red_chois) && (
                    <StatItem icon={<Icon name="IC-app-star" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />} label={lang?.redchoise ?? 'Выбор редакции'} />
                  )}
                  <StatItem icon={<Icon name="IC-app-bolt" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />} label={lang?.without_install ?? 'Без установки'} />
                  <StatItem icon={<Icon name="IC-check" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />} label={lang?.appchecked ?? 'Проверено'} />
                </div>

                <span id="favDescriptionPC" className="text-zinc-400 hidden lg:flex">
                  {app.desk}
                </span>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    className="border border-zinc-600/30 cursor-pointer bg-purple-500 hover:bg-purple-600 text-lg font-bold px-4 py-2 active:scale-95 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 flex-1 lg:flex-none shadow rounded-full disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={handlePlay}
                    disabled={!playDestination}
                    type="button"
                  >
                    {lang?.play ?? 'Играть'}
                  </button>
                  {shareUrl ? (
                    <button
                      aria-haspopup="dialog"
                      aria-label={lang?.share || 'Поделиться'}
                      data-tip={lang?.share || 'Поделиться'}
                      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 cursor-pointer"
                      onClick={() => setSharingGameId(gameId)}
                      type="button"
                    >
                      <Icon name="IC-share" className="h-6 w-6 fill-current" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center justify-center shrink-0">
                <AppImage
                  width={611}
                  height={785}
                  alt={app.name}
                  className="border border-zinc-600/30 shadow rounded-3xl w-24 lg:w-64 z-20"
                  src={app.cover}
                  sizes="(max-width: 1023px) 96px, 256px"
                />
              </div>
            </div>

            <div className="gap-3 w-full mt-3 lg:hidden px-3 flex">
              <StatItem
                grow
                icon={<Icon name="IC-app-gamepad" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />}
                label={app.downloads}
              />
              {toBooleanFlag(app.red_chois) && (
                <StatItem
                  grow
                  icon={<Icon name="IC-app-star" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />}
                  label={lang?.redchoise ?? 'Выбор редакции'}
                />
              )}
              <StatItem
                grow
                icon={<Icon name="IC-app-bolt" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />}
                label={lang?.without_install ?? 'Без установки'}
              />
              <StatItem
                grow
                icon={<Icon name="IC-check" className="inline h-9 w-9 lg:w-12 lg:h-12 fill-white" />}
                label={lang?.appchecked ?? 'Проверено'}
              />
            </div>

            {screenshots.length > 0 && (
              <div className="relative group/carousel mt-3" data-start="">
                {screenshots.length > 1 && (
                  <>
                    {/* Кнопка прокрутки влево */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const container = e.currentTarget.parentElement?.querySelector<HTMLElement>('.carousel-track');
                        if (container) {
                          container.scrollBy({ left: -container.clientWidth * 0.7, behavior: 'smooth' });
                        }
                      }}
                      className="carousel-arrow carousel-arrow-prev glass-panel"
                      aria-label="Previous screenshots"
                    >
                      <Icon name="IC-chevron-left-bold" className="w-6 h-6 fill-white" />
                    </button>

                    {/* Кнопка прокрутки вправо */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const container = e.currentTarget.parentElement?.querySelector<HTMLElement>('.carousel-track');
                        if (container) {
                          container.scrollBy({ left: container.clientWidth * 0.7, behavior: 'smooth' });
                        }
                      }}
                      className="carousel-arrow carousel-arrow-next glass-panel"
                      aria-label="Next screenshots"
                    >
                      <Icon name="IC-chevron-right-bold" className="w-6 h-6 fill-white" />
                    </button>
                  </>
                )}

                {/* Лента скриншотов с поддержкой перетягивания мышью и свайпа (carousel-delegation) */}
                <div className="carousel-track py-1">
                  {screenshots.map((image, index) => (
                    <button
                      aria-label={`${app.name} screenshot ${index + 1}`}
                      className="shrink-0 cursor-pointer active:scale-95 transition-[outline-color,scale,transform] ease-[ease] duration-300 rounded-3xl overflow-hidden focus:outline-none"
                      key={`${image}-${index}`}
                      onClick={() => openScreenshot(index)}
                      type="button"
                    >
                      <AppImage
                        width={1000}
                        height={640}
                        alt={`${app.name} screenshot ${index + 1}`}
                        className="h-36 sm:h-48 lg:h-64 object-cover bg-zinc-800 shadow-lg rounded-3xl border border-zinc-600/30 select-none pointer-events-none w-auto"
                        draggable={false}
                        src={image}
                        loading="lazy"
                        sizes="(max-width: 639px) 225px, (max-width: 1023px) 300px, 400px"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <span id="favDescriptionMB" className="text-zinc-400 lg:hidden px-3 mt-3">
              {app.desk}
            </span>
            {isOpen && currentApp && gameId !== null && <GameReviews appId={gameId} />}
          </div>
        )}
      </Modal>

      {isShareOpen && shareUrl ? (
        <GameShareModal
          copyLabel={lang?.copylink || 'Скопировать ссылку'}
          isOpen
          onClose={() => setSharingGameId(null)}
          onCopied={() => showNote({ content: lang?.linkcopied || 'Ссылка скопирована', type: 'success', time: 5 })}
          onCopyFailed={() => showNote({ content: lang?.somethingwrong || 'Не удалось скопировать ссылку', type: 'error', time: 5 })}
          shareUrl={shareUrl}
          title={lang?.share || 'Поделиться'}
        />
      ) : null}
      {selectedScreenshot && (
        <ImageViewerModal
          activeImageIndex={selectedScreenshotIndex}
          images={screenshotSlides}
          isOpen={selectedScreenshotIndex !== null}
          onClose={closeScreenshot}
          onNext={handleNextScreenshot}
          onPrev={handlePrevScreenshot}
        />
      )}
    </>
  );
}

function StatItem({
  grow = false,
  icon,
  label,
}: {
  grow?: boolean;
  icon: ReactNode;
  label: ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col items-center gap-1.5 ${grow ? 'flex-grow' : ''}`}>
      {icon}
      <span className="text-center text-pretty text-zinc-300 text-xs lg:text-sm max-w-28">{label}</span>
    </div>
  );
}

const skeletonPill = 'rounded-full bg-zinc-800 motion-safe:animate-pulse';

function AppInfoSkeleton() {
  const statSkeletons = (grow = false) => Array.from({ length: 3 }, (_, index) => (
    <StatItem key={index} grow={grow} icon={<span className={`size-9 lg:size-12 ${skeletonPill}`} />}
      label={<span className={`block h-3 w-14 max-w-full ${skeletonPill}`} />} />
  ));

  return (
    <div aria-busy="true" className="flex w-full flex-col overflow-x-hidden overflow-y-auto">
      <div aria-hidden="true" className="flex items-center gap-3 px-3">
        <div className="flex min-w-0 grow flex-col">
          <div className="flex h-9 items-center"><span className={`h-7 w-5/6 max-w-64 ${skeletonPill}`} /></div>
          <div className="flex h-7 items-center"><span className={`h-4 w-1/2 max-w-40 ${skeletonPill}`} /></div>
          <div className="my-3 hidden w-full gap-3 lg:flex">{statSkeletons()}</div>
          <div className="hidden h-6 items-center lg:flex"><span className={`h-4 w-4/5 ${skeletonPill}`} /></div>
          <div className="mt-3 flex items-center gap-3">
            <span className={`h-12 flex-1 lg:w-48 lg:flex-none ${skeletonPill}`} />
            <span className={`size-12 shrink-0 ${skeletonPill}`} />
          </div>
        </div>
        <div className="aspect-[611/785] w-24 shrink-0 rounded-3xl border border-zinc-600/30 bg-zinc-800 motion-safe:animate-pulse lg:w-64" />
      </div>
      <div aria-hidden="true" className="mt-3 flex w-full gap-3 px-3 lg:hidden">{statSkeletons(true)}</div>
      <div aria-hidden="true" className="mt-3 flex gap-3 overflow-hidden px-3 py-1">
        <div className="aspect-[1000/640] h-36 shrink-0 rounded-3xl bg-zinc-800 motion-safe:animate-pulse sm:h-48 lg:h-64" />
        <div className="aspect-[1000/640] h-36 shrink-0 rounded-3xl bg-zinc-800 motion-safe:animate-pulse sm:h-48 lg:h-64" />
      </div>
      <div aria-hidden="true" className="mx-3 mt-3 flex h-6 items-center lg:hidden"><span className={`h-4 w-4/5 ${skeletonPill}`} /></div>
    </div>
  );
}

function AppInfoEmpty({ lang }: { lang: ReturnType<typeof useAuth>['lang'] }) {
  return (
    <div className="text-center w-full flex flex-col gap-0.5 justify-center items-center pb-3">
      <AppImage skeleton={false} width={224} height={224} alt="" className="h-56 w-auto" src="/img/load-placeholders/nothingfound.webp" />
      <span className="text-base text-zinc-100 w-full text-center font-black">
        {lang?.pagenotfound ?? 'Страница не найдена'}
      </span>
      <span className="text-sm text-zinc-300 w-full text-center font-medium">
        {lang?.apps_not_found_desc ?? 'Возможно, эта игра была удалена или ссылка устарела.'}
      </span>
    </div>
  );
}

function AppInfoError({ error }: { error: string }) {
  const { lang } = useAuth();
  return (
    <div className="min-h-[70vh] flex items-center justify-center w-full h-full">
      <ErrorState
        image="/img/status/sponge.webp"
        title={lang?.connection_lost || 'Связь потеряна!'}
        description={`${lang?.try_refresh_page || 'Попробуйте обновить страницу'} · ${error}`}
      />
    </div>
  );
}
