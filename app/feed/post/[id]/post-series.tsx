'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import AppImage from '../../../components/app-image';
import AppLink from '../../../components/app-link';
import BrandLoader from '../../../components/brand-loader';
import ErrorState from '../../../components/error-state';
import { LoadingButton } from '../../../components/loading-button';
import Modal from '../../../components/modal';
import SelectDropdown from '../../../components/select-dropdown';
import Icon from '../../../components/svg-icon';
import { useAuth } from '../../../context/AuthContext';
import { useNotification } from '../../../context/NotificationContext';
import { AncialAPI } from '../../../lib/api-v2';
import { cache } from '../../../lib/cache';
import { cn } from '../../../lib/cn';
import { cleanNotificationPreview } from '../../../lib/notifications/clean-preview';
import { clearFeedSnapshots } from '../../feed-snapshot';

const SERIES_CACHE_TTL = 10 * 60 * 1000;
const seriesCacheKey = (seriesId: number | undefined, postId: number) =>
  seriesId ? `post_series_v1:s_${seriesId}` : `post_series_v1:p_${postId}`;

interface Chapter {
  id: number;
  title: string | null;
  excerpt: string | null;
  image?: string | null;
  image_blur?: boolean;
  images_count?: number;
}
interface Series { id: number; title: string; description: string; revision: number; chapters: Chapter[]; read: number[]; last_read: number | null }
interface Draft { id: number; title: string; description: string; revision: number; chapters: Chapter[] }
interface EditorData { series: Series | null; current_series_id: number | null; choices: Array<{ id: number; title: string }> }
interface CandidatePage { posts: Chapter[]; next_before: number | null }

const secondaryBtn = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-4 py-2 text-sm font-medium text-zinc-100 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const primaryBtn = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-purple-600 px-4 py-2 text-sm font-medium text-white transition-[background-color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-purple-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const dangerBtn = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-red-500/30 bg-red-500/15 px-4 py-2 text-sm font-medium text-red-300 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-red-500/25 hover:text-red-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const iconBtn = 'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/70 text-zinc-300 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';

function cleanChapterParts(chapter: Chapter) {
  const title = cleanNotificationPreview(chapter.title);
  const excerpt = cleanNotificationPreview(chapter.excerpt);
  return {
    title: title ? (title.length > 90 ? title.slice(0, 89).trimEnd() + '…' : title) : '',
    excerpt: excerpt ? (excerpt.length > 120 ? excerpt.slice(0, 119).trimEnd() + '…' : excerpt) : '',
  };
}

function chapterLabel(chapter: Chapter, fallback: string) {
  const { title, excerpt } = cleanChapterParts(chapter);
  return title || excerpt || fallback;
}

export function PostSeriesEditorModal({ post, onClose, onSaved }: { post: Chapter; onClose: () => void; onSaved: () => void }) {
  const { lang } = useAuth();
  const { showNote } = useNotification();
  const [editor, setEditor] = useState<EditorData | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [seriesId, setSeriesId] = useState(0);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState<CandidatePage | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [candidateFailed, setCandidateFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [candidateAttempt, setCandidateAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [createNew, setCreateNew] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const [searchStuck, setSearchStuck] = useState(false);
  const hasDraft = Boolean(draft);

  useEffect(() => {
    if (!hasDraft) return undefined;
    const el = searchWrapRef.current;
    const scroller = el?.closest<HTMLElement>('.overflow-y-auto');
    if (!el || !scroller) return undefined;
    const update = () => {
      const stickyTop = parseFloat(getComputedStyle(el).top) || 0;
      const delta = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      setSearchStuck(delta <= stickyTop + 1);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [hasDraft]);

  useEffect(() => {
    const controller = new AbortController();
    AncialAPI.postSeries<EditorData>({ action: 'editor', post_id: post.id, ...(seriesId ? { series_id: seriesId } : {}) }, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setEditor(data);
        setDraft(data.series && !createNew ? data.series : { id: 0, title: '', description: '', revision: 0, chapters: data.current_series_id ? [] : [post] });
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [seriesId, post, attempt, createNew]);

  useEffect(() => {
    const trimmed = queryInput.trim();
    if (trimmed === query) return;
    const timer = window.setTimeout(() => {
      setCandidateFailed(false);
      setQuery(trimmed);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [queryInput, query]);

  const draftId = draft?.id;
  useEffect(() => {
    if (draftId === undefined) return;
    const controller = new AbortController();
    AncialAPI.postSeries<CandidatePage>({ action: 'candidates', post_id: post.id, series_id: draftId, query }, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setCandidates(data); })
      .catch(() => { if (!controller.signal.aborted) setCandidateFailed(true); });
    return () => controller.abort();
  }, [candidateAttempt, draftId, post.id, query]);

  const chooseSeries = (id: number) => {
    setFailed(false);
    setEditor(null);
    setDraft(null);
    setCandidates(null);
    setCandidateFailed(false);
    setConfirmDelete(false);
    setConflict(false);
    setCreateNew(id === 0);
    setSeriesId(id);
    setAttempt((value) => value + 1);
  };
  const fetchMore = async () => {
    if (!candidates?.next_before || !draft || moreLoading) return;
    setMoreLoading(true);
    try {
      const page = await AncialAPI.postSeries<CandidatePage>({ action: 'candidates', post_id: post.id, series_id: draft.id, query, before: candidates.next_before });
      setCandidates((current) => current === candidates ? { ...page, posts: [...current.posts, ...page.posts] } : current);
    } catch {
      showNote({ content: lang?.load_failed || 'Не удалось загрузить данные', type: 'error', time: 5 });
    } finally {
      setMoreLoading(false);
    }
  };
  const moveChapter = (index: number, offset: number) => {
    if (!draft) return;
    const chapters = [...draft.chapters];
    const target = index + offset;
    if (target < 0 || target >= chapters.length) return;
    [chapters[index], chapters[target]] = [chapters[target], chapters[index]];
    setDraft({ ...draft, chapters });
  };
  const save = async (action: 'save' | 'delete') => {
    if (!draft || busy) return;
    setBusy(true);
    try {
      await AncialAPI.changePostSeries({
        action, post_id: post.id, series_id: draft.id, revision: draft.revision,
        title: draft.title.trim(), description: draft.description.trim(), post_ids: draft.chapters.map((chapter) => chapter.id),
      });
      clearFeedSnapshots();
      if (draft.id) {
        cache.remove(seriesCacheKey(draft.id, post.id), { category: 'feed', subcategory: 'posts' });
      }
      cache.remove(seriesCacheKey(undefined, post.id), { category: 'feed', subcategory: 'posts' });
      showNote({
        content: action === 'delete' ? (lang?.deleted || 'Удалено') : (lang?.saved || 'Сохранено'),
        type: 'success',
        time: 3,
      });
      onSaved();
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'series_conflict') setConflict(true);
      const message = code === 'series_conflict' ? lang?.series_conflict : code === 'series_chapter_taken' ? lang?.series_chapter_taken : code === 'series_limit' ? lang?.series_limit : null;
      showNote({ content: message || lang?.somethingwrong || 'Не удалось сохранить серию', type: 'error', time: 5 });
    } finally {
      setBusy(false);
    }
  };
  const seriesOptions = editor
    ? [
        { value: '0', label: lang?.series_new || 'Новая серия' },
        ...editor.choices.map((option) => ({ value: String(option.id), label: option.title })),
      ]
    : [];

  return (
    <Modal
      isOpen
      onClose={() => { if (!busy) onClose(); }}
      title={lang?.series_manage || 'Управление серией'}
      closeLabel={lang?.close}
      bodyClassName="pt-0! pb-0 [--series-header:3.625rem] sm:[--series-header:3.5rem]"
    >
      {/* Отступ внутри контента, чтобы padding прокрутки не удваивал sticky-смещение. */}
      {failed || !editor || !draft ? (
        <div className="pt-(--series-header)">
          {failed ? <ErrorState variant="inline" onRetry={() => { setFailed(false); setAttempt((value) => value + 1); }} /> : (
            <div className="flex justify-center py-6"><BrandLoader size="sm" /></div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3 pt-(--series-header)">
          <div className="flex flex-col gap-3">
            {editor.choices.length > 0 ? (
              <SelectDropdown
                allowEmpty={false}
                searchable={false}
                disabled={busy}
                label={lang?.series_select || 'Выбрать серию'}
                ariaLabel={lang?.series_select || 'Выбрать серию'}
                value={String(draft.id)}
                onChange={(next) => chooseSeries(Number(next))}
                options={seriesOptions}
              />
            ) : null}

            <div className="flex flex-col w-full">
              <label htmlFor="series-title-input" className="text-zinc-400 pl-4 z-20 text-sm">
                {lang?.series_title || 'Название серии'}
              </label>
              <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30 items-center">
                <input
                  id="series-title-input"
                  className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 placeholder-zinc-600 text-white"
                  maxLength={120}
                  value={draft.title}
                  disabled={busy}
                  placeholder={lang?.series_title || 'Название серии'}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-col w-full">
              <label htmlFor="series-desc-input" className="text-zinc-400 pl-4 z-20 text-sm">
                {lang?.series_description || 'Описание серии'}
              </label>
              <div className="flex bg-zinc-800/90 rounded-3xl w-full p-1 -mt-3 z-10 border border-zinc-600/30">
                <textarea
                  id="series-desc-input"
                  className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 px-3 py-2.5 placeholder-zinc-600 text-white resize-none min-h-20"
                  rows={2}
                  maxLength={500}
                  value={draft.description}
                  disabled={busy}
                  placeholder={lang?.series_description || 'Описание серии'}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-zinc-200">{lang?.series_contents || 'Оглавление'}</h3>
            {(!editor.current_series_id || editor.current_series_id === draft.id) && !draft.chapters.some((chapter) => chapter.id === post.id) ? (
              <button
                type="button"
                disabled={busy || draft.chapters.length >= 100}
                className={secondaryBtn}
                onClick={() => setDraft({ ...draft, chapters: [...draft.chapters, post] })}
              >
                <Icon name="IC-plus" className="h-4 w-4 fill-current" />
                {lang?.series_add_current || 'Добавить эту публикацию'}
              </button>
            ) : null}
          </div>

          {draft.chapters.length > 0 ? (
            <ol className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/50">
              {draft.chapters.map((chapter, index) => {
                const { title: chapterTitle, excerpt: chapterExcerpt } = cleanChapterParts(chapter);
                return (
                  <li key={chapter.id} className="flex items-center gap-3 border-b border-zinc-600/30 p-3 last:border-b-0">
                    {chapter.image ? (
                      <div className="relative h-10 w-12 shrink-0 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">
                        <AppImage
                          src={chapter.image}
                          alt=""
                          width={48}
                          height={40}
                          className={cn('h-full w-full object-cover', chapter.image_blur && 'blur-sm')}
                        />
                        {(chapter.images_count ?? 0) > 1 ? (
                          <span className="absolute bottom-0.5 right-0.5 rounded-full bg-black/75 px-1 text-[10px] font-semibold text-white">
                            +{chapter.images_count! - 1}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium text-zinc-100">
                        {index + 1}. {chapterTitle || chapterExcerpt || lang?.post || 'Пост'}
                      </span>
                      {chapterTitle && chapterExcerpt ? (
                        <span className="line-clamp-1 text-xs text-zinc-400">{chapterExcerpt}</span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={busy || index === 0}
                      className={iconBtn}
                      onClick={() => moveChapter(index, -1)}
                      aria-label={lang?.series_move_up || 'Переместить выше'}
                      data-tip={lang?.series_move_up || 'Переместить выше'}
                    >
                      <Icon name="IC-chevron-down" className="h-4 w-4 rotate-180 fill-current" />
                    </button>
                    <button
                      type="button"
                      disabled={busy || index + 1 === draft.chapters.length}
                      className={iconBtn}
                      onClick={() => moveChapter(index, 1)}
                      aria-label={lang?.series_move_down || 'Переместить ниже'}
                      data-tip={lang?.series_move_down || 'Переместить ниже'}
                    >
                      <Icon name="IC-chevron-down" className="h-4 w-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className={cn(iconBtn, 'hover:bg-red-500/20 hover:text-red-400')}
                      aria-label={lang?.series_remove_chapter || 'Убрать из серии'}
                      data-tip={lang?.series_remove_chapter || 'Убрать из серии'}
                      onClick={() => setDraft({ ...draft, chapters: draft.chapters.filter((item) => item.id !== chapter.id) })}
                    >
                      <Icon name="IC-times" className="h-4 w-4 fill-current" />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : null}

          <div
            ref={searchWrapRef}
            className={cn(
              'sticky top-(--series-header) z-20 -mx-3 bg-zinc-900 px-3 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-gradient-to-b after:from-zinc-900 after:to-transparent',
              searchStuck && 'before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-24 before:bg-zinc-900',
            )}
          >
            <div className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.9] [--glass-sat:2] flex items-center border border-zinc-600/30 rounded-full w-full p-1 h-12 z-[11]">
              <input
                className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-500 text-sm text-white"
                value={queryInput}
                maxLength={100}
                aria-label={lang?.series_search || 'Найти публикации'}
                placeholder={lang?.series_search || 'Найти публикации'}
                onChange={(event) => setQueryInput(event.target.value)}
              />
              {queryInput ? (
                <button
                  type="button"
                  aria-label={lang?.clear || 'Очистить'}
                  data-tip={lang?.clear || 'Очистить'}
                  onClick={() => setQueryInput('')}
                  className="shrink-0 w-10 h-10 flex items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-700/60 hover:text-white transition-[background-color,color,scale,transform] duration-300 active:scale-95 cursor-pointer"
                >
                  <Icon name="IC-times" className="w-5 h-5 fill-current" />
                </button>
              ) : (
                <span aria-hidden="true" className="shrink-0 w-10 h-10 flex items-center justify-center">
                  <Icon name="IC-search" className="inline w-7 h-7 fill-white" />
                </span>
              )}
            </div>
          </div>

          {candidateFailed ? <ErrorState variant="inline" onRetry={() => { setCandidateFailed(false); setCandidateAttempt((value) => value + 1); }} /> : !candidates ? (
            <div className="flex justify-center py-6"><BrandLoader size="sm" /></div>
          ) : (
            <div className="flex flex-col gap-3">
              {candidates.posts.filter((candidate) => !draft.chapters.some((chapter) => chapter.id === candidate.id)).map((candidate) => {
                const { title: postTitle, excerpt: postExcerpt } = cleanChapterParts(candidate);
                return (
                  <button
                    key={candidate.id}
                    className="flex w-full shrink-0 cursor-pointer items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800/50 p-3 text-left transition-[background-color,color,scale,transform] duration-300 hover:bg-zinc-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    type="button"
                    disabled={busy || draft.chapters.length >= 100}
                    onClick={() => setDraft({ ...draft, chapters: [...draft.chapters, candidate] })}
                  >
                    <Icon name="IC-plus" className="h-5 w-5 shrink-0 fill-purple-400" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      {postTitle ? (
                        <span className="truncate text-sm font-semibold text-zinc-100">{postTitle}</span>
                      ) : null}
                      {postExcerpt ? (
                        <span className={cn('line-clamp-1', postTitle ? 'text-xs text-zinc-400' : 'text-sm font-medium text-zinc-200')}>
                          {postExcerpt}
                        </span>
                      ) : !postTitle ? (
                        <span className="truncate text-sm font-medium text-zinc-200">{lang?.post || 'Пост'}</span>
                      ) : null}
                    </div>
                    {candidate.image ? (
                      <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">
                        <AppImage
                          src={candidate.image}
                          alt=""
                          width={56}
                          height={44}
                          className={cn('h-full w-full object-cover', candidate.image_blur && 'blur-sm')}
                        />
                        {(candidate.images_count ?? 0) > 1 ? (
                          <span className="absolute bottom-0.5 right-0.5 rounded-full bg-black/75 px-1.5 text-[10px] font-semibold text-white">
                            +{candidate.images_count! - 1}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </button>
                );
              })}
              {!candidates.posts.length ? <p className="px-3 py-3 text-center text-sm text-zinc-400">{lang?.series_no_posts || 'Публикаций не найдено'}</p> : null}
              {candidates.next_before ? (
                <LoadingButton className={secondaryBtn} loading={moreLoading} type="button" onClick={() => void fetchMore()}>
                  {lang?.more || 'Ещё'}
                </LoadingButton>
              ) : null}
            </div>
          )}

          <div className="sticky bottom-0 z-[30] -mx-3 px-3 pb-3 pt-6 bg-gradient-to-t from-zinc-900 via-zinc-900/95 to-transparent flex flex-col gap-3">
            {draft.chapters.length < 2 ? <p className="px-3 text-center text-xs text-zinc-400">{lang?.series_minimum || 'Добавьте хотя бы две публикации'}</p> : null}
            {conflict ? <ErrorState variant="inline" title={lang?.series_conflict || 'Серия уже изменилась'} onRetry={() => chooseSeries(draft.id)} /> : null}

            {confirmDelete ? (
              <div className="flex flex-col gap-3 rounded-3xl border border-red-500/30 bg-red-500/10 p-3">
                <p className="text-sm text-zinc-200">{lang?.series_confirm_delete || 'Удалить серию? Публикации останутся.'}</p>
                <div className="flex flex-wrap gap-3">
                  <LoadingButton type="button" loading={busy} className={dangerBtn} onClick={() => void save('delete')}>
                    {lang?.delete || 'Удалить'}
                  </LoadingButton>
                  <button type="button" className={secondaryBtn} disabled={busy} onClick={() => setConfirmDelete(false)}>
                    {lang?.cancel || 'Отмена'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <LoadingButton
                  type="button"
                  loading={busy}
                  disabled={conflict || draft.chapters.length < 2 || !draft.title.trim()}
                  className="flex-1 p-3 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 active:scale-95 cursor-pointer shadow-lg disabled:bg-purple-800 disabled:text-zinc-300 disabled:cursor-not-allowed border border-zinc-600/30"
                  onClick={() => void save('save')}
                >
                  {lang?.save || 'Сохранить'}
                </LoadingButton>
                {draft.id ? (
                  <button
                    type="button"
                    className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-red-500/30 bg-red-500/15 text-red-300 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-red-500/25 hover:text-red-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={busy || conflict}
                    aria-label={lang?.series_delete || 'Удалить серию'}
                    data-tip={lang?.series_delete || 'Удалить серию'}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Icon name="IC-trash" className="h-5 w-5 fill-current" />
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

export function PostSeriesModal({
  postId,
  seriesId,
  initialTitle,
  canEdit = false,
  onClose,
  onEdit,
}: {
  postId: number;
  seriesId?: number;
  initialTitle?: string;
  canEdit?: boolean;
  onClose: () => void;
  onEdit?: () => void;
}) {
  const { lang, user } = useAuth();
  const cacheKey = seriesCacheKey(seriesId, postId);
  const [series, setSeries] = useState<Series | null>(
    () => cache.get<Series>(cacheKey, { category: 'feed', subcategory: 'posts', allowStale: true }),
  );
  const [loading, setLoading] = useState(() => series === null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    AncialAPI.postSeries<{ series: Series | null }>({ post_id: postId }, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setSeries(result.series);
        if (result.series) {
          cache.set(cacheKey, result.series, { category: 'feed', subcategory: 'posts', ttl: SERIES_CACHE_TTL });
        } else {
          cache.remove(cacheKey, { category: 'feed', subcategory: 'posts' });
        }
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setFailed((prev) => prev || series === null);
        setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, cacheKey, attempt, user?.id]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={series?.title || initialTitle || (lang?.series_contents || 'Серия')}
      closeLabel={lang?.close}
      headerAction={canEdit && onEdit ? (
        <button
          type="button"
          aria-label={lang?.series_manage || 'Управление серией'}
          data-tip={lang?.series_manage || 'Управление серией'}
          className="cursor-pointer flex p-1.5 rounded-full border border-transparent hover:bg-zinc-800/50 hover:border-zinc-600/30 transition-[background-color,border-color,scale,transform] ease-[ease] duration-300 active:scale-95 shrink-0"
          onClick={onEdit}
        >
          <Icon name="IC-edit" className="w-5 h-5 fill-zinc-300" />
        </button>
      ) : undefined}
    >
      {failed ? (
        <ErrorState
          variant="inline"
          onRetry={() => {
            setFailed(false);
            setLoading(true);
            setAttempt((value) => value + 1);
          }}
        />
      ) : loading ? (
        <div className="flex justify-center py-6"><BrandLoader size="sm" /></div>
      ) : !series ? (
        <p className="px-3 py-6 text-center text-sm text-zinc-400">{lang?.series_no_posts || 'Публикаций не найдено'}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {series.description ? (
            <p className="whitespace-pre-wrap break-words text-sm text-zinc-400">{series.description}</p>
          ) : null}

          <ol className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/40">
            {series.chapters.map((chapter, position) => {
              const { title: chapterTitle, excerpt: chapterExcerpt } = cleanChapterParts(chapter);
              const isCurrent = chapter.id === postId;
              const isRead = series.read.includes(chapter.id);
              return (
                <li key={chapter.id} className="border-b border-zinc-600/30 last:border-b-0">
                  <AppLink
                    href={`/feed/post/${chapter.id}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    onNavigate={onClose}
                    className={cn(
                      'flex items-center gap-3 p-3 text-sm transition-colors duration-300 hover:bg-zinc-800 hover:text-white',
                      isCurrent ? 'bg-purple-500/15 font-semibold text-white' : 'text-zinc-300',
                    )}
                  >
                    {chapter.image ? (
                      <div className="relative h-10 w-12 shrink-0 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">
                        <AppImage
                          src={chapter.image}
                          alt=""
                          width={48}
                          height={40}
                          className={cn('h-full w-full object-cover', chapter.image_blur && 'blur-sm')}
                        />
                      </div>
                    ) : null}
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm">
                        {position + 1}. {chapterTitle || chapterExcerpt || lang?.post || 'Пост'}
                      </span>
                      {chapterTitle && chapterExcerpt ? (
                        <span className="line-clamp-1 text-xs font-normal text-zinc-400">{chapterExcerpt}</span>
                      ) : null}
                    </div>
                    {isRead ? <Icon name="IC-check-material" className="h-5 w-5 shrink-0 fill-emerald-400" /> : null}
                  </AppLink>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Modal>
  );
}

export default function PostSeriesPanel({
  post,
  canEdit,
  editorOpen = false,
  onEditorClose,
}: {
  post: Chapter;
  canEdit: boolean;
  editorOpen?: boolean;
  onEditorClose?: () => void;
}) {
  const { lang, isAuthenticated, user } = useAuth();
  const { showNote } = useNotification();
  const [series, setSeries] = useState<Series | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const isEditorOpen = editing || editorOpen;
  const closeEditor = () => {
    setEditing(false);
    onEditorClose?.();
  };

  useEffect(() => {
    const controller = new AbortController();
    AncialAPI.postSeries<{ series: Series | null }>({ post_id: post.id }, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setSeries(result.series); })
      .catch((error) => { if (!controller.signal.aborted) console.error('Failed to load post series', error); });
    return () => controller.abort();
  }, [post.id, refresh, user?.id]);

  // Пост не в серии — под ним ничего не рисуем; модалка открывается из меню «...» поста.
  if (!series) {
    return canEdit && isEditorOpen ? (
      <PostSeriesEditorModal
        post={post}
        onClose={closeEditor}
        onSaved={() => {
          closeEditor();
          setRefresh((value) => value + 1);
        }}
      />
    ) : null;
  }

  const index = series.chapters.findIndex((chapter) => chapter.id === post.id);
  const previous = index > 0 ? series.chapters[index - 1] : null;
  const next = index >= 0 ? series.chapters[index + 1] : null;
  const read = series.read.includes(post.id);
  const resumeAfter = series.chapters.findIndex((chapter) => chapter.id === series.last_read);
  const nextUnread = series.chapters.slice(resumeAfter + 1).find((chapter) => !series.read.includes(chapter.id))
    ?? series.chapters.find((chapter) => !series.read.includes(chapter.id));

  const mark = async (value: boolean) => {
    if (!isAuthenticated || saving) return;
    setSaving(true);
    try {
      const result = await AncialAPI.changePostSeries<{ read: boolean; last_read: number | null }>({ action: 'read', post_id: post.id, series_id: series.id, read: value });
      setSeries((current) => current?.id === series.id
        ? { ...current, last_read: result.last_read, read: result.read ? [...new Set([...current.read, post.id])] : current.read.filter((id) => id !== post.id) }
        : current);
    } catch {
      showNote({ content: lang?.somethingwrong || 'Не удалось сохранить изменения', type: 'error', time: 5 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Icon name="IC-list-ol" className="h-4 w-4 shrink-0 fill-purple-400" />
            <span>{lang?.series_contents || 'Оглавление'} · {index >= 0 ? `${index + 1} / ${series.chapters.length}` : series.chapters.length}</span>
          </div>
          <h2 className="break-words text-lg font-bold text-white">{series.title}</h2>
          {series.description ? <p className="whitespace-pre-wrap break-words text-sm text-zinc-400">{series.description}</p> : null}
        </div>
        {canEdit ? (
          <button
            type="button"
            aria-label={lang?.series_manage || 'Управление серией'}
            data-tip={lang?.series_manage || 'Управление серией'}
            className={iconBtn}
            onClick={() => setEditing(true)}
          >
            <Icon name="IC-edit" className="h-4 w-4 fill-current" />
          </button>
        ) : null}
      </div>

      <div className="flex flex-col">
        <button
          type="button"
          aria-expanded={tocOpen}
          onClick={() => setTocOpen((value) => !value)}
          className="flex w-fit cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-zinc-300 transition-[background-color,color,scale,transform] duration-300 hover:bg-zinc-800 hover:text-white active:scale-95"
        >
          <span>{lang?.series_contents || 'Оглавление'} ({series.chapters.length})</span>
          <Icon name="IC-chevron-down" className={cn('h-4 w-4 fill-current transition-transform duration-300', tocOpen && 'rotate-180')} />
        </button>

        <AnimatePresence initial={false}>
          {tocOpen ? (
            <m.div
              key="series-toc"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <ol className="mt-3 flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/40">
                {series.chapters.map((chapter, position) => (
                  <li key={chapter.id} className="border-b border-zinc-600/30 last:border-b-0">
                    <AppLink
                      href={`/feed/post/${chapter.id}`}
                      aria-current={chapter.id === post.id ? 'page' : undefined}
                      className="flex items-center gap-3 px-3 py-2.5 text-sm text-zinc-300 transition-colors duration-300 hover:bg-zinc-800 hover:text-white aria-[current=page]:bg-zinc-800/90 aria-[current=page]:font-medium aria-[current=page]:text-white"
                    >
                      <span className="min-w-0 flex-1 break-words">{position + 1}. {chapterLabel(chapter, lang?.post || 'Пост')}</span>
                      {series.read.includes(chapter.id) ? <Icon name="IC-check-material" className="h-5 w-5 shrink-0 fill-emerald-400" /> : null}
                    </AppLink>
                  </li>
                ))}
              </ol>
            </m.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap gap-3">
        {previous ? <AppLink className={secondaryBtn} href={`/feed/post/${previous.id}`}>{lang?.series_previous || 'Предыдущая'}</AppLink> : null}
        {next ? (
          <AppLink className={primaryBtn} href={`/feed/post/${next.id}`} onNavigate={() => { if (!read) void mark(true); }}>
            {lang?.series_next || 'Следующая'}
          </AppLink>
        ) : null}
        {isAuthenticated ? (
          <>
            <LoadingButton className={secondaryBtn} type="button" loading={saving} onClick={() => void mark(!read)}>
              {read ? lang?.series_mark_unread || 'Отметить непрочитанным' : lang?.series_mark_read || 'Отметить прочитанным'}
            </LoadingButton>
            {nextUnread && nextUnread.id !== post.id && nextUnread.id !== next?.id ? (
              <AppLink className={primaryBtn} href={`/feed/post/${nextUnread.id}`}>{lang?.series_continue || 'Продолжить чтение'}</AppLink>
            ) : null}
          </>
        ) : null}
      </div>

      {isEditorOpen ? (
        <PostSeriesEditorModal
          post={post}
          onClose={closeEditor}
          onSaved={() => {
            closeEditor();
            setRefresh((value) => value + 1);
          }}
        />
      ) : null}
    </section>
  );
}
