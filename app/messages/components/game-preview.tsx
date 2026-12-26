'use client';

import Link from "@/app/components/app-link";
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { gameDetailsHref } from '../../apps/game-details-route';
import { safeGamePreviewCover } from '../../apps/game-preview-model';
import { readGamePreview, refreshGamePreview, type CatalogGamePreview } from '../../apps/game-preview-data';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';

export default function GamePreview({ gameId, onAvailabilityChange }: {
  gameId: number;
  onAvailabilityChange: (available: boolean) => void;
}) {
  const { lang } = useAuth();
  const [preview, setPreview] = useState<CatalogGamePreview | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cached = readGamePreview(gameId);
    if (cached) {
      // Only public catalog metadata, never a Play destination.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(cached);
    }
    let live = true;
    const load = () => {
      void refreshGamePreview(gameId).then(result => {
        if (live) setPreview(result);
      }).catch(() => undefined); // With no cached preview, keep the original chat link.
    };
    const observer = previewRef.current && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(entries => {
        if (!live || !entries.some(entry => entry.isIntersecting)) return;
        observer?.disconnect();
        load();
      }, { rootMargin: '200px' })
      : null;
    if (observer && previewRef.current) observer.observe(previewRef.current);
    else load();
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, [gameId]);

  const href = gameDetailsHref(gameId);
  const available = Boolean(preview && href && String(preview.id) === String(gameId));
  const reportAvailability = useEffectEvent((next: boolean) => onAvailabilityChange(next));
  useEffect(() => {
    reportAvailability(available);
  }, [available, gameId]);

  if (!available || !preview || !href) return <div ref={previewRef} className="h-px" aria-hidden="true" />;
  const cover = safeGamePreviewCover(preview.cover);
  const detailsLabel = lang?.frame_more_info || 'Подробнее';

  return (
    <div ref={previewRef} className="max-w-full">
      <Link
        href={href}
        prefetch={false}
        aria-label={`${detailsLabel}: ${preview.name}`}
        className="group flex w-72 max-w-full cursor-pointer items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-zinc-200 transition-[background-color,outline-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800 active:scale-95 focus-visible:outline-2 focus-visible:outline-purple-400"
      >
        {cover ? (
          <AppImage
            src={cover}
            alt=""
            width={64}
            height={82}
            loading="lazy"
            className="aspect-[611/785] w-16 shrink-0 rounded-2xl border border-zinc-600/30 bg-zinc-800 object-cover"
          />
        ) : (
          <span className="flex aspect-[611/785] w-16 shrink-0 items-center justify-center rounded-2xl border border-zinc-600/30 bg-zinc-800 text-zinc-400">
            <Icon name="IC-app-gamepad" className="h-7 w-7 fill-current" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-base font-semibold leading-snug text-white">{preview.name}</span>
          {preview.desk ? <span className="line-clamp-3 text-xs leading-relaxed text-zinc-400">{preview.desk}</span> : null}
        </div>
      </Link>
    </div>
  );
}
