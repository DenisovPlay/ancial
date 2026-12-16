'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import { useAuth } from '../../context/AuthContext';
import { creatorGamesApi } from '../../creators/creator-games-api';
import { parseGameDetailsId } from '../game-details-route';
import GameAccess from './game-access';
import SandboxGameFrame from './sandbox-game-frame';

type Game = Awaited<ReturnType<typeof creatorGamesApi.play>>;
type Result = { game: Game; error: false } | { game: null; error: true };

export default function PublishedGame({ rawId }: { rawId: string }) {
  const id = parseGameDetailsId(rawId);
  const { lang } = useAuth();
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (id === null) return;
    let active = true;
    void creatorGamesApi.play(id)
      .then((game) => { if (active) setResult({ game, error: false }); })
      .catch(() => { if (active) setResult({ game: null, error: true }); });
    return () => { active = false; };
  }, [id]);

  if (id === null || result?.error) {
    return <ErrorState variant="page" title={lang?.creator_games_unavailable || 'Игра недоступна'} actionHref="/apps" actionLabel="ZYNT" />;
  }
  if (!result) return <BrandLoader page />;
  const { game } = result;

  return (
    <main className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3 p-3 text-white">
      <Link href="/apps" className="w-fit rounded-full border border-zinc-600/30 px-4 py-2 hover:bg-zinc-800">ZYNT</Link>
      <h1 className="break-words text-2xl font-bold">{game.name}</h1>
      <GameAccess key={String(game.id)} gameId={game.id} gameTitle={game.name} siteUrl={game.launch_url} />
      <SandboxGameFrame title={game.name} url={game.launch_url} />
    </main>
  );
}
