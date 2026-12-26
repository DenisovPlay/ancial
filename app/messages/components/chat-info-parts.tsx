'use client';

import ZippyEmptyState from '../../components/zippy-empty-state';
import { AnimatePresence, m } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import AppImage from '../../components/app-image';
import AppLink from '../../components/app-link';
import ErrorState from '../../components/error-state';
import ImageViewerModal from '../../components/image-viewer-modal';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { useLoadMoreObserver } from '../../hooks/use-load-more-observer';
import { apiUrl } from '../../lib/api-url';
import { cn } from '../../lib/cn';
import { toInternalPath } from '../../lib/internal-link';
import { formatRelativeTime } from '../../lib/time';
import { useAppearanceMotion } from '../../lib/use-appearance';
import { normalizeAssetUrl } from '../lib/messages-shared';
import type { DialogMediaKind, useDialogMedia } from '../lib/use-dialog-media';
import ChatTrackList from './chat-track-list';
import ChatSourceButton from './chat-source-button';

/** Общие куски «Подстраницы информации о чате» (личный диалог и беседа): оболочка, плитки действий, список разделов, экран содержимого. */

const SUBPAGE_VIEW_VARIANTS = {
  enter: (dir: number) => ({ opacity: 0, x: dir > 0 ? 28 : -20 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir > 0 ? -20 : 28 }),
};

export function ChatInfoSubpage({
  isOpen,
  onClose,
  onBack,
  title,
  backLabel,
  fullBleed = false,
  wide = false,
  viewKey = 'main',
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  onBack?: () => void;
  title: string;
  backLabel?: string;
  fullBleed?: boolean;
  wide?: boolean;
  viewKey?: string;
  children: ReactNode;
}) {
  const animated = useAppearanceMotion().nav;
  const direction = viewKey === 'main' ? -1 : 1;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Если поверх подстраницы открыта модалка (например, просмоторщик фото), Escape закрывает только её.
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
        event.stopPropagation();
        if (onBack) onBack();
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onBack, onClose]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <m.div
          initial={animated ? { opacity: 0, x: 24 } : false}
          animate={{ opacity: 1, x: 0 }}
          exit={animated ? { opacity: 0, x: 24 } : { opacity: 0 }}
          transition={animated ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
          className="absolute inset-0 z-[35] flex h-full w-full flex-col overflow-hidden bg-zinc-950 lg:bg-transparent text-white"
        >
          <AnimatePresence mode="popLayout" custom={direction} initial={false}>
            <m.div
              key={viewKey}
              custom={direction}
              variants={animated ? SUBPAGE_VIEW_VARIANTS : undefined}
              initial={animated ? 'enter' : false}
              animate="center"
              exit={animated ? 'exit' : { opacity: 0 }}
              transition={animated ? { duration: 0.24, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
              className="flex h-full w-full flex-col overflow-hidden"
            >
              {fullBleed ? (
                children
              ) : (
                <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
                  <div className="sticky top-0 z-20 -mx-3 flex items-center gap-3 bg-gradient-to-b from-zinc-950 via-zinc-950/90 to-transparent lg:from-transparent lg:via-transparent px-3 pt-3 pb-4 pointer-events-none">
                    <button
                      type="button"
                      onClick={onBack ?? onClose}
                      aria-label={backLabel || 'Назад'}
                      className="pointer-events-auto w-fit min-w-0 max-w-full text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer"
                    >
                      <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline shrink-0" />
                      <span className="truncate">{title}</span>
                    </button>
                  </div>
                  <div className={cn('mx-auto w-full', wide ? 'max-w-none' : 'max-w-2xl')}>{children}</div>
                </div>
              )}
            </m.div>
          </AnimatePresence>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Плитка действия под именем (профиль, звонок, звук, закрепление, пригласить…). */
export function ActionTile({ active, children, danger, disabled, label, onClick }: { active?: boolean; children: ReactNode; danger?: boolean; disabled?: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'glass-panel flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-3xl border border-zinc-600/30 px-1.5 py-3 text-xs duration-300 active:scale-95 disabled:opacity-50',
        danger
          ? '[--glass-tint:var(--color-red-500)] [--glass-alpha:0.25] hover:[--glass-tint:var(--color-red-500)] hover:[--glass-alpha:0.4] text-red-300'
          : active
            ? '[--glass-tint:var(--color-purple-600)] [--glass-alpha:0.3] hover:[--glass-tint:var(--color-purple-500)] hover:[--glass-alpha:0.45] text-purple-200'
            : '[--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.45] hover:[--glass-tint:var(--color-zinc-800)] hover:[--glass-alpha:0.6] text-zinc-200',
      )}
    >
      <span className="flex h-7 w-7 items-center justify-center">{children}</span>
      <span className="w-full truncate text-center">{label}</span>
    </button>
  );
}

export interface InfoSection<T extends string> {
  bg: string;
  count?: number;
  fill: string;
  icon: string;
  key: T;
  label: string;
}

/** Список разделов одним блоком: иконка, название, шеврон; каждый раздел открывается своим экраном. */
export function InfoSectionList<T extends string>({ onOpen, sections }: { onOpen: (key: T) => void; sections: InfoSection<T>[] }) {
  return (
    <div className="glass-panel [--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.45] flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30">
      {sections.map(({ bg, count, fill, icon, key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onOpen(key)}
          className="flex w-full cursor-pointer items-center gap-3 p-3 text-left transition-[background-color,border-radius,scale,transform] duration-300 hover:bg-white/10 active:scale-95 active:rounded-3xl"
        >
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', bg)}>
            <Icon name={icon} className={cn('h-6 w-6', fill)} />
          </span>
          <span className="min-w-0 flex-1 truncate text-white">{label}</span>
          {count !== undefined ? <span className="shrink-0 text-sm text-zinc-400">{count}</span> : null}
          <Icon name="IC-chevron-right" className="h-6 w-6 shrink-0 fill-zinc-500" />
        </button>
      ))}
    </div>
  );
}

/** Три раздела содержимого переписки: те же цвета и иконки у обоих окон. */
export function useMediaSections(): Array<InfoSection<DialogMediaKind>> {
  const { lang } = useAuth();
  return [
    { bg: 'bg-sky-500/15', fill: 'fill-sky-400', icon: 'IC-photos', key: 'media', label: lang?.chat_info_media || 'Медиа' },
    { bg: 'bg-emerald-500/15', fill: 'fill-emerald-400', icon: 'IC-link', key: 'links', label: lang?.chat_info_links || 'Ссылки' },
    { bg: 'bg-pink-500/15', fill: 'fill-pink-400', icon: 'IC-music', key: 'tracks', label: lang?.chat_info_tracks || 'Треки' },
  ];
}

/** Экран «Медиа» / «Ссылки» / «Треки»: список, догрузка страницами, состояния загрузки, ошибки и пустоты. */
export function DialogMediaPane({ isOpen, kind, media, onOpenMessage }: {
  isOpen: boolean;
  kind: DialogMediaKind;
  media: ReturnType<typeof useDialogMedia>;
  onOpenMessage: (id: number) => void;
}) {
  const { lang } = useAuth();
  const { loadMore, state } = media;
  const current = state[kind];
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen && !current.loaded && !current.loading) loadMore(kind);
  }, [current.loaded, current.loading, isOpen, kind, loadMore]);

  useLoadMoreObserver(sentinelRef, () => loadMore(kind), [kind, current.items.length, current.hasMore, current.loading, isOpen]);

  const emptyStates: Record<DialogMediaKind, { image: string; text: string }> = {
    links: { image: '/img/zippy/zippy-chatsnolinks.webp', text: lang?.chat_info_links_empty || 'Ссылки из переписки появятся здесь' },
    media: { image: '/img/zippy/zippy-chatsnophotos.webp', text: lang?.chat_info_media_empty || 'Фото из переписки появятся здесь' },
    tracks: { image: '/img/zippy/zippy-nomusic.webp', text: lang?.chat_info_tracks_empty || 'Треки из переписки появятся здесь' },
  };
  const slides = useMemo(
    () => state.media.items.map((item) => {
      const url = apiUrl(normalizeAssetUrl(item.url, ''));
      return { alt: '', previewUrl: url, url };
    }),
    [state.media.items],
  );

  return (
    <div className="flex flex-col gap-3">
      {current.items.length > 0 ? (
        kind === 'media' ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {state.media.items.map((item, index) => (
              <button
                key={`${item.message_id}-${index}`}
                type="button"
                aria-label={lang?.chat_open_photo || 'Открыть фото'}
                onClick={() => setViewerIndex(index)}
                className="relative aspect-square cursor-pointer overflow-hidden rounded-3xl bg-zinc-800 transition-[opacity,scale,transform] ease-[ease] duration-300 hover:opacity-80 active:scale-95"
              >
                <AppImage fill sizes="(max-width: 640px) 30vw, (max-width: 1280px) 22vw, 260px" src={slides[index].url} alt="" className="object-cover" />
              </button>
            ))}
          </div>
        ) : kind === 'links' ? (
          <div className="flex flex-col gap-3">
            {state.links.items.map((item, index) => {
              const url = item.url ?? '';
              const internal = toInternalPath(url);
              const ItemLink = internal ? AppLink : 'a';
              return (
                <div key={`${item.message_id}-${index}`} className="flex min-w-0 items-center gap-3">
                  <ItemLink
                    href={internal ?? `/redirect?link=${encodeURIComponent(url)}`}
                    {...(internal ? {} : { rel: 'noopener noreferrer', target: '_blank' })}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-3xl p-3 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800 active:scale-95"
                  >
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-zinc-700">
                      <Icon name="IC-link" className="h-6 w-6 fill-zinc-200" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium text-white">{item.host || url}</span>
                      <span className="truncate text-sm text-purple-300">{url}</span>
                      <span className="text-xs text-zinc-400">{formatRelativeTime(item.date, lang, '')}</span>
                    </span>
                  </ItemLink>
                  <ChatSourceButton messageId={item.message_id} onOpenMessage={onOpenMessage} />
                </div>
              );
            })}
          </div>
        ) : (
          <ChatTrackList items={state.tracks.items} onOpenMessage={onOpenMessage} />
        )
      ) : null}

      {current.loading && current.items.length === 0 ? (
        <div className="flex justify-center py-6">
          <Icon name="IC-loader" className="h-6 w-6 animate-spin fill-zinc-300" />
        </div>
      ) : null}
      {current.failed ? <ErrorState variant="inline" onRetry={() => loadMore(kind)} /> : null}
      {current.loaded && !current.failed && current.items.length === 0 ? (
        <ZippyEmptyState
          image={emptyStates[kind].image}
          description={emptyStates[kind].text}
        />
      ) : null}
      {current.hasMore && current.items.length > 0 ? (
        <div ref={sentinelRef} className="flex justify-center py-1.5">
          {current.loading ? <Icon name="IC-loader" className="h-5 w-5 animate-spin fill-zinc-300" /> : null}
        </div>
      ) : null}

      <ImageViewerModal
        activeImageIndex={viewerIndex}
        images={slides}
        isOpen={kind === 'media' && viewerIndex !== null}
        onClose={() => setViewerIndex(null)}
        renderImageAction={(index) => {
          const item = state.media.items[index];
          return item ? <ChatSourceButton messageId={item.message_id} onOpenMessage={(id) => {
            setViewerIndex(null);
            onOpenMessage(id);
          }} /> : null;
        }}
        onNext={() => {
          // Дошли до конца загруженных — подгружаем следующую страницу фото.
          if (viewerIndex !== null && viewerIndex >= slides.length - 2) loadMore('media');
          setViewerIndex((index) => (index === null ? null : Math.min(index + 1, slides.length - 1)));
        }}
        onPrev={() => setViewerIndex((index) => (index === null ? null : Math.max(index - 1, 0)))}
      />
    </div>
  );
}
