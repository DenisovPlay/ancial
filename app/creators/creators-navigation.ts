export type CreatorsNavItem = {
  href: string;
  label: string;
  icon: string;
  aliases?: readonly string[];
};

export type CreatorsNavTab = (
  | CreatorsNavItem
  | { id: string; label: string; icon: string; root: string; items: readonly CreatorsNavItem[] }
) & { accent?: 'music' | 'games' | 'oauth' | 'support' };

export function getCreatorsNavigation(lang?: Record<string, string> | null): CreatorsNavTab[] {
  const overview = lang?.creators_overview || 'Обзор';
  return [
    { href: '/creators', label: overview, icon: 'IC-home' },
    {
      id: 'zynt', root: '/creators/games', label: 'ZYNT', icon: 'IC-app-gamepad', accent: 'games',
      items: [
        { href: '/creators/games/overview', label: overview, icon: 'IC-home' },
        { href: '/creators/games', label: lang?.games || 'Игры', icon: 'IC-app-gamepad', aliases: ['/creators/games/new'] },
        { href: '/creators/games/developer', label: lang?.creators_nav_developer || 'Разработчик', icon: 'IC-user', aliases: ['/creators/games/developer/edit', '/creators/games/developer/new'] },
        { href: '/creators/games/achievements', label: lang?.creator_achievement_title || 'Достижения', icon: 'IC-app-star', aliases: ['/creators/games/achievements/new'] },
      ],
    },
    {
      id: 'pulse', root: '/creators/pulse', label: 'PULSE', icon: 'IC-music', accent: 'music',
      items: [
        { href: '/creators/pulse', label: overview, icon: 'IC-home' },
        { href: '/creators/pulse/tracks', label: lang?.tracks || 'Треки', icon: 'IC-music', aliases: ['/creators/pulse/edit-track', '/creators/pulse/lyrics'] },
        { href: '/creators/pulse/albums', label: lang?.albums || 'Альбомы', icon: 'IC-album', aliases: ['/creators/pulse/edit-album'] },
        { href: '/creators/pulse/artists', label: lang?.artists || 'Артисты', icon: 'IC-user', aliases: ['/creators/pulse/edit-artist'] },
      ],
    },
    { href: '/creators/oauth', label: 'OAuth', icon: 'IC-link', accent: 'oauth', aliases: ['/creators/oauth/new', '/creators/oauth/edit'] },
    { href: '/about/contacts', label: lang?.support || 'Поддержка', icon: 'IC-chats', accent: 'support' },
  ];
}

export function isCreatorsNavItemActive(item: CreatorsNavItem, pathname: string | null): boolean {
  return pathname === item.href || Boolean(pathname && item.aliases?.includes(pathname));
}

export function isCreatorsNavTabActive(tab: CreatorsNavTab, pathname: string | null): boolean {
  return 'items' in tab
    ? pathname === tab.root || Boolean(pathname?.startsWith(`${tab.root}/`))
    : isCreatorsNavItemActive(tab, pathname);
}
