'use client';

import AppImage from './app-image';
import Link from "@/app/components/app-link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useDragScroll } from '../hooks/useDragScroll';
import { cn, } from '../feed/editor-shared';
import Modal from './modal';
import { normalizeAvatarUrl } from '../lib/avatar';
import Icon from './svg-icon';

export interface UserPreview {
  fname?: string | null;
  name?: string | null;
  id: string | number;
  img?: string | null;
  lname?: string | null;
  online?: boolean | number | string | null;
  username?: string | null;
  login?: string | null;
}

export interface GroupPreview {
  id: string | number;
  img?: string | null;
  name?: string | null;
  slnk?: string | null;
}

export function UserMiniCard({
  badge,
  image,
  isOnline,
  label,
  onClick,
}: {
  /** Значок поверх аватарки (например, обложка играющего трека); позиционируется самим значком. */
  badge?: ReactNode;
  image: string;
  isOnline?: boolean;
  label: string;
  onClick: () => void;
}) {
  const avatarSrc = normalizeAvatarUrl(image);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col gap-0.5 cursor-pointer transition-transform ease-[ease] duration-500 group overflow-hidden justify-center items-center w-full active:scale-95"
    >
      <span className="relative block">
        <AppImage
          alt="User Profile"
          width={64}
          height={64}
          src={avatarSrc}
          className={cn(
            'w-16 h-16 rounded-full shadow transition-colors duration-300 border-2 group-hover:border-purple-500 bg-cover bg-center',
            isOnline && 'border-lime-500',
            !isOnline && 'border-transparent',
          )}
        />
        {badge}
      </span>
      <span className="text-zinc-300 w-16 text-center text-sm truncate">{label}</span>
    </button>
  );
}

export function GroupMiniCard({
  image,
  label,
  onClick,
}: {
  image: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col gap-0.5 cursor-pointer transition-transform ease-[ease] duration-300 group overflow-hidden justify-center items-center w-full active:scale-95"
    >
      <AppImage
        alt="Group"
        width={64}
        height={64}
        src={image}
        className="w-16 h-16 rounded-full shadow transition-colors duration-300 border-2 group-hover:border-purple-500 bg-cover bg-center"
      />
      <span className="text-zinc-300 w-16 text-center text-sm truncate">{label}</span>
    </button>
  );
}

const coverTileClass = 'flex w-16 cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden transition-transform ease-[ease] duration-300 group active:scale-95';
const coverTileImageClass = 'h-16 w-16 rounded-3xl border border-zinc-600/30 bg-cover bg-center object-cover shadow transition-colors duration-300 group-hover:border-purple-500';

export function ProfileCoverTile({
  image, label, title, fallback, href, onClick,
}: {
  image?: string | null;
  label: string;
  title?: string;
  fallback?: ReactNode;
} & ({ href: string; onClick?: never } | { href?: never; onClick: () => void })) {
  const tile = (
    <>
      {image ? (
        <AppImage alt="" width={64} height={64} src={image} className={coverTileImageClass} />
      ) : (
        <span aria-hidden="true" className={cn(coverTileImageClass, 'flex items-center justify-center bg-zinc-800')}>
          {fallback}
        </span>
      )}
      <span className="w-16 truncate text-center text-sm text-zinc-300">{label}</span>
    </>
  );

  return href !== undefined ? (
    <Link href={href} prefetch={false} aria-label={title} title={title} className={coverTileClass}>{tile}</Link>
  ) : (
    <button type="button" onClick={onClick} className={coverTileClass} aria-label={title} title={title}>{tile}</button>
  );
}

/** Плейлист пользователя в боковом блоке профиля: обложка и название. */
export function PlaylistMiniCard(props: { image: string; label: string; onClick: () => void }) {
  return <ProfileCoverTile {...props} />;
}

export function PeopleSection({
  borderClassName,
  opensDialog,
  children,
  onOpen,
  title,
}: {
  borderClassName: string;
  opensDialog?: boolean;
  children: React.ReactNode;
  onOpen: () => void;
  title: string;
}) {
  const scrollRef = useDragScroll({ speed: 2 });

  return (
    <div
      className={cn(
        'md:rounded-3xl md:border border-zinc-600/30 bg-zinc-900 flex flex-col items-center md:shadow duration-300',
        borderClassName,
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup={opensDialog ? 'dialog' : undefined}
        className="flex justify-start items-start w-full px-3 md:pt-3 cursor-pointer text-left"
      >
        <span className="text-zinc-300 text-lg font-thin hover:text-zinc-200 transition-colors ease-[ease] duration-300 hover:font-bold">
          {title} {'->'}
        </span>
      </button>
      <div
        ref={scrollRef}
        className="drag-scroll overflow-x-auto w-full px-3 mb-3 flex flex-nowrap viewport md:rounded-2xl"
      >
        <div className="flex flex-row flex-nowrap gap-3 justify-center items-center flex-shrink-0">
          {children}
        </div>
      </div>
    </div>
  );
}

export type RelationItem = GroupPreview | UserPreview;
export type RelationPageLoader = (query: string, offset: number) => Promise<{ items: RelationItem[]; hasMore: boolean }>;

export function RelationGridModal({
  emptyText,
  isOpen,
  items,
  loadPage,
  onVisibleItemsChange,
  notFoundText = 'Ничего не найдено',
  onClose,
  onOpen,
  renderBadge,
  searchPlaceholder = 'Поиск...',
  title,
  type,
}: {
  emptyText: string;
  isOpen: boolean;
  items: Array<GroupPreview | UserPreview>;
  /** Серверная загрузка: страницы по прокрутке и поиск на сервере. Без неё — фильтр по items. */
  loadPage?: RelationPageLoader;
  /** Что сейчас показано в сетке (например, чтобы подтянуть статусы присутствия). */
  onVisibleItemsChange?: (items: RelationItem[]) => void;
  notFoundText?: string;
  onClose: () => void;
  onOpen: (value: GroupPreview | UserPreview) => void;
  /** Значок поверх аватарки пользователя (обложка играющего трека); позиционируется самим значком. */
  renderBadge?: (user: UserPreview) => ReactNode;
  searchPlaceholder?: string;
  title: string;
  type: 'groups' | 'users';
}) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const remote = Boolean(loadPage);
  const loadRef = useRef(loadPage);
  useLayoutEffect(() => {
    loadRef.current = loadPage;
  });
  const requestRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [remoteItems, setRemoteItems] = useState<RelationItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchPage = async (search: string, offset: number) => {
    const loader = loadRef.current;
    if (!loader) return;
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const page = await loader(search, offset);
      if (requestId !== requestRef.current) return;
      setRemoteItems((prev) => {
        if (offset === 0 || !prev) return page.items;
        const seen = new Set(prev.map((item) => String(item.id)));
        return [...prev, ...page.items.filter((item) => !seen.has(String(item.id)))];
      });
      setHasMore(page.hasMore);
    } catch {
      if (requestId === requestRef.current) setHasMore(false);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  };

  // Открыли модалку или поменяли поиск — первая страница (поиск с небольшой задержкой).
  useEffect(() => {
    if (!isOpen || !remote) return undefined;
    const timer = window.setTimeout(() => void fetchPage(normalizedQuery, 0), normalizedQuery ? 250 : 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, remote, normalizedQuery]);

  // Подгрузка следующей страницы, когда низ сетки показался.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!isOpen || !remote || !hasMore || loading || !node) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        void fetchPage(normalizedQuery, remoteItems?.length ?? 0);
      }
    }, { rootMargin: '200px' });
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, remote, hasMore, loading, remoteItems, normalizedQuery]);

  const localItems = normalizedQuery
    ? items.filter((item) => {
      const fields = type === 'groups'
        ? [(item as GroupPreview).name, (item as GroupPreview).slnk]
        : [(item as UserPreview).fname, (item as UserPreview).lname, (item as UserPreview).name, (item as UserPreview).username, (item as UserPreview).login];
      return fields.filter(Boolean).join(' ').toLowerCase().includes(normalizedQuery);
    })
    : items;
  // Пока первая страница не пришла — показываем превью из профиля (отфильтрованное).
  const visibleItems = remote && remoteItems !== null ? remoteItems : localItems;
  const waitingFirstPage = remote && remoteItems === null && loading && visibleItems.length === 0;

  const visibleKey = visibleItems.map((item) => item.id).join(',');
  const visibleRef = useRef(onVisibleItemsChange);
  useLayoutEffect(() => {
    visibleRef.current = onVisibleItemsChange;
  });
  useEffect(() => {
    if (isOpen) visibleRef.current?.(visibleItems);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, visibleKey]);

  const handleClose = () => {
    setQuery('');
    requestRef.current += 1;
    setRemoteItems(null);
    setHasMore(false);
    setLoading(false);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={title} width="lg">
      <div className="flex flex-col gap-3">
        {items.length > 0 ? (
          <div className="glass-panel [--glass-blur:8px] [--glass-sat:2] relative flex h-12 w-full items-center rounded-full border border-zinc-600/30 p-1 shadow">
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              autoComplete="off"
              className="w-full bg-transparent pl-2 text-zinc-100 placeholder-zinc-600 focus:border-0 focus:outline-0 focus:ring-0"
            />
            <Icon name="IC-search" className="mr-2 h-6 w-6 shrink-0 fill-zinc-500" />
          </div>
        ) : null}

      <div className="grid grid-cols-4 lg:grid-cols-5 gap-3">
        {visibleItems.length > 0 ? (
          visibleItems.map((item) => {
            const image = item.img || (type === 'groups' ? '/img/placeholders/group.png' : '/img/placeholders/user.png');

            if (type === 'groups') {
              const group = item as GroupPreview;
              return (
                <button
                  key={String(group.id)}
                  type="button"
                  onClick={() => onOpen(group)}
                  className="cursor-pointer flex flex-col items-center justify-center"
                >
                  <div className="flex items-center justify-center overflow-hidden rounded-full max-w-16">
                    <AppImage
                      alt="Group"
                      width={64}
                      height={64}
                      src={image}
                      className="w-16 h-16 rounded-full shadow transition-colors duration-300 border-2 group-hover:border-purple-500 bg-cover bg-center"
                    />
                  </div>
                  <p className="text-center truncate overflow-hidden w-20">
                    {group.name || ''}
                  </p>
                </button>
              );
            }

            const user = item as UserPreview;
            return (
              <button
                key={String(user.id)}
                type="button"
                onClick={() => onOpen(user)}
                className="cursor-pointer flex flex-col items-center justify-center"
              >
                <div className="relative">
                <div className="flex items-center justify-center overflow-hidden rounded-full max-w-16">
                  <AppImage
                    alt="User Profile"
                    width={64}
                    height={64}
                    src={image}
                    className={cn(
                      'w-16 h-16 rounded-full shadow transition-colors duration-300 border-2 group-hover:border-purple-500 bg-cover bg-center',
                      user.online === true ||
                        user.online === 1 ||
                        user.online === '1' ||
                        user.online === 'true'
                        ? 'border-lime-500'
                        : 'border-transparent',
                    )}
                  />
                </div>
                {renderBadge?.(user)}
                </div>
                <p className="text-center truncate overflow-hidden w-20">
                  {user.fname || ''}
                </p>
              </button>
            );
          })
        ) : (
          waitingFirstPage || (loading && normalizedQuery) ? (
            <div className="col-span-4 flex justify-center p-5 lg:col-span-5">
              <Icon name="IC-loader" className="h-6 w-6 animate-spin fill-zinc-400" />
            </div>
          ) : (
            <p className="p-5 text-lg col-span-4 lg:col-span-5">{items.length > 0 ? notFoundText : emptyText}</p>
          )
        )}
      </div>
      {remote && hasMore ? (
        <div ref={sentinelRef} className="flex h-10 items-center justify-center">
          {loading ? <Icon name="IC-loader" className="h-6 w-6 animate-spin fill-zinc-400" /> : null}
        </div>
      ) : null}
      </div>
    </Modal>
  );
}

export function ProfileAvatar({
  image,
  isOnline,
  sizeClassName,
}: {
  image: string;
  isOnline?: boolean;
  sizeClassName: string;
}) {
  const avatarSrc = normalizeAvatarUrl(image);
  return (
    <div
      className={cn(
        'relative shadow duration-300 rounded-full ring-2 overflow-hidden shrink-0',
        sizeClassName,
        isOnline && 'ring-lime-500',
        !isOnline && 'ring-transparent',
      )}
    >
      <AppImage
        src={avatarSrc}
        alt="Avatar"
        fill
        sizes="(max-width: 768px) 64px, 96px"
        preload
        className="object-cover rounded-full"
      />
    </div>
  );
}

export function ProfileMediaButton({
  className,
  loading = false,
  onClick,
}: {
  className?: string;
  /** Идёт загрузка: крутилка вместо карандаша, кнопка видна всегда и не нажимается. */
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={cn(
        'glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.8] [--glass-blur:16px] active:scale-95 border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] flex items-center justify-center text-zinc-100 rounded-2xl hover:text-zinc-300 cursor-pointer duration-300',
        className,
        loading && 'pointer-events-none !opacity-100',
      )}
    >
      {loading ? (
        <Icon name="IC-loader" className="w-6 h-6 fill-white inline animate-spin" />
      ) : (
        <Icon name="IC-edit" className="w-6 h-6 fill-white inline" />
      )}
    </button>
  );
}

export function EmptyIllustration({
  description,
  title,
}: {
  description?: string;
  title: string;
}) {
  return (
    <div className="text-center w-full flex flex-col gap-0.5 justify-center items-center bg-zinc-900 text-zinc-100 rounded-3xl p-6 border border-zinc-600/30">
      <AppImage skeleton={false}
        src="/img/load-placeholders/nothingfound.webp"
        alt="Nothing found"
        width={224}
        height={224}
        className="h-56 w-auto"
      />
      <span className="text-base text-zinc-200 w-full text-center font-black">
        {title}
      </span>
      {description ? (
        <span className="text-sm text-zinc-400 w-full text-center font-medium">
          {description}
        </span>
      ) : null}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-3 items-center flex-grow w-full max-w-screen-2xl">
      <div className="w-full px-3">
        <div className="animate-pulse bg-zinc-700 h-8 w-48 rounded-md mt-3"></div>
      </div>

      <div className="bg-zinc-900 border border-zinc-600/30 rounded-3xl flex flex-col w-full md:shadow transition-[box-shadow] ease-[ease] duration-300">
        <div className="animate-pulse bg-zinc-700 h-32 lg:h-48 w-full rounded-t-3xl"></div>
        <div className="p-3 flex flex-col md:flex-row gap-3">
          <div className="flex gap-1.5 items-center flex-grow">
            <div className="animate-pulse bg-zinc-700 w-16 h-16 md:w-24 md:h-24 rounded-full"></div>
            <div className="flex flex-col gap-2">
              <div className="animate-pulse bg-zinc-700 h-6 w-32 rounded-md"></div>
              <div className="animate-pulse bg-zinc-700 h-4 w-48 rounded-md"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
