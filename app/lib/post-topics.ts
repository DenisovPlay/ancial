/**
 * Темы постов. В URL, API и БД — фиксированные ключи (games), на экране — перевод (lang[key]).
 * Старые названия на любом языке (Игры, Games, Гульні) распознаются как ключ.
 */

export const POST_TOPICS = [
  { key: 'it', icon: 'IC-it' },
  { key: 'investment', icon: 'IC-invest' },
  { key: 'games', icon: 'IC-games' },
  { key: 'news', icon: 'IC-news' },
  { key: 'photo', icon: 'IC-photos' },
  { key: 'music', icon: 'IC-music' },
  { key: 'films', icon: 'IC-cinema' },
  { key: 'humor', icon: 'IC-emoji' },
  { key: 'science', icon: 'IC-science' },
  { key: 'tourism', icon: 'IC-tour' },
  { key: 'sport', icon: 'IC-sport' },
  { key: 'food', icon: 'IC-food' },
] as const;

export type PostTopicKey = (typeof POST_TOPICS)[number]['key'];

const TOPIC_ALIASES: Record<PostTopicKey, string[]> = {
  it: ['IT', 'Tech', 'Тэхналогіі'],
  investment: ['Инвестиции', 'Investment', 'Інвестыцыі'],
  games: ['Игры', 'Games', 'Гульні'],
  news: ['Новости', 'News', 'Навіны'],
  photo: ['Фото', 'Photo', 'Фота'],
  music: ['Музыка', 'Music'],
  films: ['Кино', 'Films', 'Кіно'],
  humor: ['Юмор', 'Humor', 'Гумар'],
  science: ['Наука', 'Science', 'Навука'],
  tourism: ['Туризм', 'Tourism', 'Турызм'],
  sport: ['Спорт', 'Sport', 'Фітнес'],
  food: ['Еда', 'Food', 'Ежа'],
};

/** Ключ темы по ключу или названию на любом языке; null — не тема. */
export function topicKey(value: string | null | undefined): PostTopicKey | null {
  const v = (value ?? '').trim().toLowerCase();
  if (!v || v === 'null') return null;
  for (const { key } of POST_TOPICS) {
    if (v === key || TOPIC_ALIASES[key].some((alias) => alias.toLowerCase() === v)) return key;
  }
  return null;
}

/** Название темы на языке интерфейса. */
export function topicLabel(value: string | null | undefined, lang: Record<string, string> | null | undefined): string {
  const key = topicKey(value);
  if (!key) return value ?? '';
  return lang?.[key] || TOPIC_ALIASES[key][0];
}
