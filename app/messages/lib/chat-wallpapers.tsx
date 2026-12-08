'use client';

import { apiUrl } from '../../lib/api-url';
import { cn } from '../../lib/cn';

export type ChatWallpaperPresetId =
  | 'none'
  | 'cosmos'
  | 'sky'
  | 'forest'
  | 'mountains'
  | 'ocean-night'
  | 'aurora'
  | 'twilight'
  | 'sunset'
  | 'graphite';

export interface ChatWallpaperPreset {
  id: ChatWallpaperPresetId;
  labelKey: string;
  fallbackLabel: string;
  /** CSS background для базового слоя / градиента. */
  baseStyle: string;
  /** Реальная фото-картинка из public/img/chat-wallpapers/. */
  image?: string;
  /** Живые плавающие градиентные слои (только для градиентных пресетов). */
  orbs?: [string, string];
}

export const CHAT_WALLPAPERS: readonly ChatWallpaperPreset[] = [
  {
    id: 'none',
    labelKey: 'chat_bg_none',
    fallbackLabel: 'Простой',
    baseStyle: 'linear-gradient(180deg, #09090b 0%, #09090b 100%)',
  },
  // Фото-обои
  {
    id: 'cosmos',
    labelKey: 'chat_bg_cosmos',
    fallbackLabel: 'Космос',
    baseStyle: '#090d1f',
    image: '/img/chat-wallpapers/cosmos.webp',
  },
  {
    id: 'sky',
    labelKey: 'chat_bg_sky',
    fallbackLabel: 'Небо',
    baseStyle: '#0c1829',
    image: '/img/chat-wallpapers/sky.webp',
  },
  {
    id: 'forest',
    labelKey: 'chat_bg_forest',
    fallbackLabel: 'Лес',
    baseStyle: '#0e1410',
    image: '/img/chat-wallpapers/forest.webp',
  },
  {
    id: 'mountains',
    labelKey: 'chat_bg_mountains',
    fallbackLabel: 'Горы',
    baseStyle: '#08121a',
    image: '/img/chat-wallpapers/mountains.webp',
  },
  {
    id: 'ocean-night',
    labelKey: 'chat_bg_ocean',
    fallbackLabel: 'Океан',
    baseStyle: '#07131e',
    image: '/img/chat-wallpapers/ocean-night.webp',
  },
  // Подборка живых градиентов
  {
    id: 'aurora',
    labelKey: 'chat_bg_aurora',
    fallbackLabel: 'Аврора',
    baseStyle: 'linear-gradient(145deg, #071923 0%, #0f2933 45%, #1b1336 100%)',
    orbs: [
      'radial-gradient(circle at 28% 30%, rgba(16, 185, 129, 0.42), transparent 58%)',
      'radial-gradient(circle at 74% 68%, rgba(139, 92, 246, 0.42), transparent 60%)',
    ],
  },
  {
    id: 'twilight',
    labelKey: 'chat_bg_twilight',
    fallbackLabel: 'Сумерки',
    baseStyle: 'linear-gradient(155deg, #160c2b 0%, #261647 50%, #0f0a1d 100%)',
    orbs: [
      'radial-gradient(circle at 25% 28%, rgba(192, 132, 252, 0.4), transparent 58%)',
      'radial-gradient(circle at 75% 74%, rgba(99, 102, 241, 0.38), transparent 60%)',
    ],
  },
  {
    id: 'sunset',
    labelKey: 'chat_bg_sunset',
    fallbackLabel: 'Закат',
    baseStyle: 'linear-gradient(155deg, #240f17 0%, #381924 48%, #160b12 100%)',
    orbs: [
      'radial-gradient(circle at 30% 26%, rgba(251, 146, 60, 0.38), transparent 58%)',
      'radial-gradient(circle at 72% 72%, rgba(244, 63, 94, 0.36), transparent 60%)',
    ],
  },
  {
    id: 'graphite',
    labelKey: 'chat_bg_graphite',
    fallbackLabel: 'Графит',
    baseStyle: 'linear-gradient(155deg, #121216 0%, #22222a 50%, #0d0d10 100%)',
    orbs: [
      'radial-gradient(circle at 28% 30%, rgba(161, 161, 170, 0.24), transparent 58%)',
      'radial-gradient(circle at 74% 72%, rgba(113, 113, 122, 0.22), transparent 60%)',
    ],
  },
];

const STORAGE_PREFIX = 'zypo:chat-wallpaper:';

export function getChatWallpaperPreset(id: string | null | undefined): ChatWallpaperPreset | null {
  if (!id || id === 'none') return null;
  return CHAT_WALLPAPERS.find((item) => item.id === id) ?? null;
}

export function readChatWallpaperPreset(dialogKey: string | number | null | undefined): ChatWallpaperPresetId | null {
  if (typeof window === 'undefined' || !dialogKey) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${dialogKey}`);
    if (!raw) return null;
    return CHAT_WALLPAPERS.some((item) => item.id === raw) ? (raw as ChatWallpaperPresetId) : null;
  } catch {
    return null;
  }
}

export function writeChatWallpaperPreset(
  dialogKey: string | number | null | undefined,
  presetId: ChatWallpaperPresetId | null,
): void {
  if (typeof window === 'undefined' || !dialogKey) return;
  try {
    const key = `${STORAGE_PREFIX}${dialogKey}`;
    if (!presetId || presetId === 'none') {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, presetId);
    }
  } catch {
    // ignore storage quota errors
  }
}

interface ChatWallpaperLayerProps {
  presetId?: ChatWallpaperPresetId | null;
  customImageUrl?: string | null;
  className?: string;
  /** Режим живого превью (чуть ярче, чем приглушённый фон за сообщениями). */
  preview?: boolean;
}

/**
 * Слой фона чата: рендерит либо пользовательскую картинку, либо готовые фото-обои, либо живой градиент.
 */
export function ChatWallpaperLayer({
  presetId,
  customImageUrl,
  className,
  preview = false,
}: ChatWallpaperLayerProps) {
  const preset = getChatWallpaperPreset(presetId);

  if (preset) {
    if (preset.image) {
      return (
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none bg-cover bg-center transition-opacity duration-300',
            preview ? 'opacity-95' : 'opacity-45',
            className,
          )}
          style={{
            backgroundColor: preset.baseStyle,
            backgroundImage: `url(${preset.image})`,
          }}
        />
      );
    }

    return (
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none overflow-hidden transition-opacity duration-300',
          preview ? 'opacity-100' : 'opacity-80',
          className,
        )}
        style={{ background: preset.baseStyle }}
      >
        {preset.orbs && (
          <>
            <div
              className="chat-bg-orb-a absolute -inset-1/4"
              style={{ background: preset.orbs[0] }}
            />
            <div
              className="chat-bg-orb-b absolute -inset-1/4"
              style={{ background: preset.orbs[1] }}
            />
          </>
        )}
      </div>
    );
  }

  if (customImageUrl) {
    const resolvedUrl = customImageUrl.startsWith('blob:') || customImageUrl.startsWith('data:')
      ? customImageUrl
      : apiUrl(customImageUrl);

    return (
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none bg-cover bg-center transition-opacity duration-300',
          preview ? 'opacity-95' : 'opacity-40',
          className,
        )}
        style={{ backgroundImage: `url(${resolvedUrl})` }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none bg-zinc-950 transition-opacity duration-300', className)}
    />
  );
}
