'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import BrandLoader from '../../components/brand-loader';
import ErrorState from '../../components/error-state';
import { useAuth } from '../../context/AuthContext';
import { creatorGamesApi } from '../../creators/creator-games-api';
import { parseGameDetailsId } from '../game-details-route';
import { IS_NATIVE_APP } from '../../lib/platform';
import { gameBridgeSupported } from './game-bridge-protocol';
import VerifiedGameFrame from './verified-game-frame';
import SandboxGameFrame from './sandbox-game-frame';

type Game = Awaited<ReturnType<typeof creatorGamesApi.play>>;
type Result = { id: number; game: Game; error: false } | { id: number; game: null; error: true };
const subscribeNoop = () => () => {};
const clientOrigin = () => window.location.origin;
const serverOrigin = () => null;

export default function PublishedGame({ rawId }: { rawId: string }) {
  const id = parseGameDetailsId(rawId);
  const { lang, user } = useAuth();
  const origin = useSyncExternalStore(subscribeNoop, clientOrigin, serverOrigin);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (id === null) return;
    let active = true;
    void creatorGamesApi.play(id)
      .then((game) => { if (active) setResult({ id, game, error: false }); })
      .catch(() => { if (active) setResult({ id, game: null, error: true }); });
    return () => { active = false; };
  }, [id]);

  if (id === null || (result?.id === id && result.error)) {
    return <ErrorState variant="page" title={lang?.creator_games_unavailable || 'Игра недоступна'} actionHref="/apps" actionLabel="ZYNT" />;
  }
  if (!result || result.id !== id || !result.game || origin === null) return <BrandLoader page />;
  const { game } = result;
  const useVerifiedBridge = !IS_NATIVE_APP && game.bridge && gameBridgeSupported(origin, game.bridge.origin, game.launch_url);

  return (
    <main className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3 p-3 text-white">
      <Link href="/apps" className="w-fit rounded-full border border-zinc-600/30 px-4 py-2 hover:bg-zinc-800">ZYNT</Link>
      <h1 className="break-words text-2xl font-bold">{game.name}</h1>
      {useVerifiedBridge && game.bridge
        ? <VerifiedGameFrame key={`${user?.id ?? 'guest'}:${game.id}:${game.launch_url}`} gameId={game.id}
            title={game.name} url={game.launch_url} bridge={game.bridge} />
        : <SandboxGameFrame title={game.name} url={game.launch_url} />}
    </main>
  );
}
