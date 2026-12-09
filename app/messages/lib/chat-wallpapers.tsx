'use client';

import { apiUrl } from '../../lib/api-url';
import { cn } from '../../lib/cn';

export type ChatWallpaperPresetId =
  | 'none'
  | 'pattern-gaming'
  | 'pattern-astro'
  | 'pattern-music'
  | 'pattern-cats'
  | 'cosmos'
  | 'sky'
  | 'forest'
  | 'mountains'
  | 'ocean-night'
  | 'northern-lights'
  | 'milky-way-lake'
  | 'misty-forest'
  | 'waterfall'
  | 'desert-night'
  | 'corp-winter'
  | 'aurora'
  | 'twilight'
  | 'sunset'
  | 'moss'
  | 'abyss'
  | 'graphite';

export interface ChatWallpaperPreset {
  id: ChatWallpaperPresetId;
  labelKey: string;
  fallbackLabel: string;
  /** CSS background для базового слоя / градиента. */
  baseStyle: string;
  /** Реальная фото-картинка из public/img/chat-wallpapers/. */
  image?: string;
  /** Бесшовный векторный паттерн-семпл поверх тёмного фона (маска + градиент линий). */
  pattern?: {
    mask: string;
    tint: string;
  };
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
  // Тёмные дудл-паттерны (семплы)
  {
    id: 'pattern-gaming',
    labelKey: 'chat_bg_pattern_gaming',
    fallbackLabel: 'Игры',
    baseStyle: '#060709',
    pattern: {
      mask: '/img/chat-wallpapers/pattern-gaming.svg',
      tint: 'linear-gradient(135deg, rgba(125, 165, 220, 0.34) 0%, rgba(74, 222, 128, 0.28) 100%)',
    },
  },
  {
    id: 'pattern-astro',
    labelKey: 'chat_bg_pattern_astro',
    fallbackLabel: 'Астро',
    baseStyle: '#06060b',
    pattern: {
      mask: '/img/chat-wallpapers/pattern-astro.svg',
      tint: 'linear-gradient(135deg, rgba(129, 140, 248, 0.32) 0%, rgba(192, 132, 252, 0.32) 100%)',
    },
  },
  {
    id: 'pattern-music',
    labelKey: 'chat_bg_pattern_music',
    fallbackLabel: 'Музыка',
    baseStyle: '#08060a',
    pattern: {
      mask: '/img/chat-wallpapers/pattern-music.svg',
      tint: 'linear-gradient(135deg, rgba(168, 85, 247, 0.32) 0%, rgba(244, 114, 182, 0.28) 100%)',
    },
  },
  {
    id: 'pattern-cats',
    labelKey: 'chat_bg_pattern_cats',
    fallbackLabel: 'Котики',
    baseStyle: '#080706',
    pattern: {
      mask: '/img/chat-wallpapers/pattern-cats.svg',
      tint: 'linear-gradient(135deg, rgba(251, 191, 36, 0.28) 0%, rgba(45, 212, 191, 0.28) 100%)',
    },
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
  {
    id: 'northern-lights',
    labelKey: 'chat_bg_northern_lights',
    fallbackLabel: 'Сияние',
    baseStyle: '#08121c',
    image: '/img/chat-wallpapers/northern-lights.webp',
  },
  {
    id: 'milky-way-lake',
    labelKey: 'chat_bg_milky_way',
    fallbackLabel: 'Звёздное озеро',
    baseStyle: '#090910',
    image: '/img/chat-wallpapers/milky-way-lake.webp',
  },
  {
    id: 'misty-forest',
    labelKey: 'chat_bg_misty_forest',
    fallbackLabel: 'Туман',
    baseStyle: '#121814',
    image: '/img/chat-wallpapers/misty-forest.webp',
  },
  {
    id: 'waterfall',
    labelKey: 'chat_bg_waterfall',
    fallbackLabel: 'Водопад',
    baseStyle: '#0c1518',
    image: '/img/chat-wallpapers/waterfall.webp',
  },
  {
    id: 'desert-night',
    labelKey: 'chat_bg_desert_night',
    fallbackLabel: 'Дюны',
    baseStyle: '#0c182a',
    image: '/img/chat-wallpapers/desert-night.webp',
  },
  {
    id: 'corp-winter',
    labelKey: 'chat_bg_corp_winter',
    fallbackLabel: 'Корп. зима',
    baseStyle: '#111214',
    image: '/img/chat-wallpapers/corp-winter.webp',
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
    id: 'moss',
    labelKey: 'chat_bg_moss',
    fallbackLabel: 'Мох',
    baseStyle: 'linear-gradient(155deg, #06130d 0%, #0b2418 50%, #040a07 100%)',
    orbs: [
      'radial-gradient(circle at 26% 30%, rgba(34, 197, 94, 0.26), transparent 58%)',
      'radial-gradient(circle at 74% 72%, rgba(20, 184, 166, 0.22), transparent 60%)',
    ],
  },
  {
    id: 'abyss',
    labelKey: 'chat_bg_abyss',
    fallbackLabel: 'Бездна',
    baseStyle: 'linear-gradient(155deg, #040c14 0%, #091e2e 50%, #03080e 100%)',
    orbs: [
      'radial-gradient(circle at 28% 26%, rgba(56, 189, 248, 0.26), transparent 58%)',
      'radial-gradient(circle at 72% 74%, rgba(45, 212, 191, 0.22), transparent 60%)',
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
const WALLPAPER_PRESET_URL_PREFIX = '/zypo-wallpaper/';

export function encodeWallpaperPresetUrl(presetId: ChatWallpaperPresetId | null): string {
  if (!presetId || presetId === 'none') return '';
  return `${WALLPAPER_PRESET_URL_PREFIX}${presetId}`;
}

export function parseWallpaperPresetUrl(url: string | null | undefined): ChatWallpaperPresetId | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith(WALLPAPER_PRESET_URL_PREFIX)) return null;
  const id = trimmed.slice(WALLPAPER_PRESET_URL_PREFIX.length);
  return getChatWallpaperPreset(id)?.id ?? null;
}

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
    if (preset.pattern) {
      const tileSize = preview ? '145px 145px' : '600px 600px';
      return (
        <div
          aria-hidden="true"
          className={cn('pointer-events-none overflow-hidden transition-opacity duration-300', className)}
          style={{ backgroundColor: preset.baseStyle }}
        >
          <div
            className={cn('absolute inset-0 transition-opacity duration-300', preview ? 'opacity-100' : 'opacity-85')}
            style={{
              background: preset.pattern.tint,
              filter: preview ? 'brightness(2)' : undefined,
              maskImage: `url(${preset.pattern.mask})`,
              WebkitMaskImage: `url(${preset.pattern.mask})`,
              maskRepeat: 'repeat',
              WebkitMaskRepeat: 'repeat',
              maskSize: tileSize,
              WebkitMaskSize: tileSize,
            }}
          />
        </div>
      );
    }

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
