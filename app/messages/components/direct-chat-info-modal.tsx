'use client';

import { useState } from 'react';

import AccountName from '../../components/account-name';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/cn';
import type { ChatWallpaperPresetId } from '../lib/chat-wallpapers';
import { FALLBACK_AVATAR, normalizeAssetUrl } from '../lib/messages-shared';
import { useDialogMedia, type DialogMediaKind } from '../lib/use-dialog-media';
import { ActionTile, ChatInfoSubpage, DialogMediaPane, InfoSectionList, useMediaSections } from './chat-info-parts';
import ChatWallpaperPicker, { type ChatWallpaperPreview } from './chat-wallpaper-picker';
import { MutedBell } from './dialog-swipe-row';
import DialogSearch from './dialog-search';

interface DirectChatInfoModalProps {
  about?: string | null;
  avatar: string;
  background: {
    onApplyPreset: (presetId: ChatWallpaperPresetId | null) => Promise<void> | void;
    onClearAll: () => Promise<void> | void;
    onPreviewChange?: (preview: ChatWallpaperPreview | null) => void;
    onUploadFile: (file: File) => Promise<void>;
    presetId: ChatWallpaperPresetId | null;
    uploading: boolean;
    url: string;
  };
  badges?: string | null;
  callActive?: boolean;
  dialogId: number;
  isOpen: boolean;
  isSaved?: boolean;
  muted: boolean;
  name: string;
  onClose: () => void;
  onDelete: () => void;
  onOpenProfile?: () => void;
  onSearchSelect: (id: number) => void;
  onStartCall: () => void;
  onToggleMute: () => void;
  statusLabel: string;
  username?: string | null;
  verify?: number | string | null;
}

type InfoView = 'background' | 'main' | 'search' | DialogMediaKind;

/**
 * Подстраница «Информация о чате» личного диалога внутри правой панели чата:
 * собеседник, быстрые действия, разделы «Медиа / Ссылки / Треки / Фон чата» и удаление диалога.
 */
export default function DirectChatInfoModal({
  about,
  avatar,
  background,
  badges,
  callActive,
  dialogId,
  isOpen,
  isSaved = false,
  muted,
  name,
  onClose,
  onDelete,
  onOpenProfile,
  onSearchSelect,
  onStartCall,
  onToggleMute,
  statusLabel,
  username,
  verify,
}: DirectChatInfoModalProps) {
  const { lang } = useAuth();
  const [view, setView] = useState<InfoView>('main');
  const media = useDialogMedia(dialogId, isOpen);
  const mediaSections = useMediaSections();
  const backgroundLabel = lang?.chat_info_background || 'Фон чата';

  const close = () => {
    setView('main');
    onClose();
  };

  const openMessage = (id: number) => {
    close();
    onSearchSelect(id);
  };

  const sectionTitle = view === 'background' ? backgroundLabel : view === 'search' ? (lang?.chat_search_messages || 'Поиск по сообщениям') : mediaSections.find((section) => section.key === view)?.label ?? '';

  return (
    <ChatInfoSubpage
      isOpen={isOpen}
      onClose={close}
      onBack={view === 'main' ? undefined : () => setView('main')}
      title={view === 'main' ? (lang?.chat_info || 'Информация') : sectionTitle}
      backLabel={lang?.back || 'Назад'}
      fullBleed={view === 'background'}
      wide={view === 'media'}
      viewKey={view}
    >
      {view === 'main' ? (
        <div className="flex flex-col gap-3">
          {/* Собеседник */}
          <div className="flex flex-col items-center gap-1.5 text-center">
            {isSaved ? (
              <span className="flex h-28 w-28 items-center justify-center rounded-full border border-zinc-600/30 bg-purple-500/20 shadow">
                <Icon name="IC-bookmark-filled" className="h-12 w-12 fill-purple-300" />
              </span>
            ) : (
              <AppImage
                width={112}
                height={112}
                fallbackSrc={FALLBACK_AVATAR}
                src={normalizeAssetUrl(avatar, FALLBACK_AVATAR)}
                alt={name}
                className="h-28 w-28 rounded-full object-cover shadow"
              />
            )}
            <AccountName
              as="span"
              user={{ badges: isSaved ? undefined : badges, name, verify: isSaved ? 0 : verify }}
              nameClassName="text-2xl font-bold text-white"
              className="flex max-w-full justify-center truncate"
            />
            <span className="text-sm text-zinc-400">{statusLabel}</span>
            {!isSaved && username ? <span className="text-sm text-purple-300">@{username}</span> : null}
            {!isSaved && about ? <p className="max-w-md text-sm text-zinc-300">{about}</p> : null}
          </div>

          {/* Быстрые действия */}
          <div className={cn('grid gap-3', isSaved ? 'grid-cols-1' : onOpenProfile ? 'grid-cols-4' : 'grid-cols-3')}>
            {onOpenProfile ? (
              <ActionTile label={lang?.userpage || 'Страница'} onClick={() => { close(); onOpenProfile(); }}>
                <Icon name="IC-user" className="h-6 w-6 fill-current" />
              </ActionTile>
            ) : null}
            {!isSaved ? <ActionTile active={callActive} label={lang?.chat_info_call || 'Звонок'} onClick={() => { close(); onStartCall(); }}>
              <Icon name="IC-call" className="h-6 w-6 fill-current" />
            </ActionTile> : null}
            {!isSaved ? <ActionTile active={muted} label={muted ? (lang?.dialog_unmute || 'Включить звук') : (lang?.dialog_mute || 'Без звука')} onClick={onToggleMute}>
              {muted ? <Icon name="IC-notification" className="h-6 w-6 fill-current" /> : <MutedBell className="h-6 w-6" />}
            </ActionTile> : null}
            <ActionTile label={lang?.chat_search_action || 'Поиск'} onClick={() => setView('search')}>
              <Icon name="IC-search" className="h-6 w-6 fill-current" />
            </ActionTile>
          </div>

          {/* Разделы: каждый — на своём экране с кнопкой «назад» */}
          <InfoSectionList
            onOpen={(key) => setView(key as InfoView)}
            sections={[...mediaSections, { bg: 'bg-purple-500/15', fill: 'fill-purple-400', icon: 'IC-image', key: 'background', label: backgroundLabel }]}
          />

          {/* Удаление диалога (скрыто для «Избранного») */}
          {!isSaved ? (
            <button
              type="button"
              onClick={() => { close(); onDelete(); }}
              className="glass-panel [--glass-tint:var(--color-red-500)] [--glass-alpha:0.25] hover:[--glass-tint:var(--color-red-500)] hover:[--glass-alpha:0.4] flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-zinc-600/30 px-4 py-2.5 text-red-300 transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 active:scale-95"
            >
              <Icon name="IC-trash" className="h-5 w-5 fill-current" />
              {lang?.dialogdelete || 'Удалить диалог'}
            </button>
          ) : null}
        </div>
      ) : view === 'search' ? (
        <DialogSearch dialogId={dialogId} onSelect={openMessage} />
      ) : view === 'background' ? (
        <ChatWallpaperPicker
          currentPresetId={background.presetId}
          currentCustomUrl={background.url}
          uploading={background.uploading}
          onBack={() => setView('main')}
          onApplyPreset={background.onApplyPreset}
          onUploadCustomFile={background.onUploadFile}
          onClearAll={background.onClearAll}
          onPreviewChange={background.onPreviewChange}
        />
      ) : (
        <DialogMediaPane isOpen={isOpen} kind={view} media={media} onOpenMessage={openMessage} />
      )}
    </ChatInfoSubpage>
  );
}
