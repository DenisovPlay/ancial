'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { AncialAPI } from '../lib/api-v2';
import { cache } from '../lib/cache';
import { cn } from '../lib/cn';
import { clearFeedSnapshots } from '../feed/feed-snapshot';
import BrandLoader from './brand-loader';
import ErrorState from './error-state';
import { LoadingButton } from './loading-button';
import Modal from './modal';
import Icon from './svg-icon';

export const BOOKMARK_FOLDERS_CHANGED = 'zypo:bookmark-folders-changed';
const BOOKMARK_FOLDERS_CACHE_TTL = 24 * 60 * 60 * 1000;
const foldersCacheKey = (uid?: string | number | null) => `bookmark_folders_v1:${uid ?? 'anon'}`;

interface Folder { id: number; name: string; count: number }
interface FolderState { folders: Folder[]; selected: number[] }
interface Assignment { bookmarked: boolean; bookmarked_amount: number }

const secondaryBtn = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-4 py-2 text-sm font-medium text-zinc-100 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const primaryBtn = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-purple-600 px-4 py-2 text-sm font-medium text-white transition-[background-color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-purple-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const dangerBtn = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-red-500/30 bg-red-500/15 px-4 py-2 text-sm font-medium text-red-300 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-red-500/25 hover:text-red-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const iconBtn = 'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/70 text-zinc-300 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const textInput = 'h-12 min-w-0 flex-1 rounded-full border border-zinc-600/30 bg-zinc-800/90 px-4 text-sm text-white placeholder-zinc-500 outline-none focus:border-zinc-500';
const bigPrimaryBtn = 'flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-purple-600 px-5 text-base font-medium text-white shadow transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-purple-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';
const bigSecondaryBtn = 'flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-zinc-800/80 px-5 text-base font-medium text-zinc-100 shadow transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50';

export function BookmarkFoldersModal({ postId, onClose, onAssigned, onDeleted }: {
  postId?: string | number;
  onClose: () => void;
  onAssigned?: (result: Assignment) => void;
  onDeleted?: (id: number) => void;
}) {
  const { lang, user } = useAuth();
  const { showNote } = useNotification();
  const cacheKey = foldersCacheKey(user?.id);
  const [data, setData] = useState<FolderState | null>(() => {
    if (postId !== undefined) return null;
    const cached = cache.get<Folder[]>(cacheKey, { category: 'feed', subcategory: 'posts', allowStale: true });
    return cached ? { folders: cached, selected: [] } : null;
  });
  const [selected, setSelected] = useState<number[]>([]);
  const [editor, setEditor] = useState<{ id: number; name: string } | null>(null);
  const [deleteFolder, setDeleteFolder] = useState<Folder | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    AncialAPI.bookmarkFolders<FolderState>(postId).then((result) => {
      if (cancelled) return;
      setData(result);
      setSelected(result.selected);
      cache.set(cacheKey, result.folders, { category: 'feed', subcategory: 'posts', ttl: BOOKMARK_FOLDERS_CACHE_TTL });
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => { cancelled = true; };
  }, [attempt, cacheKey, postId]);

  const change = async (payload: object) => {
    setBusy(true);
    try {
      if ('folder_ids' in payload) {
        const result = await AncialAPI.changeBookmarkFolders<Assignment>(payload);
        onAssigned?.(result);
        onClose();
      } else {
        const result = await AncialAPI.changeBookmarkFolders<{ folders: Folder[] }>(payload);
        setData((previous) => previous ? { ...previous, folders: result.folders } : null);
        cache.set(cacheKey, result.folders, { category: 'feed', subcategory: 'posts', ttl: BOOKMARK_FOLDERS_CACHE_TTL });
        setSelected((previous) => previous.filter((id) => result.folders.some((folder) => folder.id === id)));
        if (deleteFolder) onDeleted?.(deleteFolder.id);
        setEditor(null);
        setDeleteFolder(null);
      }
      clearFeedSnapshots();
      window.dispatchEvent(new Event(BOOKMARK_FOLDERS_CHANGED));
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      const message = code === 'bookmark_folder_conflict' ? lang?.bookmark_folder_conflict
        : code === 'bookmark_folder_duplicate' ? lang?.bookmark_folder_duplicate
        : code === 'bookmark_folder_limit' ? lang?.bookmark_folder_limit : null;
      showNote({ content: message || lang?.somethingwrong || 'Не удалось сохранить изменения', type: 'error', time: 5 });
      if (code === 'bookmark_folder_conflict') {
        setData(null);
        setAttempt((value) => value + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={lang?.bookmark_folders || 'Коллекции закладок'} closeLabel={lang?.close}>
      {failed ? <ErrorState variant="inline" onRetry={() => { setFailed(false); setAttempt((value) => value + 1); }} /> : !data ? (
        <div className="flex justify-center py-6"><BrandLoader size="sm" /></div>
      ) : (
        <div className="flex flex-col gap-3">
          {data.folders.length === 0 && !editor ? (
            <p className="px-3 py-3 text-center text-sm text-zinc-400">{lang?.bookmark_folders_empty || 'У вас пока нет коллекций'}</p>
          ) : null}

          {data.folders.length > 0 ? (
            <div className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/50">
              {data.folders.map((folder) => {
                const isSelected = selected.includes(folder.id);
                return (
                  <div
                    key={folder.id}
                    className="flex min-w-0 items-center gap-3 border-b border-zinc-600/30 p-3 last:border-b-0 transition-colors duration-300 hover:bg-zinc-800/80"
                  >
                    {postId !== undefined ? (
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 select-none">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={busy}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setSelected((current) => checked ? [...current, folder.id] : current.filter((id) => id !== folder.id));
                          }}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,scale,transform] duration-300',
                            isSelected
                              ? 'border-purple-500 bg-purple-600 text-white'
                              : 'border-zinc-500/60 bg-zinc-900/60 text-transparent',
                          )}
                        >
                          <Icon name="IC-check-material" className="h-4 w-4 fill-current" />
                        </span>
                        <span className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-100">{folder.name}</span>
                        <span className="shrink-0 text-xs text-zinc-400">{folder.count}</span>
                      </label>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 break-words text-sm font-medium text-zinc-100">{folder.name}</span>
                        <span className="shrink-0 text-xs text-zinc-400">{folder.count}</span>
                        <button
                          type="button"
                          className={iconBtn}
                          disabled={busy}
                          aria-label={lang?.edit || 'Изменить'}
                          data-tip={lang?.edit || 'Изменить'}
                          onClick={() => { setDeleteFolder(null); setEditor(folder); }}
                        >
                          <Icon name="IC-edit" className="h-4 w-4 fill-current" />
                        </button>
                        <button
                          type="button"
                          className={cn(iconBtn, 'hover:bg-red-500/20 hover:text-red-400')}
                          disabled={busy}
                          aria-label={`${lang?.delete || 'Удалить'} ${folder.name}`}
                          data-tip={lang?.delete || 'Удалить'}
                          onClick={() => { setEditor(null); setDeleteFolder(folder); }}
                        >
                          <Icon name="IC-trash" className="h-4 w-4 fill-current" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {editor ? (
            <form
              className="flex items-center gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!busy && editor.name.trim()) void change({ action: 'save', id: editor.id, name: editor.name.trim() });
              }}
            >
              <input
                className={textInput}
                required
                maxLength={80}
                aria-label={lang?.bookmark_folder_name || 'Название коллекции'}
                placeholder={lang?.bookmark_folder_name || 'Название коллекции'}
                value={editor.name}
                onChange={(event) => setEditor({ ...editor, name: event.target.value })}
              />
              <LoadingButton
                type="submit"
                loading={busy}
                disabled={!editor.name.trim()}
                aria-label={lang?.save || 'Сохранить'}
                data-tip={lang?.save || 'Сохранить'}
                className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-purple-600 text-white transition-[background-color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-purple-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="IC-check-material" className="h-6 w-6 fill-current" />
              </LoadingButton>
              <button
                type="button"
                disabled={busy}
                aria-label={lang?.cancel || 'Отмена'}
                data-tip={lang?.cancel || 'Отмена'}
                className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/80 text-zinc-300 transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => setEditor(null)}
              >
                <Icon name="IC-times" className="h-6 w-6 fill-current" />
              </button>
            </form>
          ) : null}

          {deleteFolder ? (
            <div className="flex flex-col gap-3 rounded-3xl border border-red-500/30 bg-red-500/10 p-3">
              <p className="text-sm text-zinc-200">
                {(lang?.bookmark_folder_confirm || 'Удалить «{name}»? Посты останутся в закладках.').replace('{name}', () => deleteFolder.name)}
              </p>
              <div className="flex flex-wrap gap-3">
                <LoadingButton type="button" loading={busy} className={dangerBtn} onClick={() => void change({ action: 'delete', id: deleteFolder.id })}>
                  {lang?.delete || 'Удалить'}
                </LoadingButton>
                <button type="button" disabled={busy} className={secondaryBtn} onClick={() => setDeleteFolder(null)}>
                  {lang?.cancel || 'Отмена'}
                </button>
              </div>
            </div>
          ) : null}

          {!editor && postId !== undefined ? (
            <div className="flex items-center gap-3">
              <LoadingButton
                type="button"
                loading={busy}
                className={bigPrimaryBtn}
                onClick={() => void change({ action: 'assign', post_id: postId, folder_ids: selected, expected_folder_ids: data.selected })}
              >
                {lang?.done || 'Готово'}
              </LoadingButton>
              <button
                type="button"
                disabled={busy}
                aria-label={lang?.bookmark_folder_add || 'Новая коллекция'}
                data-tip={lang?.bookmark_folder_add || 'Новая коллекция'}
                className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-600/30 bg-zinc-800/80 text-zinc-100 shadow transition-[background-color,color,scale,transform,opacity] ease-[ease] duration-300 hover:bg-zinc-700 hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => { setDeleteFolder(null); setEditor({ id: 0, name: '' }); }}
              >
                <Icon name="IC-plus" className="h-6 w-6 fill-current" />
              </button>
            </div>
          ) : !editor ? (
            <button
              className={bigSecondaryBtn}
              type="button"
              disabled={busy}
              onClick={() => { setDeleteFolder(null); setEditor({ id: 0, name: '' }); }}
            >
              <Icon name="IC-plus" className="h-5 w-5 fill-current" />
              {lang?.bookmark_folder_add || 'Новая коллекция'}
            </button>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

export function BookmarkFolderBar({ activeId, onSelect }: { activeId: number; onSelect: (id: number) => void }) {
  const { lang, user } = useAuth();
  const cacheKey = foldersCacheKey(user?.id);
  const [folders, setFolders] = useState<Folder[]>(
    () => cache.get<Folder[]>(cacheKey, { category: 'feed', subcategory: 'posts', allowStale: true }) ?? [],
  );
  const [manage, setManage] = useState(false);

  useEffect(() => {
    let current = 0;
    const load = () => {
      const request = ++current;
      AncialAPI.bookmarkFolders<FolderState>().then((result) => {
        if (request === current) {
          setFolders(result.folders);
          cache.set(cacheKey, result.folders, { category: 'feed', subcategory: 'posts', ttl: BOOKMARK_FOLDERS_CACHE_TTL });
        }
      }).catch(() => undefined);
    };
    load();
    window.addEventListener(BOOKMARK_FOLDERS_CHANGED, load);
    return () => { current += 1; window.removeEventListener(BOOKMARK_FOLDERS_CHANGED, load); };
  }, [cacheKey]);

  const pillClass = (active: boolean) => cn(
    'w-max flex-none relative flex rounded-full px-3 py-2 shadow border transition-[background-color,color,fill,scale,transform] ease-[ease] duration-300 cursor-pointer items-center gap-1.5 active:scale-95',
    active
      ? 'border-zinc-600/30 bg-zinc-200 text-zinc-800 fill-zinc-800'
      : 'border-zinc-600/30 bg-zinc-900 text-zinc-200 fill-zinc-200 hover:bg-zinc-200 hover:text-zinc-800 hover:fill-zinc-800',
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setManage(true)}
        className="w-max flex-none relative flex rounded-full px-3 py-2 shadow border border-purple-500 bg-zinc-900 text-white fill-white hover:bg-purple-600 hover:text-white hover:fill-white transition-[background-color,color,fill,scale,transform] ease-[ease] duration-300 cursor-pointer items-center gap-1.5 active:scale-95"
      >
        <Icon name="IC-plus" className="w-8 h-8" />
        <span className="text-lg font-bold">{lang?.bookmark_folder_short || 'Коллекция'}</span>
      </button>

      <button
        type="button"
        aria-pressed={!activeId}
        onClick={() => onSelect(0)}
        className={pillClass(!activeId)}
      >
        <Icon name="IC-all" className="w-8 h-8" />
        <span className="text-lg font-bold">{lang?.all || 'Все'}</span>
      </button>

      {folders.map((folder) => {
        const active = activeId === folder.id;
        return (
          <button
            key={folder.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(folder.id)}
            className={pillClass(active)}
          >
            <Icon name="IC-library" className="w-7 h-7" />
            <span className="text-lg font-bold">{folder.name}</span>
            {folder.count > 0 ? (
              <span className={cn('text-sm font-semibold', active ? 'text-zinc-600' : 'text-zinc-400')}>
                {folder.count}
              </span>
            ) : null}
          </button>
        );
      })}

      {manage ? <BookmarkFoldersModal onClose={() => setManage(false)} onDeleted={(id) => { if (id === activeId) onSelect(0); }} /> : null}
    </>
  );
}
