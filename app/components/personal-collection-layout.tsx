import type { ReactNode } from 'react';
import Link from "@/app/components/app-link";
import AppImage from './app-image';
import Icon from './svg-icon';

export const personalCollectionNameClass = 'text-2xl font-bold text-zinc-100 md:text-4xl lg:text-7xl';
export const personalCollectionSectionTitleClass = 'cutetext flex-grow text-2xl font-black lg:text-3xl xl:text-4xl';

type Props = {
  as?: 'main' | 'div';
  homeHref: string;
  backLabel?: string;
  logo: ReactNode;
  creatorsHref?: string;
  creatorsLabel?: string;
  cover?: ReactNode;
  avatar: ReactNode;
  profile: ReactNode;
  children: ReactNode;
  after?: ReactNode;
  hideHeader?: boolean;
};

/** Pulse and ZYNT use the same personal-area shell; only their branding and content differ. */
export default function PersonalCollectionLayout({
  as: Container = 'div', homeHref, backLabel, logo, creatorsHref, creatorsLabel,
  cover, avatar, profile, children, after, hideHeader = false,
}: Props) {
  return (
    <Container className={`flex flex-col items-center justify-center gap-3 pb-64 transition ease-[ease] duration-300${hideHeader ? ' pt-3' : ''}`}>
      {!hideHeader ? (
        <header className="sticky top-0 z-20 flex w-full items-center justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3">
          <div className="flex w-full max-w-screen-2xl items-center px-3 lg:px-0">
            <Link
              href={homeHref}
              aria-label={backLabel}
              className="flex w-fit cursor-pointer items-center gap-3 transition-[opacity,scale,transform] ease-[ease] duration-300 hover:opacity-80 active:scale-95"
            >
              <span className="hidden lg:block">
                <Icon name="IC-chevron-left" className="inline h-8 w-8 fill-current" />
              </span>
              {logo}
            </Link>
            <div className="flex-grow" />
            {creatorsHref ? <Link
              href={creatorsHref}
              className="block cursor-pointer rounded-3xl border border-zinc-600/30 bg-zinc-900/20 p-1 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
              aria-label={creatorsLabel}
            >
              <AppImage width={190} height={32} src="/img/logos/creators.svg" alt="" className="h-6 w-auto lg:h-8" />
            </Link> : null}
          </div>
        </header>
      ) : null}

      <div className="flex w-full max-w-screen-2xl flex-col gap-3">
        {cover}
        <div className="flex flex-col items-center justify-center gap-3 px-3 transition-[padding] ease-[ease] duration-300 lg:flex-row lg:justify-start lg:px-0" style={{ zIndex: 10 }}>
          {avatar}
          <div className="flex min-w-0 flex-col gap-3 text-center lg:text-left">
            {profile}
          </div>
        </div>
        <div className="flex w-full flex-col gap-3">
          {children}
        </div>
      </div>
      {after}
    </Container>
  );
}

export function PersonalCollectionAvatar({ src, alt = '', pending = false }: { src?: string | null; alt?: string; pending?: boolean }) {
  return (
    <div className="relative flex h-48 w-48 shrink-0 rounded-full border border-zinc-600/30 shadow lg:h-64 lg:w-64">
      {src ? (
        <>
          <AppImage width={256} height={256} skeleton={false} className="cover-glow h-48 w-48 rounded-full object-cover blur-xl lg:h-64 lg:w-64" src={src} alt="" />
          <AppImage width={256} height={256} className="absolute inset-x-0 z-[9] h-48 w-48 rounded-full object-cover lg:h-64 lg:w-64" src={src} alt={alt} />
        </>
      ) : pending ? (
        <>
          <div aria-hidden="true" className="cover-glow h-48 w-48 animate-pulse rounded-full bg-zinc-800 blur-xl lg:h-64 lg:w-64" />
          <div aria-hidden="true" className="absolute inset-x-0 z-[9] h-48 w-48 animate-pulse rounded-full bg-zinc-800 lg:h-64 lg:w-64" />
        </>
      ) : (
        <div className="flex w-full items-center justify-center rounded-full bg-zinc-900">
          <Icon name="IC-user" className="h-16 w-16 fill-zinc-400 lg:h-24 lg:w-24" />
        </div>
      )}
    </div>
  );
}
