'use client';

import React, { memo, useEffect, useImperativeHandle, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Dropdown } from '../../components/navigation';
import AppImage from '../../components/app-image';
import { Icon, type LangMap, type SevenTvSticker } from '../lib/messages-shared';
import { useDialogDraft } from '../lib/use-dialog-draft';

const StickerPickerDropdownContent = dynamic(() => import('./sticker-picker-dropdown-content'), { ssr: false });

export interface AttachedChatImage {
  id: string;
  file: File;
  previewUrl: string;
  uploading: boolean;
  uploadedUrl?: string;
  uploadedMediaId?: number;
  error?: boolean;
}

export interface ChatComposerHandle {
  focus: () => void;
  blur: () => void;
  clear: () => void;
  closeStickers: () => void;
}

interface ChatComposerProps {
  ref?: React.Ref<ChatComposerHandle>;
  paneRef: React.RefObject<HTMLDivElement | null>;
  selectedDialogId: number;
  hasSelectedDialog: boolean;
  isAuthenticated: boolean;
  canUseComposer: boolean;
  canSubmitComposer: boolean;
  hasUploadingAttachments: boolean;
  placeholder: string;
  attachedImages: AttachedChatImage[];
  lang: LangMap;
  onSend: (text: string) => boolean;
  onTyping: () => void;
  onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onImageSelect: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: (id: string) => void;
  onSendNativeSticker: (stickerName: string) => void;
  onSendSevenTvSticker: (sticker: SevenTvSticker) => void;
}

function ChatComposer({
  ref,
  paneRef,
  selectedDialogId,
  hasSelectedDialog,
  isAuthenticated,
  canUseComposer,
  canSubmitComposer,
  hasUploadingAttachments,
  placeholder,
  attachedImages,
  lang,
  onSend,
  onTyping,
  onPaste,
  onImageSelect,
  onRemoveAttachment,
  onSendNativeSticker,
  onSendSevenTvSticker,
}: ChatComposerProps) {
  const [composerText, setComposerText] = useState('');
  const [stickerDropdownOpen, setStickerDropdownOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useDialogDraft(selectedDialogId, composerText, setComposerText, isAuthenticated);

  useImperativeHandle(ref, () => ({
    focus: () => {
      const el = textareaRef.current;
      if (!el || document.activeElement === el) return;
      el.focus({ preventScroll: true });
    },
    blur: () => textareaRef.current?.blur(),
    clear: () => setComposerText(''),
    closeStickers: () => setStickerDropdownOpen(false),
  }), []);

  useEffect(() => {
    const input = textareaRef.current;
    if (!input) return;
    input.style.height = '40px';
    if (composerText) {
      const newHeight = Math.max(40, Math.min(input.scrollHeight, 130));
      input.style.height = `${newHeight}px`;
    }
  }, [composerText]);

  const submitCurrent = (event?: React.FormEvent) => {
    event?.preventDefault();
    const wasFocused = document.activeElement === textareaRef.current;
    if (onSend(composerText)) {
      setComposerText('');
      if (wasFocused) {
        textareaRef.current?.focus({ preventScroll: true });
      }
    }
  };

  return (
    <div ref={paneRef} className="absolute bottom-0 inset-x-0 z-20 flex flex-col items-center justify-center pb-3 pt-0">
      {attachedImages.length > 0 && (
        <div className="flex gap-3 overflow-x-auto w-full pb-23 -mx-3 -mb-20 px-3 bg-gradient-to-b from-transparent via-black/90 to-black lg:via-transparent lg:to-transparent">
          {attachedImages.map((att) => (
            <div key={att.id} className="relative group shrink-0 w-16 h-16 rounded-3xl overflow-hidden border border-zinc-600/30">
              <AppImage width={64} height={64} src={att.previewUrl} alt="Attached" className="w-full h-full object-cover" />
              {att.uploading && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <Icon name="IC-loader" className="w-6 h-6 animate-spin fill-purple-400" />
                </div>
              )}
              {att.error && (
                <div className="absolute inset-0 bg-red-900/60 flex items-center justify-center text-[10px] text-white font-bold">
                  Ошибка
                </div>
              )}
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={lang?.delete || 'Удалить'}
                className="cursor-pointer absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-red-500 text-white flex items-center justify-center transition-[background-color,scale,transform] ease-[ease] duration-300 active:scale-95"
              >
                <Icon name="IC-times" className="w-3.5 h-3.5 fill-white" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="px-3 flex w-full">
        <form
          onSubmit={submitCurrent}
          className="relative flex items-end min-h-[42px] w-full rounded-3xl border border-zinc-600/30 bg-zinc-900/20 p-1 transition duration-150"
        >
          <div className="glass-panel [--glass-alpha:0] [--glass-sat:2] absolute inset-0 rounded-3xl"></div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={composerText}
            onChange={(event) => {
              setComposerText(event.target.value);
              onTyping();
            }}
            onPaste={onPaste}
            onKeyDown={(event) => {
              // На телефоне Enter — перенос строки, отправка кнопкой; на ПК Enter отправляет, Shift+Enter — перенос.
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
                event.preventDefault();
                if (canSubmitComposer && (composerText.trim() || attachedImages.length > 0)) {
                  submitCurrent(event);
                }
              }
            }}
            aria-label={lang?.message || 'Сообщение'}
            placeholder={placeholder}
            disabled={!hasSelectedDialog || !canUseComposer}
            className="relative z-[1] w-full h-[40px] max-h-32 min-h-[40px] resize-none bg-transparent py-2 pl-3 pr-1 text-white placeholder-zinc-600/80 focus:border-0 focus:outline-none focus:ring-0 leading-6 scrollbar-none"
          />

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onImageSelect}
          />

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            aria-label={lang?.comment_photo_attach || 'Прикрепить фото'}
            disabled={!hasSelectedDialog || !canUseComposer}
            className="group relative z-[1] flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 active:scale-95 mb-[1px]"
          >
            <Icon name="IC-image" className="h-6 w-6 fill-zinc-400 group-hover:fill-zinc-300 transition-[fill,opacity] ease-[ease] duration-300" />
          </button>

          {!hasSelectedDialog || !canUseComposer ? (
            <button
              type="button"
              disabled
              aria-label={lang?.stickers || 'Стикеры'}
              className="group relative z-[1] flex h-10 w-10 shrink-0 cursor-not-allowed items-center justify-center rounded-full opacity-50 mb-[1px]"
            >
              <Icon name="IC-emoji" className="h-6 w-6 fill-zinc-400 group-hover:fill-zinc-300 transition-[fill,opacity] ease-[ease] duration-300" />
            </button>
          ) : (
            <Dropdown
              closeOnChildClick={false}
              open={stickerDropdownOpen}
              onOpenChange={setStickerDropdownOpen}
              position="top"
              align="end"
              triggerSize="sm"
              width="auto"
              menuClassName="w-[17rem] overflow-hidden !p-0 text-zinc-300"
              triggerAriaLabel={lang?.stickers || 'Стикеры'}
              triggerClassName="group relative z-[1] h-10 w-10 rounded-full hover:bg-zinc-700 mb-[1px]"
              triggerNode={<Icon name="IC-emoji" className="h-6 w-6 fill-zinc-400 group-hover:fill-zinc-300 transition-[fill,opacity] ease-[ease] duration-300" />}
            >
              {stickerDropdownOpen ? (
                <StickerPickerDropdownContent
                  isOpen={stickerDropdownOpen}
                  sendDisabled={!canUseComposer}
                  onSendNativeSticker={onSendNativeSticker}
                  onSendSevenTvSticker={onSendSevenTvSticker}
                />
              ) : null}
            </Dropdown>
          )}

          <button
            type="submit"
            disabled={!canSubmitComposer}
            aria-busy={hasUploadingAttachments}
            aria-label={lang?.send || 'Отправить'}
            onPointerDown={(event) => {
              // Не забираем фокус у textarea при тапе по кнопке отправки, чтобы клавиатура на телефоне не закрывалась.
              event.preventDefault();
            }}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            className="relative z-[1] flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-purple-500 disabled:cursor-not-allowed disabled:bg-zinc-500/50 disabled:opacity-70 active:scale-95 mb-[1px]"
          >
            {hasUploadingAttachments ? (
              <Icon name="IC-loader" className="h-6 w-6 animate-spin fill-white" />
            ) : (
              <Icon name="IC-send" className="h-8 w-8 fill-white" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

export default memo(ChatComposer);
