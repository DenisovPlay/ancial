import type { Metadata } from 'next';

import { createPageMetadata, decodeHtmlEntities, NO_INDEX, resolveShareImage } from '../../../seo';
import {
  getPulseBuiltinPlaylistDescription,
  getPulseBuiltinPlaylistTitle,
  isPulsePersonalPlaylist,
  normalizePulsePlaylistId,
  type PulsePlaylistMeta,
} from '../playlist-model';
import PulsePlaylistContent from './playlist-content';
import { httpsGetJson } from '../../../lib/https-get';
import { API_BASE } from '../../../config';
import { AppRouteShell } from '../../../components/app-route-shell';
import { appShellStaticParams } from '../../../lib/app-shell-params';
import { IS_NATIVE_APP } from '../../../lib/platform';

// Приложение: одна страница-заготовка, реальный id берётся из адреса (app-routes.ts).
export const generateStaticParams = appShellStaticParams({ id: 'param' });

type PulsePlaylistPageProps = {
  params: Promise<{
    id: string;
  }>;
};

const FALLBACK_TITLE = 'Плейлисты в Pulse';
const FALLBACK_DESCRIPTION = 'Слушайте подборки и плейлисты в Zypo Pulse! Бесплатно. Без рекламы.';

export async function generateMetadata({ params }: PulsePlaylistPageProps): Promise<Metadata> {
  // Приложение: SEO не нужен, а сборка не должна ходить в сеть.
  if (IS_NATIVE_APP) return {};
  const { id } = await params;

  const playlistId = normalizePulsePlaylistId(id);

  let title = getPulseBuiltinPlaylistTitle(playlistId);
  let description = getPulseBuiltinPlaylistDescription(playlistId);
  let ogImage: string | undefined = undefined;
  let noIndex = playlistId === '0' || isPulsePersonalPlaylist(playlistId);

  // If not a built-in playlist, fetch its meta from the DB
  if (!title && playlistId !== '0') {
    try {
      /** Ответ GetPlaylist.php для SEO-метаданных. */
      interface PlaylistSeoResponse {
        success?: boolean;
        data?: {
          playlist?: PulsePlaylistMeta | null;
        };
      }
      const url = new URL('/api/V2/pulse/GetPlaylist.php', API_BASE);
      url.searchParams.set('pid', playlistId);
      const data = await httpsGetJson<PlaylistSeoResponse>(url);
      const playlist = data?.data?.playlist;
      if (data?.success) {
        noIndex = !playlist || Number(playlist.type) === 3 || playlist.genlist === 'Your'
          || playlist.visibility === 'private' || playlist.visibility === 'link';
      }
      if (data?.success && playlist) {
        const pTitle = decodeHtmlEntities(playlist.name) || FALLBACK_TITLE;

        title = pTitle;
        description = decodeHtmlEntities(playlist.desk) || `Слушайте плейлист «${pTitle}» в Zypo Pulse. Бесплатно и без рекламы.`;

        ogImage = resolveShareImage(playlist.img, API_BASE);
      }
    } catch (e) {
      console.error('Pulse SEO Playlist generateMetadata fetch error:', e);
    }
  }

  return createPageMetadata({
    canonical: playlistId === '0' ? undefined : `/pulse/playlist/${encodeURIComponent(playlistId)}`,
    description: description || FALLBACK_DESCRIPTION,
    title: title || FALLBACK_TITLE,
    robots: noIndex ? NO_INDEX : undefined,
    ...(ogImage ? {
      openGraph: {
        images: [{ url: ogImage }],
      }
    } : {}),
  });
}

export default async function PulsePlaylistPage({ params }: PulsePlaylistPageProps) {
  const { id } = await params;

  return IS_NATIVE_APP ? (
    <AppRouteShell param="id" prop="playlistId">
      <PulsePlaylistContent playlistId={id} />
    </AppRouteShell>
  ) : <PulsePlaylistContent playlistId={id} />;
}
