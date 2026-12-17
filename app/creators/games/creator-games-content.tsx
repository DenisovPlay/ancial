'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppImage from '../../components/app-image';
import ErrorState from '../../components/error-state';
import { SkeletonRows } from '../../components/skeletons';
import { useAuth } from '../../context/AuthContext';
import { creatorGamesApi, type CreatorGameSubmission } from '../creator-games-api';

const actionClass = 'cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-sm font-semibold text-white duration-300 hover:bg-zinc-700 active:scale-95';

export default function CreatorGamesContent() {
  const { lang } = useAuth();
  const [mine, setMine] = useState<CreatorGameSubmission[] | null>(null);
  const [cursorHistory, setCursorHistory] = useState<number[]>([]);
  const before = cursorHistory.at(-1);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    void (before ? creatorGamesApi.list(before) : creatorGamesApi.list()).then((result) => {
      if (!current) return;
      setMine(result.submissions);
      setNextBefore(result.next_before ?? null);
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [before, refresh]);

  useEffect(() => {
    if (!mine || before) return;
    const id = window.location.hash.slice(1);
    if (/^creator-game-\d+$/.test(id)) document.getElementById(id)?.scrollIntoView?.({ block: 'center' });
  }, [mine, before]);

  const statusLabel = { pending: lang?.creator_games_pending, approved: lang?.creator_games_approved, rejected: lang?.creator_games_rejected };
  const pendingAppIds = new Set(mine?.filter((item) => item.status === 'pending').map((item) => item.app_id));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{lang?.creator_games_my}</h1>
        <div className="flex flex-wrap gap-3">
          <Link href="/creators/games/developer" className={actionClass}>{lang?.developer_page_title}</Link>
          <Link href="/creators/games/achievements" className={actionClass}>{lang?.creator_achievement_title}</Link>
          <Link href="/creators/games/new" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black duration-300 hover:bg-zinc-200 active:scale-95">{lang?.creator_games_submit}</Link>
        </div>
      </div>
      {failed ? <ErrorState variant="inline" onRetry={() => { setFailed(false); setRefresh((n) => n + 1); }} /> :
        mine === null ? <SkeletonRows rows={3} media="square" mediaClassName="h-18 w-14" /> :
        mine.length === 0 ? <p className="text-sm text-zinc-400">{lang?.creator_games_no_submissions}</p> : null}
      {mine?.map((row) => {
        const canRevise = row.can_revise === true;
        const canRetry = row.status === 'rejected' && (row.app_id === null || !pendingAppIds.has(row.app_id));
        return (
          <article id={`creator-game-${row.id}`} key={row.id} className="flex scroll-mt-24 flex-wrap items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900/60 p-3 target:ring-2 target:ring-purple-400">
            <AppImage src={row.cover} alt="" width={56} height={72} className="h-18 w-14 shrink-0 rounded-3xl object-cover" />
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-semibold">{row.title}</h2>
              <p className="text-sm text-zinc-300">{statusLabel[row.status]}</p>
              {row.review_note ? <p className="break-words text-sm text-zinc-400">{row.review_note}</p> : null}
            </div>
            {canRevise || canRetry ? <Link className={actionClass} href={`/creators/games/new?edit=${row.id}`}>{lang?.creator_games_edit}</Link> : null}
            {canRevise && row.app_id ? <Link className={actionClass} href={`/apps/game/${row.app_id}`}>{lang?.apps_game_details}</Link> : null}
          </article>
        );
      })}
      {mine !== null && (before || nextBefore) ? (
        <div className="flex flex-wrap gap-3">
          {before ? <button className={actionClass} type="button" onClick={() => {
            setMine(null);
            setCursorHistory((stack) => stack.slice(0, -1));
          }}>{lang?.creator_games_newer_page}</button> : null}
          {nextBefore ? <button className={actionClass} type="button" onClick={() => {
            setMine(null);
            setCursorHistory((stack) => [...stack, nextBefore]);
          }}>{lang?.creator_games_older_page}</button> : null}
        </div>
      ) : null}
    </>
  );
}
