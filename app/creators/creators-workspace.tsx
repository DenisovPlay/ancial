'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Dropdown, DropdownItem } from '../components/navigation';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import CreatorsShell from './creators-shell';
import { getCreatorsNavigation } from './creators-navigation';

function CreateMenu() {
  const { lang } = useAuth();
  const items = [
    { href: '/pulse/create/upload?mode=single', icon: 'IC-music', label: lang?.creator_publish_track || 'Загрузить трек' },
    { href: '/pulse/create/upload?mode=album', icon: 'IC-album', label: lang?.creator_publish_album || 'Загрузить альбом' },
    { href: '/pulse/create/edit-artist', icon: 'IC-user', label: lang?.creators_new_artist || 'Новый артист' },
    { href: '/creators/games/new', icon: 'IC-app-gamepad', label: lang?.creator_games_title || 'Публикация игр' },
    { href: '/creators/games/achievements/new', icon: 'IC-app-star', label: lang?.creator_achievement_name_short || 'Достижение' },
    { href: '/creators/oauth/new', icon: 'IC-link', label: lang?.creators_oauth_new || 'Новое приложение' },
  ];
  const label = lang?.create || 'Создать';
  return (
    <Dropdown
      position="bottom"
      align="end"
      portal
      width="auto"
      triggerSize="sm"
      triggerAriaLabel={label}
      triggerClassName="!h-auto !w-auto gap-2 !rounded-full !bg-white px-4 py-2 text-sm font-semibold !text-black shadow hover:!bg-zinc-200"
      triggerNode={<><Icon name="IC-plus" className="h-4 w-4 fill-black" /><span className="hidden min-[360px]:inline">{label}</span></>}
    >
      {items.map(({ href, icon, label }) => <DropdownItem key={href} href={href} icon={icon}>{label}</DropdownItem>)}
    </Dropdown>
  );
}

export default function CreatorsWorkspace({ children }: { children: ReactNode }) {
  const { lang } = useAuth();
  const pathname = usePathname();
  const isPulse = pathname === '/pulse/create' || pathname?.startsWith('/pulse/create/');
  const backHref = isPulse ? '/pulse/my'
    : pathname?.startsWith('/creators/oauth/') ? '/creators/oauth'
      : pathname?.startsWith('/creators/games/developer/') ? '/creators/games/developer'
        : pathname === '/creators/games/achievements/new' ? '/creators/games/achievements'
          : pathname === '/creators' ? '/apps/library'
            : pathname?.startsWith('/creators/games/') ? '/creators/games' : '/creators';

  return (
    <CreatorsShell
      backHref={backHref}
      backLabel={lang?.back || 'Назад'}
      action={<CreateMenu />}
      tabs={getCreatorsNavigation(lang)}
    >
      {children}
    </CreatorsShell>
  );
}
