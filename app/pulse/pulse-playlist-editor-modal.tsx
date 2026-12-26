'use client';

import { useCallback, useEffect, useState, type ChangeEvent } from 'react';

import { useAuth } from '../context/AuthContext';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { uploadImage } from '../lib/upload';
import { invalidateAddToPlaylistCache } from './player/use-add-to-playlist';
import { type PulsePlaylistMeta } from './playlist/playlist-model';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from './pulse-image';
import { PulseModal, PulseModalField } from './pulse-modal';
import {
  cn,
  normalizeText,
} from './pulse-components';
import Icon from '../components/svg-icon';
import SelectDropdown from '../components/select-dropdown';

type PlaylistVisibility = 'public' | 'link' | 'private';

async function uploadPlaylistCover(file: File) {
  const url = await uploadImage(file, { type: 'playlist_cover', targetType: 'playlist' });
  return normalizeText(url);
}

type PulsePlaylistEditorModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (playlist: { id?: number | string | null; img?: string | null; name: string; visibility?: PlaylistVisibility }) => void;
  playlist?: Pick<PulsePlaylistMeta, 'id' | 'img' | 'name' | 'visibility'> | null;
  showNote: (content: string, type?: 'error' | 'info' | 'success', time?: number) => void;
};

export default function PulsePlaylistEditorModal({
  isOpen,
  onClose,
  onSaved,
  playlist = null,
  showNote,
}: PulsePlaylistEditorModalProps) {
  const { lang } = useAuth();
  const [coverUrl, setCoverUrl] = useState('');
  const [isCoverUploading, setIsCoverUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState('');
  const [visibility, setVisibility] = useState<PlaylistVisibility>('public');

  const playlistId = normalizeText(String(playlist?.id ?? ''));
  const isEditing = Boolean(playlistId);

  useEffect(() => {
    if (!isOpen) return;

    // Открытие модалки: инициализация из пропов — сеттлер здесь источник правды.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCoverUrl(normalizeText(playlist?.img));
    setIsCoverUploading(false);
    setIsSaving(false);
    setName(normalizeText(playlist?.name));
    setVisibility(playlist?.visibility ?? 'public');
  }, [isOpen, playlist?.img, playlist?.name, playlist?.visibility]);

  const handleCoverChange = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsCoverUploading(true);

    try {
      const nextCoverUrl = await uploadPlaylistCover(file);
      if (nextCoverUrl) {
        setCoverUrl(nextCoverUrl);
        showNote(lang?.coveruploaded || 'Обложка загружена', 'success', 3);
      }
    } catch {
      showNote(lang?.failedtouploadcover || 'Не удалось загрузить обложку', 'error', 5);
    } finally {
      setIsCoverUploading(false);
    }
  }, [lang, showNote]);

  const savePlaylist = useCallback(async () => {
    const nextName = normalizeText(name);
    if (!nextName) {
      showNote(lang?.enterplaylistname || 'Введите название плейлиста', 'info', 3);
      return;
    }

    setIsSaving(true);

    try {
      const result = await AncialAPI.pulsePlaylistAction<{ id?: number | string | null }>(
        isEditing ? 'update' : 'create',
        {
          ...(isEditing ? { id: playlistId } : {}),
          img: coverUrl,
          name: nextName,
          visibility,
        }
      );

      const nextPlaylist = {
        id: playlistId || result?.id || null,
        img: coverUrl,
        name: nextName,
        visibility,
      };

      invalidateAddToPlaylistCache();
      showNote(isEditing ? (lang?.playlistupdated || 'Плейлист обновлён!') : (lang?.playlistcreated || 'Плейлист создан!'), 'success', 3);
      onSaved(nextPlaylist);
      onClose();
    } catch (error) {
      showNote(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.errorhappend || 'Произошла ошибка'), 'error', 5);
    } finally {
      setIsSaving(false);
    }
  }, [coverUrl, isEditing, lang, name, onClose, onSaved, playlistId, showNote, visibility]);

  const isBusy = isCoverUploading || isSaving;

  return (
    <PulseModal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? (lang?.editplaylist || 'Редактировать плейлист') : (lang?.createplaylist || 'Создать плейлист')}
    >
      <div className="flex items-center gap-3">
        <label className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-600/30 bg-zinc-800 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/80 active:scale-95">
          <input
            accept="image/*"
            className="hidden"
            disabled={isBusy}
            onChange={handleCoverChange}
            type="file"
          />
          {coverUrl ? (
            <PulseCoverImage
              alt={lang?.playlistcover || "Обложка плейлиста"}
              className="rounded-xl"
              sizes={PULSE_COVER_IMAGE_SIZES.modal}
              src={coverUrl}
            />
          ) : (
            <Icon name={isCoverUploading ? 'IC-loader' : 'IC-music'} className="inline h-7 w-7 fill-zinc-600" />
          )}
        </label>

        <div className="flex flex-grow flex-col gap-1">
          <span className="text-sm text-zinc-500">{lang?.playlistcover || 'Обложка плейлиста'}</span>
          <label className="cursor-pointer text-sm text-purple-400 transition-colors ease-[ease] duration-150 hover:text-purple-300">
            {lang?.uploadcover || 'Загрузить обложку'}
            <input
              accept="image/*"
              className="hidden"
              disabled={isBusy}
              onChange={handleCoverChange}
              type="file"
            />
          </label>
        </div>
      </div>

      <PulseModalField
        autoComplete="off"
        label={lang?.playlistname || "Название плейлиста"}
        onChange={(event) => setName(event.target.value)}
        type="text"
        value={name}
      />

      <div className="flex items-center justify-between gap-3 text-zinc-300">
        <span className="flex-grow">{lang?.playlist_visibility || 'Кто видит плейлист'}</span>
        <SelectDropdown
          compact
          fit
          narrowMenu
          allowEmpty={false}
          searchable={false}
          value={visibility}
          onChange={(next) => setVisibility(next as PlaylistVisibility)}
          options={[
            { value: 'public', label: lang?.privacy_everyone || 'Все пользователи' },
            { value: 'link', label: lang?.playlist_by_link || 'По ссылке' },
            { value: 'private', label: lang?.playlist_only_me || 'Только я' },
          ]}
        />
      </div>

      <button
        type="button"
        onClick={() => void savePlaylist()}
        disabled={isBusy}
        className={cn(
          'flex items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-purple-700 px-4 py-2.5 font-medium text-zinc-100 duration-300',
          isBusy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-purple-600 active:scale-95',
        )}
      >
        <Icon name={isBusy ? 'IC-loader' : 'IC-check'} className={cn('inline fill-current', cn('h-4 w-4', isBusy && 'animate-spin'))} />
        <span>{isEditing ? (lang?.savechanges || 'Сохранить изменения') : (lang?.save || 'Сохранить')}</span>
      </button>
    </PulseModal>
  );
}
