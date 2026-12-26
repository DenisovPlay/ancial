/**
 * Социальные сети и внешние ссылки (сообщества и профили).
 * Нормализует ввод (@handle или полная ссылка) и достаёт короткий тег для отображения.
 */

export const SOCIAL_PLATFORMS = [
  'vk',
  'telegram',
  'youtube',
  'twitter',
  'instagram',
  'tiktok',
  'discord',
  'twitch',
  'github',
  'website',
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
}

export const MAX_SOCIAL_LINKS = 8;

interface PlatformMeta {
  label: string;
  placeholder: string;
  prefix?: string;
  hosts: string[];
  colorClass: string;
}

export const SOCIAL_PLATFORM_META: Record<SocialPlatform, PlatformMeta> = {
  vk: {
    label: 'ВКонтакте',
    placeholder: 'vk.com/ancial или @ancial',
    prefix: 'https://vk.com/',
    hosts: ['vk.com', 'vk.ru', 'm.vk.com', 'm.vk.ru'],
    colorClass: 'text-[#0077FF]',
  },
  telegram: {
    label: 'Telegram',
    placeholder: 't.me/zeniflow или @zeniflow',
    prefix: 'https://t.me/',
    hosts: ['t.me', 'telegram.me', 'telegram.dog'],
    colorClass: 'text-[#26A5E4]',
  },
  youtube: {
    label: 'YouTube',
    placeholder: 'youtube.com/@channel или @channel',
    prefix: 'https://youtube.com/@',
    hosts: ['youtube.com', 'youtu.be', 'm.youtube.com'],
    colorClass: 'text-[#FF0000]',
  },
  twitter: {
    label: 'X (Twitter)',
    placeholder: 'x.com/handle или @handle',
    prefix: 'https://x.com/',
    hosts: ['x.com', 'twitter.com', 'mobile.twitter.com'],
    colorClass: 'text-zinc-100',
  },
  instagram: {
    label: 'Instagram',
    placeholder: 'instagram.com/handle или @handle',
    prefix: 'https://instagram.com/',
    hosts: ['instagram.com', 'instagr.am'],
    colorClass: 'text-[#E4405F]',
  },
  tiktok: {
    label: 'TikTok',
    placeholder: 'tiktok.com/@handle или @handle',
    prefix: 'https://tiktok.com/@',
    hosts: ['tiktok.com', 'vm.tiktok.com'],
    colorClass: 'text-zinc-100',
  },
  discord: {
    label: 'Discord',
    placeholder: 'discord.gg/invite',
    prefix: 'https://discord.gg/',
    hosts: ['discord.gg', 'discord.com', 'discordapp.com'],
    colorClass: 'text-[#5865F2]',
  },
  twitch: {
    label: 'Twitch',
    placeholder: 'twitch.tv/channel или @channel',
    prefix: 'https://twitch.tv/',
    hosts: ['twitch.tv', 'm.twitch.tv'],
    colorClass: 'text-[#9146FF]',
  },
  github: {
    label: 'GitHub',
    placeholder: 'github.com/org или @org',
    prefix: 'https://github.com/',
    hosts: ['github.com'],
    colorClass: 'text-zinc-100',
  },
  website: {
    label: 'Сайт',
    placeholder: 'https://example.com',
    hosts: [],
    colorClass: 'text-zinc-300',
  },
};

export function isSocialPlatform(value: unknown): value is SocialPlatform {
  return typeof value === 'string' && (SOCIAL_PLATFORMS as readonly string[]).includes(value);
}

/** Определяет соцсеть по домену URL, если пользователь вставил готовую ссылку. */
export function detectSocialPlatform(raw: string): SocialPlatform | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : (trimmed.includes('.') ? `https://${trimmed}` : '');
  if (!candidate) return null;
  try {
    const host = new URL(candidate).hostname.toLowerCase().replace(/^www\./, '');
    for (const platform of SOCIAL_PLATFORMS) {
      if (SOCIAL_PLATFORM_META[platform].hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
        return platform;
      }
    }
    return 'website';
  } catch {
    return null;
  }
}

/** Нормализует ввод (@tag или URL) в безопасный http(s)-адрес. */
export function normalizeSocialUrl(platform: SocialPlatform, raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    const prefix = SOCIAL_PLATFORM_META[platform].prefix;
    if (platform === 'website' || candidate.includes('.')) {
      candidate = `https://${candidate.replace(/^\/+/, '')}`;
    } else if (prefix) {
      const handle = candidate.replace(/^[@/]+/, '');
      if (!handle) return null;
      candidate = `${prefix}${handle}`;
    } else {
      return null;
    }
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/** Извлекает короткий тег для отображения рядом с иконкой: @ancial, @zeniflow, zypo.cc. */
export function formatSocialTag(link: SocialLink): string {
  try {
    const parsed = new URL(link.url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const segments = parsed.pathname.split('/').filter(Boolean);

    if (link.platform === 'website') {
      return segments.length > 0 && segments[0].length <= 18
        ? `${host}/${segments[0]}`
        : host;
    }

    if (link.platform === 'discord') {
      const code = segments[0] === 'invite' ? segments[1] : segments[0];
      return code ? code : host;
    }

    if (link.platform === 'youtube') {
      const first = segments[0];
      if (!first) return host;
      if (first.startsWith('@')) return first;
      if ((first === 'c' || first === 'user' || first === 'channel') && segments[1]) {
        return first === 'channel' ? 'YouTube' : `@${segments[1]}`;
      }
      return `@${first}`;
    }

    const first = segments[0];
    if (!first) return host;
    return first.startsWith('@') ? first : `@${first}`;
  } catch {
    return link.url;
  }
}
