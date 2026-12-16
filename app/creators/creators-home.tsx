'use client';

import Link from 'next/link';
import Icon from '../components/svg-icon';
import { useAuth } from '../context/AuthContext';

export default function CreatorsHome() {
  const { lang } = useAuth();
  const destinations = [
    { href: '/creators/games', icon: 'IC-app-gamepad', title: lang?.creator_games_title || 'Публикация игр', text: lang?.creator_games_intro || 'Предложите браузерную игру для каталога ZYNT.' },
    { href: '/pulse/create/upload?mode=single', icon: 'IC-music', title: lang?.creator_publish_track || 'Загрузить трек', text: 'Pulse' },
    { href: '/pulse/create/upload?mode=album', icon: 'IC-music', title: lang?.creator_publish_album || 'Загрузить альбом', text: 'Pulse' },
    { href: '/creators/oauth', icon: 'IC-link', title: lang?.creator_developer_oauth || 'Разработчикам: OAuth', text: lang?.creator_developer_oauth_help || 'Подключите вход через Zypo для сайта или приложения.' },
  ];
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 text-white">
      <div>
        <h1 className="text-3xl font-bold">{lang?.creator_hub_title || 'Центр авторов'}</h1>
        <p className="text-zinc-300">{lang?.creator_hub_intro || 'Публикуйте игры и музыку, управляйте интеграциями Zypo.'}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {destinations.map(({ href, icon, title, text }) => (
          <Link key={href} href={href} className="flex items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-purple-400">
            <Icon name={icon} className="h-7 w-7 shrink-0 fill-purple-400" />
            <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-zinc-300">{text}</span></span>
            <Icon name="IC-chevron-right" className="h-5 w-5 shrink-0 fill-zinc-400" />
          </Link>
        ))}
      </div>
    </main>
  );
}
