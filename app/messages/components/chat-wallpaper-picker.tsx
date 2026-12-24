'use client';

import { AnimatePresence, m } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';
import { useDragScroll } from '../../hooks/useDragScroll';
import { cn } from '../../lib/cn';
import { useAppearanceMotion } from '../../lib/use-appearance';
import {
  CHAT_WALLPAPERS,
  ChatWallpaperLayer,
  type ChatWallpaperPresetId,
} from '../lib/chat-wallpapers';
import { FALLBACK_AVATAR, type DialogMessage, type LangMap } from '../lib/messages-shared';
import MessageBubble from './message-bubble';

const noop = () => {};

export interface ChatWallpaperPreview {
  presetId: ChatWallpaperPresetId | null;
  customUrl: string | null;
}

export interface ChatWallpaperPickerProps {
  currentPresetId: ChatWallpaperPresetId | null;
  currentCustomUrl: string;
  uploading?: boolean;
  onBack: () => void;
  onApplyPreset: (presetId: ChatWallpaperPresetId | null) => Promise<void> | void;
  onUploadCustomFile: (file: File) => Promise<void>;
  onClearAll: () => Promise<void> | void;
  onPreviewChange?: (preview: ChatWallpaperPreview | null) => void;
}

type DraftSelection =
  | { kind: 'preset'; id: ChatWallpaperPresetId }
  | { kind: 'custom'; url: string; file?: File };

/**
 * Полноэкранный (внутри правой панели чата) выбор фона с живым превью диалога
 * и нижней каруселью готовых «живых» обоев + загрузкой своего изображения.
 */
export default function ChatWallpaperPicker({
  currentPresetId,
  currentCustomUrl,
  uploading = false,
  onBack,
  onApplyPreset,
  onUploadCustomFile,
  onClearAll,
  onPreviewChange,
}: ChatWallpaperPickerProps) {
  const { lang, user } = useAuth();
  const animated = useAppearanceMotion().nav;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const carouselRef = useDragScroll({ speed: 2 });
  const currentUserId = user?.id ? Number(user.id) : 1;
  const otherUserId = currentUserId === 2 ? 3 : 2;
  const authUserImage = user?.img || FALLBACK_AVATAR;

  const previewMessages = useMemo<DialogMessage[]>(
    () => [
      {
        id: -1,
        sender_id: currentUserId,
        message: lang?.chat_bg_preview_1 || 'Привет, ну как там с деньгами, которые я вложил в капитал прожиточного минимума?',
        created_at: '2026-12-08 12:47:00',
        status: 1,
        type: 0,
      },
      {
        id: -2,
        sender_id: otherUserId,
        message: lang?.chat_bg_preview_2 || 'Ты кто вообще? Пьяный, что ли? Ошибся номером, завязывай уже.',
        created_at: '2026-12-08 12:47:00',
        status: 1,
        type: 0,
      },
      {
        id: -3,
        sender_id: currentUserId,
        message: lang?.chat_bg_preview_3 || 'Я Михал Палыч Терентьев, звоню из офиса на Красноармейской, 4. А чего ты кричишь?',
        created_at: '2026-12-08 12:48:00',
        status: 1,
        type: 0,
      },
      {
        id: -4,
        sender_id: otherUserId,
        message: lang?.chat_bg_preview_4 || 'Всё, заткнись! Давай сюда свой номер или сам приезжай — я тебе сейчас моську начищу!',
        created_at: '2026-12-08 12:48:00',
        status: 1,
        type: 0,
      },
      {
        id: -5,
        sender_id: currentUserId,
        message: lang?.chat_bg_preview_5 || 'Да не надо. Так а с деньгами-то как вопрос обстоит? Которые в капитале прожиточного минимума?',
        created_at: '2026-12-08 12:49:00',
        status: 1,
        type: 0,
      },
    ],
    [currentUserId, otherUserId, lang],
  );
  const [saving, setSaving] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const localFileRef = useRef<File | null>(null);

  const [selection, setSelection] = useState<DraftSelection>(() => {
    if (currentPresetId && currentPresetId !== 'none') {
      return { kind: 'preset', id: currentPresetId };
    }
    if (currentCustomUrl) {
      return { kind: 'custom', url: currentCustomUrl };
    }
    return { kind: 'preset', id: 'none' };
  });

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    const nextUrl = URL.createObjectURL(file);
    setLocalPreviewUrl(nextUrl);
    localFileRef.current = file;
    setSelection({ kind: 'custom', url: nextUrl, file });
  };

  const handleDone = async () => {
    if (saving || uploading) return;
    setSaving(true);
    try {
      if (selection.kind === 'custom') {
        if (selection.file) {
          await onUploadCustomFile(selection.file);
        } else {
          await onApplyPreset(null);
        }
      } else if (selection.id === 'none') {
        await onClearAll();
      } else {
        await onApplyPreset(selection.id);
      }
      onBack();
    } finally {
      setSaving(false);
    }
  };

  const previewPresetId = selection.kind === 'preset' ? selection.id : null;
  const previewCustomUrl = selection.kind === 'custom' ? selection.url : null;
  const previewKey = selection.kind === 'preset' ? `preset:${selection.id}` : `custom:${selection.url}`;
  const customTileUrl = localPreviewUrl || currentCustomUrl;
  const busy = saving || uploading;

  useEffect(() => {
    onPreviewChange?.({
      presetId: previewPresetId,
      customUrl: previewCustomUrl,
    });
  }, [onPreviewChange, previewPresetId, previewCustomUrl]);

  useEffect(() => {
    return () => {
      onPreviewChange?.(null);
    };
  }, [onPreviewChange]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const container = carouselRef.current;
      const activeButton = container?.querySelector<HTMLElement>('[data-wallpaper-active="true"]');
      if (!container || !activeButton) return;
      const scrollLeft =
        activeButton.offsetLeft - container.offsetWidth / 2 + activeButton.offsetWidth / 2;
      container.scrollTo({
        left: scrollLeft,
        behavior: 'smooth',
      });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [carouselRef, selection]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-zinc-950 lg:bg-transparent text-white">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Живой фон превью с плавным кросс-фейдом при переключении (на ПК рисуется общим слоем на весь экран) */}
      <AnimatePresence initial={false}>
        <m.div
          key={previewKey}
          initial={animated ? { opacity: 0, scale: 1.03 } : false}
          animate={{ opacity: 1, scale: 1 }}
          exit={animated ? { opacity: 0 } : { opacity: 0 }}
          transition={animated ? { duration: 0.35, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
          className="pointer-events-none absolute inset-0 z-0 lg:hidden"
        >
          <ChatWallpaperLayer
            presetId={previewPresetId}
            customImageUrl={previewCustomUrl}
            className="h-full w-full"
          />
        </m.div>
      </AnimatePresence>

      {/* Верхняя панель: назад + заголовок + «Готово» */}
      {/* Поверх сообщений с затемнением — только на телефоне, на ПК как раньше. */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 via-black/55 to-transparent p-3 pb-6 lg:static lg:from-transparent lg:via-transparent lg:pb-3">
        <button
          type="button"
          onClick={onBack}
          disabled={busy}
          aria-label={lang?.back || 'Назад'}
          className="w-fit min-w-0 text-3xl font-extralight text-white hover:text-zinc-300 transition-[color,opacity,scale,transform] ease-[ease] duration-300 active:scale-95 flex items-center gap-3 cursor-pointer disabled:opacity-50"
        >
          <Icon name="IC-chevron-left" className="w-8 h-8 fill-white inline shrink-0" />
          <span className="truncate">{lang?.chat_info_background || 'Фон чата'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDone()}
          disabled={busy}
          className="glass-panel [--glass-tint:var(--color-purple-600)] [--glass-alpha:0.45] [--glass-sat:2] flex shrink-0 cursor-pointer items-center justify-center gap-3 rounded-full border border-zinc-600/30 px-4 py-2 text-sm font-semibold text-white shadow transition-[var(--glass-filter-transition,backdrop-filter),background-color,opacity,scale,transform] ease-[ease] duration-300 hover:[--glass-tint:var(--color-purple-500)] hover:[--glass-alpha:0.75] active:scale-95 disabled:opacity-60"
        >
          {busy ? <Icon name="IC-loader" className="h-4 w-4 animate-spin fill-white" /> : null}
          <span>{lang?.done || 'Готово'}</span>
        </button>
      </div>

      {/* Пример диалога поверх выбранного фона (реальные компоненты MessageBubble) */}
      {/* Листается; снизу запас под карусель, которая лежит поверх. */}
      <div className="relative z-10 flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-3 pb-40 pt-24 select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:pb-3 lg:pt-3">
        <div className="pointer-events-none my-auto w-full">
          <div className="mb-3 flex justify-center">
            <span className="glass-panel [--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.65] [--glass-sat:2] rounded-full border border-zinc-600/30 px-3 py-1.5 text-xs font-medium text-zinc-200">
              {lang?.today || 'Сегодня'}
            </span>
          </div>

          {previewMessages.map((msg) => (
            <MessageBubble
              key={String(msg.id)}
              authUserImage={authUserImage}
              currentUserId={currentUserId}
              foreignUser={null}
              lang={(lang || {}) as LangMap}
              message={msg}
              canAddReactions={false}
              canDeleteAnyMessage={false}
              onAddReaction={noop}
              onReply={noop}
              onDeleteMessage={noop}
              onDeleteReaction={noop}
              onEditMessage={noop}
              onOpenImage={noop}
              onReplyClick={noop}
              bubbleMaxWidthClass="max-w-[85%] sm:max-w-[75%] lg:max-w-[30rem]"
              hideAvatar
              hideName
            />
          ))}
        </div>
      </div>

      {/* Нижняя карусель обоев */}
      {/* Поверх сообщений. Затемнение — только на телефоне, на ПК всё помещается. */}
      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/55 to-transparent py-3 pt-6 lg:static lg:shrink-0 lg:from-transparent lg:via-transparent">
        <div
          ref={carouselRef}
          onWheel={(event) => {
            if (event.deltaY !== 0 && event.deltaX === 0) {
              event.currentTarget.scrollLeft += event.deltaY;
            }
          }}
          className="drag-scroll flex w-full gap-3 overflow-x-auto px-3 py-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* Кнопка загрузки своего изображения */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1.5 transition-[opacity,scale,transform] ease-[ease] duration-300 active:scale-95 disabled:opacity-50"
          >
            <span className="glass-panel [--glass-tint:var(--color-zinc-900)] [--glass-alpha:0.75] [--glass-sat:2] flex h-24 w-20 items-center justify-center rounded-3xl border border-zinc-600/30 shadow hover:[--glass-tint:var(--color-zinc-800)]">
              <Icon name="IC-plus" className="h-7 w-7 fill-white" />
            </span>
            <span className="max-w-full truncate text-xs font-medium text-zinc-200">
              {lang?.chat_bg_create || 'Свои'}
            </span>
          </button>

          {/* Текущее / только что выбранное пользовательское фото */}
          {customTileUrl ? (
            <button
              type="button"
              data-wallpaper-active={selection.kind === 'custom' ? 'true' : 'false'}
              onClick={() =>
                setSelection({
                  kind: 'custom',
                  url: customTileUrl,
                  file: localPreviewUrl ? localFileRef.current ?? undefined : undefined,
                })
              }
              className="flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1.5 transition-transform ease-[ease] duration-300 active:scale-95"
            >
              <span
                className={cn(
                  'relative block h-24 w-20 overflow-hidden rounded-3xl border shadow transition-all duration-300',
                  selection.kind === 'custom'
                    ? 'border-white ring-2 ring-white'
                    : 'border-zinc-600/30',
                )}
              >
                <ChatWallpaperLayer
                  preview
                  customImageUrl={customTileUrl}
                  className="absolute inset-0"
                />
              </span>
              <span
                className={cn(
                  'max-w-full truncate text-xs font-medium',
                  selection.kind === 'custom' ? 'text-white' : 'text-zinc-300',
                )}
              >
                {lang?.chat_bg_custom || 'Свой фон'}
              </span>
            </button>
          ) : null}

          {/* Готовые живые обои */}
          {CHAT_WALLPAPERS.map((preset) => {
            const active = selection.kind === 'preset' && selection.id === preset.id;
            const label = lang?.[preset.labelKey] || preset.fallbackLabel;

            return (
              <button
                key={preset.id}
                type="button"
                data-wallpaper-active={active ? 'true' : 'false'}
                onClick={() => setSelection({ kind: 'preset', id: preset.id })}
                className="flex w-20 shrink-0 cursor-pointer flex-col items-center gap-1.5 transition-transform ease-[ease] duration-300 active:scale-95"
              >
                <span
                  className={cn(
                    'relative block h-24 w-20 overflow-hidden rounded-3xl border shadow transition-all duration-300',
                    active
                      ? 'border-white ring-2 ring-white'
                      : 'border-zinc-600/30',
                  )}
                >
                  <ChatWallpaperLayer
                    preview
                    presetId={preset.id}
                    className="absolute inset-0"
                  />
                </span>
                <span
                  className={cn(
                    'max-w-full truncate text-xs font-medium',
                    active ? 'text-white' : 'text-zinc-300',
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
