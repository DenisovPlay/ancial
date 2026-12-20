'use client';

import { useEffect, useState, useMemo } from 'react';
import AppImage from '../../components/app-image';
import Link from "@/app/components/app-link";

import { AncialAPI } from '../../lib/api-v2';
import { cache } from '../../lib/cache.ts';
import { mapPreviewTrack } from '../lib/use-track-by-id';
import type { PulseTrack } from '../../pulse/pulse-components';
import { usePulsePlayer } from '../../context/PulsePlayerContext';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../pulse/pulse-components';
import Icon from '../../components/svg-icon';

type TrackPreviewProps = {
  trackId: string | number;
  onLoadSuccess?: () => void;
  className?: string;
};

export default function TrackPreview({ trackId, onLoadSuccess, className }: TrackPreviewProps) {
  const { lang } = useAuth();
  const [track, setTrack] = useState<PulseTrack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const { currentSongId, isPlaying, playTrack, togglePlay } = usePulsePlayer();

  useEffect(() => {
    let isMounted = true;

    const cached = cache.get<PulseTrack>(`preview_track_${trackId}`, { category: 'chats', subcategory: 'previews' });
    if (cached) {
      if (isMounted) {
        // Гидратация превью из кэша — сеттлер здесь источник правды.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTrack(cached);
        setLoading(false);
        onLoadSuccess?.();
      }
    }

    /** Ответ GetTrack.php: поля id/name/img — сырой вариант полей sid/title/artwork. */
    AncialAPI.getTrack<{ track?: PulseTrack & { id?: number | string; name?: string; img?: string } }>(trackId)
      .then((res) => {
        if (isMounted) {
          const trackData = res?.track;
          if (trackData && (trackData.sid || trackData.id)) {
            const mapped = mapPreviewTrack(trackData);
            setTrack(mapped);
            cache.set(`preview_track_${trackId}`, mapped, { category: 'chats', subcategory: 'previews', ttl: 24 * 60 * 60 * 1000 });
            if (!cached) {
              onLoadSuccess?.();
            }
          } else {
            if (!cached) setError(true);
          }
        }
      })
      .catch(() => {
        if (isMounted && !cached) setError(true);
      })
      .finally(() => {
        if (isMounted && !cached) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId]);

  const coverSrc = useMemo<string>(() => {
    if (track?.artwork && track.artwork.length > 0) {
      return track.artwork[track.artwork.length - 1].src || '/img/noimg.png';
    }
    return '/img/noimg.png';
  }, [track?.artwork]);

  const isThisTrackPlaying = currentSongId == track?.sid && isPlaying;

  const handlePlayPause = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!track) return;

    if (currentSongId == track.sid) {
      togglePlay();
    } else {
      playTrack(track.sid!);
    }
  };

  if (error) {
    return null;
  }

  if (loading) {
    return (
      <div className={cn("w-[300px] max-w-full rounded-3xl bg-zinc-900/40 border border-zinc-700/30 hover:bg-zinc-800/40 duration-300 flex items-center gap-3 shadow", className)}>
        <div className="w-12 h-12 rounded-3xl bg-zinc-800 shrink-0" />
        <div className="flex flex-col gap-1 w-full">
          <div className="w-24 h-4 rounded bg-zinc-800" />
          <div className="w-16 h-3 rounded bg-zinc-800" />
        </div>
        <div className="w-8 h-8 rounded-full bg-zinc-800 shrink-0 mr-1" />
      </div>
    );
  }

  if (!track) return null;

  return (
    <div className={cn("relative w-[300px] max-w-full rounded-3xl bg-zinc-900/40 border border-zinc-700/30 hover:bg-zinc-800/40 duration-300 flex items-center gap-1.5 shadow", className)}>
      <Link
        href={`/pulse/track/${track.sid}`}
        className="flex flex-1 min-w-0 items-center gap-1.5 after:absolute after:inset-0 after:rounded-3xl focus-visible:after:outline-2 focus-visible:after:outline-purple-400"
      >
        <div className="w-10 h-10 rounded-3xl overflow-hidden relative shrink-0">
          <AppImage
            src={coverSrc}
            alt=""
            fill
            sizes="40px"
            className="object-cover"
          />
        </div>

        <div className="flex flex-col flex-1 min-w-0">
          <span className="text-sm font-semibold text-zinc-100 truncate">{track.title}</span>
          <span className="text-xs text-zinc-400 truncate">{track.artist}</span>
        </div>
      </Link>

      <button
        type="button"
        onClick={handlePlayPause}
        aria-label={`${isThisTrackPlaying ? (lang?.pulse_wave_pause || 'Пауза') : (lang?.pulse_wave_play || 'Включить')}: ${track.title}`}
        className="relative z-10 cursor-pointer w-8 h-8 flex items-center justify-center rounded-full bg-purple-600 hover:bg-purple-500 text-white shadow shrink-0 mr-1 active:scale-95 transition-[background-color,scale,transform] ease-[ease] duration-300"
      >
        {isThisTrackPlaying ? (
          <Icon name="IC-pause" className="w-4 h-4 fill-current" />
        ) : (
          <Icon name="IC-play" className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>
    </div>
  );
}
