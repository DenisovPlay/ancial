'use client';

import Link from "@/app/components/app-link";
import { useEffect, useState } from 'react';
import AppImage from '../../../components/app-image';
import PersonalCollectionLayout, {
  PersonalCollectionAvatar,
  personalCollectionNameClass,
} from '../../../components/personal-collection-layout';
import { AppCatalogGrid, AppCatalogGridSkeleton, AppCatalogHeading } from '../../app-catalog-grid';
import ZyntLogo from '../../zynt-logo';
import ErrorState from '../../../components/error-state';
import { useAuth } from '../../../context/AuthContext';
import { parseGameDetailsId } from '../../game-details-route';
import { developerApi } from '../api';

export default function DeveloperPageContent({ developerId }: { developerId: string }) {
  const id = parseGameDetailsId(developerId);
  return id ? <Profile key={id} id={id} /> : <ErrorState variant="page" actionHref="/apps" actionLabel="ZYNT" />;
}

function Profile({ id }: { id: number }) {
  const { lang } = useAuth();
  const [profile, setProfile] = useState<Awaited<ReturnType<typeof developerApi.read>> | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let current = true;
    const cached = developerApi.cached(id);
    void Promise.resolve().then(() => {
      if (current && cached) setProfile(cached);
    });
    void developerApi.read(id).then((page) => {
      if (current) setProfile(page);
    }).catch((reason: unknown) => {
      if (current) setError(reason instanceof Error ? reason.message || 'error' : 'error');
    });
    return () => { current = false; };
  }, [id, attempt]);

  if (error) return <ErrorState variant="page" title={error === 'pagenotfound' ? lang?.pagenotfound : undefined}
    actionHref="/apps" actionLabel="ZYNT" onRetry={() => { setError(''); setProfile(null); retry(attempt + 1); }} />;
  const pending = !profile;
  const cover = profile?.cover;
  const coverClass = 'aspect-[10/3] max-h-80 w-full rounded-3xl border border-zinc-600/30 object-cover';
  const community = profile?.community && /^[a-z0-9_]{1,32}$/.test(profile.community) ? profile.community : null;

  return (
    <PersonalCollectionLayout
      hideHeader
      as="main"
      homeHref="/apps"
      backLabel={`${lang?.back || 'Назад'} · ZYNT`}
      logo={<ZyntLogo />}
      cover={pending || cover ? (
        <div className="px-3 lg:px-0">
          {cover ? <AppImage alt="" src={cover} width={1200} height={360} className={coverClass} />
            : <div aria-hidden="true" className={`${coverClass} bg-zinc-800 motion-safe:animate-pulse`} />}
        </div>
      ) : null}
      avatar={<PersonalCollectionAvatar src={profile?.logo} pending={pending} />}
      profile={pending ? (
        <div aria-busy="true" className="flex h-8 items-center md:h-10 lg:h-18">
          <div className="h-6 w-32 rounded-full bg-zinc-800 motion-safe:animate-pulse md:h-8 md:w-48 lg:h-12 lg:w-64" />
        </div>
      ) : (
        <>
          <h1 className={`wrap-break-word ${personalCollectionNameClass}`}>{profile.name}</h1>
          {profile.description ? <p className="max-w-2xl whitespace-pre-wrap wrap-break-word text-zinc-300">{profile.description}</p> : null}
          {community ? (
            <Link href={`/$${community}`} className="w-fit self-center rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-sm font-semibold text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 lg:self-start">
              {lang?.developer_page_visit || 'Сообщество'}
            </Link>
          ) : null}
        </>
      )}
    >
      {pending || profile.games.length > 0 ? (
        <section className="flex flex-col gap-3">
          <AppCatalogHeading>{lang?.games || 'Игры'}</AppCatalogHeading>
          {pending ? <AppCatalogGridSkeleton count={5} /> : <AppCatalogGrid apps={profile.games} />}
        </section>
      ) : null}
    </PersonalCollectionLayout>
  );
}
