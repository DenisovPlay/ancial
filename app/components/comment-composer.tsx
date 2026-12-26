'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode, type RefObject } from 'react';
import { AnimatePresence, m } from 'framer-motion';

import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { deleteUploadedImage, uploadImageDetailed } from '../lib/upload';
import { ReplyBar } from './comment-card';
import CommentStickerButton, { insertAtCursor } from './comment-sticker-button';
import Icon from './svg-icon';

export interface CommentSubmitOptions {
  text?: string;
  mediaId?: number;
  mediaUrl?: string;
}

const MIN_TEXTAREA_PX = 40;
const MAX_TEXTAREA_PX = 130;

interface ComposerPhoto {
  preview: string;
  mediaId: number;
  url: string;
  uploading: boolean;
}

/**
 * Форма нового комментария — как поле ввода в чате: textarea, фото, стикеры, отправка.
 * На ПК Enter отправляет, Shift+Enter — перенос; на телефоне Enter — перенос.
 * onSubmit возвращает false при ошибке — тогда текст и фото остаются.
 */
export default function CommentComposer({
  inputRef,
  onCancelReply,
  onChange,
  onSubmit,
  placeholder,
  replyToName,
  resetKey,
  value,
  variant = 'glass',
  textOnly = false,
  disabled = false,
  submitDisabled = false,
  maxLength,
  sendLabel,
  inlineActions,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onCancelReply?: () => void;
  onChange?: (value: string) => void;
  onSubmit: (options: CommentSubmitOptions) => Promise<boolean | void> | boolean | void;
  placeholder: string;
  replyToName?: string | null;
  resetKey?: string | number;
  value?: string;
  variant?: 'glass' | 'solid';
  textOnly?: boolean;
  disabled?: boolean;
  submitDisabled?: boolean;
  maxLength?: number;
  sendLabel?: string;
  inlineActions?: ReactNode;
}) {
  const { lang } = useAuth();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const uploadSeqRef = useRef(0);
  const submitSeqRef = useRef(0);
  const sendingRef = useRef(false);
  const isControlled = value !== undefined;
  const [localValue, setLocalValue] = useState('');
  const currentValue = isControlled ? value : localValue;
  const setCurrentValue = (next: string) => {
    submitSeqRef.current += 1;
    if (!isControlled) setLocalValue(next);
    onChange?.(next);
  };
  const [photo, setPhoto] = useState<ComposerPhoto | null>(null);
  const [sending, setSending] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (isControlled || resetKey === undefined) return;
    submitSeqRef.current += 1;
    uploadSeqRef.current += 1;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- сброс черновика при смене поста/открытии модалки
    setLocalValue('');
    setPhoto(null);
    setPhotoError(null);
  }, [isControlled, resetKey]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = `${MIN_TEXTAREA_PX}px`;
    if (currentValue) el.style.height = `${Math.max(MIN_TEXTAREA_PX, Math.min(el.scrollHeight, MAX_TEXTAREA_PX))}px`;
  }, [currentValue, inputRef]);

  const previewUrl = photo?.preview;
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const photoReady = photo !== null && !photo.uploading && photo.url !== '';
  const canSend = !disabled && !submitDisabled && !sending && !photo?.uploading && (currentValue.trim().length > 0 || photoReady);

  const submit = async () => {
    if (!canSend || sendingRef.current) return;
    sendingRef.current = true;
    const rawText = currentValue;
    const submittedPhoto = photo;
    const sequence = ++submitSeqRef.current;
    const trimmedText = rawText.trim();
    if (!isControlled) setLocalValue('');
    setSending(true);
    try {
      const result = await onSubmit({
        text: trimmedText,
        ...(photoReady && photo ? { mediaId: photo.mediaId || undefined, mediaUrl: photo.url } : {}),
      });
      if (result === false) {
        if (!isControlled && sequence === submitSeqRef.current) setLocalValue(rawText);
      } else if (submittedPhoto) {
        setPhoto((current) => (current === submittedPhoto ? null : current));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file || sendingRef.current) return;
    setPhotoError(null);
    if (!file.type.startsWith('image/')) {
      setPhotoError(lang?.comment_photo_invalid || 'Выберите изображение');
      return;
    }
    const seq = ++uploadSeqRef.current;
    const previous = photo;
    if (previous?.mediaId) void deleteUploadedImage({ media_id: previous.mediaId });
    // Превью показываем сразу, загрузка идёт поверх него.
    setPhoto({ preview: URL.createObjectURL(file), mediaId: 0, url: '', uploading: true });
    try {
      const result = await uploadImageDetailed(file, { type: 'post' });
      if (seq !== uploadSeqRef.current) {
        if (result.media_id) void deleteUploadedImage({ media_id: result.media_id });
        return;
      }
      setPhoto((current) => (current ? { ...current, mediaId: result.media_id || 0, url: result.url, uploading: false } : current));
    } catch (error) {
      console.error('Comment photo upload failed', error);
      if (seq !== uploadSeqRef.current) return;
      setPhoto(null);
      setPhotoError(lang?.comment_photo_failed || 'Не удалось загрузить фото');
    }
  };

  const removePhoto = () => {
    if (sendingRef.current) return;
    uploadSeqRef.current += 1;
    if (photo?.mediaId) void deleteUploadedImage({ media_id: photo.mediaId });
    setPhoto(null);
    setPhotoError(null);
  };

  /** Вставка фото из буфера (Ctrl/Cmd+V), как в чате. */
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
    if (files.length > 0) {
      event.preventDefault();
      void handleFile(files[0]);
      return;
    }
    if ((event.clipboardData?.getData('text/plain') ?? '') !== '') return;
    // macOS-скриншоты (Cmd+Shift+4 → Cmd+V) видны только через Async Clipboard API.
    if (typeof navigator === 'undefined' || typeof navigator.clipboard?.read !== 'function') return;
    navigator.clipboard.read().then(async (items) => {
      const item = items.find(entry => entry.types.some(type => type.startsWith('image/')));
      const type = item?.types.find(t => t.startsWith('image/'));
      if (!item || !type) return;
      const blob = await item.getType(type);
      void handleFile(new File([blob], `paste.${type.split('/')[1] || 'png'}`, { type }));
    }).catch(() => undefined);
  };

  const hasDraggedFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
  const handleDragOver = (event: DragEvent<HTMLFormElement>) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    if (!dragOver) setDragOver(true);
  };
  const handleDrop = (event: DragEvent<HTMLFormElement>) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    setDragOver(false);
    const file = Array.from(event.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (file) void handleFile(file);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      onDragOver={!textOnly ? handleDragOver : undefined}
      onDragLeave={!textOnly ? (event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
      } : undefined}
      onDrop={!textOnly ? handleDrop : undefined}
      className={cn('form-control flex-1 text-zinc-100', variant === 'solid' && 'mb-3')}
    >
      <AnimatePresence initial={false}>
        {replyToName ? (
          <m.div
            key="reply-bar"
            initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <ReplyBar name={replyToName} onCancel={() => onCancelReply?.()} />
          </m.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {photo || photoError ? (
          <m.div
            key="photo-preview"
            initial={{ height: 0, opacity: 0, overflow: 'hidden' }}
            animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
            exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-2 flex items-center gap-2 px-1">
              {photo ? (
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-zinc-600/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.preview} alt="" className="h-full w-full object-cover" />
                  {photo.uploading ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                      <Icon name="IC-loader" className="h-6 w-6 animate-spin fill-purple-400" />
                    </div>
                  ) : null}
                  <button
                    type="button"
                    aria-label={lang?.comment_photo_remove || 'Убрать фото'}
                    disabled={sending}
                    onClick={removePhoto}
                    className="absolute right-1 top-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-red-500 active:scale-95"
                  >
                    <Icon name="IC-times" className="h-3.5 w-3.5 fill-white" />
                  </button>
                </div>
              ) : null}
              {photoError ? <span className="text-sm text-red-400">{photoError}</span> : null}
            </div>
          </m.div>
        ) : null}
      </AnimatePresence>

      <div
        className={cn(
          'relative flex min-h-[42px] w-full items-end rounded-3xl border border-zinc-600/30 bg-zinc-900/20 p-1 transition-all duration-150',
          dragOver && 'border-purple-500 ring-2 ring-purple-500/40',
        )}
      >
        <div className="glass-panel [--glass-alpha:0] [--glass-sat:2] absolute inset-0 rounded-3xl" />

        <textarea
          ref={inputRef}
          rows={1}
          placeholder={placeholder}
          autoComplete="off"
          aria-label={placeholder}
          disabled={disabled}
          maxLength={maxLength}
          value={currentValue}
          onChange={(event) => setCurrentValue(event.target.value)}
          onPaste={!textOnly ? handlePaste : undefined}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
              event.preventDefault();
              void submit();
            }
          }}
          className="relative z-[1] h-[40px] max-h-32 min-h-[40px] w-full min-w-0 resize-none bg-transparent py-2 pl-3 pr-1 leading-6 text-white placeholder-zinc-600/80 placeholder:truncate scrollbar-none focus:border-0 focus:outline-none focus:ring-0"
        />

        {!textOnly ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />

            <button
              type="button"
              aria-label={lang?.comment_photo_attach || 'Прикрепить фото'}
              disabled={sending}
              onClick={() => fileRef.current?.click()}
              className="group relative z-[1] mb-[1px] flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 active:scale-95"
            >
              <Icon name="IC-image" className="h-6 w-6 fill-zinc-400 transition-[fill,opacity] ease-[ease] duration-300 group-hover:fill-zinc-300" />
            </button>

            <CommentStickerButton onSelect={(shortcode) => insertAtCursor(inputRef.current, currentValue, shortcode, setCurrentValue)} />
          </>
        ) : null}

        {inlineActions}

        <button
          type="submit"
          disabled={!canSend}
          aria-label={sendLabel || lang?.send || 'Отправить'}
          className="relative z-[1] mb-[1px] flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-purple-500 active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-500/50 disabled:opacity-70"
        >
          {textOnly && sending
            ? <Icon name="IC-loader" className="h-5 w-5 animate-spin fill-white" />
            : <Icon name="IC-send" className="h-8 w-8 fill-white" />}
        </button>
      </div>
    </form>
  );
}
