import { Suspense } from 'react';
import type { Metadata } from 'next';

import { createPageMetadata } from '../../../../seo';
import PulseArtistTracksContent from './artist-tracks-content';
import { AppRouteShell } from '../../../../components/app-route-shell';
import { SkeletonPage, SkeletonRows } from '../../../../components/skeletons';
import { appShellStaticParams } from '../../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../../lib/platform';

// Приложение: одна страница-заготовка, реальный id берётся из адреса (app-routes.ts).
export const generateStaticParams = appShellStaticParams({ id: 'param' });

type PulseArtistTracksPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: PulseArtistTracksPageProps): Promise<Metadata> {
  if (IS_NATIVE_APP) return {};
  const { id } = await params;
  return createPageMetadata({
    canonical: `/pulse/artist/${encodeURIComponent(id)}/tracks`,
    description: 'Все треки исполнителя в Zypo Pulse.',
    title: 'Треки исполнителя — Pulse',
  });
}

export default async function PulseArtistTracksPage({ params }: PulseArtistTracksPageProps) {
  const { id } = await params;

  return (
    <Suspense fallback={<SkeletonPage><SkeletonRows rows={8} media="square" mediaClassName="h-16 w-16" /></SkeletonPage>}>
      {IS_NATIVE_APP ? (
        <AppRouteShell param="id" prop="artistId">
          <PulseArtistTracksContent artistId={id} />
        </AppRouteShell>
      ) : (
        <PulseArtistTracksContent artistId={id} />
      )}
    </Suspense>
  );
}
