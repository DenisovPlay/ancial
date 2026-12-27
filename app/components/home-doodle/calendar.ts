const fixed = {
  '01-01': ['birthday'],
  '01-07': ['orthodox'],
  '01-14': ['tangerines'],
  '01-15': ['wiki'],
  '01-21': ['hugs'],
  '01-25': ['student'],
  '02-08': ['science'],
  '02-13': ['radioDay'],
  '02-14': ['love', 'ytDay'],
  '02-23': ['feb'],
  '03-01': ['thaw', 'sleeping'],
  '03-08': ['spring'],
  '03-14': ['piDay'],
  '03-20': ['happy'],
  '03-21': ['poetry'],
  '03-27': ['theater'],
  '04-01': ['fools'],
  '04-07': ['runet'],
  '04-12': ['space'],
  '04-22': ['earth'],
  '04-30': ['jazz'],
  '05-01': ['may'],
  '05-09': ['victory'],
  '05-17': ['telecom'],
  '05-20': ['honey'],
  '05-21': ['tea'],
  '05-24': ['scriptDay'],
  '05-27': ['library'],
  '06-01': ['kids'],
  '06-06': ['russian'],
  '06-08': ['ocean'],
  '06-12': ['russia'],
  '07-08': ['family'],
  '07-11': ['choco'],
  '07-17': ['emojiDay'],
  '07-20': ['lunar'],
  '07-30': ['friendship'],
  '08-08': ['kitten'],
  '08-14': ['telegram'],
  '08-22': ['flag'],
  '08-25': ['penguin'],
  '09-01': ['school'],
  '09-19': ['smiley'],
  '09-23': ['yandex'],
  '09-27': ['google'],
  '10-01': ['music'],
  '10-04': ['animals'],
  '10-05': ['teacher'],
  '10-09': ['mailDay'],
  '10-10': ['vkDay'],
  '10-28': ['ink'],
  '10-31': ['halloween'],
  '11-04': ['unity'],
  '11-21': ['tvDay'],
  '12-05': ['volunteer'],
  '12-11': ['peaks'],
  '12-12': ['constitution'],
  '12-25': ['christmas'],
  '12-31': ['midnight'],
} as const;

const themes = ['winter', 'spring', 'summer', 'autumn'] as const;
type Theme = (typeof themes)[number];
type DayKey = keyof typeof fixed;
type Holiday =
  | (typeof fixed)[DayKey][number]
  | 'easter'
  | 'pancakes'
  | 'codeDay'
  | 'youth'
  | 'mum'
  | 'father'
  | 'countdown';
const seasonal = { winter: 'winter', spring: 'springtime', summer: 'summertime', autumn: 'autumn' } as const;
export type DoodleTheme = Theme;
export type DoodleId = (typeof seasonal)[Theme] | Holiday | 'userBirthday';

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Проверяет, совпадает ли дата рождения пользователя (`YYYY-MM-DD`) с переданным календарным днём. */
export function isUserBirthdayOn(birthDate: string | null | undefined, date: Date): boolean {
  if (!birthDate) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate.trim());
  if (!match) return false;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const targetMonth = date.getMonth() + 1;
  const targetDay = date.getDate();
  if (month === 2 && day === 29 && !isLeapYear(date.getFullYear())) {
    return targetMonth === 2 && targetDay === 28;
  }
  return targetMonth === month && targetDay === day;
}

export function seasonFor(date: Date) {
  return themes[Math.floor(((date.getMonth() + 1) % 12) / 3)];
}

export interface Doodle {
  id: DoodleId;
  bundle: Theme;
  days: number;
}

// UTC day numbers for local calendar dates avoid 23/25-hour days at DST boundaries.
function dayNumber(year: number, month: number, day: number) {
  return Date.UTC(year, month - 1, day) / 86400000;
}

function orthodoxEaster(year: number) {
  const d = (19 * (year % 19) + 15) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
  const correction = Math.floor(year / 100) - Math.floor(year / 400) - 2;
  return dayNumber(year, 3, 22 + d + e + correction);
}

export function doodleFor(date: Date, options?: { birthDate?: string | null }): Doodle | null {
  const year = date.getFullYear(),
    month = date.getMonth() + 1,
    day = date.getDate();
  const today = dayNumber(year, month, day);
  const season = seasonFor(date);
  if (isUserBirthdayOn(options?.birthDate, date)) {
    return { id: 'userBirthday', bundle: 'winter', days: dayNumber(year + 1, 1, 1) - today };
  }
  const weekday = date.getDay();
  const key = [month, day].map((n) => String(n).padStart(2, '0')).join('-');
  const events: Holiday[] = Object.hasOwn(fixed, key) ? [...fixed[key as DayKey]] : [];
  const easter = orthodoxEaster(year);
  if (today === easter) events.unshift('easter');
  if (month === 6 && weekday === 6 && day + 7 > 30) events.push('youth');
  if (month === 11 && weekday === 0 && day + 7 > 30) events.push('mum');
  if (month === 10 && weekday === 0 && day >= 15 && day <= 21) events.push('father');
  if (today === dayNumber(year, 1, 256)) events.push('codeDay');
  // One-day dates precede week-long themes. Rotate coincident dates between years.
  let id: DoodleId;
  if (events.length) id = events[year % events.length];
  else if (today >= easter - 55 && today <= easter - 49) id = 'pancakes';
  else if (month === 12 && day >= 26) id = 'countdown';
  else if (month % 3 === 0 && day <= 7) id = seasonal[season];
  else return null;
  // Масленица бывает и в марте, но использует зимние декорации.
  return { id, bundle: id === 'pancakes' ? 'winter' : season, days: dayNumber(year + 1, 1, 1) - today };
}

export function nextMidnight(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}
