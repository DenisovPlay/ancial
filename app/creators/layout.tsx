'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Dropdown, DropdownItem } from '../components/navigation';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';
import CreatorsShell from './creators-shell';

function CreateMenu() {
  const { lang } = useAuth();
  const items = [
    { href: '/pulse/create/upload?mode=single', icon: 'IC-music', label: lang?.creator_publish_track || 'Загрузить трек' },
    { href: '/pulse/create/upload?mode=album', icon: 'IC-album', label: lang?.creator_publish_album || 'Загрузить альбом' },
    { href: '/pulse/create/edit-artist', icon: 'IC-user', label: lang?.creators_new_artist || 'Новый артист' },
    { href: '/creators/games/new', icon: 'IC-app-gamepad', label: lang?.creator_games_title || 'Публикация игр' },
    { href: '/creators/games/achievements', icon: 'IC-app-star', label: lang?.creator_achievement_name_short || 'Достижение' },
    { href: '/creators/oauth#oauth-client-form', icon: 'IC-link', label: lang?.creators_oauth_new || 'Новое приложение' },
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

export default function CreatorsLayout({ children }: { children: ReactNode }) {
  const { lang } = useAuth();
  const pathname = usePathname();
  const tabs = [
    { href: '/creators', label: lang?.creators_overview || 'Обзор', icon: 'IC-home' },
    { href: '/creators/games', label: lang?.games || 'Игры', icon: 'IC-app-gamepad', accent: 'games', activeOnChildren: true },
    { href: '/pulse/create/tracks', label: lang?.tracks || 'Треки', icon: 'IC-music', accent: 'music' },
    { href: '/pulse/create/albums', label: lang?.albums || 'Альбомы', icon: 'IC-album', accent: 'music' },
    { href: '/pulse/create/artists', label: lang?.artists || 'Артисты', icon: 'IC-user', accent: 'music' },
    { href: '/creators/oauth', label: 'OAuth', icon: 'IC-link', accent: 'oauth' },
    { href: '/about/contacts', label: lang?.support || 'Поддержка', icon: 'IC-chats', accent: 'support' },
  ] as const;

  return (
    <CreatorsShell
      backHref={pathname === '/creators' ? '/apps/library' : pathname?.startsWith('/creators/games/') ? '/creators/games' : '/creators'}
      backLabel={lang?.back || 'Назад'}
      action={<CreateMenu />}
      tabs={tabs}
    >
      {children}
    </CreatorsShell>
  );
}
