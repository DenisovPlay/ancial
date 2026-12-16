'use client';

import BrandLoader from '../components/brand-loader';
import ErrorState from '../components/error-state';
import { LoadingButton } from '../components/loading-button';

import { useEffect, useId, useState } from 'react';
import { AncialAPI } from '../lib/api-v2';
import { useAuth } from '../context/AuthContext';

type Review = {
  id: number;
  recommended: boolean;
  body: string;
  author_name: string;
  created_at: string;
  updated_at: string;
};

type ReviewPage = {
  summary: { count: number; positive_percent: number | null };
  reviews: Review[];
  next_before: number | null;
  can_review: boolean;
  mine: Review | null;
  moderated: boolean;
};

const REVIEW_LIMIT = 1200;
const labels = {
  ru: {
    title: 'Отзывы об игре', count: 'Отзывов', positive: 'рекомендуют игру',
    empty: 'Пока нет отзывов.', loading: 'Загрузка отзывов…', unavailable: 'Не удалось загрузить отзывы.',
    retry: 'Повторить', more: 'Ещё отзывы', recommend: 'Рекомендую', disapprove: 'Не рекомендую',
    choice: 'Твоя рекомендация', form: 'Твой отзыв', save: 'Опубликовать отзыв', update: 'Сохранить отзыв',
    remove: 'Удалить отзыв', cancel: 'Отмена', confirm: 'Да, удалить', deleteQuestion: 'Удалить твой отзыв?',
    needPlay: 'Запусти эту игру, чтобы оставить отзыв.', needSignIn: 'Войди, чтобы оставить отзыв после запуска игры.',
    moderated: 'Твой отзыв скрыт модерацией.', writeFailed: 'Не удалось обновить отзыв. Попробуй ещё раз.',
    saving: 'Сохранение…', writtenBy: 'Автор', publicNote: 'Текст и твой логин будут видны в карточке игры.',
  },
  en: {
    title: 'Game reviews', count: 'Reviews', positive: 'recommend this game',
    empty: 'No reviews yet.', loading: 'Loading reviews…', unavailable: 'Could not load reviews.',
    retry: 'Try again', more: 'More reviews', recommend: 'Recommended', disapprove: 'Not recommended',
    choice: 'Your recommendation', form: 'Your review', save: 'Post review', update: 'Save review',
    remove: 'Delete review', cancel: 'Cancel', confirm: 'Yes, delete', deleteQuestion: 'Delete your review?',
    needPlay: 'Launch this game before writing a review.', needSignIn: 'Sign in to review a game after launching it.',
    moderated: 'Your review was hidden by moderation.', writeFailed: 'Could not update your review. Try again.',
    saving: 'Saving…', writtenBy: 'Author', publicNote: 'Your review and username will be visible on this game’s page.',
  },
  be: {
    title: 'Водгукі аб гульні', count: 'Водгукаў', positive: 'рэкамендуюць гульню',
    empty: 'Пакуль няма водгукаў.', loading: 'Загрузка водгукаў…', unavailable: 'Не ўдалося загрузіць водгукі.',
    retry: 'Паўтарыць', more: 'Яшчэ водгукі', recommend: 'Рэкамендую', disapprove: 'Не рэкамендую',
    choice: 'Твая рэкамендацыя', form: 'Твой водгук', save: 'Апублікаваць водгук', update: 'Захаваць водгук',
    remove: 'Выдаліць водгук', cancel: 'Скасаваць', confirm: 'Так, выдаліць', deleteQuestion: 'Выдаліць твой водгук?',
    needPlay: 'Запусці гульню, каб пакінуць водгук.', needSignIn: 'Увайдзі, каб пакінуць водгук пасля запуску гульні.',
    moderated: 'Твой водгук схаваны мадэратарам.', writeFailed: 'Не ўдалося абнавіць водгук. Паспрабуй яшчэ раз.',
    saving: 'Захаванне…', writtenBy: 'Аўтар', publicNote: 'Тэкст і твой лагін будуць бачныя ў картцы гульні.',
  },
} as const;

const endpoint = '/apps/GameReviews.php';
const buttonClass = 'rounded-full border border-zinc-600/50 bg-zinc-800 px-3 py-1.5 text-sm font-medium hover:bg-zinc-700 disabled:opacity-50';

function readReviews(appId: number, before?: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ app_id: String(appId) });
  if (before) params.set('before', String(before));
  return AncialAPI.request<ReviewPage>(`${endpoint}?${params}`, { signal });
}

export default function GameReviews({ appId }: { appId: number }) {
  const { user, langCode, isLoading } = useAuth();
  if (isLoading) return null;
  const viewer = user?.id ?? 'guest';
  return <GameReviewsContent key={`${appId}:${viewer}`} appId={appId} copy={labels[langCode] ?? labels.ru} signedIn={Boolean(user)} />;
}

function GameReviewsContent({
  appId, copy, signedIn,
}: { appId: number; copy: typeof labels[keyof typeof labels]; signedIn: boolean }) {
  const titleId = useId();
  const formId = useId();
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);
  const [draft, setDraft] = useState('');
  const [recommended, setRecommended] = useState<boolean | null>(null);
  const [saving, setSaving] = useState<'save' | 'remove' | null>(null);
  const [paging, setPaging] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void readReviews(appId, undefined, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setPage(data);
      setDraft(data.mine?.body ?? '');
      setRecommended(data.mine?.recommended ?? null);
    }).catch(() => {
      if (!controller.signal.aborted) setReadFailed(true);
    });
    return () => controller.abort();
  }, [appId, reloadCounter]);

  const loadMore = async () => {
    if (!page?.next_before || paging || saving) return;
    setPaging(true);
    setActionError('');
    try {
      const more = await readReviews(appId, page.next_before);
      setPage(current => current ? { ...current, next_before: more.next_before, reviews: [...current.reviews, ...more.reviews] } : current);
    } catch {
      setActionError(copy.unavailable);
    } finally {
      setPaging(false);
    }
  };

  const update = async (action: 'save' | 'remove') => {
    if (!page?.can_review || !signedIn || paging || saving) return;
    if (action === 'save' && (recommended === null || !draft.trim())) return;
    setSaving(action);
    setActionError('');
    try {
      const data = await AncialAPI.request<ReviewPage>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'save'
          ? { app_id: appId, action, recommended, body: draft }
          : { app_id: appId, action }),
      });
      setPage(data);
      setDraft(data.mine?.body ?? '');
      setRecommended(data.mine?.recommended ?? null);
      setConfirmDelete(false);
    } catch {
      setActionError(copy.writeFailed);
    } finally {
      setSaving(null);
    }
  };

  return (
    <section aria-labelledby={titleId} className="mx-3 mt-4 space-y-3 border-t border-zinc-700 pt-4">
      <h3 id={titleId} className="text-xl font-semibold text-white">{copy.title}</h3>
      {!page && (readFailed ? (
        <ErrorState variant="inline" title={copy.unavailable} retryLabel={copy.retry} onRetry={() => { setReadFailed(false); setReloadCounter(n => n + 1); }} />
      ) : <BrandLoader size="sm" />)}
      {page && (
        <>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-zinc-300" aria-live="polite">
            {page.summary.positive_percent !== null && <span className="font-semibold text-white">{page.summary.positive_percent}% {copy.positive}</span>}
            <span>{copy.count}: {page.summary.count}</span>
          </p>
          {page.can_review && signedIn ? (
            <form className="space-y-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/60 p-3" onSubmit={event => { event.preventDefault(); void update('save'); }}>
              <fieldset disabled={Boolean(saving)} className="flex flex-wrap gap-3 text-sm text-zinc-200">
                <legend className="mb-3">{copy.choice}</legend>
                {[true, false].map(choice => (
                  <label key={String(choice)} className="flex cursor-pointer items-center gap-3">
                    <input type="radio" name={formId} checked={recommended === choice} onChange={() => setRecommended(choice)} />
                    {choice ? copy.recommend : copy.disapprove}
                  </label>
                ))}
              </fieldset>
              <label className="block pl-4 text-sm text-zinc-400" htmlFor={formId}>{copy.form}</label>
              <textarea id={formId} className="block w-full resize-y rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3 text-sm text-white"
                maxLength={REVIEW_LIMIT} rows={3} value={draft} disabled={Boolean(saving)} onChange={event => setDraft(event.target.value)} />
              <p className="text-xs text-zinc-400">{copy.publicNote}</p>
              <div className="flex flex-wrap gap-3">
                <LoadingButton type="submit" loading={saving === 'save'} loadingText={copy.saving} className="cursor-pointer rounded-full border border-zinc-600/30 bg-purple-700 px-4 py-2 text-sm transition duration-300 hover:bg-purple-800 active:scale-95 disabled:opacity-50" disabled={Boolean(saving) || paging || !draft.trim() || recommended === null}>
                  {page.mine ? copy.update : copy.save}
                </LoadingButton>
                {page.mine && !confirmDelete && (
                  <button type="button" className={buttonClass} disabled={Boolean(saving)} onClick={() => setConfirmDelete(true)}>{copy.remove}</button>
                )}
              </div>
              {confirmDelete && (
                <div className="flex flex-wrap items-center gap-3 text-sm" role="group" aria-label={copy.deleteQuestion}>
                  <span>{copy.deleteQuestion}</span>
                  <LoadingButton type="button" className={buttonClass} loading={saving === 'remove'} disabled={Boolean(saving) || paging} onClick={() => void update('remove')}>{copy.confirm}</LoadingButton>
                  <button type="button" className={buttonClass} disabled={Boolean(saving)} onClick={() => setConfirmDelete(false)}>{copy.cancel}</button>
                </div>
              )}
            </form>
          ) : <p className="text-sm text-zinc-400">{page.moderated ? copy.moderated : signedIn ? copy.needPlay : copy.needSignIn}</p>}

          {actionError && <p role="alert" className="text-sm text-red-300">{actionError}</p>}
          {page.reviews.length === 0 && <p className="text-sm text-zinc-300">{copy.empty}</p>}
          <ul className="space-y-2">
            {page.reviews.map(review => (
              <li key={review.id} className="space-y-1 rounded-2xl border border-zinc-700/70 bg-zinc-900 p-3">
                <p className={review.recommended ? 'text-sm font-semibold text-green-300' : 'text-sm font-semibold text-red-300'}>
                  {review.recommended ? copy.recommend : copy.disapprove}
                </p>
                <div className="flex flex-wrap gap-3 break-all text-xs text-zinc-400">
                  <span>{copy.writtenBy}: {review.author_name}</span>
                  <time dateTime={review.created_at.slice(0, 10)}>{review.created_at.slice(0, 10)}</time>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm text-zinc-100">{review.body}</p>
              </li>
            ))}
          </ul>
          {!!page.next_before && <LoadingButton type="button" className={buttonClass} loading={paging} loadingText={copy.loading} disabled={Boolean(saving)} onClick={() => void loadMore()}>{copy.more}</LoadingButton>}
        </>
      )}
    </section>
  );
}
