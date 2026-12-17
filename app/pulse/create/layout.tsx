'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import CreatorsShell from '../../creators/creators-shell';

export default function PulseCreateLayout({ children }: { children: ReactNode }) {
  const { lang, isAuthenticated } = useAuth();
  if (isAuthenticated === false) return null;

  const tabs = [
    { href: '/pulse/create', label: lang?.creators_overview || 'Обзор' },
    { href: '/pulse/create/artists', label: lang?.artists || 'Артисты' },
    { href: '/pulse/create/albums', label: lang?.albums || 'Альбомы' },
    { href: '/pulse/create/tracks', label: lang?.tracks || 'Треки' },
    { href: '/about/contacts', label: lang?.support || 'Поддержка' },
  ];

  return (
    <CreatorsShell
      backHref="/pulse/my"
      backLabel={lang?.creators_back_to_pulse || 'Вернуться в Pulse'}
      action={
        <Link
          href="/pulse/create/upload"
          className="px-4 py-2 rounded-full bg-white text-black font-semibold text-sm hover:bg-zinc-200 active:scale-95 duration-300 flex items-center gap-2 shadow shrink-0"
        >
          <Icon name="IC-plus" className="inline w-4 h-4 fill-black" />
          <span>{lang?.creators_upload_release || 'Новый релиз'}</span>
        </Link>
      }
      tabs={tabs}
    >
      {children}
    </CreatorsShell>
  );
}
