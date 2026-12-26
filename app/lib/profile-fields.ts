/**
 * Расширенный профиль: справочники интересов и языков, форматирование дня рождения.
 * В API и БД — ключи (music, en), на экране — название на языке интерфейса.
 */

import type { SocialLink } from './social-links';

export type Visibility = 'everyone' | 'friends' | 'nobody';

export interface ProfilePrivacy {
  birthday: Visibility;
  gender: Visibility;
  location: Visibility;
  work: Visibility;
  languages: Visibility;
  interests: Visibility;
  birth_year: boolean;
}

export const DEFAULT_PROFILE_PRIVACY: ProfilePrivacy = {
  birthday: 'friends',
  gender: 'nobody',
  location: 'everyone',
  work: 'everyone',
  languages: 'everyone',
  interests: 'everyone',
  birth_year: true,
};

/** Свои значения (страницы настроек). */
export interface OwnProfileInfo {
  birth_date: string;
  gender: '' | 'male' | 'female';
  work: string;
  languages: string[];
  interests: string[];
  socials?: SocialLink[];
  privacy: ProfilePrivacy;
  public_achievements?: boolean;
}

/** То, что видит зритель профиля (сервер уже отфильтровал по видимости). */
export interface ProfileInfo {
  birthday?: { day: number; month: number; year?: number; age?: number; is_today?: boolean };
  gender?: 'male' | 'female';
  country?: string;
  city?: string;
  work?: string;
  languages?: string[];
  interests?: string[];
  socials?: SocialLink[];
  registered_at?: string;
}

export const MAX_INTERESTS = 10;

type Labels = { ru: string; en: string; be: string };

const INTERESTS: Array<[string, string, Labels]> = [
  ['music', 'IC-music', { ru: 'Музыка', en: 'Music', be: 'Музыка' }],
  ['movies', 'IC-movie', { ru: 'Кино', en: 'Movies', be: 'Кіно' }],
  ['series', 'IC-series', { ru: 'Сериалы', en: 'TV series', be: 'Серыялы' }],
  ['games', 'IC-games', { ru: 'Игры', en: 'Games', be: 'Гульні' }],
  ['anime', 'IC-anime', { ru: 'Аниме', en: 'Anime', be: 'Анімэ' }],
  ['books', 'IC-book', { ru: 'Книги', en: 'Books', be: 'Кнігі' }],
  ['art', 'IC-palette', { ru: 'Искусство', en: 'Art', be: 'Мастацтва' }],
  ['photo', 'IC-photos', { ru: 'Фотография', en: 'Photography', be: 'Фатаграфія' }],
  ['design', 'IC-edit', { ru: 'Дизайн', en: 'Design', be: 'Дызайн' }],
  ['fashion', 'IC-hanger', { ru: 'Мода', en: 'Fashion', be: 'Мода' }],
  ['sport', 'IC-sport', { ru: 'Спорт', en: 'Sport', be: 'Спорт' }],
  ['fitness', 'IC-dumbbell', { ru: 'Фитнес', en: 'Fitness', be: 'Фітнес' }],
  ['football', 'IC-football', { ru: 'Футбол', en: 'Football', be: 'Футбол' }],
  ['dance', 'IC-dance', { ru: 'Танцы', en: 'Dance', be: 'Танцы' }],
  ['travel', 'IC-tour', { ru: 'Путешествия', en: 'Travel', be: 'Падарожжы' }],
  ['nature', 'IC-tree', { ru: 'Природа', en: 'Nature', be: 'Прырода' }],
  ['animals', 'IC-paw', { ru: 'Животные', en: 'Animals', be: 'Жывёлы' }],
  ['cooking', 'IC-pan', { ru: 'Кулинария', en: 'Cooking', be: 'Кулінарыя' }],
  ['food', 'IC-food', { ru: 'Еда', en: 'Food', be: 'Ежа' }],
  ['cars', 'IC-car', { ru: 'Авто', en: 'Cars', be: 'Аўто' }],
  ['it', 'IC-it', { ru: 'IT', en: 'Tech', be: 'IT' }],
  ['programming', 'IC-laptop', { ru: 'Программирование', en: 'Programming', be: 'Праграмаванне' }],
  ['science', 'IC-science', { ru: 'Наука', en: 'Science', be: 'Навука' }],
  ['space', 'IC-rocket', { ru: 'Космос', en: 'Space', be: 'Космас' }],
  ['history', 'IC-library', { ru: 'История', en: 'History', be: 'Гісторыя' }],
  ['languages', 'IC-globe', { ru: 'Языки', en: 'Languages', be: 'Мовы' }],
  ['business', 'IC-briefcase', { ru: 'Бизнес', en: 'Business', be: 'Бізнес' }],
  ['finance', 'IC-invest', { ru: 'Финансы', en: 'Finance', be: 'Фінансы' }],
  ['theatre', 'IC-mask', { ru: 'Театр', en: 'Theatre', be: 'Тэатр' }],
  ['volunteering', 'IC-heart', { ru: 'Волонтёрство', en: 'Volunteering', be: 'Валанцёрства' }],
];

export const INTEREST_KEYS = INTERESTS.map(([key]) => key);

export const LANGUAGE_KEYS = ['ru', 'en', 'be', 'uk', 'kk', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'cs', 'tr', 'ar', 'zh', 'ja', 'ko', 'hi', 'hy', 'ka', 'uz', 'az', 'fi', 'sv', 'nl'];

const birthdayOptions = { day: 'numeric', month: 'long' } as const;
const birthdayFormats = {
  ru: new Intl.DateTimeFormat('ru', birthdayOptions),
  be: new Intl.DateTimeFormat('be', birthdayOptions),
  en: new Intl.DateTimeFormat('en', birthdayOptions),
};

const fullDateOptions = { day: 'numeric', month: 'long', year: 'numeric' } as const;
const fullDateFormats = {
  ru: new Intl.DateTimeFormat('ru', fullDateOptions),
  be: new Intl.DateTimeFormat('be', fullDateOptions),
  en: new Intl.DateTimeFormat('en', fullDateOptions),
};

/** Форматирует ISO-дату YYYY-MM-DD в локализованную дату (например «12 мая 2024 г.»). */
export function formatCalendarDate(isoDate: string | null | undefined, lang: Record<string, string> | null | undefined): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return '';
  return fullDateFormats[uiLocale(lang)].format(new Date(year, month - 1, day));
}

function uiLocale(lang: Record<string, string> | null | undefined): 'ru' | 'en' | 'be' {
  const code = (lang?.langname || 'ru').toLowerCase();
  return code === 'en' || code === 'be' ? code : 'ru';
}

/** Иконка интереса из спрайта icons.svg. */
export function interestIcon(key: string): string {
  return INTERESTS.find(([k]) => k === key)?.[1] ?? 'IC-app-star';
}

export function interestLabel(key: string, lang: Record<string, string> | null | undefined): string {
  const item = INTERESTS.find(([k]) => k === key);
  return item ? item[2][uiLocale(lang)] : key;
}

export function languageLabel(code: string, lang: Record<string, string> | null | undefined): string {
  try {
    const name = new Intl.DisplayNames([uiLocale(lang)], { type: 'language' }).of(code);
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : code;
  } catch {
    return code;
  }
}

/** «12 марта» или «12 марта · 24 года». */
export function formatBirthday(birthday: NonNullable<ProfileInfo['birthday']>, lang: Record<string, string> | null | undefined): string {
  const locale = uiLocale(lang);
  const date = new Date(2000, birthday.month - 1, birthday.day);
  const dayMonth = birthdayFormats[locale].format(date);
  if (typeof birthday.age !== 'number') return dayMonth;
  return `${dayMonth} · ${formatAge(birthday.age, locale)}`;
}

function formatAge(age: number, locale: 'ru' | 'en' | 'be'): string {
  if (locale === 'en') return `${age} y.o.`;
  const forms = locale === 'be' ? ['год', 'гады', 'гадоў'] : ['год', 'года', 'лет'];
  const n10 = age % 10;
  const n100 = age % 100;
  const form = n10 === 1 && n100 !== 11 ? forms[0] : n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20) ? forms[1] : forms[2];
  return `${age} ${form}`;
}
