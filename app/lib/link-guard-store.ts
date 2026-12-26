/**
 * Внешняя ссылка, для которой открыто окно проверки безопасности (LinkGuardHost).
 * Страница /redirect остаётся запасным вариантом: по обычной ссылке, в новой вкладке, без JS.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

export function openLinkGuard(url: string) {
  current = url;
  emit();
}

export function closeLinkGuard() {
  if (current === null) return;
  current = null;
  emit();
}

export function subscribeLinkGuard(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLinkGuardSnapshot() {
  return current;
}

/** Известные доверенные площадки, которые открываются сразу без экрана LinkGuard. */
const TRUSTED_EXTERNAL_HOSTS = [
  // Соцсети и мессенджеры
  't.me', 'telegram.me', 'telegram.dog', 'telegram.org',
  'vk.com', 'vk.ru', 'vkvideo.ru',
  'discord.gg', 'discord.com', 'discordapp.com',
  'instagram.com', 'instagr.am',
  'youtube.com', 'youtu.be',
  'x.com', 'twitter.com',
  'tiktok.com', 'twitch.tv',
  'ok.ru', 'dzen.ru', 'reddit.com', 'pinterest.com', 'threads.net', 'bsky.app',
  // Игры, музыка, сторы, разработка
  'github.com', 'gitlab.com', 'habr.com', 'wikipedia.org', 'stackoverflow.com',
  'spotify.com', 'soundcloud.com', 'bandcamp.com', 'music.apple.com', 'music.yandex.ru', 'music.yandex.com',
  'kinopoisk.ru', 'imdb.com',
  'steampowered.com', 'steamcommunity.com', 'epicgames.com', 'itch.io',
  'rustore.ru', 'play.google.com', 'apps.apple.com',
  // Сервисы
  'google.com', 'ya.ru', 'yandex.ru', 'figma.com', 'notion.so',
  'boosty.to', 'patreon.com', 'donationalerts.com', 'zeniflow.ru',
] as const;

/**
 * Если ссылка ведёт на известный доверенный домен (или его поддомен),
 * возвращает нормализованный http(s) URL для мгновенного открытия без LinkGuard.
 */
export function getTrustedExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const trusted = TRUSTED_EXTERNAL_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
    return trusted ? parsed.href : null;
  } catch {
    return null;
  }
}

/** Ссылка проверки из href вида /redirect?link=… (как их собирают парсеры постов и сообщений). */
export function parseRedirectHref(href: string | null | undefined): string | null {
  if (!href || !href.startsWith('/redirect?')) return null;
  try {
    const link = new URL(href, 'https://zypo.cc').searchParams.get('link');
    return link && link.trim() !== '' ? link : null;
  } catch {
    return null;
  }
}
