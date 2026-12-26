'use client';

import React, { useEffect, useRef, useState } from 'react';
import AccountName from '../../components/account-name';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { useCopyToClipboard } from '../../hooks/use-copy-to-clipboard';
import { AncialAPI, getApiMessage } from '../../lib/api-v2';
import { uploadImage } from '../../lib/upload';
import { FALLBACK_AVATAR, normalizeAssetUrl } from '../lib/messages-shared';
import { SITE_URL } from '../../config';
import { globalWS } from '../../lib/global-ws';
import type { CommunityPermissionMap } from '../../group/[link]/lib/community-types';
import { resolveCommunityChatAccess } from '../lib/community-chat-access';
import { groupInfoActions } from '../lib/group-info-actions';
import {
  getCommunityRoleBadgeStyle,
  getCommunityRoleLabel,
  type CommunityDisplayRole,
} from '../lib/community-role';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { publicUrl } from '../../lib/api-url';
import { SkeletonRows } from '../../components/skeletons';
import type { ChatWallpaperPresetId } from '../lib/chat-wallpapers';
import { useDialogMedia, type DialogMediaKind } from '../lib/use-dialog-media';
import { ActionTile, ChatInfoSubpage, DialogMediaPane, InfoSectionList, useMediaSections } from './chat-info-parts';
import ChatWallpaperPicker, { type ChatWallpaperPreview } from './chat-wallpaper-picker';
import { MutedBell } from './dialog-swipe-row';
import DialogSearch from './dialog-search';

interface GroupMember {
  id: number;
  username?: string;
  fname?: string;
  lname?: string;
  name?: string | null;
  img?: string;
  verify?: number;
  role: 'owner' | 'admin' | 'member';
  community_role?: CommunityDisplayRole | null;
}

interface GroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSearchSelect: (id: number) => void;
  dialogId: number;
  title: string;
  avatar: string;
  background?: string;
  backgroundPresetId?: ChatWallpaperPresetId | null;
  onBackgroundPresetChange?: (presetId: ChatWallpaperPresetId | null) => void;
  onBackgroundPreviewChange?: (preview: ChatWallpaperPreview | null) => void;
  inviteCode: string;
  canManageInvites?: boolean;
  myRole: 'owner' | 'admin' | 'member';
  members: GroupMember[];
  visibility?: 'private' | 'unlisted' | 'public' | string | null;
  joinPolicy?: 'invite' | 'open' | 'request' | string | null;
  communityId?: number | string | null;
  onOpenCommunity?: () => void;
  communityPermissions?: CommunityPermissionMap | null;
  description?: string | null;
  voiceEnabled?: boolean | number | string | null;
  onGroupUpdated: (partial?: { avatar?: string; title?: string; background?: string }) => void;
  onLeave?: () => void;
  /** Личная настройка звука беседы. */
  muted?: boolean;
  onToggleMute: () => void;
}

type ModalView = 'main' | 'add_members' | 'edit_title' | 'community_settings' | 'members' | 'background' | 'search' | DialogMediaKind;

interface ManagedCommunity {
  id: number;
  name: string;
}

interface ChatJoinRequest {
  id: number;
  user_id: number;
  username?: string;
  fname?: string;
  lname?: string;
  img?: string;
  message?: string | null;
}

export default function GroupInfoModal({
  isOpen,
  onClose,
  onSearchSelect,
  dialogId,
  title,
  avatar,
  background = '',
  backgroundPresetId = null,
  onBackgroundPresetChange,
  onBackgroundPreviewChange,
  inviteCode: initialInviteCode,
  canManageInvites: hasInvitePermission = false,
  myRole,
  members,
  visibility: initialVisibility = 'private',
  joinPolicy: initialJoinPolicy = 'invite',
  communityId: initialCommunityId = null,
  onOpenCommunity,
  communityPermissions = null,
  description: initialDescription = '',
  voiceEnabled: initialVoiceEnabled = true,
  onGroupUpdated,
  onLeave,
  muted = false,
  onToggleMute,
}: GroupInfoModalProps) {
  const { lang, user } = useAuth();
  const { showNote } = useNotification();
  const copyToClipboard = useCopyToClipboard();
  const media = useDialogMedia(dialogId, isOpen);
  const mediaSections = useMediaSections();

  const [view, setView] = useState<ModalView>('main');
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [editTitle, setEditTitle] = useState(title);
  const [currentAvatar, setCurrentAvatar] = useState(avatar);
  const [loadingAction, setLoadingAction] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [friendsList, setFriendsList] = useState<Array<{ id: number; username?: string; name?: string; fname?: string; lname?: string; img?: string; verify?: number }>>([]);

  /** Формы ответа socialAction('friends'): массив или обёртки friends/data. */
  const extractFriends = (res: unknown): Array<{ id: number; username?: string; name?: string; fname?: string; lname?: string; img?: string; verify?: number }> => {
    type FriendEntry = { id: number; username?: string; name?: string; fname?: string; lname?: string; img?: string; verify?: number };
    const r = res as FriendEntry[] | { friends?: FriendEntry[]; data?: FriendEntry[] | { friends?: FriendEntry[] } } | null;
    if (Array.isArray(r)) return r;
    if (Array.isArray(r?.friends)) return r.friends;
    if (Array.isArray(r?.data)) return r.data;
    if (r?.data && typeof r.data === 'object' && Array.isArray(r.data.friends)) return r.data.friends;
    return [];
  };
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [selectedAddUserIds, setSelectedAddUserIds] = useState<Set<number>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'public'>(initialVisibility === 'public' ? 'public' : 'private');
  const [joinPolicy, setJoinPolicy] = useState<'invite' | 'open' | 'request'>(
    initialJoinPolicy === 'request' ? 'request' : initialJoinPolicy === 'open' ? 'open' : 'invite',
  );
  const [communityId, setCommunityId] = useState(initialCommunityId ? String(initialCommunityId) : '');
  const [description, setDescription] = useState(initialDescription || '');
  const [voiceEnabled, setVoiceEnabled] = useState(
    initialVoiceEnabled === true || initialVoiceEnabled === 1 || initialVoiceEnabled === '1',
  );
  const [managedCommunities, setManagedCommunities] = useState<ManagedCommunity[]>([]);
  const [joinRequests, setJoinRequests] = useState<ChatJoinRequest[]>([]);

  const access = resolveCommunityChatAccess({
    communityId: initialCommunityId,
    legacyCanManageInvites: hasInvitePermission,
    legacyRole: myRole,
    permissions: communityPermissions,
  });
  const canManageChannel = access.canManageChannel;
  const canManageMembers = access.canManageMembers;
  const canManageJoinRequests = access.canManageJoinRequests;
  const canManageInvites = access.canManageInvites && Boolean(inviteCode || initialInviteCode);
  const isChatAdmin = myRole === 'owner' || myRole === 'admin';
  const { canOpenSettings, showInviteBelow, showLeaveTile, showMembersTile } = groupInfoActions({
    canManageChannel, canManageInvites, canManageJoinRequests, isChatAdmin,
  });
  const infoSections = [
    ...(!showMembersTile ? [{ bg: 'bg-purple-500/15', count: members.length, fill: 'fill-purple-400', icon: 'IC-user', key: 'members', label: lang?.members || 'Участники' }] : []),
    ...(onOpenCommunity ? [{ bg: 'bg-purple-500/15', fill: 'fill-purple-400', icon: 'IC-groups', key: 'community', label: lang?.open_community || 'Открыть сообщество' }] : []),
    ...mediaSections,
    ...(canManageChannel ? [{ bg: 'bg-purple-500/15', fill: 'fill-purple-400', icon: 'IC-image', key: 'background', label: lang?.chat_info_background || 'Фон чата' }] : []),
  ];
  const currentUserId = user?.id ? Number(user.id) : 0;

  useEffect(() => {
    if (isOpen) {
      // Открытие модалки: инициализация из пропов — сеттлер здесь источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setView('main');
      setEditTitle(title);
      setCurrentAvatar(avatar);
      setInviteCode(initialInviteCode);
      setSelectedAddUserIds(new Set());
      setSearchQuery('');
      setVisibility(initialVisibility === 'public' ? 'public' : 'private');
      setJoinPolicy(initialJoinPolicy === 'request' ? 'request' : initialJoinPolicy === 'open' ? 'open' : 'invite');
      setCommunityId(initialCommunityId ? String(initialCommunityId) : '');
      setDescription(initialDescription || '');
      setVoiceEnabled(initialVoiceEnabled === true || initialVoiceEnabled === 1 || initialVoiceEnabled === '1');
    }
  }, [isOpen, title, avatar, initialInviteCode, initialVisibility, initialJoinPolicy, initialCommunityId, initialDescription, initialVoiceEnabled]);

  useEffect(() => {
    if (!isOpen || !canManageJoinRequests) return;

    const refreshRequests = (payload?: unknown) => {
      const eventPayload = payload && typeof payload === 'object'
        ? payload as { data?: { dialog_id?: number | string }; dialog_id?: number | string }
        : null;
      const eventDialogId = Number(eventPayload?.data?.dialog_id ?? eventPayload?.dialog_id ?? 0);
      if (eventDialogId > 0 && eventDialogId !== dialogId) return;

      void AncialAPI.getChatJoinRequests<{ requests?: ChatJoinRequest[] }>(dialogId)
        .then((result) => setJoinRequests(Array.isArray(result?.requests) ? result.requests : []))
        .catch(() => { });
    };

    globalWS.addDialogListener('chat:join_request', refreshRequests);
    globalWS.addDialogListener('chat:join_request_resolved', refreshRequests);
    return () => {
      globalWS.removeDialogListener('chat:join_request', refreshRequests);
      globalWS.removeDialogListener('chat:join_request_resolved', refreshRequests);
    };
  }, [canManageJoinRequests, dialogId, isOpen]);

  const openCommunitySettings = async () => {
    setView('community_settings');
    const [communitiesResult, requestsResult] = await Promise.allSettled([
      canManageChannel
        ? AncialAPI.getManagedCommunities<{ communities?: ManagedCommunity[] }>()
        : Promise.resolve({ communities: [] }),
      canManageJoinRequests
        ? AncialAPI.getChatJoinRequests<{ requests?: ChatJoinRequest[] }>(dialogId)
        : Promise.resolve({ requests: [] }),
    ]);
    setManagedCommunities(
      communitiesResult.status === 'fulfilled' && Array.isArray(communitiesResult.value?.communities)
        ? communitiesResult.value.communities
        : [],
    );
    setJoinRequests(
      requestsResult.status === 'fulfilled' && Array.isArray(requestsResult.value?.requests)
        ? requestsResult.value.requests
        : [],
    );
  };

  const moderateJoinRequest = async (requestId: number, action: 'approve' | 'reject') => {
    setLoadingAction(true);
    try {
      await AncialAPI.moderateChatJoinRequest(dialogId, requestId, action);
      setJoinRequests((current) => current.filter((request) => request.id !== requestId));
      showNote({
        content: action === 'approve'
          ? (lang?.chat_request_approved || 'Заявка одобрена')
          : (lang?.chat_request_rejected || 'Заявка отклонена'),
        type: 'success',
        time: 3,
      });
      onGroupUpdated();
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.somethingwrong || 'Произошла ошибка'), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const saveCommunitySettings = async () => {
    setLoadingAction(true);
    try {
      await AncialAPI.request('/messages/GroupAction.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
          action: 'update_community_settings',
          visibility,
          join_policy: visibility === 'private' ? 'invite' : joinPolicy,
          community_id: communityId ? Number(communityId) : null,
          description: description.trim(),
          voice_enabled: voiceEnabled,
        }),
      });
      showNote({ content: lang?.chat_settings_saved || 'Настройки чата сохранены', type: 'success', time: 3 });
      setView('main');
      onGroupUpdated();
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.somethingwrong || 'Произошла ошибка'), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const fetchFriends = async () => {
    setLoadingFriends(true);
    try {
      const res = await AncialAPI.socialAction<unknown>('friends');
      const list = extractFriends(res);

      const memberIds = new Set(members.map((m) => m.id));
      setFriendsList(list.filter((f) => f?.id && !memberIds.has(Number(f.id))));
    } catch {
      showNote({ content: lang?.failed_load_friends || 'Не удалось загрузить список друзей', type: 'error', time: 3 });
    } finally {
      setLoadingFriends(false);
    }
  };

  const handleOpenAddMembers = () => {
    setView('add_members');
    setSelectedAddUserIds(new Set());
    setSearchQuery('');
    void fetchFriends();
  };

  const toggleSelectAddUser = (id: number) => {
    const next = new Set(selectedAddUserIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedAddUserIds(next);
  };

  const handleAddMembersSubmit = async () => {
    if (!selectedAddUserIds.size) return;
    setLoadingAction(true);
    try {
      const res = await AncialAPI.request<{ message?: string; added_count?: number }>('/messages/GroupAction.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
          action: 'add_members',
          user_ids: Array.from(selectedAddUserIds),
        }),
      });
      showNote({ content: getApiMessage(res?.message, lang, lang?.members_added || 'Участники добавлены'), type: 'success', time: 3 });
      setView('main');
      setSelectedAddUserIds(new Set());
      onGroupUpdated();
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_adding_members || 'Ошибка добавления участников'), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const inviteUrl = typeof window !== 'undefined'
    ? publicUrl(`/messages/invite/${inviteCode || initialInviteCode}`)
    : `${SITE_URL}/messages/invite/${inviteCode || initialInviteCode}`;

  const copyInviteLink = async () => {
    const ok = await copyToClipboard(inviteUrl);
    if (ok) {
      showNote({ content: lang?.invite_link_copied || 'Ссылка-приглашение скопирована в буфер обмена', type: 'success', time: 3 });
    } else {
      showNote({ content: inviteUrl, type: 'info', time: 5 });
    }
  };

  const handleResetInviteCode = async () => {
    setLoadingAction(true);
    try {
      const res = await AncialAPI.request<{
        invite_code: string;
        message: string;
      }>('/messages/GroupAction.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
          action: 'reset_invite_code',
        }),
      });

      if (res?.invite_code) {
        setInviteCode(res.invite_code);
        showNote({ content: lang?.invite_link_reset || 'Ссылка-приглашение сброшена', type: 'success', time: 3 });
        onGroupUpdated();
      } else {
        showNote({ content: lang?.failed_reset_invite_link || 'Не удалось сбросить ссылку', type: 'error', time: 4 });
      }
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.somethingwrong || 'Произошла ошибка =('), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingAvatar(true);
    showNote({ content: lang?.uploading_avatar || 'Загрузка аватарки...', type: 'info', time: 3 });

    try {
      const imageUrl = await uploadImage(file, { type: 'avatar', targetType: 'dialog', targetId: dialogId });

      if (!imageUrl) {
        throw new Error(lang?.error_uploading_photo || 'Ошибка загрузки фото');
      }

      await AncialAPI.request('/messages/GroupAction.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
          action: 'update_info',
          title: title,
          avatar: imageUrl,
        }),
      });

      setCurrentAvatar(imageUrl);
      showNote({ content: lang?.group_avatar_updated || 'Аватарка группы обновлена', type: 'success', time: 3 });
      onGroupUpdated({ avatar: imageUrl });
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.error_uploading_image || 'Ошибка загрузки изображения'), type: 'error', time: 3 });
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  };

  const handleBackgroundFileUpload = async (file: File) => {
    if (!canManageChannel) {
      showNote({ content: lang?.no_permission || 'Недостаточно прав для загрузки общего фона беседы', type: 'warning', time: 3 });
      return;
    }

    setUploadingBackground(true);
    showNote({ content: lang?.['loading...'] || 'Загрузка...', type: 'info', time: 3 });
    try {
      const uploadedUrl = await uploadImage(file, { type: 'cover', targetType: 'dialog', targetId: dialogId });
      if (!uploadedUrl) throw new Error(lang?.error_uploading_image || 'Ошибка загрузки изображения');

      const result = await AncialAPI.updateDialogBackground<{ image_url?: string }>(dialogId, uploadedUrl);
      const nextBackground = result?.image_url || uploadedUrl;
      onBackgroundPresetChange?.(null);
      onGroupUpdated({ background: nextBackground });
      showNote({ content: lang?.backgroundupdated || 'Фон обновлён', type: 'success', time: 3 });
    } catch (err: unknown) {
      showNote({
        content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_to_update_background || 'Не удалось обновить фон'),
        type: 'error',
        time: 4,
      });
    } finally {
      setUploadingBackground(false);
    }
  };

  const handleBackgroundClear = async () => {
    onBackgroundPresetChange?.(null);
    if (!canManageChannel || !background || uploadingBackground) return;

    setUploadingBackground(true);
    try {
      await AncialAPI.updateDialogBackground(dialogId, '');
      onGroupUpdated({ background: '' });
      showNote({ content: lang?.done || 'Готово', type: 'success', time: 3 });
    } catch (err: unknown) {
      showNote({
        content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_to_update_background || 'Не удалось обновить фон'),
        type: 'error',
        time: 4,
      });
    } finally {
      setUploadingBackground(false);
    }
  };

  const handleSaveTitle = async () => {
    if (!editTitle.trim() || editTitle.trim() === title) {
      setView('main');
      return;
    }

    setLoadingAction(true);
    try {
      await AncialAPI.request('/messages/GroupAction.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
          action: 'update_info',
          title: editTitle.trim(),
          avatar: currentAvatar || avatar,
        }),
      });

      showNote({ content: lang?.group_name_updated || 'Название группы обновлено', type: 'success', time: 3 });
      setView('main');
      onGroupUpdated({ title: editTitle.trim() });
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_update_group_name || 'Не удалось обновить название'), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const handleRemoveMember = async (targetUid: number) => {
    setLoadingAction(true);
    try {
      await AncialAPI.request('/messages/GroupAction.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
          action: 'remove_member',
          target_user_id: targetUid,
        }),
      });

      showNote({ content: lang?.member_removed_from_chat || 'Участник удален из чата', type: 'success', time: 3 });
      onGroupUpdated();
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_remove_member || 'Не удалось удалить участника'), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const handleLeaveGroup = async () => {
    setLoadingAction(true);
    try {
      await AncialAPI.request('/messages/LeaveGroup.php', {
        method: 'POST',
        body: JSON.stringify({
          dialog_id: dialogId,
        }),
      });

      showNote({ content: lang?.you_left_group || 'Вы вышли из беседы', type: 'info', time: 3 });
      onClose();
      if (onLeave) {
        onLeave();
      } else {
        onGroupUpdated();
      }
    } catch (err) {
      showNote({ content: getApiMessage(err instanceof Error ? err.message : null, lang, lang?.failed_leave_chat || 'Не удалось выйти из чата'), type: 'error', time: 4 });
    } finally {
      setLoadingAction(false);
    }
  };

  const filteredFriends = friendsList.filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const fullName = (f.name || `${f.fname || ''} ${f.lname || ''}`).toLowerCase();
    const uname = (f.username || '').toLowerCase();
    return fullName.includes(q) || uname.includes(q);
  });

  const getMembersCountText = (count: number) => {
    if (count === 1) return `${count} ${lang?.group_members_1 || 'участник'}`;
    if (count > 1 && count < 5) return `${count} ${lang?.group_members_2_4 || 'участника'}`;
    return `${count} ${lang?.group_members_5 || 'участников'}`;
  };

  const openMessage = (id: number) => {
    onClose();
    onSearchSelect(id);
  };

  return (
    <ChatInfoSubpage
      isOpen={isOpen}
      onClose={onClose}
      title={
        view === 'main'
          ? (lang?.chat_info || 'Информация')
          : view === 'background'
            ? (lang?.chat_info_background || 'Фон чата')
            : view === 'add_members'
              ? (lang?.add_members || 'Добавление участников')
              : view === 'edit_title'
                ? (lang?.edit_chat || 'Изменить чат')
                : view === 'community_settings'
                  ? (lang?.chat_settings || 'Настройки доступа')
                  : view === 'members'
                    ? `${lang?.members || 'Участники'} (${members.length})`
                    : view === 'search' ? (lang?.chat_search_messages || 'Поиск по сообщениям') : mediaSections.find((section) => section.key === view)?.label ?? ''
      }
      onBack={view !== 'main' ? () => setView('main') : undefined}
      backLabel={lang?.back || 'Назад'}
      fullBleed={view === 'background'}
      wide={view === 'media'}
      viewKey={view}
    >
      {view === 'background' && canManageChannel ? (
        <ChatWallpaperPicker
          currentPresetId={backgroundPresetId}
          currentCustomUrl={background}
          uploading={uploadingBackground}
          onBack={() => setView('main')}
          onApplyPreset={(presetId) => {
            onBackgroundPresetChange?.(presetId);
          }}
          onUploadCustomFile={handleBackgroundFileUpload}
          onClearAll={handleBackgroundClear}
          onPreviewChange={onBackgroundPreviewChange}
        />
      ) : (
      <div className="flex flex-col gap-3 text-white">
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleAvatarUpload}
        />

        {/* --- VIEW 1: ГЛАВНЫЙ ЭКРАН (тот же вид и размер, что у личного диалога) --- */}
        {view === 'main' && (
          <>
            <div className="flex flex-col items-center gap-1.5 text-center">
              <div
                className={`relative group shrink-0 ${canManageChannel ? 'cursor-pointer active:scale-95 duration-300' : ''}`}
                onClick={() => canManageChannel && avatarInputRef.current?.click()}
                data-tip={canManageChannel ? (lang?.change_group_avatar || 'Сменить аватарку группы') : undefined}
              >
                <AppImage
                  width={112}
                  height={112}
                  fallbackSrc={FALLBACK_AVATAR}
                  src={normalizeAssetUrl(currentAvatar || avatar, FALLBACK_AVATAR)}
                  alt=""
                  className="h-28 w-28 rounded-full object-cover shadow group-hover:opacity-85 transition-opacity ease-[ease] duration-300"
                />
                {canManageChannel && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity ease-[ease] duration-300 group-hover:opacity-100">
                    {uploadingAvatar ? (
                      <Icon name="IC-loader" className="h-6 w-6 animate-spin fill-white" />
                    ) : (
                      <Icon name="IC-edit" className="h-6 w-6 fill-white" />
                    )}
                  </div>
                )}
              </div>
              <span className="max-w-full truncate text-2xl font-bold text-white">{title}</span>
              <span className="text-sm text-zinc-400">{getMembersCountText(members.length)}</span>
              {description ? <p className="max-w-md text-sm text-zinc-300">{description}</p> : null}
            </div>

            {/* Быстрые действия */}
            <div className="grid grid-cols-4 gap-3">
              {canManageInvites && !showInviteBelow ? (
                <ActionTile label={lang?.invite || 'Пригласить'} onClick={copyInviteLink}>
                  <Icon name="IC-plus" className="h-6 w-6 fill-current" />
                </ActionTile>
              ) : null}
              {canManageChannel ? (
                <ActionTile
                  label={lang?.edit_action || 'Изменить'}
                  onClick={() => {
                    setEditTitle(title);
                    setView('edit_title');
                  }}
                >
                  <Icon name="IC-edit" className="h-6 w-6 fill-current" />
                </ActionTile>
              ) : null}
              {canOpenSettings ? (
                <ActionTile label={lang?.settings || 'Настройки'} onClick={() => void openCommunitySettings()}>
                  <Icon name="IC-settings" className="h-6 w-6 fill-current" />
                </ActionTile>
              ) : null}
              <ActionTile active={muted} label={muted ? (lang?.dialog_unmute || 'Включить звук') : (lang?.dialog_mute || 'Без звука')} onClick={onToggleMute}>
                {muted ? <Icon name="IC-notification" className="h-6 w-6 fill-current" /> : <MutedBell className="h-6 w-6" />}
              </ActionTile>
              {showMembersTile ? (
                <ActionTile label={lang?.members || 'Участники'} onClick={() => setView('members')}>
                  <Icon name="IC-user" className="h-6 w-6 fill-current" />
                </ActionTile>
              ) : null}
              {showLeaveTile ? (
                <ActionTile danger disabled={loadingAction} label={lang?.leave || 'Покинуть'} onClick={() => void handleLeaveGroup()}>
                  <Icon name="IC-exit" className="h-6 w-6 fill-current" />
                </ActionTile>
              ) : null}
              <ActionTile label={lang?.chat_search_action || 'Поиск'} onClick={() => setView('search')}>
                <Icon name="IC-search" className="h-6 w-6 fill-current" />
              </ActionTile>
            </div>

            {/* Разделы: каждый — на своём экране. */}
            {infoSections.length > 0 ? (
              <InfoSectionList onOpen={(key) => {
                if (key === 'community') onOpenCommunity?.();
                else setView(key as ModalView);
              }} sections={infoSections} />
            ) : null}

            {showInviteBelow ? (
              <button
                type="button"
                onClick={copyInviteLink}
                className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-white transition-[background-color,transform] duration-300 hover:bg-zinc-700 active:scale-95"
              >
                <Icon name="IC-plus" className="h-5 w-5 fill-current" />
                {lang?.invite || 'Пригласить'}
              </button>
            ) : null}

            {!showLeaveTile ? <button
              type="button"
              onClick={handleLeaveGroup}
              disabled={loadingAction}
              className="glass-panel [--glass-tint:var(--color-red-500)] [--glass-alpha:0.25] hover:[--glass-tint:var(--color-red-500)] hover:[--glass-alpha:0.4] flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-zinc-600/30 px-4 py-2.5 text-red-300 transition-[var(--glass-filter-transition,backdrop-filter),background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 disabled:opacity-50"
            >
              <Icon name="IC-exit" className="h-5 w-5 fill-current" />
              {lang?.leave || 'Покинуть'}
            </button> : null}
          </>
        )}

        {/* --- VIEW: УЧАСТНИКИ --- */}
        {view === 'members' && (
          <div className="flex flex-col gap-3">
            {(canManageMembers || canManageInvites) && (
              <button
                type="button"
                onClick={handleOpenAddMembers}
                className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-zinc-600/30 bg-zinc-800 px-4 py-2.5 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
              >
                <Icon name="IC-plus" className="h-5 w-5 fill-current" />
                {lang?.add_member_btn || 'Добавить участника'}
              </button>
            )}
            <div className="flex flex-col">
              {members.map((member) => {
                const userObj = {
                  id: member.id,
                  username: member.username,
                  fname: member.fname || member.name || member.username || (lang?.user_fallback || 'Пользователь'),
                  lname: member.lname || '',
                  img: member.img,
                  verify: member.verify,
                };
                const communityRoleLabel = getCommunityRoleLabel(member.community_role, lang);
                return (
                  <div key={member.id} className="flex items-center justify-between gap-3 rounded-3xl p-1.5 transition-colors ease-[ease] duration-300 hover:bg-zinc-800/40">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <AppImage
                        width={48}
                        height={48}
                        fallbackSrc={FALLBACK_AVATAR}
                        src={normalizeAssetUrl(member.img, FALLBACK_AVATAR)}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-full object-cover"
                      />
                      <div className="flex min-w-0 flex-col">
                        <AccountName user={userObj} nameClassName="truncate text-sm font-medium text-white" />
                      </div>
                    </div>
                    <div className="flex min-w-0 shrink-0 items-center justify-end gap-3">
                      {communityRoleLabel ? (
                        <span
                          className="max-w-32 truncate rounded-full border px-3 py-1.5 text-xs"
                          style={getCommunityRoleBadgeStyle(member.community_role!)}
                          data-tip={communityRoleLabel}
                        >
                          {communityRoleLabel}
                        </span>
                      ) : (!initialCommunityId && member.role === 'owner' ? (
                        <span className="rounded-full border border-zinc-600/30 bg-purple-500/25 px-3 py-1.5 text-xs text-purple-400">
                          {lang?.role_owner || 'Создатель'}
                        </span>
                      ) : null)}
                      {canManageMembers && member.id !== currentUserId && member.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.id)}
                          disabled={loadingAction}
                          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition-[color,background-color,transform] duration-300 hover:bg-red-500/20 hover:text-red-400 active:scale-95"
                          data-tip={lang?.remove_from_group || 'Исключить из группы'}
                          aria-label={lang?.remove_from_group || 'Исключить из группы'}
                        >
                          <Icon name="IC-close-material" className="h-4 w-4 fill-current" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {(view === 'media' || view === 'links' || view === 'tracks') && (
          <DialogMediaPane isOpen={isOpen} kind={view} media={media} onOpenMessage={openMessage} />
        )}
        {view === 'search' && isOpen && <DialogSearch dialogId={dialogId} onSelect={openMessage} />}

        {/* --- VIEW 2: ИЗМЕНЕНИЕ НАЗВАНИЯ --- */}
        {view === 'edit_title' && (
          <div className="flex flex-col w-full gap-3">
            <div className="flex items-center justify-center gap-3 w-full">
              <div
                className={`relative group shrink-0 ${canManageChannel ? 'cursor-pointer' : ''}`}
                onClick={() => canManageChannel && avatarInputRef.current?.click()}
                data-tip={canManageChannel ? (lang?.change_group_avatar || 'Сменить аватарку группы') : undefined}
              >
                <AppImage
                  width={80}
                  height={80}
                  fallbackSrc={FALLBACK_AVATAR}
                  src={normalizeAssetUrl(currentAvatar || avatar, FALLBACK_AVATAR)}
                  alt=""
                  className="w-20 h-20 rounded-full object-cover shadow-lg border border-zinc-600/30 group-hover:opacity-85 transition-opacity ease-[ease] duration-300"
                />
                {canManageChannel && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity ease-[ease] duration-300">
                    {uploadingAvatar ? (
                      <Icon name="IC-loader" className="w-6 h-6 animate-spin fill-white" />
                    ) : (
                      <Icon name="IC-edit" className="w-6 h-6 fill-white" />
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col w-full -mt-3.5">
                <span className="text-zinc-400 pl-4 z-20">{lang?.chat_name || 'Название чата'}</span>
                <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder={lang?.eg_chat_name || 'Например: Проект Zypo'}
                    className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
                    autoFocus
                  />
                </div>
              </div>
            </div>
            <div className={`grid ${canManageInvites ? 'grid-cols-2' : 'grid-cols-1'} gap-3 w-full items-center justify-center`}>
              {canManageInvites && (
                <button
                  type="button"
                  onClick={handleResetInviteCode}
                  disabled={loadingAction}
                  className="w-full p-3 rounded-3xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-white text-sm transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer border border-zinc-600/30"
                >
                  {lang?.reset_link || 'Сбросить ссылку'}
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveTitle}
                disabled={loadingAction || !editTitle.trim()}
                className="w-full p-3 rounded-3xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer border border-zinc-600/30"
              >
                {loadingAction ? (lang?.saving || 'Сохранение...') : (lang?.save || 'Сохранить')}
              </button>
            </div>
          </div>
        )}

        {view === 'community_settings' && (
          <div className="flex flex-col gap-3">
            {canManageChannel ? (
              <>
                {/* Доступ к чату */}
                <div className="flex flex-col w-full">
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

                {visibility === 'public' ? (
                  <>
                    {/* Как вступать */}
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

                    {/* Сообщество */}
                    <div className="flex flex-col w-full -mt-3">
                      <span className="text-zinc-400 pl-4 z-20">{lang?.chat_community || 'Сообщество'}</span>
                      <div className="flex bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
                        <select
                          value={communityId}
                          onChange={(event) => setCommunityId(event.target.value)}
                          className="rounded-full bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 text-white cursor-pointer"
                        >
                          <option value="" className="bg-zinc-800 text-white">{lang?.chat_without_community || 'Без привязки к сообществу'}</option>
                          {managedCommunities.map((community) => (
                            <option key={community.id} value={community.id} className="bg-zinc-800 text-white">{community.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Описание */}
                    <div className="flex flex-col w-full -mt-3">
                      <span className="text-zinc-400 pl-4 z-20">{lang?.chat_description_placeholder || 'Коротко опишите тему чата'}</span>
                      <div className="flex bg-zinc-800/90 rounded-3xl w-full p-2 -mt-3 z-10 border border-zinc-600/30">
                        <textarea
                          value={description}
                          onChange={(event) => setDescription(event.target.value)}
                          maxLength={500}
                          rows={4}
                          placeholder={lang?.chat_description_placeholder || 'Коротко опишите тему чата'}
                          className="resize-none w-full bg-transparent p-1 text-sm outline-none placeholder:text-zinc-600 text-white"
                        />
                      </div>
                    </div>
                  </>
                ) : null}

                <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-zinc-300">
                  <span>{lang?.chat_voice_enabled || 'Групповые звонки'}</span>
                  <span className="flex h-6 items-center">
                    <span className="relative inline-flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={voiceEnabled}
                        onChange={(event) => setVoiceEnabled(event.target.checked)}
                        className="peer sr-only"
                      />
                      <span className="group h-6 w-10 rounded-full bg-zinc-800 transition-[background-color,border-radius,height,left,scale,top,transform,translate,width] ease-[ease] duration-300 after:absolute after:left-0 after:top-0 after:flex after:h-6 after:w-6 after:items-center after:justify-center after:rounded-full after:bg-red-500 after:transition after:ease-[ease] after:duration-300 peer-checked:after:translate-x-4 peer-checked:after:bg-green-500 peer-hover:after:scale-105" />
                    </span>
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => void saveCommunitySettings()}
                  disabled={loadingAction}
                  className="w-full cursor-pointer rounded-3xl border border-zinc-600/30 bg-purple-600 p-3 text-sm text-white transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-purple-500 active:scale-95 disabled:opacity-50"
                >
                  {loadingAction ? (lang?.saving || 'Сохранение...') : (lang?.save || 'Сохранить')}
                </button>
              </>
            ) : null}

            {canManageJoinRequests ? <div className="flex flex-col gap-1.5">
              <span className="text-sm text-zinc-300">{lang?.chat_join_requests || 'Заявки на вступление'}</span>
              {joinRequests.length ? joinRequests.map((request) => (
                <div key={request.id} className="flex items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-800 p-1.5">
                  <AppImage
                    width={40}
                    height={40}
                    fallbackSrc={FALLBACK_AVATAR}
                    src={normalizeAssetUrl(request.img, FALLBACK_AVATAR)}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-full object-cover"
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm">{`${request.fname || ''} ${request.lname || ''}`.trim() || request.username}</span>
                    {request.message ? <span className="truncate text-xs text-zinc-400">{request.message}</span> : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => void moderateJoinRequest(request.id, 'approve')}
                    disabled={loadingAction}
                    aria-label={lang?.approve || 'Одобрить'}
                    className="h-9 w-9 cursor-pointer rounded-full bg-emerald-600 text-lg transition-[opacity,scale,transform] ease-[ease] duration-300 active:scale-95 disabled:opacity-50"
                  >✓</button>
                  <button
                    type="button"
                    onClick={() => void moderateJoinRequest(request.id, 'reject')}
                    disabled={loadingAction}
                    aria-label={lang?.decline || 'Отклонить'}
                    className="h-9 w-9 cursor-pointer rounded-full bg-red-600 text-lg transition-[opacity,scale,transform] ease-[ease] duration-300 active:scale-95 disabled:opacity-50"
                  >×</button>
                </div>
              )) : (
                <span className="rounded-3xl border border-zinc-600/30 bg-zinc-800 p-3 text-xs text-zinc-400">
                  {lang?.chat_join_requests_empty || 'Новых заявок нет'}
                </span>
              )}
            </div> : null}
          </div>
        )}

        {/* --- VIEW 3: ДОБАВЛЕНИЕ УЧАСТНИКОВ --- */}
        {view === 'add_members' && (
          <div className="flex flex-col gap-3">

            <div className="z-[30] -mx-3 px-3 bg-gradient-to-b from-zinc-900 via-zinc-900/90 to-transparent">
              <div className="glass-panel [--glass-tint:var(--color-zinc-800)] [--glass-alpha:0.9] [--glass-sat:2] flex items-center justify-center border border-zinc-600/30 rounded-full w-full p-1 h-12 z-[11]">
                <input
                  className="bg-transparent w-full focus:ring-0 focus:outline-0 focus:border-0 pl-2 placeholder-zinc-600 text-white"
                  type="text"
                  placeholder={lang?.search_friends_placeholder || 'Поиск среди друзей...'}
                  aria-label={lang?.search_friends_placeholder || 'Поиск среди друзей...'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <span aria-hidden="true" className="shrink-0 w-10 h-10 flex items-center justify-center">
                  <Icon name="IC-search" className="inline w-8 h-8 fill-white" />
                </span>
              </div>
            </div>
            <div className="flex flex-col max-h-96 overflow-y-auto -mb-10 pb-8 -mt-8 pt-8 -mx-3">
              {loadingFriends ? (
                <SkeletonRows rows={6} className="px-3" />
              ) : filteredFriends.length === 0 ? (
                <span className="text-xs text-zinc-400 p-3 text-center">{lang?.friends_not_found || 'Друзья не найдены'}</span>
              ) : (
                filteredFriends.map((friend) => {
                  const isSel = selectedAddUserIds.has(friend.id);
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
                      onClick={() => toggleSelectAddUser(friend.id)}
                      className={`active:scale-95 cursor-pointer flex items-center justify-between px-3 py-1.5 hover:rounded-3xl shrink-0 duration-300 ${isSel ? 'bg-purple-500/10' : 'hover:bg-zinc-800/40'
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
                      {isSel && (
                        <Icon name="IC-check-material" className="w-5 h-5 fill-purple-500 shrink-0" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="z-[30] -mx-3 px-3 bg-gradient-to-t from-zinc-900 via-zinc-900/90 to-transparent">
              <button
                type="button"
                onClick={handleAddMembersSubmit}
                disabled={loadingAction || !selectedAddUserIds.size}
                className="w-full p-3 rounded-3xl bg-purple-600 hover:bg-purple-500 disabled:bg-purple-800 disabled:text-zinc-300 text-white text-sm transition-[background-color,color,scale,transform] ease-[ease] duration-300 active:scale-95 cursor-pointer border border-zinc-600/30 mt-1"
              >
                {loadingAction ? (lang?.adding || 'Добавление...') : `${lang?.add || 'Добавить'} (${selectedAddUserIds.size})`}
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </ChatInfoSubpage>
  );
}
