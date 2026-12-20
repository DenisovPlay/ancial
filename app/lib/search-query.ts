import { isPlausibleBareDomain } from './domain-tld.ts';

/** Разбор строки поиска и адреса результатов (главная страница с `?q=`). */

export type SearchTab = 'groups' | 'images' | 'music' | 'users' | 'web';

export const SEARCH_TABS: SearchTab[] = ['web', 'images', 'users', 'groups', 'music'];

export const SEARCH_MAX_LENGTH = 200;

export function parseSearchTab(value: string | null | undefined): SearchTab {
  return SEARCH_TABS.includes(value as SearchTab) ? (value as SearchTab) : 'web';
}

/** Адрес результатов: выдача живёт на главной (`/?q=…`), вкладка «Интернет» — по умолчанию, в адрес не попадает. */
export function searchHref(query: string, tab: SearchTab = 'web'): string {
  const params = new URLSearchParams({ q: query.trim().slice(0, SEARCH_MAX_LENGTH) });
  if (tab !== 'web') params.set('tab', tab);
  return `/?${params.toString()}`;
}

/** Канонический переход в поиск ZYNT из формы, карточек и старого адреса /apps/search. */
export function appsSearchHref(query: string | null | undefined): string {
  if (!query) return '/apps';
  return `/apps?${new URLSearchParams({ q: query }).toString()}`;
}

export type SearchInput = { kind: 'empty' } | { kind: 'query'; query: string } | { kind: 'url'; url: string };

const HTTP_SCHEME = /^https?:\/\//i;

/** Введён адрес сайта — открываем его, а не ищем; иначе это запрос. */
export function classifySearchInput(input: string): SearchInput {
  const value = input.trim();
  if (!value) return { kind: 'empty' };

  const explicit = HTTP_SCHEME.test(value);
  if (!/[\s\\\u0000-\u001f\u007f]/.test(value) && (explicit || isPlausibleBareDomain(value))) {
    const url = explicit ? value : `https://${value}`;
    try {
      const parsed = new URL(url);
      if (parsed.hostname && !parsed.username && !parsed.password &&
          (explicit || isPlausibleBareDomain(parsed.hostname))) {
        return { kind: 'url', url };
      }
    } catch {
      // A malformed address is still a valid search query.
    }
  }
  return { kind: 'query', query: value.slice(0, SEARCH_MAX_LENGTH) };
}

const WEATHER_QUERY = /^(?:погода|прогноз(?: погоды)?|weather|forecast)(?: (?:сейчас|сегодня|завтра|today|now|tomorrow))?$/;

/** Запрос про погоду без города («погода», «прогноз погоды сегодня»): над выдачей показываем виджет с погодой пользователя. */
export function isWeatherQuery(query: string): boolean {
  return WEATHER_QUERY.test(query.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' '));
}
