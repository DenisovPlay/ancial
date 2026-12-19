'use client';

import ErrorState from '../components/error-state';
import { LoadingButton } from '../components/loading-button';
import AppImage from '../components/app-image';
import CommentComposer from '../components/comment-composer';
import { Dropdown } from '../components/navigation';
import { DropdownIconActions } from '../components/dropdown-icon-actions';
import ReportModal from '../components/report-modal';
import Icon from '../components/svg-icon';
import { useLoadMoreObserver } from '../hooks/use-load-more-observer';
import { normalizeAvatarUrl } from '../lib/avatar';
import { formatRelativeTime } from '../lib/time';
import { cn } from '../lib/cn';
import { useNotification } from '../context/NotificationContext';

import { useLayoutEffect, useId, useRef, useState } from 'react';
import { cache } from '../lib/cache';
import { REVIEW_CACHE, shouldDiscardGameSnapshot } from './game-view-cache';
import { AncialAPI } from '../lib/api-v2';
import { useAuth } from '../context/AuthContext';

type Review = {
  id: number;
  recommended: boolean;
  body: string;
  author_name: string;
  author_img?: string;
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

interface ReviewLabels {
  title: string;
  loading: string;
  unavailable: string;
  retry: string;
  more: string;
  recommend: string;
  disapprove: string;
  choice: string;
  form: string;
  save: string;
  update: string;
  remove: string;
  cancel: string;
  confirm: string;
  deleteQuestion: string;
  writeFailed: string;
  empty: string;
  emptyDesc: string;
}

function getReviewLabels(lang: Record<string, string> | null | undefined): ReviewLabels {
  return {
    title: lang?.apps_reviews_title || 'Отзывы об игре',
    loading: lang?.apps_reviews_loading || 'Загрузка отзывов…',
    unavailable: lang?.apps_reviews_unavailable || 'Не удалось загрузить отзывы.',
    retry: lang?.apps_reviews_retry || 'Повторить',
    more: lang?.apps_reviews_more || 'Ещё отзывы',
    recommend: lang?.apps_reviews_recommend || 'Рекомендую',
    disapprove: lang?.apps_reviews_disapprove || 'Не рекомендую',
    choice: lang?.apps_reviews_choice || 'Твоя рекомендация',
    form: lang?.apps_reviews_form || 'Твой отзыв',
    save: lang?.apps_reviews_save || 'Опубликовать отзыв',
    update: lang?.apps_reviews_update || 'Сохранить отзыв',
    remove: lang?.apps_reviews_remove || 'Удалить отзыв',
    cancel: lang?.apps_reviews_cancel || 'Отмена',
    confirm: lang?.apps_reviews_confirm || 'Да, удалить',
    deleteQuestion: lang?.apps_reviews_delete_question || 'Удалить твой отзыв?',
    writeFailed: lang?.apps_reviews_write_failed || 'Не удалось обновить отзыв. Попробуй ещё раз.',
    empty: lang?.apps_reviews_empty || 'Отзывов пока нет',
    emptyDesc: lang?.apps_reviews_empty_desc || 'Будь первым, кто поделится впечатлением об игре.',
  };
}

const endpoint = '/apps/GameReviews.php';
const buttonClass = 'w-fit cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2 text-sm font-medium transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95 disabled:opacity-50';

function postReview<T>(payload: Record<string, unknown>, signal: AbortSignal) {
  return AncialAPI.request<T>(endpoint, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

function readReviews(appId: number, before?: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ app_id: String(appId) });
  if (before) params.set('before', String(before));
  return AncialAPI.request<ReviewPage>(`${endpoint}?${params}`, { signal, cache: 'no-store' });
}

const reviewSectionClass = 'mx-3 mt-3 flex flex-col gap-3';
const reviewCardClass = 'flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/50 p-3 shadow';

function GameReviewRowsSkeleton({ label, count = 2 }: { label: string; count?: number }) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col gap-3">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className={`${reviewCardClass} motion-safe:animate-pulse`}>
          <div className="flex items-center gap-3">
            <div className="size-10 shrink-0 rounded-3xl bg-zinc-700" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="h-4 w-24 rounded-full bg-zinc-700" />
              <div className="h-3 w-16 rounded-full bg-zinc-700" />
            </div>
          </div>
          <div className="h-4 w-2/3 rounded-full bg-zinc-700" />
        </div>
      ))}
    </div>
  );
}

function RecommendationIcon({ recommended, compact = false }: { recommended: boolean; compact?: boolean }) {
  // Rotate the existing thumbs-down artwork to keep both icons the same style.
  return <Icon name="IC-dislike" className={cn(compact ? 'size-4' : 'size-5', 'fill-current', recommended && 'rotate-180')} />;
}

export default function GameReviews({ appId }: { appId: number }) {
  const { user, lang, isLoading, isAuthenticated } = useAuth();
  const copy = getReviewLabels(lang);
  if (isLoading && !isAuthenticated) return null;
  if (isLoading || (isAuthenticated && !user?.id)) return (
    <section aria-busy="true" className={reviewSectionClass}>
      <h3 className="text-xl font-semibold text-white">{copy.title}</h3>
      <GameReviewRowsSkeleton label={copy.loading} />
    </section>
  );
  const accountId = isAuthenticated ? user?.id : undefined;
  const viewer = accountId ?? 'guest';
  const cacheKey = `${viewer}:${appId}`;
  return <GameReviewsContent key={cacheKey} cacheKey={cacheKey} appId={appId} copy={copy} signedIn={Boolean(accountId)} />;
}

function GameReviewsContent({
  appId, cacheKey, copy, signedIn,
}: { appId: number; cacheKey: string; copy: ReviewLabels; signedIn: boolean }) {
  const titleId = useId();
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const paginationRef = useRef<HTMLDivElement>(null);
  const pagingLock = useRef(false);
  const postingLock = useRef(false);
  const reportLock = useRef(false);
  const viewAbortRef = useRef<AbortController | null>(null);
  const pageAbortRef = useRef<AbortController | null>(null);
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [fresh, setFresh] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const [reloadCounter, setReloadCounter] = useState(0);
  const [draft, setDraft] = useState('');
  const [recommended, setRecommended] = useState<boolean | null>(null);
  const [saving, setSaving] = useState<'save' | 'remove' | null>(null);
  const [paging, setPaging] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pagingFailed, setPagingFailed] = useState(false);
  const [reportTarget, setReportTarget] = useState<number | null>(null);
  const [reported, setReported] = useState(() => new Set<number>());
  const scrollSupported = typeof IntersectionObserver !== 'undefined';
  const canWrite = Boolean(fresh && signedIn && page?.can_review);
  const composerActive = canWrite && (!page?.mine || editing);
  const recommendsLabel = [copy.recommend, copy.disapprove];

  useLayoutEffect(() => {
    const controller = new AbortController();
    viewAbortRef.current = controller;
    if (reloadCounter === 0) {
      const previous = cache.get<ReviewPage>(cacheKey, REVIEW_CACHE);
      // Hydrate before the first paint. The cache does not grant any write permissions.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Read the browser-only cache before the first paint.
      if (Array.isArray(previous?.reviews) && typeof previous.summary?.count === 'number') setPage(previous);
    }
    void readReviews(appId, undefined, controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setPage(data);
      setFresh(true);
      cache.set(cacheKey, { ...data, can_review: false }, REVIEW_CACHE);
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (shouldDiscardGameSnapshot(error)) {
        cache.remove(cacheKey, REVIEW_CACHE);
        setPage(null);
      }
      setReadFailed(true);
    });
    return () => {
      controller.abort();
      pageAbortRef.current?.abort();
    };
  }, [appId, cacheKey, reloadCounter]);

  const loadMore = async () => {
    if (!fresh || !page?.next_before || pagingLock.current || postingLock.current) return;
    pagingLock.current = true;
    const controller = new AbortController();
    pageAbortRef.current = controller;
    setPaging(true);
    setPagingFailed(false);
    try {
      const more = await readReviews(appId, page.next_before, controller.signal);
      if (controller.signal.aborted) return;
      setPage(current => current ? {
        ...current,
        next_before: more.next_before === page.next_before ? null : more.next_before,
        reviews: [...new Map([...current.reviews, ...more.reviews].map(review => [review.id, review])).values()],
      } : current);
    } catch {
      if (!controller.signal.aborted) setPagingFailed(true);
    } finally {
      pagingLock.current = false;
      if (!controller.signal.aborted) setPaging(false);
    }
  };

  useLoadMoreObserver(paginationRef, () => {
    if (!pagingFailed && !paging && !saving) void loadMore();
  }, [fresh, page?.next_before, pagingFailed, paging, saving]);

  const update = async (action: 'save' | 'remove') => {
    const signal = viewAbortRef.current?.signal;
    if (!signal || signal.aborted || !canWrite || pagingLock.current || postingLock.current) return false;
    if (action === 'save' && (!composerActive || recommended === null || !draft.trim())) return false;
    if (action === 'remove' && !page?.mine) return false;
    postingLock.current = true;
    setSaving(action);
    setActionError('');
    cache.remove(cacheKey, REVIEW_CACHE);
    try {
      const data = await postReview<ReviewPage>(action === 'save'
        ? { app_id: appId, action, recommended, body: draft }
        : { app_id: appId, action }, signal);
      if (signal.aborted) return false;
      cache.set(cacheKey, { ...data, can_review: false }, REVIEW_CACHE);
      setPage(data);
      setDraft('');
      setRecommended(null);
      setEditing(false);
      setConfirmDelete(false);
      setPagingFailed(false);
      return true;
    } catch {
      if (!signal.aborted) setActionError(copy.writeFailed);
      return false;
    } finally {
      postingLock.current = false;
      if (!signal.aborted) setSaving(null);
    }
  };

  const startEditing = () => {
    if (!page?.mine) return;
    setDraft(page.mine.body);
    setRecommended(page.mine.recommended);
    setConfirmDelete(false);
    setActionError('');
    setEditing(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const cancelEditing = () => {
    setEditing(false);
    setDraft('');
    setRecommended(null);
    setActionError('');
  };

  const submitReport = async (reason: string) => {
    const signal = viewAbortRef.current?.signal;
    if (!signal || signal.aborted || !fresh || !signedIn || reportTarget === null || reportLock.current) return;
    const id = reportTarget;
    reportLock.current = true;
    try {
      await postReview({ app_id: appId, action: 'report', review_id: id, reason }, signal);
      if (signal.aborted) return;
      setReported(current => new Set(current).add(id));
      setReportTarget(null);
      showNote({ content: lang?.report_sent || 'Жалоба отправлена', type: 'success', time: 4 });
    } catch {
      if (!signal.aborted) showNote({ content: lang?.somethingwrong || copy.writeFailed, type: 'error', time: 4 });
    } finally {
      reportLock.current = false;
    }
  };

  const reportReasons = [
    { value: 'spam', label: lang?.report_spam || 'Спам' },
    { value: 'fraud', label: lang?.report_fraud || 'Обман' },
    { value: 'violence', label: lang?.report_violence || 'Насилие и вражда' },
    { value: 'illegal', label: lang?.report_illegal_item || 'Запрещённый товар' },
    { value: 'explicit', label: lang?.report_explicit || 'Откровенный контент' },
    { value: 'copyright', label: lang?.report_copyright || 'Нарушение интеллектуальных прав' },
  ];
  const reviews = page?.mine
    ? [page.mine, ...page.reviews.filter(review => review.id !== page.mine?.id)]
    : (page?.reviews ?? []);

  if (!signedIn && !readFailed && !page?.summary.count && reviews.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className={reviewSectionClass}>
      <h3 id={titleId} className="text-xl font-semibold text-white">
        {copy.title}{page ? ` (${page.summary.count})` : ''}
      </h3>

      {signedIn && (!page?.mine || editing) ? (
        <CommentComposer
          inputRef={inputRef}
          value={draft}
          onChange={setDraft}
          onSubmit={() => update('save')}
          placeholder={copy.form}
          sendLabel={editing ? copy.update : copy.save}
          maxLength={REVIEW_LIMIT}
          disabled={!composerActive || Boolean(saving)}
          submitDisabled={recommended === null || Boolean(saving) || paging}
          textOnly
          inlineActions={composerActive ? (
            <div role="group" aria-label={copy.choice} className="relative z-[1] mb-px flex shrink-0 items-center gap-0.5 sm:gap-1">
              {[true, false].map((choice, index) => (
                <button
                  key={String(choice)}
                  type="button"
                  aria-label={recommendsLabel[index]}
                  title={recommendsLabel[index]}
                  aria-pressed={recommended === choice}
                  disabled={Boolean(saving)}
                  onClick={() => setRecommended(choice)}
                  className={cn(
                    'flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-300 hover:bg-zinc-700 active:scale-95 disabled:cursor-not-allowed',
                    recommended === choice
                      ? (choice ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300')
                      : 'text-zinc-400 hover:text-white',
                  )}
                >
                  <RecommendationIcon recommended={choice} />
                </button>
              ))}
              {editing ? (
                <button type="button" aria-label={copy.cancel} title={copy.cancel}
                  className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition-colors duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed"
                  disabled={Boolean(saving)} onClick={cancelEditing}>
                  <Icon name="IC-times" className="size-5 fill-current" />
                </button>
              ) : null}
            </div>
          ) : null}
        />
      ) : null}

      {readFailed ? (
        <ErrorState variant="inline" title={copy.unavailable} retryLabel={copy.retry} onRetry={() => { setReadFailed(false); setReloadCounter(n => n + 1); }} />
      ) : !page ? <GameReviewRowsSkeleton label={copy.loading} /> : null}

      {actionError ? <ErrorState variant="inline" title={actionError} /> : null}
      {reviews.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {reviews.map(review => {
            const own = review.id === page?.mine?.id;
            const canReport = fresh && signedIn && !own && !reported.has(review.id);
            return (
              <li key={review.id} className={reviewCardClass}>
                <div className="flex min-w-0 items-center gap-3">
                  <AppImage width={40} height={40} src={normalizeAvatarUrl(review.author_img)} fallbackSrc="/img/placeholders/user.png" alt="" className="h-10 w-10 shrink-0 rounded-3xl object-cover" />
                  <div className="flex min-w-0 grow flex-col">
                    <span className="break-words text-sm font-medium text-zinc-200 lg:text-base">{review.author_name}</span>
                    <time className="text-xs text-zinc-300" dateTime={review.created_at.replace(' ', 'T')}>
                      {formatRelativeTime(review.created_at, lang, review.created_at)}
                      {review.updated_at !== review.created_at ? <span className="text-zinc-500"> · {lang?.comment_edited || 'изменено'}</span> : null}
                    </time>
                  </div>
                  {own && canWrite ? (
                    <Dropdown triggerSize="sm" triggerIcon="IC-more" triggerAriaLabel={copy.form} position="left" align="start" triggerClassName="hover:bg-zinc-700/50">
                      <DropdownIconActions actions={[
                        { key: 'edit', icon: 'IC-edit', label: lang?.comment_edit || copy.update, onClick: startEditing },
                        { key: 'delete', icon: 'IC-times', label: lang?.delete || copy.remove, onClick: () => { setActionError(''); setConfirmDelete(true); }, danger: true },
                      ]} />
                    </Dropdown>
                  ) : canReport ? (
                    <button type="button" onClick={() => setReportTarget(review.id)} aria-label={lang?.report || 'Пожаловаться'} data-tip={lang?.report || 'Пожаловаться'} className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/50 active:scale-95">
                      <Icon name="IC-report" className="h-5 w-5 fill-white" />
                    </button>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm text-zinc-100 lg:text-base">{review.body}</p>
                <span className={cn('inline-flex items-center gap-3 text-sm font-medium', review.recommended ? 'text-emerald-300' : 'text-red-300')}>
                  <RecommendationIcon recommended={review.recommended} compact />
                  {review.recommended ? copy.recommend : copy.disapprove}
                </span>
                {own && confirmDelete ? (
                  <div className="flex flex-wrap items-center gap-3 text-sm" role="group" aria-label={copy.deleteQuestion}>
                    <span>{copy.deleteQuestion}</span>
                    <LoadingButton type="button" className={buttonClass} loading={saving === 'remove'} disabled={Boolean(saving) || paging} onClick={() => void update('remove')}>{copy.confirm}</LoadingButton>
                    <button type="button" className={buttonClass} disabled={Boolean(saving)} onClick={() => setConfirmDelete(false)}>{copy.cancel}</button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : signedIn && page && !readFailed ? (
        <div className="flex flex-col items-center justify-center gap-3 py-6 text-center select-none">
          <AppImage skeleton={false} width={180} height={140} src="/img/load-placeholders/game-reviews-empty.svg" alt="" className="h-auto w-36 shrink-0 object-contain" />
          <div className="flex flex-col gap-0.5 w-full">
            <span className="text-base text-zinc-200 w-full text-center font-black">{copy.empty}</span>
            <span className="text-sm text-zinc-400 w-full text-center font-medium">{copy.emptyDesc}</span>
          </div>
        </div>
      ) : null}
      {fresh && page?.next_before ? (
        <div ref={scrollSupported ? paginationRef : undefined} className="flex flex-col items-center gap-3">
          {pagingFailed ? <ErrorState variant="inline" title={copy.unavailable} /> : null}
          <LoadingButton type="button" className={buttonClass} loading={paging} loadingText={copy.loading} disabled={Boolean(saving)} onClick={() => void loadMore()}>
            {pagingFailed ? copy.retry : copy.more}
          </LoadingButton>
        </div>
      ) : null}
      {reportTarget !== null ? <ReportModal isOpen title={lang?.report || 'Пожаловаться'} reasons={reportReasons} onReport={submitReport} onClose={() => {
        if (!reportLock.current) setReportTarget(null);
      }} /> : null}
    </section>
  );
}
