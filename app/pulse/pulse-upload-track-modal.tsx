'use client';

import { usePreviewUrl } from '../lib/use-preview-url';
import { useCallback, useEffect, useRef, useState } from 'react';

import { handleEmailRequirement, promptEmailConfirmation } from '../lib/email-confirmation';
import { useAuth } from '../context/AuthContext';
import { AncialAPI, getApiMessage } from '../lib/api-v2';
import { uploadImage } from '../lib/upload';
import {
  getPulseTrackEditInitialState,
  getPulseTrackUploadPayload,
  getPulseUploadDropzoneVisible,
} from './playlist/playlist-model';
import { PULSE_MAX_AUDIO_BYTES } from './pulse-constants';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from './pulse-image';
import { PulseModal, PulseModalField, PulseModalSelectField } from './pulse-modal';
import {
  cn,
  decodeHtmlEntities,
  normalizeText,
  type PulseTrack,
} from './pulse-components';
import Icon from '../components/svg-icon';
import { LoadingButton } from '../components/loading-button';

type PulseUploadTrackModalProps = {
  isOpen: boolean;
  onClose: () => void;
  track?: PulseTrack | null;
  onUploaded: () => void;
  showNote: (content: string, type?: 'error' | 'info' | 'success', time?: number) => void;
};

type JsMediaTagsPicture = {
  data?: number[] | Uint8Array | null;
  format?: string | null;
};

type JsMediaTagsResult = {
  tags?: {
    artist?: string | null;
    picture?: JsMediaTagsPicture | null;
    title?: string | null;
  };
};

type JsMediaTags = {
  read: (
    file: File,
    options: {
      onError: (error: unknown) => void;
      onSuccess: (result: JsMediaTagsResult) => void;
    },
  ) => void;
};

declare global {
  interface Window {
    jsmediatags?: JsMediaTags;
  }
}

const MEDIA_TAGS_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/jsmediatags/3.9.5/jsmediatags.min.js';

let mediaTagsPromise: Promise<JsMediaTags | null> | null = null;

function loadMediaTags() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.jsmediatags) return Promise.resolve(window.jsmediatags);
  if (mediaTagsPromise) return mediaTagsPromise;

  mediaTagsPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.async = true;
    script.src = MEDIA_TAGS_SRC;
    script.onload = () => resolve(window.jsmediatags ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return mediaTagsPromise;
}

async function readAudioTags(file: File) {
  const mediaTags = await loadMediaTags();
  if (!mediaTags) return null;

  return new Promise<JsMediaTagsResult | null>((resolve) => {
    mediaTags.read(file, {
      onError: () => resolve(null),
      onSuccess: (result) => resolve(result),
    });
  });
}

async function uploadImageBlob(blob: Blob) {
  const url = await uploadImage(blob, { filename: 'cover.jpg', type: 'track_cover', targetType: 'track' });
  return normalizeText(url);
}

async function uploadAudioFile(file: File) {
  const formData = new FormData();
  formData.append('file', file);

  const response = await AncialAPI.pulseManagement<{ id?: string | number; src?: string; message?: string }>('file', 'upload', formData);

  if (response.message === 'Failure' || !response.id) {
    throw new Error('Upload failed');
  }

  return String(response.id);
}

function getPictureBlob(picture: JsMediaTagsPicture | null | undefined) {
  if (!picture?.data?.length) return null;

  const data = picture.data instanceof Uint8Array
    ? picture.data
    : new Uint8Array(picture.data);
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  return new Blob([buffer], { type: normalizeText(picture.format) || 'image/jpeg' });
}

export default function PulseUploadTrackModal({
  isOpen,
  onClose,
  track = null,
  onUploaded,
  showNote,
}: PulseUploadTrackModalProps) {
  const { lang, user } = useAuth();
  const preview = usePreviewUrl();
  const [artist, setArtist] = useState('');
  const [coverPreview, setCoverPreview] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [explicit, setExplicit] = useState('0');
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isAudioUploading, setIsAudioUploading] = useState(false);
  const [isCoverUploading, setIsCoverUploading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [saveSuccessText, setSaveSuccessText] = useState('');
  const [trackLang, setTrackLang] = useState('');
  const [name, setName] = useState('');
  const [statusText, setStatusText] = useState('');
  const [trackId, setTrackId] = useState('');
  const metadata = useRef({ genre: '', status: '1' });
  const successTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isEditingExistingTrack = Boolean(track);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const clearSuccessTimer = useCallback(() => {
    if (successTimerRef.current !== null) {
      window.clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, []);

  const flashSaveSuccess = useCallback((text: string) => {
    clearSuccessTimer();
    setSaveSuccessText(text);
    setShowSaveSuccess(true);
    successTimerRef.current = window.setTimeout(() => {
      setShowSaveSuccess(false);
      successTimerRef.current = null;
    }, 2500);
  }, [clearSuccessTimer]);

  useEffect(() => () => {
    clearSuccessTimer();
    clearCloseTimer();
  }, [clearCloseTimer, clearSuccessTimer]);

  const reset = useCallback(() => {
    clearSuccessTimer();
    clearCloseTimer();
    preview.clear();
    setArtist('');
    setCoverPreview('');
    setCoverUrl('');
    setExplicit('0');
    setFileInputKey((key) => key + 1);
    setIsAudioUploading(false);
    setIsCoverUploading(false);
    setIsSaved(false);
    setIsSaving(false);
    setShowSaveSuccess(false);
    setSaveSuccessText('');
    setTrackLang('');
    setName('');
    setStatusText('');
    setTrackId('');
    metadata.current = { genre: '', status: '1' };
  }, [clearCloseTimer, clearSuccessTimer, preview]);

  useEffect(() => {
    if (!isOpen) {
      clearCloseTimer();
      return;
    }

    if (!track) {
      // Нет трека — терминальный сброс формы, reset() и есть источник правды.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      reset();
      return;
    }

    preview.clear();
    clearSuccessTimer();
    clearCloseTimer();

    const initialState = getPulseTrackEditInitialState(track);
    setArtist(initialState.artist);
    setCoverPreview(initialState.image);
    setCoverUrl(initialState.image);
    setExplicit(initialState.explicit);
    setFileInputKey((key) => key + 1);
    setIsAudioUploading(false);
    setIsCoverUploading(false);
    setIsSaved(true);
    setIsSaving(false);
    setShowSaveSuccess(false);
    setSaveSuccessText('');
    setTrackLang(initialState.lang);
    setName(initialState.name);
    setStatusText(lang?.ready || 'Готово');
    setTrackId(initialState.trackId);
    metadata.current = { genre: initialState.genre, status: initialState.status };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- init формы только при открытии: lang?.ready не должен ресетить форму при смене языка
  }, [clearSuccessTimer, isOpen, preview, reset, track]);

  const saveTrack = useCallback(async (nextTrackId: string, nextName: string, nextArtist: string, nextCoverUrl: string, nextLang: string, nextExplicit: string) => {
    clearSuccessTimer();
    setShowSaveSuccess(false);
    setIsSaving(true);
    setStatusText(lang?.savingtofavorites || 'Сохраняем в избранное...');

    try {
      const payload = getPulseTrackUploadPayload({
        artist: nextArtist,
        explicit: nextExplicit,
        image: nextCoverUrl,
        lang: nextLang,
        name: nextName,
        trackId: nextTrackId,
      });

      const payloadObj = Object.fromEntries(payload.entries());
      const response = await AncialAPI.pulseManagement<{ message?: string }>('track', 'create', payloadObj);
      const result = response.message || 'SUCCESS'; // Assume success if no error thrown

      if (result !== 'SUCCESS') {
        throw new Error(result || 'Unknown error');
      }

      setIsSaved(true);
      setStatusText('');
      flashSaveSuccess(lang?.savedtofavorites || lang?.trackaddedtofavorites || 'Добавлено в Избранное');
      onUploaded();
    } catch (error) {
      setStatusText('');
      if (handleEmailRequirement(error)) return;
      showNote(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.failedtosavetrack || 'Не удалось сохранить трек'), 'error', 5);
    } finally {
      setIsSaving(false);
    }
  }, [clearSuccessTimer, flashSaveSuccess, lang, onUploaded, showNote]);

  const updateTrack = useCallback(async () => {
    if (!trackId) return;
    const { genre, status } = metadata.current;

    clearSuccessTimer();
    setShowSaveSuccess(false);
    setIsSaving(true);
    setStatusText(lang?.savingchanges || 'Сохраняю изменения...');

    try {
      const payload = getPulseTrackUploadPayload({
        artist,
        explicit,
        image: coverUrl,
        lang: trackLang,
        name,
        trackId,
        genre,
        status,
      });

      const payloadObj = Object.fromEntries(payload.entries());
      const response = await AncialAPI.pulseManagement<{ message?: string }>('track', 'update', payloadObj);
      const result = response.message || 'SUCCESS'; // Assume success if no error thrown

      if (result !== 'SUCCESS') {
        throw new Error(result || 'Unknown error');
      }

      setStatusText('');
      flashSaveSuccess(lang?.changessaved || 'Изменения сохранены');
      onUploaded();
      if (isEditingExistingTrack) {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          onClose();
        }, 1100);
      }
    } catch (error) {
      setStatusText('');
      showNote(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.failedtosavechanges || 'Не удалось сохранить изменения'), 'error', 5);
    } finally {
      setIsSaving(false);
    }
  }, [artist, clearCloseTimer, clearSuccessTimer, coverUrl, explicit, flashSaveSuccess, isEditingExistingTrack, lang, trackLang, name, onClose, onUploaded, showNote, trackId]);

  const handleAudioChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (user?.email_confirmation_required) {
      event.target.value = '';
      return promptEmailConfirmation();
    }
    if (file.size > PULSE_MAX_AUDIO_BYTES) {
      event.target.value = '';
      showNote(lang?.file_too_large || 'Файл слишком большой', 'error', 5);
      return;
    }

    clearSuccessTimer();
    setShowSaveSuccess(false);
    setIsAudioUploading(true);
    setIsSaved(false);
    setName(normalizeText(file.name.replace(/\.[^.]+$/, '')));
    setStatusText(lang?.uploadingtrack || 'Идёт загрузка трека...');
    setTrackId('');

    try {
      const tagsPromise = readAudioTags(file);
      const uploadPromise = uploadAudioFile(file);
      const [tagsResult, nextTrackId] = await Promise.all([tagsPromise, uploadPromise]);
      const tags = tagsResult?.tags ?? {};
      const nextName = normalizeText(tags.title) || normalizeText(file.name.replace(/\.[^.]+$/, ''));
      const nextArtist = normalizeText(tags.artist).replaceAll('/', ', ');
      let nextCoverUrl = '';

      setName(nextName);
      setArtist(nextArtist);
      setTrackId(nextTrackId);

      const pictureBlob = getPictureBlob(tags.picture);
      if (pictureBlob) {
        const objectUrl = preview.replace(pictureBlob);
        setCoverPreview(objectUrl);
        setIsCoverUploading(true);

        try {
          nextCoverUrl = await uploadImageBlob(pictureBlob);
          if (nextCoverUrl && preview.finish(objectUrl)) {
            setCoverUrl(nextCoverUrl);
            setCoverPreview(nextCoverUrl);
          }
        } catch {
          showNote(lang?.failedtouploadcoverwithout || 'Не удалось загрузить обложку, трек сохранится без неё', 'info', 4);
        } finally {
          setIsCoverUploading(false);
        }
      }

      setStatusText(lang?.savingtofavorites || 'Сохраняем в избранное...');
      await saveTrack(nextTrackId, nextName, nextArtist, nextCoverUrl, trackLang, explicit);
    } catch (error) {
      setStatusText('');
      if (handleEmailRequirement(error)) return;
      showNote(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.audiouploaderror || 'Ошибка загрузки аудио'), 'error', 5);
    } finally {
      setIsAudioUploading(false);
    }
  }, [clearSuccessTimer, explicit, lang, trackLang, saveTrack, preview, showNote, user?.email_confirmation_required]);

  const handleCoverChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const { genre, status } = metadata.current;
    clearSuccessTimer();
    setShowSaveSuccess(false);
    setIsCoverUploading(true);
    setStatusText(lang?.uploading || 'Загрузка...');
    const objectUrl = preview.replace(file);
    setCoverPreview(objectUrl);

    try {
      const nextCoverUrl = await uploadImageBlob(file);
      if (nextCoverUrl && preview.finish(objectUrl)) {
        setCoverUrl(nextCoverUrl);
        setCoverPreview(nextCoverUrl);

        if (trackId && isSaved && !isEditingExistingTrack) {
          setIsSaving(true);
          setStatusText(lang?.savingchanges || 'Сохраняю изменения...');

          try {
            const payload = getPulseTrackUploadPayload({
              artist,
              explicit,
              image: nextCoverUrl,
              lang: trackLang,
              name,
              trackId,
              genre,
              status,
            });
            const payloadObj = Object.fromEntries(payload.entries());
            const response = await AncialAPI.pulseManagement<{ message?: string }>('track', 'update', payloadObj);
            const result = response.message || 'SUCCESS';
            if (result === 'SUCCESS') {
              setStatusText('');
              flashSaveSuccess(lang?.changessaved || 'Изменения сохранены');
              onUploaded();
            } else {
              throw new Error(result || 'Unknown error');
            }
          } catch (error) {
            setStatusText('');
            showNote(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.failedtosavechanges || 'Не удалось сохранить изменения'), 'error', 5);
          } finally {
            setIsSaving(false);
          }
        } else {
          setStatusText('');
          flashSaveSuccess(lang?.coveruploaded || 'Обложка загружена');
        }
      }
    } catch {
      setStatusText('');
      showNote(lang?.failedtouploadcover || 'Не удалось загрузить обложку', 'error', 5);
    } finally {
      setIsCoverUploading(false);
    }
  }, [artist, clearSuccessTimer, explicit, flashSaveSuccess, isEditingExistingTrack, isSaved, lang, trackLang, name, onUploaded, preview, showNote, trackId]);

  const canUpdate = Boolean(trackId) && isSaved && !isSaving && !isAudioUploading && !isCoverUploading;
  const cover = coverPreview || coverUrl;
  const isBusy = isAudioUploading || isCoverUploading || isSaving;
  const showForm = isEditingExistingTrack || isAudioUploading || Boolean(trackId);
  const showUploadDropzone = getPulseUploadDropzoneVisible({
    isAudioUploading,
    isEditingExistingTrack,
    trackId,
  });
  const buttonLoadingText = statusText
    || (isAudioUploading
      ? (lang?.uploadingtrack || 'Идёт загрузка трека...')
      : isCoverUploading
        ? (lang?.uploading || 'Загрузка...')
        : (lang?.savingtofavorites || 'Сохраняем в избранное...'));
  const touchField = () => {
    clearCloseTimer();
    if (showSaveSuccess) {
      clearSuccessTimer();
      setShowSaveSuccess(false);
    }
  };

  return (
    <PulseModal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditingExistingTrack ? (lang?.edittrack || 'Редактирование трека') : (lang?.uploadtrack || 'Загрузка трека')}
    >
      {showUploadDropzone ? (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-zinc-600/30 p-6 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-800/60 active:scale-95">
          <input
            key={fileInputKey}
            accept=".mp3"
            className="hidden"
            disabled={isBusy}
            onChange={handleAudioChange}
            type="file"
          />
          <Icon name="IC-download" className="inline h-8 w-8 fill-zinc-400" />
          <span className="text-sm text-zinc-400">{lang?.uploadtrackdesc || 'Выберите .mp3 файл (до 25 МБ)'}</span>
        </label>
      ) : null}

      {showForm ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <label className="relative flex h-16 w-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-zinc-600/30 bg-zinc-800 transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700/80 active:scale-95">
              <input accept="image/*" className="hidden" disabled={isBusy} onChange={handleCoverChange} type="file" />
              {cover ? (
                <PulseCoverImage
                  alt={lang?.trackcover || 'Обложка трека'}
                  className="rounded-2xl"
                  sizes={PULSE_COVER_IMAGE_SIZES.modal}
                  src={cover}
                />
              ) : (
                <Icon name="IC-music" className="inline h-7 w-7 fill-zinc-600" />
              )}
            </label>

            <div className="flex flex-grow flex-col gap-1">
              <span className={cn('text-zinc-500', isEditingExistingTrack ? 'text-sm' : 'text-xs')}>
                {isEditingExistingTrack
                  ? (lang?.trackcover || 'Обложка трека')
                  : cover
                    ? (lang?.trackcoverextracted || 'Обложка извлечена из файла')
                    : (lang?.trackcover || 'Обложка трека')}
              </span>
              <label className={cn('cursor-pointer text-purple-400 duration-300 hover:text-purple-300', isEditingExistingTrack ? 'text-sm' : 'text-xs', isBusy && 'pointer-events-none opacity-60')}>
                {isEditingExistingTrack ? (lang?.replacetrackcover || 'Заменить обложку') : (lang?.uploadtrackcover || 'Загрузить свою обложку')}
                <input accept="image/*" className="hidden" disabled={isBusy} onChange={handleCoverChange} type="file" />
              </label>
            </div>
          </div>

          <PulseModalField
            autoComplete="off"
            disabled={isAudioUploading}
            label={lang?.albumartist || 'Исполнитель'}
            onChange={(event) => { touchField(); setArtist(event.target.value); }}
            type="text"
            value={artist}
          />
          <PulseModalField
            autoComplete="off"
            disabled={isAudioUploading}
            label={lang?.trackName || 'Название трека'}
            onChange={(event) => { touchField(); setName(event.target.value); }}
            type="text"
            value={name}
          />

          <div className="grid grid-cols-2 gap-3">
            <PulseModalSelectField
              disabled={isAudioUploading}
              label={lang?.tracklang || "Язык трека"}
              onChange={(event) => { touchField(); setTrackLang(event.target.value); }}
              value={trackLang}
            >
              <option value="" disabled>{lang?.tracklang || 'Выберите язык'}</option>
              <option value="instrumental">{lang?.tracklangNo || 'Нет слов'}</option>
              <option value="ru">{lang?.tracklangRu || 'Русский'}</option>
              <option value="en">{lang?.tracklangEn || 'Английский'}</option>
              <option value="" disabled>{lang?.tracklangD || 'Несколько языков - выберите преобладающий. Нет языка - выберите английский.'}</option>
            </PulseModalSelectField>
            <PulseModalSelectField
              disabled={isAudioUploading}
              label={lang?.trackexp || 'Плохие слова'}
              onChange={(event) => { touchField(); setExplicit(event.target.value); }}
              value={explicit}
            >
              <option value="" disabled>{lang?.trackexp || 'Возрастное ограничение'}</option>
              <option value="0">{lang?.trackexpN || 'Отсутствует'}</option>
              <option value="1">{lang?.trackexpY || 'Присутствует'}</option>
              <option value="" disabled>{lang?.trackexpD || 'В том числе и на обложке альбома.'}</option>
            </PulseModalSelectField>
          </div>

          <LoadingButton
            disabled={!canUpdate && !isBusy}
            loading={isBusy}
            loadingText={buttonLoadingText}
            onClick={() => void updateTrack()}
            success={showSaveSuccess}
            successText={saveSuccessText}
            className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-zinc-600/30 bg-purple-700 px-4 py-2.5 font-medium text-zinc-100 shadow transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-purple-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>{lang?.save || 'Сохранить'}</span>
          </LoadingButton>
        </div>
      ) : null}
    </PulseModal>
  );
}

export function PulseDeleteTrackModal({
  isOpen,
  onClose,
  onDeleted,
  showNote,
  track,
}: {
  isOpen: boolean;
  onClose: () => void;
  onDeleted: () => void;
  showNote: (content: string, type?: 'error' | 'info' | 'success', time?: number) => void;
  track: PulseTrack | null;
}) {
  const { lang } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const trackId = normalizeText(String(track?.sid ?? ''));
  const title = decodeHtmlEntities(track?.title) || (lang?.tracklcm || 'трек');

  const deleteTrack = useCallback(async () => {
    if (!trackId) return;

    setIsDeleting(true);

    try {
      const response = await AncialAPI.pulseManagement<{ message?: string }>('track', 'delete', { id: trackId });
      const result = response.message || 'SUCCESS';

      if (result !== 'SUCCESS') {
        throw new Error(result || 'Unknown error');
      }

      showNote(lang?.trackdeleted || 'Трек удалён', 'success', 3);
      onDeleted();
      onClose();
    } catch (error) {
      showNote(getApiMessage(error instanceof Error ? error.message : null, lang, lang?.failedtodeletetrack || 'Не удалось удалить трек'), 'error', 5);
    } finally {
      setIsDeleting(false);
    }
  }, [lang, onClose, onDeleted, showNote, trackId]);

  return (
    <PulseModal
      isOpen={isOpen}
      onClose={onClose}
      title={lang?.deletetrack || "Удалить трек"}
    >
      <div className="flex flex-col items-center gap-4 py-4">
        <Icon name="IC-trash" className="inline h-12 w-12 fill-red-500" />
        <div className="text-center">
          <p className="text-sm text-zinc-300">{lang?.areyousuredeletetrack || 'Вы уверены, что хотите удалить трек?'}</p>
          <p className="mt-1 font-medium text-white">{title}</p>
        </div>
        <p className="text-center text-xs text-zinc-500">{lang?.actionisirreversible || 'Это действие необратимо. Файл будет удалён с сервера.'}</p>
        <div className="grid w-full grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-700 px-4 py-2.5 font-medium text-zinc-100 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {lang?.cancel || 'Отмена'}
          </button>
          <button
            type="button"
            onClick={() => void deleteTrack()}
            disabled={isDeleting}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600/30 bg-red-700 px-4 py-2.5 font-medium text-zinc-100 transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-red-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? <Icon name="IC-loader" className="inline fill-current h-4 w-4 animate-spin" /> : <Icon name="IC-trash" className="inline fill-current h-4 w-4" />}
            <span>{lang?.delete || 'Удалить'}</span>
          </button>
        </div>
      </div>
    </PulseModal>
  );
}
