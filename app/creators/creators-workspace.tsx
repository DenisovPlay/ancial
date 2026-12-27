'use client';

import { useLivePathname as usePathname } from '../lib/use-live-pathname';
import { normalizePathname } from '../lib/pathname';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dropdown, DropdownItem } from '../components/navigation';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { useIsNotFoundPage } from '../lib/not-found-state';
import { useAppearanceMotion } from '../lib/use-appearance';
import CreatorsShell from './creators-shell';
import { getCreatorsNavigation } from './creators-navigation';

type CreateCategory = 'music' | 'games';

function CreateMenu() {
  const { lang } = useAuth();
  const animate = useAppearanceMotion().menu;
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<CreateCategory | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const panels = useRef<HTMLDivElement>(null);
  const previousCategory = useRef<CreateCategory>('music');
  const label = lang?.create || 'Создать';
  const sections = {
    music: {
      label: lang?.music || 'Музыка',
      icon: 'IC-music',
      items: [
        { href: '/creators/pulse/upload?mode=single', icon: 'IC-music', label: lang?.creator_track_type || 'Трек' },
        { href: '/creators/pulse/upload?mode=album', icon: 'IC-album', label: lang?.creators_create_album_type || 'Альбом' },
        { href: '/creators/pulse/edit-artist', icon: 'IC-user', label: lang?.creators_create_artist_type || 'Артист' },
      ],
    },
    games: {
      label: lang?.games || 'Игры',
      icon: 'IC-app-gamepad',
      items: [
        { href: '/creators/games/new', icon: 'IC-app-gamepad', label: lang?.creator_game_type || 'Игра' },
        { href: '/creators/games/achievements/new', icon: 'IC-app-star', label: lang?.creator_achievement_name_short || 'Достижение' },
        { href: '/creators/games/developer/new', icon: 'IC-user', label: lang?.developer_page_title || 'Страница разработчика' },
      ],
    },
  };
  const categories = ['music', 'games'] as const;
  const rowClass = 'h-11';
  const panelClass = cn(
    // Keep the glass rows' hover travel inside the slide mask.
    'absolute inset-x-0 top-0 flex flex-col gap-1 p-1 motion-reduce:transition-none',
    animate && 'transition-transform duration-150 ease-out',
  );

  const closeMenu = () => {
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const target = category ? `[data-create-panel="${category}"] button` : `[data-create-category="${previousCategory.current}"]`;
    const item = panels.current?.querySelector<HTMLElement>(target);
    item?.closest('button')?.focus({ preventScroll: true });

    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (category) setCategory(null);
      else {
        setOpen(false);
        wrapper.current?.querySelector('button')?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [open, category]);

  return (
    <div ref={wrapper}>
      <Dropdown
        position="bottom"
        align="end"
        portal
        triggerSize="sm"
        open={open}
        onOpenChange={value => {
          if (value) {
            previousCategory.current = 'music';
            setCategory(null);
          }
          setOpen(value);
        }}
        closeOnChildClick={false}
        menuClassName="p-0!"
        triggerAriaLabel={label}
        triggerClassName="!h-auto !w-auto gap-2 !rounded-full !bg-white px-4 py-2 text-sm font-semibold !text-black shadow hover:!bg-zinc-200"
        triggerNode={<><Icon name="IC-plus" className="h-4 w-4 fill-black" /><span className="hidden min-[360px]:inline">{label}</span></>}
      >
        <CreateMenuPanels>
          <div
            ref={panels}
            data-create-view={category ?? 'root'}
            className={cn(
              'relative overflow-hidden motion-reduce:transition-none',
              category ? 'h-49' : 'h-37',
              animate && 'transition-[height] duration-150 ease-out',
            )}
          >
            <div data-create-panel="root" inert={category !== null} aria-hidden={category !== null}
              className={cn(panelClass, category ? '-translate-x-full' : 'translate-x-0')}>
              {categories.map(key => <DropdownItem key={key} icon={sections[key].icon} className={rowClass} onClick={() => {
                previousCategory.current = key;
                setCategory(key);
              }}>
                <span data-create-category={key} className="flex items-center justify-between gap-3">
                  {sections[key].label}<Icon name="IC-chevron-right" className="size-4 shrink-0 fill-current text-zinc-400" />
                </span>
              </DropdownItem>)}
              <DropdownItem href="/creators/oauth/new" icon="IC-link" className={rowClass} onClick={closeMenu}>OAuth</DropdownItem>
            </div>

            {categories.map(key => <div key={key} data-create-panel={key} inert={category !== key} aria-hidden={category !== key}
              className={cn(panelClass, category === key ? 'translate-x-0' : 'translate-x-full')}>
              <DropdownItem icon="IC-chevron-left" className={rowClass} onClick={() => setCategory(null)}>
                <span className="sr-only">{lang?.back || 'Назад'}: </span>{sections[key].label}
              </DropdownItem>
              {sections[key].items.map(({ href, icon, label }) => (
                <DropdownItem key={href} href={href} icon={icon} className={rowClass} onClick={closeMenu}>{label}</DropdownItem>
              ))}
            </div>)}
          </div>
        </CreateMenuPanels>
      </Dropdown>
    </div>
  );
}

// The shared dropdown clones immediate children with an onClick; the individual
// links above close the menu, not this container (category switches stay open).
function CreateMenuPanels({ children }: { children: ReactNode }) {
  return children;
}

export default function CreatorsWorkspace({ children }: { children: ReactNode }) {
  const { lang } = useAuth();
  const isNotFound = useIsNotFoundPage();
  const pathname = normalizePathname(usePathname());
  if (isNotFound) return <>{children}</>;
  const isPulse = pathname === '/creators/pulse' || pathname.startsWith('/creators/pulse/');
  // Overview screens without a local create action use the grouped menu.
  const backHref = isPulse ? '/pulse/my'
    : pathname.startsWith('/creators/oauth/') ? '/creators/oauth'
      : pathname.startsWith('/creators/games/developer/') ? '/creators/games/developer'
        : pathname === '/creators/games/achievements/new' ? '/creators/games/achievements'
          : pathname === '/creators' || pathname === '/creators/games/overview' ? '/apps/library'
            : pathname.startsWith('/creators/games/') ? '/creators/games' : '/creators';

  return (
    <CreatorsShell
      backHref={backHref}
      backLabel={lang?.back || 'Назад'}
      action={<CreateMenu key={pathname} />}
      tabs={getCreatorsNavigation(lang)}
    >
      {children}
    </CreatorsShell>
  );
}
