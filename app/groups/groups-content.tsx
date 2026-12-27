'use client';

import ZippyEmptyState from '../components/zippy-empty-state';
import React, { memo, useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { handleEmailRequirement } from '../lib/email-confirmation';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import YandexRtb from '../components/yandex-rtb';
import Modal from '../components/modal';
import { SectionListHeader } from '../components/section-list-header';
import Link from "@/app/components/app-link";
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { cache } from '../lib/cache.ts';

interface Group {
  id: string | number;
  slnk: string;
  img: string;
  name: string;
  verify?: string | number;
}

import AccountName from '../components/account-name';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { SkeletonPage, SkeletonRows } from '../components/skeletons';
import ErrorState from '../components/error-state';

const GroupsSearchHeader = memo(function GroupsSearchHeader({
  initialQuery,
  isSearch,
  onOpenCreate,
  onResetSearch,
  onSubmitSearch,
  placeholder,
  title,
}: {
  initialQuery: string;
  isSearch: boolean;
  onOpenCreate: () => void;
  onResetSearch: () => void;
  onSubmitSearch: (query: string) => void;
  placeholder: string;
  title: string;
}) {
  const [input, setInput] = useState(initialQuery);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInput(initialQuery);
  }, [initialQuery]);

  return (
    <SectionListHeader
      title={title}
      isSearch={isSearch}
      onResetSearch={() => {
        setInput('');
        onResetSearch();
      }}
      query={input}
      onQueryChange={setInput}
      onSubmitSearch={(e) => {
        e.preventDefault();
        onSubmitSearch(input);
      }}
      placeholder={placeholder}
      trailingActions={
        <button
          onClick={onOpenCreate}
          className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] cursor-pointer shrink-0 h-12 w-12 flex items-center justify-center border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95 transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 rounded-full"
        >
          <Icon name="IC-plus" className="inline w-8 h-8 fill-white" />
        </button>
      }
    />
  );
});

const CreateGroupModal = memo(function CreateGroupModal({
  createLabel,
  descExample,
  descPlaceholder,
  isOpen,
  nameExample,
  namePlaceholder,
  onClose,
  onSubmit,
  title,
}: {
  createLabel: string;
  descExample: string;
  descPlaceholder: string;
  isOpen: boolean;
  nameExample: string;
  namePlaceholder: string;
  onClose: () => void;
  onSubmit: (grTitle: string, grDesc: string) => Promise<boolean>;
  title: string;
}) {
  const [grTitle, setGrTitle] = useState('');
  const [grDesc, setGrDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const ok = await onSubmit(grTitle, grDesc);
      if (ok) {
        setGrTitle('');
        setGrDesc('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="-mt-2 flex flex-col gap-0.5">
        <div className="flex w-full flex-col">
          <label htmlFor="create-group-title" className="relative z-20 pl-4 text-zinc-400">
            {namePlaceholder}
          </label>
          <div className="relative z-10 -mt-3 flex h-12 w-full rounded-full border border-zinc-600/30 bg-zinc-800/90 p-1">
            <input
              id="create-group-title"
              value={grTitle}
              onChange={(e) => setGrTitle(e.target.value)}
              type="text"
              maxLength={80}
              disabled={submitting}
              autoComplete="off"
              placeholder={nameExample}
              className="w-full bg-transparent px-3 text-white placeholder-zinc-500 focus:border-0 focus:outline-0 focus:ring-0 disabled:opacity-60"
              required
            />
          </div>
        </div>
        <div className="flex w-full flex-col">
          <label htmlFor="create-group-desc" className="relative z-20 pl-4 text-zinc-400">
            {descPlaceholder}
          </label>
          <div className="relative z-10 -mt-3 flex w-full rounded-3xl border border-zinc-600/30 bg-zinc-800/90 p-1">
            <textarea
              id="create-group-desc"
              value={grDesc}
              onChange={(e) => setGrDesc(e.target.value)}
              rows={3}
              maxLength={1000}
              disabled={submitting}
              placeholder={descExample}
              className="w-full resize-none bg-transparent px-3 py-2 text-white placeholder-zinc-500 focus:border-0 focus:outline-0 focus:ring-0 disabled:opacity-60"
              required
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-3 cursor-pointer w-full rounded-full flex items-center justify-center gap-2 bg-purple-500 hover:bg-purple-600 transition-[background-color,scale,transform,opacity] ease-[ease] duration-300 active:scale-95 px-4 py-2 text-white font-medium h-12 border border-zinc-600/30 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? <Icon name="IC-loader" className="w-5 h-5 animate-spin fill-white" /> : createLabel}
        </button>
      </form>
    </Modal>
  );
});

const GroupRow = memo(function GroupRow({ group }: { group: Group }) {
  return (
    <Link
      href={`/$${group.slnk}`}
      className="relative flex p-3 flex-grow hover:bg-zinc-800 transition-[background-color,border-radius,scale,transform] ease-[ease] duration-300 justify-center gap-3 cursor-pointer active:scale-95 active:rounded-3xl min-w-0"
    >
      <AppImage
        width={64}
        height={64}
        src={group.img}
        alt=""
        className="block cursor-pointer shadow w-16 h-16 rounded-full shrink-0 object-cover"
      />
      <div className="flex flex-col flex-grow justify-center min-w-0">
        <AccountName
          user={group}
          className="text-zinc-200 lg:text-lg font-medium cursor-pointer"
          nameClassName="text-zinc-200 lg:text-lg font-medium cursor-pointer"
        />
      </div>
    </Link>
  );
});

function GroupsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qQuery = searchParams.get('q') || '';
  const { isAuthenticated, isLoading: authLoading, lang } = useAuth();
  const { showNote } = useNotification();

  const [groups, setGroups] = useState<Group[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const groupsRequestRef = useRef(0);
  const [isSearch, setIsSearch] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [refresh, setRefresh] = useState(0);

  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login?backurl=/groups');
    }
  }, [authLoading, isAuthenticated, router]);

  const loadGroups = useCallback(async (searchQuery: string) => {
    const requestId = ++groupsRequestRef.current;
    let hasCached = false;
    try {
      if (!searchQuery) {
        const parsed = cache.get<Group[]>('groups_cache', { category: 'groups', subcategory: 'list' });
        if (parsed) {
          hasCached = true;
          setGroups(parsed);
          setIsSearch(false);
          setIsLoading(false);
        } else {
          setIsLoading(true);
        }
      } else {
        setIsLoading(true);
      }

      setErrorMsg('');

      const response = await AncialAPI.socialAction<Group[] | { groups?: Group[]; isSearch?: boolean }>('groups', searchQuery);
      if (requestId !== groupsRequestRef.current) return;
      const fetchedGroups = Array.isArray(response) ? response : (response?.groups || []);

      setGroups(fetchedGroups);
      setIsSearch(Array.isArray(response) ? !!searchQuery : (response?.isSearch ?? !!searchQuery));

      if (!searchQuery) {
        cache.set('groups_cache', fetchedGroups, { category: 'groups', subcategory: 'list' });
      }
    } catch (error) {
      if (requestId === groupsRequestRef.current) {
        console.error('Ошибка при загрузке сообществ:', error);
        if (!hasCached) setErrorMsg(lang?.loading_error || 'Ошибка загрузки');
      }
    } finally {
      if (requestId === groupsRequestRef.current) setIsLoading(false);
    }
  }, [lang?.loading_error]);

  useEffect(() => {
    if (!isAuthenticated) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- загрузка по URL или после создания сообщества
    void loadGroups(qQuery);
    return () => { groupsRequestRef.current += 1; };
  }, [isAuthenticated, loadGroups, qQuery, refresh]);

  const handleSearch = useCallback((nextQuery: string) => {
    router.push(`?q=${encodeURIComponent(nextQuery)}`);
  }, [router]);

  const handleResetSearch = useCallback(() => {
    router.push('/groups');
  }, [router]);

  const handleOpenCreate = useCallback(() => {
    setIsModalOpen(true);
  }, []);

  const handleCloseCreate = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const handleCreateGroup = useCallback(async (grTitle: string, grDesc: string): Promise<boolean> => {
    try {
      const response = await AncialAPI.createGroup<{ message?: string; slnk?: string; id?: number }>({ gr_title: grTitle, gr_desc: grDesc });

      const msg = getApiMessage(response?.message, lang, lang?.groupcreated || 'Сообщество создано!');
      showNote({ content: msg, type: 'success', time: 5 });

      setIsModalOpen(false);
      setRefresh((value) => value + 1);
      return true;
    } catch (error) {
      if (handleEmailRequirement(error)) return false;
      console.error('Ошибка создания сообщества:', error);
      const rawMsg = error instanceof Error ? error.message : null;
      showNote({ content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Произошла ошибка'), type: 'error', time: 5 });
      return false;
    }
  }, [lang, showNote]);

  if (authLoading || (!isAuthenticated && !authLoading)) {
    // Загрузка авторизации: индикатор по центру страницы.
    return <SkeletonPage narrow><SkeletonRows rows={8} mediaClassName="h-14 w-14" /></SkeletonPage>;
  }

  return (
    <div className="flex flex-col justify-center items-center py-3">
      <GroupsSearchHeader
        title={lang?.groups || 'Сообщества'}
        isSearch={Boolean(qQuery)}
        initialQuery={qQuery}
        onResetSearch={handleResetSearch}
        onSubmitSearch={handleSearch}
        placeholder={lang?.groups_search || 'Поиск сообществ...'}
        onOpenCreate={handleOpenCreate}
      />

      <div className="overflow-hidden border border-transparent md:border-zinc-600/30 md:bg-zinc-900 md:rounded-3xl md:shadow w-full max-w-3xl transition-[background-color,border-color,border-radius,box-shadow] ease-[ease] duration-300">
        {isLoading ? (
          <div className="w-full flex flex-col">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-3">
                <div className="w-16 h-16 rounded-full shrink-0 bg-zinc-800 animate-pulse"></div>
                <div className="flex flex-col flex-grow justify-center gap-2">
                  <div className="h-4 w-40 bg-zinc-800 rounded-full animate-pulse"></div>
                </div>
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <ErrorState variant="inline" title={errorMsg} onRetry={() => void loadGroups(qQuery)} />
        ) : groups.length === 0 ? (
          <ZippyEmptyState
            image="/img/zippy/zippy-nogroups.webp"
            title={lang?.nogroups || 'Нет сообществ'}
            description={isSearch ? (lang?.nosgroupsdesc || 'Ничего не найдено') : (lang?.nogroupsdesc || 'Вы еще никуда не подписались')}
          />
        ) : (
          groups.map((group, index) => (
            <React.Fragment key={group.id || index}>
              {(index + 1) % 6 === 0 && <YandexRtb className="" />}
              <GroupRow group={group} />
            </React.Fragment>
          ))
        )}
      </div>

      <CreateGroupModal
        isOpen={isModalOpen}
        onClose={handleCloseCreate}
        onSubmit={handleCreateGroup}
        title={lang?.new_group || 'Новое сообщество'}
        namePlaceholder={lang?.group_name || 'Название сообщества'}
        nameExample={lang?.group_name_example || 'Например, Любители кофе'}
        descPlaceholder={lang?.description || 'Описание'}
        descExample={lang?.group_desc_example || 'Расскажите, о чём ваше сообщество...'}
        createLabel={lang?.create || 'Создать'}
      />
    </div>
  );
}

export default function GroupsPage() {
  return (
    <Suspense fallback={
      <div className="w-full max-w-3xl mx-auto flex flex-col md:mt-3 border border-transparent md:border-zinc-600/30 md:bg-zinc-900 md:rounded-3xl">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-3">
            <div className="w-16 h-16 rounded-full shrink-0 bg-zinc-800 animate-pulse"></div>
            <div className="flex flex-col flex-grow justify-center gap-2">
              <div className="h-4 w-40 bg-zinc-800 rounded-full animate-pulse"></div>
            </div>
          </div>
        ))}
      </div>
    }>
      <GroupsContent />
    </Suspense>
  );
}
