'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '../../../../context/AuthContext';
import { AncialAPI } from '../../../../lib/api-v2';
import { goBackOr } from '../../../../lib/go-back';
import { readPulseJsonCache, writePulseJsonCache } from '../../../pulse-cache';
import {
  decodeHtmlEntities,
  normalizeText,
  type PulsePlaylistCardData,
} from '../../../pulse-components';
import { PulsePlaylistGridPage } from '../../../pulse-playlist-grid-page';

type PulseArtistPlaylistsPayload = {
  artist?: { name?: string | null } | null;
  playlists?: PulsePlaylistCardData[] | null;
};

export default function PulseArtistPlaylistsContent({ artistId }: { artistId: string }) {
  const cacheId = normalizeText(artistId) || '0';
  return <PulseArtistPlaylistsContentInner key={cacheId} cacheId={cacheId} />;
}

function PulseArtistPlaylistsContentInner({ cacheId }: { cacheId: string }) {
  const router = useRouter();
  const { lang } = useAuth();

  const [artistName, setArtistName] = useState<string>(() => {
    const cached = readPulseJsonCache<{ artist?: { name?: string | null } | null }>(`artist_${cacheId}`);
    return decodeHtmlEntities(cached?.artist?.name);
  });
  const [playlists, setPlaylists] = useState<PulsePlaylistCardData[]>(
    () => readPulseJsonCache<{ playlists?: PulsePlaylistCardData[] | null }>(`artist_playlists_${cacheId}`)?.playlists ?? [],
  );
  const [loading, setLoading] = useState(!playlists.length);

  useEffect(() => {
    let cancelled = false;
    AncialAPI.pulseGetArtist<PulseArtistPlaylistsPayload>(cacheId)
      .then((result) => {
        if (cancelled) return;
        if (result.artist) {
          writePulseJsonCache(`artist_${cacheId}`, { artist: result.artist });
          setArtistName(decodeHtmlEntities(result.artist.name));
        }
        const nextPlaylists = Array.isArray(result.playlists) ? result.playlists : [];
        if (nextPlaylists.length) {
          writePulseJsonCache(`artist_playlists_${cacheId}`, { playlists: nextPlaylists });
        }
        setPlaylists(nextPlaylists);
      })
      .catch(() => { /* остаёмся на кэше */ })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cacheId]);

  const goBack = useCallback(() => {
    goBackOr(router, `/pulse/artist/${encodeURIComponent(cacheId)}`, { internalOnly: true });
  }, [cacheId, router]);

  return (
    <PulsePlaylistGridPage
      aside={artistName ? <span className="max-w-xs truncate text-sm text-zinc-400">{artistName}</span> : null}
      emptyDescription={lang?.hope_not_long || 'Надеемся, что это не на долго'}
      emptyTitle={lang?.empty_here || 'Здесь пока пусто'}
      loading={loading}
      onBack={goBack}
      playlists={playlists}
      title={lang?.playlists || 'Плейлисты'}
    />
  );
}
