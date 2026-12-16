'use client';

import Link from 'next/link';
import { LoadingButton } from '../../components/loading-button';
import { settingsArea, settingsField, settingsLabel, settingsPill, settingsPrimary } from '../account-form-style';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { APP_CATEGORIES, appCategoryLabel, type AppCategorySlug } from '../../apps/app-categories';
import { useAuth } from '../../context/AuthContext';
import AppImage from '../../components/app-image';
import BrandLoader from '../../components/brand-loader';
import { getApiMessage } from '../../lib/api-v2';
import { uploadImageDetailed } from '../../lib/upload';
import { creatorGamesApi, type CreatorGameSubmission } from '../creator-games-api';

const AchievementEditor = dynamic(() => import('./achievement-editor'));
const DeveloperEditor = dynamic(() => import('./developer-editor'), { loading: () => <BrandLoader size="sm" /> });

const actionClass = 'cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-purple-400 disabled:cursor-not-allowed disabled:opacity-50';
const mutedClass = 'text-sm text-zinc-300';

type Draft = {
  appId: number | null;
  coverId: number | null;
  cover: string;
  title: string;
  description: string;
  genre: AppCategorySlug;
  launchUrl: string;
};

const emptyDraft: Draft = { appId: null, coverId: null, cover: '', title: '', description: '', genre: 'adventures', launchUrl: '' };

export default function CreatorGamesContent() {
  const { isAuthenticated, isLoading, lang, user } = useAuth();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-3 text-white">
      <Link href="/creators" className="w-fit rounded-full border border-zinc-600/30 px-4 py-2 hover:bg-zinc-800">
        {lang?.creator_hub_title || 'Центр авторов'}
      </Link>
      <div>
        <h1 className="text-3xl font-extralight">{lang?.creator_games_title || 'Публикация игр'}</h1>
        <p className={mutedClass}>{lang?.creator_games_intro || 'Предложите браузерную игру для каталога ZYNT.'}</p>
      </div>
      {isLoading ? <BrandLoader size="sm" /> : isAuthenticated && user?.id ? (
        <CreatorGamesDashboard key={String(user.id)} />
      ) : (
        <Link href="/login?backurl=%2Fcreators%2Fgames" className={actionClass}>{lang?.creator_games_login || 'Войти, чтобы подать заявку'}</Link>
      )}
    </main>
  );
}

function CreatorGamesDashboard() {
  const { lang } = useAuth();
  const [editingPage, setEditingPage] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [mine, setMine] = useState<CreatorGameSubmission[] | null>(null);
  const [cursorHistory, setCursorHistory] = useState<number[]>([]);
  const before = cursorHistory.at(-1);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [phase, setPhase] = useState<'upload' | 'submit' | null>(null);
  const pending = phase !== null;
  const [failure, setFailure] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const inFlight = useRef(false);
  const coverInput = useRef<HTMLInputElement | null>(null);
  const showError = (error: unknown) => setFailure(error instanceof Error ? error.message : 'errorhappend');

  useEffect(() => {
    let current = true;
    void (before ? creatorGamesApi.list(before) : creatorGamesApi.list()).then((result) => {
      if (!current) return;
      setMine(result.submissions);
      setNextBefore(result.next_before ?? null);
    }).catch((error: unknown) => {
      if (!current) return;
      setMine((value) => value ?? []);
      setNextBefore(null);
      setFailure(error instanceof Error ? error.message : 'errorhappend');
    });
    return () => { current = false; };
  }, [before, refresh]);

  const resetDraft = () => {
    setDraft(emptyDraft);
    setCoverFile(null);
    if (coverInput.current) coverInput.current.value = '';
  };

  const startRevision = (submission: CreatorGameSubmission) => {
    setDraft({
      appId: submission.app_id, title: submission.title, description: submission.description,
      coverId: submission.cover_media_id, cover: submission.cover, genre: submission.genre, launchUrl: submission.launch_url,
    });
    setCoverFile(null);
    if (coverInput.current) coverInput.current.value = '';
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setPhase(coverFile ? 'upload' : 'submit');
    setFailure(null);
    setSuccess(false);
    void (async () => {
      try {
        const upload = coverFile ? await uploadImageDetailed(coverFile, { type: 'cover', targetType: 'creator_game' }) : null;
        const coverId = upload?.media_id ?? draft.coverId;
        if (!coverId) throw new Error('invalid_image');
        setPhase('submit');
        await creatorGamesApi.change({
          action: 'submit', app_id: draft.appId, title: draft.title, description: draft.description,
          genre: draft.genre, launch_url: draft.launchUrl, cover_media_id: coverId,
        });
        resetDraft();
        setSuccess(true);
        setCursorHistory([]);
        setNextBefore(null);
        setMine(null);
        setRefresh((value) => value + 1);
      } catch (error) {
        showError(error);
      } finally {
        inFlight.current = false;
        setPhase(null);
      }
    })();
  };

  const statusLabel = (status: CreatorGameSubmission['status']) => ({
    pending: lang?.creator_games_pending || 'На проверке',
    approved: lang?.creator_games_approved || 'Одобрено',
    rejected: lang?.creator_games_rejected || 'Отклонено',
  })[status];
  const pendingAppIds = new Set(mine?.filter((item) => item.status === 'pending').map((item) => item.app_id));

  return (
    <>
      <section className="rounded-3xl border border-zinc-600/30 p-3">
        <button type="button" className={actionClass} aria-expanded={editingPage} onClick={() => setEditingPage(!editingPage)}>
          {lang?.developer_page_title}
        </button>
        {editingPage && <DeveloperEditor />}
      </section>
      {failure ? <p role="alert" className="text-red-300">{getApiMessage(failure, lang, lang?.somethingwrong || 'Не удалось сохранить или загрузить данные')}</p> : null}
      {success ? <p role="status" className="text-emerald-300">{lang?.creator_games_submitted || 'Заявка отправлена на проверку'}</p> : null}
      <section className="rounded-3xl border border-zinc-600/30 bg-zinc-900/50 p-3">
        <h2 className="text-xl font-semibold">{draft.appId ? (lang?.creator_games_revision || 'Отправить новую версию') : (lang?.creator_games_submit || 'Новая заявка')}</h2>
        <p className={mutedClass}>{lang?.creator_games_public_url_help || 'Укажите HTTPS-ссылку на уже опубликованную игру, не на репозиторий. Ссылка станет общедоступной после проверки.'}</p>
        <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
          <label className="flex flex-col"><span className={settingsLabel}>{lang?.creator_games_name || 'Название игры'}</span>
              <span className={settingsPill}><input className={settingsField} required maxLength={100} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></span>
            </label>
          <label className="flex flex-col"><span className={settingsLabel}>{lang?.creator_games_link || 'HTTPS-ссылка на игру'}</span>
              <span className={settingsPill}><input className={settingsField} type="url" required maxLength={2048} pattern="https://.+" value={draft.launchUrl} onChange={(event) => setDraft({ ...draft, launchUrl: event.target.value })} /></span>
            </label>
          <label className="flex flex-col"><span className={settingsLabel}>{lang?.creator_games_genre || 'Категория'}</span>
              <span className={settingsPill}><select className={settingsField} value={draft.genre} onChange={(event) => setDraft({ ...draft, genre: event.target.value as AppCategorySlug })}>
              {APP_CATEGORIES.map((category) => <option key={category.slug} value={category.slug}>{appCategoryLabel(category, lang)}</option>)}
            </select></span>
            </label>
          <label className="flex flex-col gap-3">
            <span className={settingsLabel}>{lang?.creator_games_description || 'Описание'}</span>
            <textarea className={settingsArea} maxLength={1000} rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </label>
          {draft.cover && !coverFile ? <AppImage src={draft.cover} alt="" width={100} height={128} className="h-24 w-auto rounded-3xl" /> : null}
          <label className="flex flex-col gap-3">
            <span className={settingsLabel}>{lang?.creator_games_cover || 'Обложка'}</span>
            <input ref={coverInput} key={draft.coverId ?? draft.appId ?? 0} className="w-full cursor-pointer text-sm file:cursor-pointer file:rounded-full file:bg-zinc-800 file:px-3 file:py-2 file:text-white" type="file" accept="image/*" required={!draft.coverId} onChange={(event) => setCoverFile(event.target.files?.[0] ?? null)} />
          </label>
          <div className="flex flex-wrap gap-3">
            <LoadingButton type="submit" className={settingsPrimary} loading={pending} success={success} loadingText={phase === 'upload' ? lang?.uploading : lang?.saving} successText={lang?.creator_games_submitted}>{lang?.creator_games_send || 'Отправить на проверку'}</LoadingButton>
            {draft.appId || draft.coverId ? <button type="button" className={actionClass} onClick={resetDraft} disabled={pending}>{lang?.cancel || 'Отмена'}</button> : null}
          </div>
        </form>
      </section>

      <AchievementEditor />

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{lang?.creator_games_my || 'Мои заявки'}</h2>
        {mine === null ? <BrandLoader size="sm" /> : mine.length === 0 ? <p className={mutedClass}>{lang?.creator_games_no_submissions || 'Заявок пока нет'}</p> : null}
        {mine?.map((row) => {
          const canRevise = row.can_revise === true;
          const canRetry = row.status === 'rejected' && (row.app_id === null || !pendingAppIds.has(row.app_id));
          return (
            <article key={row.id} className="flex flex-wrap items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
              <AppImage src={row.cover} alt="" width={56} height={72} className="h-auto w-14 shrink-0 rounded-3xl" />
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-semibold">{row.title}</h3>
                <p className={mutedClass}>{statusLabel(row.status)}</p>
                {row.review_note ? <p className={mutedClass}>{row.review_note}</p> : null}
              </div>
              {canRevise || canRetry ? (
                <button type="button" className={actionClass} disabled={pending} onClick={() => startRevision(row)}>{lang?.creator_games_edit || 'Изменить заявку'}</button>
              ) : null}
              {canRevise && row.app_id ? <Link className={actionClass} href={`/apps/game/${row.app_id}`}>{lang?.apps_game_details || 'Об игре'}</Link> : null}
            </article>
          );
        })}
        {mine !== null && (before || nextBefore) ? (
          <div className="flex flex-wrap gap-3">
            {before ? <button className={actionClass} type="button" disabled={pending} onClick={() => {
              setMine(null);
              setCursorHistory((stack) => stack.slice(0, -1));
            }}>{lang?.creator_games_newer_page}</button> : null}
            {nextBefore ? <button className={actionClass} type="button" disabled={pending} onClick={() => {
              setMine(null);
              setCursorHistory((stack) => [...stack, nextBefore]);
            }}>{lang?.creator_games_older_page}</button> : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
