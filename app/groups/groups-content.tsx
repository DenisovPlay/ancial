'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import YandexRtb from '../components/yandex-rtb';
import Modal from '../components/modal';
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

function GroupsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qQuery = searchParams.get('q') || '';
  const { isAuthenticated, isLoading: authLoading, lang } = useAuth();
  const { showNote } = useNotification();

  const [query, setQuery] = useState(qQuery);
  const [groups, setGroups] = useState<Group[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearch, setIsSearch] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [grTitle, setGrTitle] = useState('');
  const [grDesc, setGrDesc] = useState('');

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login?backurl=/groups');
    }
  }, [authLoading, isAuthenticated, router]);

  const loadGroups = async (searchQuery: string) => {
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
      const fetchedGroups = Array.isArray(response) ? response : (response?.groups || []);

      setGroups(fetchedGroups);
      setIsSearch(Array.isArray(response) ? !!searchQuery : (response?.isSearch ?? !!searchQuery));

      if (!searchQuery && fetchedGroups.length > 0) {
        cache.set('groups_cache', fetchedGroups, { category: 'groups', subcategory: 'list' });
      }
    } catch (error) {
      console.error('Ошибка при загрузке сообществ:', error);
      if (!hasCached) {
        setErrorMsg(lang?.loading_error || 'Ошибка загрузки');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      // URL → стейт + легаси mount-загрузка: сеттлеры внутри loadGroups после await.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery(qQuery);
      loadGroups(qQuery);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-загрузка: повторный запуск при пересоздании loadGroups недопустим
  }, [qQuery, isAuthenticated]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`?q=${encodeURIComponent(query)}`);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await AncialAPI.createGroup<{ message?: string; slnk?: string; id?: number }>({ gr_title: grTitle, gr_desc: grDesc });

      const msg = getApiMessage(response?.message, lang, lang?.groupcreated || 'Сообщество создано!');
      showNote({ content: msg, type: 'success', time: 5 });

      setGrTitle('');
      setGrDesc('');
      setIsModalOpen(false);
      loadGroups(query);
    } catch (error) {
      console.error('Ошибка создания сообщества:', error);
      const rawMsg = error instanceof Error ? error.message : null;
      showNote({ content: getApiMessage(rawMsg, lang, lang?.errorhappend || 'Произошла ошибка'), type: 'error', time: 5 });
    }
  };

  if (authLoading || (!isAuthenticated && !authLoading)) {
    // Загрузка авторизации: индикатор по центру страницы.
    return <SkeletonPage narrow><SkeletonRows rows={8} mediaClassName="h-14 w-14" /></SkeletonPage>;
  }

  return (
    <div className="flex flex-col justify-center items-center py-3">
      {!qQuery ? (
        <span className="w-full max-w-3xl text-3xl font-extralight px-3 lg:px-0">
          <span>{lang?.groups || 'Сообщества'}</span>
        </span>
      ) : (
        <div className="w-full max-w-3xl px-3 lg:px-0">
          <span
            onClick={() => {
              setQuery('');
              router.push('/groups');
            }}
            className="w-fit text-3xl font-extralight hover:text-zinc-300 transition-[color,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline" />
            <span>{lang?.groups || 'Сообщества'}</span>
          </span>
        </div>
      )}

      <div className="flex gap-3 items-center relative w-full max-w-3xl p-3 lg:px-0 sticky top-0 bg-gradient-to-b from-black via-black/90 to-transparent z-[99]">
        <form onSubmit={handleSearch} className="glass-input [--glass-sat:2] flex items-center justify-center border border-zinc-600/30 rounded-full w-full p-1 h-12 z-[11]">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
            placeholder={lang?.groups_search || 'Поиск сообществ...'}
            autoComplete="off"
          />
          <button type="submit" className="cursor-pointer shrink-0 w-10 h-10 flex items-center justify-center active:scale-95 transition-[background-color,scale,transform] ease-[ease] duration-300 rounded-full hover:bg-zinc-700">
            <Icon name="IC-search" className="inline w-8 h-8 fill-white" />
          </button>
        </form>
        <button
          onClick={() => setIsModalOpen(true)}
          className="glass-panel [--glass-alpha:0.2] [--glass-sat:2] cursor-pointer shrink-0 h-12 w-12 flex items-center justify-center border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] active:scale-95 transition-[backdrop-filter,background-color,scale,transform] ease-[ease] duration-300 rounded-full"
        >
          <Icon name="IC-plus" className="inline w-8 h-8 fill-white" />
        </button>
      </div>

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
          <ErrorState variant="inline" title={errorMsg} onRetry={() => void loadGroups(query)} />
        ) : groups.length === 0 ? (
          <div className="text-center w-full flex flex-col gap-0.5 justify-center items-center pb-3">
            <AppImage skeleton={false} width={224} height={224} src="/img/load-placeholders/nothingfound.webp" className="h-56 w-auto" alt="Not found" />
            <span className="text-base text-zinc-100 w-full text-center font-black">{lang?.nogroups || 'Нет сообществ'}</span>
            <span className="text-sm text-zinc-300 w-full text-center font-medium">
              {isSearch ? (lang?.nosgroupsdesc || 'Ничего не найдено') : (lang?.nogroupsdesc || 'Вы еще никуда не подписались')}
            </span>
          </div>
        ) : (
          groups.map((group, index) => (
            <React.Fragment key={group.id || index}>
              {(index + 1) % 6 === 0 && <YandexRtb className="" />}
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
            </React.Fragment>
          ))
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={lang?.new_group || 'Новое сообщество'}>
        <form onSubmit={handleCreateGroup} className="flex flex-col gap-3">
          <input
            value={grTitle}
            onChange={(e) => setGrTitle(e.target.value)}
            type="text"
            placeholder={lang?.group_name || 'Название сообщества'}
            className="bg-zinc-800 p-2 text-zinc-100 placeholder-zinc-500 rounded-3xl h-12 outline-none border border-transparent focus:border-zinc-600 transition-colors border-zinc-600/30"
            required
          />
          <input
            value={grDesc}
            onChange={(e) => setGrDesc(e.target.value)}
            type="text"
            placeholder={lang?.description || 'Описание'}
            className="bg-zinc-800 p-2 text-zinc-100 placeholder-zinc-500 rounded-3xl h-12 outline-none border border-transparent focus:border-zinc-600 transition-colors border-zinc-600/30"
            required
          />
          <button
            type="submit"
            className="cursor-pointer w-full rounded-3xl flex items-center justify-center bg-purple-500 hover:bg-purple-600 transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95 px-3 py-2 text-white font-medium h-12 border border-zinc-600/30"
          >
            {lang?.create || 'Создать'}
          </button>
        </form>
      </Modal>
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
