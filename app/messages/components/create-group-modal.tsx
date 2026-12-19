'use client';

import React, { useEffect, useState } from 'react';

import AccountName from '../../components/account-name';
import Modal from '../../components/modal';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { FALLBACK_AVATAR, normalizeAssetUrl } from '../lib/messages-shared';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { SkeletonRows } from '../../components/skeletons';


interface FriendItem {
  id: number;
  username?: string;
  fname?: string;
  lname?: string;
  name?: string;
  img?: string;
  verify?: number;
}

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGroupCreated: (groupData: { hash: string; id: number; title: string }) => void;
}

export default function CreateGroupModal({
  isOpen,
  onClose,
  onGroupCreated,
}: CreateGroupModalProps) {
  const { lang } = useAuth();
  const { showNote } = useNotification();

  const [title, setTitle] = useState('');
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(new Set());
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [creating, setCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');
  const [joinPolicy, setJoinPolicy] = useState<'invite' | 'open' | 'request'>('invite');

  const fetchFriends = async () => {
    setLoadingFriends(true);
    try {
      let list: FriendItem[] = [];
      const res = await AncialAPI.socialAction<{
        data?: FriendItem[] | { friends?: FriendItem[] } | null;
        friends?: FriendItem[];
      } | FriendItem[]>('friends');
      if (Array.isArray(res)) {
        list = res;
      } else if (res?.data && Array.isArray(res.data)) {
        list = res.data;
      } else if (res?.friends && Array.isArray(res.friends)) {
        list = res.friends;
      } else if (!Array.isArray(res?.data) && res?.data?.friends && Array.isArray(res.data.friends)) {
        list = res.data.friends;
      }
      setFriends(list);
    } catch (err) {
      console.error('Failed to load friends for group modal', err);
    } finally {
      setLoadingFriends(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    // Открытие модалки: сброс формы — сеттлеры здесь источник правды.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitle('');
    setSelectedUserIds(new Set());
    setSearchQuery('');
    setVisibility('private');
    setJoinPolicy('invite');
    void fetchFriends();
  }, [isOpen]);

  const toggleSelectUser = (id: number) => {
    const next = new Set(selectedUserIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedUserIds(next);
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      showNote({ content: lang?.enter_chat_name || 'Введите название беседы', type: 'error', time: 3 });
      return;
    }

    setCreating(true);
    try {
      const res = await AncialAPI.request<{
        hash: string;
        id: number;
        title: string;
      }>('/messages/CreateGroup.php', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          user_ids: Array.from(selectedUserIds),
          visibility,
          join_policy: visibility === 'private' ? 'invite' : joinPolicy,
          community_id: null,
          description: '',
          voice_enabled: true,
        }),
      });

      if (res?.hash) {
        showNote({ content: lang?.group_chat_created || 'Групповой чат создан', type: 'success', time: 3 });
        onGroupCreated(res);
        onClose();
      } else {
        showNote({ content: lang?.failed_create_chat || 'Не удалось создать чат', type: 'error', time: 4 });
      }
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_creating_group || 'Ошибка при создании группы'), type: 'error', time: 4 });
    } finally {
      setCreating(false);
    }
  };

  const filteredFriends = friends.filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const fullName = (f.name || `${f.fname || ''} ${f.lname || ''}`).toLowerCase();
    const uname = (f.username || '').toLowerCase();
    return fullName.includes(q) || uname.includes(q);
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={lang?.create_group_chat || 'Создать групповой чат'}
      width="md"
      bodyClassName="p-3 pt-14"
    >
      <div className="flex flex-col gap-3 text-white">

        {/* Название чата */}
        <div className="flex flex-col w-full -mt-3.5">
          <span className="text-zinc-400 pl-4 z-20">{lang?.chat_name || 'Название чата'}</span>
          <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
            <input
              type="text"
              placeholder={lang?.eg_chat_name || 'Например: Проект Zypo'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
            />
          </div>
        </div>

        {/* Доступ к чату */}
        <div className="flex flex-col w-full -mt-3">
          <span className="text-zinc-400 pl-4 z-20">{lang?.chat_visibility || 'Доступ к чату'}</span>
          <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
            <select
              value={visibility}
              onChange={(event) => {
                const nextVisibility = event.target.value === 'public' ? 'public' : 'private';
                setVisibility(nextVisibility);
                if (nextVisibility === 'private') setJoinPolicy('invite');
              }}
              className="rounded-full bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 text-white cursor-pointer"
            >
              <option value="private" className="bg-zinc-800 text-white">{lang?.chat_visibility_private || 'Приватный — только по приглашению'}</option>
              <option value="public" className="bg-zinc-800 text-white">{lang?.chat_visibility_public || 'Публичный — виден всем'}</option>
            </select>
          </div>
        </div>

        {/* Как вступать (только для публичных) */}
        {visibility === 'public' && (
          <div className="flex flex-col w-full -mt-3">
            <span className="text-zinc-400 pl-4 z-20">{lang?.chat_join_policy || 'Как вступать'}</span>
            <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
              <select
                value={joinPolicy}
                onChange={(event) => setJoinPolicy(event.target.value === 'request' ? 'request' : 'open')}
                className="rounded-full bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 text-white cursor-pointer"
              >
                <option value="open" className="bg-zinc-800 text-white">{lang?.chat_join_open || 'Свободный вход'}</option>
                <option value="request" className="bg-zinc-800 text-white">{lang?.chat_join_request || 'По заявке'}</option>
              </select>
            </div>
          </div>
        )}

        {/* Поиск */}
        <div className="z-[30] -mx-3 px-3 bg-gradient-to-b from-zinc-900 via-zinc-900/90 to-transparent">
          <div className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.9] [--glass-sat:2] flex items-center justify-center border border-zinc-600/30 rounded-full w-full p-1 h-12 z-[11]">
            <input
              className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
              type="text"
              placeholder={lang?.search_friends_placeholder || 'Поиск среди друзей...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <button className="cursor-pointer shrink-0 w-10 h-10 flex items-center justify-center active:scale-95 transition-[background-color,scale,transform] ease-[ease] duration-300 rounded-full hover:bg-zinc-700">
              <Icon name="IC-search" className="inline w-8 h-8 fill-white" />
            </button>
          </div>
        </div>

        {/* Список друзей */}
        <div className="flex flex-col max-h-72 overflow-y-auto -mb-10 pb-8 -mt-8 pt-8 -mx-3">
          {loadingFriends ? (
            <SkeletonRows rows={6} className="px-3" />
          ) : filteredFriends.length === 0 ? (
            <span className="text-xs text-zinc-400 p-3 text-center">{lang?.friends_not_found || 'Друзья не найдены'}</span>
          ) : (
            filteredFriends.map((friend) => {
              const isSelected = selectedUserIds.has(friend.id);
              const userObj = {
                id: friend.id,
                username: friend.username,
                fname: friend.fname || friend.name || friend.username || (lang?.user_fallback || 'Пользователь'),
                lname: friend.lname || '',
                img: friend.img,
                verify: friend.verify,
              };
              return (
                <div
                  key={friend.id}
                  onClick={() => toggleSelectUser(friend.id)}
                  className={`cursor-pointer flex items-center justify-between px-3 py-1.5 hover:rounded-3xl shrink-0 duration-300 ${isSelected ? 'bg-purple-500/10' : 'hover:bg-zinc-800/40'
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AppImage
                      width={48}
                      height={48}
                      fallbackSrc={FALLBACK_AVATAR}
                      src={normalizeAssetUrl(friend.img, FALLBACK_AVATAR)}
                      alt=""
                      className="w-12 h-12 rounded-full object-cover shrink-0"
                    />
                    <div className="flex flex-col min-w-0">
                      <AccountName user={userObj} nameClassName="text-sm font-medium text-white truncate" />
                      {friend.username && (
                        <span className="text-xs text-zinc-400 truncate">@{friend.username}</span>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <Icon name="IC-check-material" className="w-5 h-5 fill-purple-500 shrink-0" />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Кнопка создания */}
        <div className="z-[30] -mx-3 px-3 bg-gradient-to-t from-zinc-900 via-zinc-900/90 to-transparent">
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating || !title.trim()}
            className="w-full p-3 rounded-3xl bg-purple-600 hover:bg-purple-500 text-white text-sm transition-[background-color,color,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer shadow-lg disabled:bg-purple-800 disabled:text-zinc-300 border border-zinc-600/30"
          >
            {creating ? (lang?.creating || 'Создание...') : `${lang?.create_chat || 'Создать беседу'}${selectedUserIds.size ? ` (${selectedUserIds.size})` : ''}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
