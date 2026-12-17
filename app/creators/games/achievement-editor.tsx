'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { creatorFormGrid, creatorPageHeading, settingsArea, settingsLabel as label, settingsPill as pill, settingsField as field } from '../account-form-style';
import { publishClass } from './game-image-picker';
import ErrorState from '../../components/error-state';
import { SkeletonFields } from '../../components/skeletons';
import { LoadingButton } from '../../components/loading-button';
import { useAuth } from '../../context/AuthContext';
import { AncialAPI, AncialAPIError, getApiMessage } from '../../lib/api-v2';

type Row = { id: number; app_id: number; title: string; achievement_key: string; status: 'pending' | 'approved' | 'rejected'; review_note: string | null };
type Result = { games: { app_id: number; title: string }[]; requests: Row[] };
const endpoint = '/apps/CreatorGames.php';
const load = () => AncialAPI.request<Result>(endpoint + '?view=achievements', { cache: 'no-store' });
export default function AchievementEditor({ mode = 'list' }: { mode?: 'list' | 'create' }) {
  const { lang } = useAuth();
  const [data, setData] = useState<Result>();
  const [draft, setDraft] = useState({ app_id: '', key: '', title: '', description: '' });
  const [failure, setFailure] = useState<string>();
  const [attempt, retry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const alive = useRef(false);
  useEffect(() => {
    let current = true;
    alive.current = true;
    load().then((result) => { if (current) setData(result); })
      .catch((error: unknown) => { if (current) setFailure(error instanceof AncialAPIError ? error.message : "somethingwrong"); });
    return () => { current = false; alive.current = false; };
  }, [attempt]);
  const update = (key: keyof typeof draft, value: string) => {
    setDraft((old) => ({ ...old, [key]: value }));
    setSaved(false);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !draft.app_id) return;
    setSaving(true);
    setFailure(undefined);
    try {
      await AncialAPI.request(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, action: 'submit_achievement' }),
      });
      if (!alive.current) return;
      setSaved(true);
      setDraft((previous) => ({ ...previous, key: '', title: '', description: '' }));
      const fresh = await load();
      if (alive.current) setData(fresh);
    } catch (error) { if (alive.current) setFailure(error instanceof AncialAPIError ? error.message : "somethingwrong"); }
    finally { if (alive.current) setSaving(false); }
  };
  return <section className="flex flex-col gap-3" aria-labelledby="achievement-editor-title">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="achievement-editor-title" className={creatorPageHeading}>
        {mode === 'create' ? lang?.creator_achievement_name_short || 'Достижение' : lang?.creator_achievement_title || 'Достижения'}
      </h1>
      {mode === 'list' && Boolean(data?.games.length) ? (
        <Link href="/creators/games/achievements/new" className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black duration-300 hover:bg-zinc-200 active:scale-95">{lang?.create || 'Создать'}</Link>
      ) : null}
    </header>
    {!data && failure ? <ErrorState variant="inline" onRetry={() => { setFailure(undefined); retry((n) => n + 1); }} /> : null}
    {data && failure ? <p role="alert" className="text-sm text-red-300">{getApiMessage(failure, lang, lang?.somethingwrong)}</p> : null}
    {!data && !failure ? <SkeletonFields fields={4} /> : null}
    {data?.games.length === 0 ? <p className="text-sm text-zinc-400">{lang?.creator_achievement_no_games}</p> : null}
    {mode === 'create' && data && data.games.length > 0 ? <form onSubmit={submit} className="flex flex-col gap-3">
      <fieldset disabled={saving} className={creatorFormGrid}>
        <div className="flex min-w-0 flex-col">
          <label htmlFor="achievement-game" className={label}>{lang?.creator_achievement_game}</label>
          <div className={pill}><select id="achievement-game" required value={draft.app_id} onChange={(e) => update('app_id', e.target.value)} className={field}>
            <option value="">{lang?.creator_achievement_choose_game}</option>
            {data.games.map((game) => <option key={game.app_id} value={game.app_id}>{game.title}</option>)}
          </select></div>
        </div>
        <div className="flex min-w-0 flex-col">
          <label htmlFor="achievement-key" className={label}>{lang?.creator_achievement_key}</label>
          <div className={pill}><input id="achievement-key" required autoComplete="off" maxLength={32} pattern={String.raw`[a-z0-9][a-z0-9_\-]{0,31}`} aria-describedby="achievement-key-help" value={draft.key} onChange={(e) => update('key', e.target.value)} className={field} /></div>
          <p id="achievement-key-help" className="px-4 text-sm text-zinc-400">{lang?.creator_achievement_key_help}</p>
        </div>
        <div className="flex flex-col sm:col-span-2">
          <label htmlFor="achievement-name" className={label}>{lang?.creator_achievement_name}</label>
          <div className={pill}><input id="achievement-name" required maxLength={80} value={draft.title} onChange={(e) => update('title', e.target.value)} className={field} /></div>
        </div>
        <div className="flex flex-col sm:col-span-2">
          <label htmlFor="achievement-description" className={label}>{lang?.creator_achievement_description}</label>
          <textarea id="achievement-description" maxLength={240} rows={3} value={draft.description} onChange={(e) => update('description', e.target.value)} className={`${settingsArea} -mt-2`} />
        </div>
      </fieldset>
      <p className="rounded-3xl border border-zinc-600/30 bg-zinc-900/60 p-3 text-xs text-zinc-400">{lang?.creator_achievement_help}</p>
      <LoadingButton type="submit" disabled={!draft.app_id || !draft.key || !draft.title.trim()} loading={saving} success={saved}
        loadingText={lang?.saving} successText={lang?.creator_achievement_sent}
        className={publishClass}>
        {lang?.creator_games_send}
      </LoadingButton>
      <p className="sr-only" role="status">{saved ? lang?.creator_achievement_sent : ''}</p>
    </form> : null}
    {mode === 'list' && data?.requests.length ? <ul className="space-y-3">
      {data.requests.map((row) => <li key={row.id} className="break-words rounded-3xl border border-zinc-600/30 p-3">
        <h3 className="font-semibold">{row.title} · <code>{row.achievement_key}</code></h3>
        <p className="text-sm text-zinc-300">{data.games.find((game) => game.app_id === row.app_id)?.title} · {
          { pending: lang?.creator_games_pending, approved: lang?.creator_games_approved, rejected: lang?.creator_games_rejected }[row.status]
        }</p>
        {row.review_note ? <p className="text-sm text-zinc-300">{row.review_note}</p> : null}
      </li>)}
    </ul> : null}
    {mode === 'list' && data && data.games.length > 0 && data.requests.length === 0 ? <p className="rounded-3xl border border-zinc-600/30 px-3 py-6 text-center text-sm text-zinc-400">{lang?.empty || 'Пусто'}</p> : null}
  </section>;
}
