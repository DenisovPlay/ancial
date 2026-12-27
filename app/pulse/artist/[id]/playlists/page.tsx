import type { Metadata } from 'next';

import { createPageMetadata } from '../../../../seo';
import PulseArtistPlaylistsContent from './artist-playlists-content';
import { AppRouteShell } from '../../../../components/app-route-shell';
import { appShellStaticParams } from '../../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../../lib/platform';

// Приложение: одна страница-заготовка, реальный id берётся из адреса (app-routes.ts).
export const generateStaticParams = appShellStaticParams({ id: 'param' });

type PulseArtistPlaylistsPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: PulseArtistPlaylistsPageProps): Promise<Metadata> {
  if (IS_NATIVE_APP) return {};
  const { id } = await params;
  return createPageMetadata({
    canonical: `/pulse/artist/${encodeURIComponent(id)}/playlists`,
    description: 'Все альбомы и плейлисты исполнителя в Zypo Pulse.',
    title: 'Плейлисты исполнителя — Pulse',
  });
}

export default async function PulseArtistPlaylistsPage({ params }: PulseArtistPlaylistsPageProps) {
  const { id } = await params;

  return IS_NATIVE_APP ? (
    <AppRouteShell param="id" prop="artistId">
      <PulseArtistPlaylistsContent artistId={id} />
    </AppRouteShell>
  ) : (
    <PulseArtistPlaylistsContent artistId={id} />
  );
}
