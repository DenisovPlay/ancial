'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { recentAppStorageKey, recordRecentAppLaunch } from '../../apps/app-home-model';
import { gameDetailsHref } from '../../apps/game-details-route';
import { safeGamePreviewCover } from '../../apps/game-preview-model';
import { readGamePreview, refreshGamePreview, type GamePreviewRefresh } from '../../apps/game-preview-data';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI } from '../../lib/api-v2';

export default function GamePreview({ gameId }: { gameId: number }) {
  const { lang, user, isLoading } = useAuth();
  const router = useRouter();
  const [preview, setPreview] = useState<GamePreviewRefresh>(null);
  const [playing, setPlaying] = useState(false);
  const mountedGame = useRef<number | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mountedGame.current = gameId;
    const cached = readGamePreview(gameId);
    if (cached) {
      // Hydrate only public metadata; a Play destination is never read from persistent storage.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview({ app: cached, playHref: null });
    }
    let live = true;
    const load = () => {
      void refreshGamePreview(gameId).then(result => {
        if (live) setPreview(result);
      }).catch(() => undefined); // On failure the original chat link is still available.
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
      mountedGame.current = null;
    };
  }, [gameId]);

  const href = gameDetailsHref(gameId);
  if (!preview || !href || String(preview.app.id) !== String(gameId)) return <div ref={previewRef} className="h-px" aria-hidden="true" />;
  const cover = safeGamePreviewCover(preview.app.cover);
  const title = lang?.apps_game_details || 'Об игре';

  const play = async () => {
    if (playing) return;
    setPlaying(true);
    try {
      const latest = await refreshGamePreview(gameId, true);
      if (mountedGame.current !== gameId) return;
      if (!latest?.playHref) {
        setPreview(latest);
        router.push(href);
        return;
      }
      recordRecentAppLaunch(recentAppStorageKey(user?.id, isLoading), gameId);
      void AncialAPI.trackAppLaunch(gameId).catch(() => undefined);
      router.push(latest.playHref);
    } catch {
      if (mountedGame.current === gameId) router.push(href);
    } finally {
      if (mountedGame.current === gameId) setPlaying(false);
    }
  };

  return (
    <div ref={previewRef} className="max-w-full">
      <article className="flex w-72 max-w-full flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
        <Link href={href} prefetch={false} aria-label={`${title}: ${preview.app.name}`} className="flex min-w-0 items-center gap-3 rounded-3xl text-zinc-200 duration-300 hover:text-purple-300 focus-visible:outline-2 focus-visible:outline-purple-400">
          {cover ? (
            <AppImage src={cover} alt="" width={48} height={48} loading="lazy" className="h-12 w-12 shrink-0 rounded-3xl object-cover" />
          ) : <Icon name="IC-app-gamepad" className="h-8 w-8 shrink-0 fill-current" />}
          <div className="flex min-w-0 flex-col">
            <span className="text-xs font-medium text-purple-300">ZYNT</span>
            <span className="line-clamp-2 text-sm font-semibold">{preview.app.name}</span>
            {preview.app.desk ? <span className="line-clamp-2 text-xs text-zinc-400">{preview.app.desk}</span> : null}
          </div>
        </Link>
        {preview.playHref ? (
          <button type="button" disabled={playing} onClick={() => void play()} className="inline-flex w-fit cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-purple-600 px-4 py-2 text-sm font-semibold text-white duration-300 hover:bg-purple-500 active:scale-95 disabled:opacity-50">
            {playing ? (lang?.['loading...'] || 'Загрузка...') : (lang?.play_in_browser || 'Играть в браузере')}
          </button>
        ) : null}
      </article>
    </div>
  );
}
