import type { HomeCurrencyCacheData } from './home-info-cache';

export type SearchInstantKind = 'calc' | 'currency' | 'unit' | 'timezone' | 'timer' | 'random';

export type SearchInstantResult = {
  kind: SearchInstantKind;
  expression: string;
  result: string;
  rawResult: string;
  subtitle?: string;
  /** Для часовых поясов: IANA-идентификатор и отображаемое название города. */
  timezone?: {
    iana: string;
    label: string;
  };
  /** Для таймера: исходная длительность в секундах. */
  timerSeconds?: number;
  /** Для генератора случайных чисел / кубика / монетки. */
  random?: {
    mode: 'number' | 'dice' | 'coin';
    min: number;
    max: number;
  };
};

type CurrencyCode = 'USD' | 'EUR' | 'RUB';

const CURRENCY_ALIASES: Record<string, CurrencyCode> = {
  usd: 'USD',
  $: 'USD',
  доллар: 'USD',
  доллара: 'USD',
  долларов: 'USD',
  бакс: 'USD',
  баксов: 'USD',
  dollar: 'USD',
  dollars: 'USD',
  eur: 'EUR',
  '€': 'EUR',
  евро: 'EUR',
  euro: 'EUR',
  euros: 'EUR',
  rub: 'RUB',
  '₽': 'RUB',
  руб: 'RUB',
  рубль: 'RUB',
  рубля: 'RUB',
  рублей: 'RUB',
  rur: 'RUB',
};

const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  USD: '$',
  EUR: '€',
  RUB: '₽',
};

function parseLocaleNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const cleaned = String(raw).replace(/\s+/g, '').replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function formatNumber(value: number, maxFractionDigits = 6, locale = 'ru-RU'): string {
  const rounded = Math.abs(value) < 1e-12 ? 0 : value;
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: maxFractionDigits,
  }).format(rounded);
}

function formatRawNumber(value: number, maxFractionDigits = 6): string {
  const rounded = Math.abs(value) < 1e-12 ? 0 : Number(value.toFixed(maxFractionDigits));
  return String(rounded);
}

export function formatDurationClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

// ─── 1. Конвертер валют ────────────────────────────────────────────────────

function tryEvaluateCurrency(
  input: string,
  currencies: HomeCurrencyCacheData | null | undefined,
  locale: string,
): SearchInstantResult | null {
  if (!currencies) return null;
  const usdToRub = parseLocaleNumber(currencies.usd);
  const eurToRub = parseLocaleNumber(currencies.eur);
  if (!usdToRub && !eurToRub) return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  let amountStr: string | undefined;
  let fromAlias: string | undefined;
  let toAlias: string | undefined;

  const prefixMatch = trimmed.match(
    /^([$€₽])\s*(\d[\d\s]*(?:[.,]\d+)?)\s*(?:(?:в|у|to|in|->)\s*([a-zа-яёўі$€₽]+))?$/i,
  );
  if (prefixMatch) {
    fromAlias = prefixMatch[1];
    amountStr = prefixMatch[2];
    toAlias = prefixMatch[3];
  } else {
    const suffixMatch = trimmed.match(
      /^(\d[\d\s]*(?:[.,]\d+)?)\s*([a-zа-яёўі$€₽]+)\s*(?:(?:в|у|to|in|->)\s*([a-zа-яёўі$€₽]+))?$/i,
    );
    if (!suffixMatch) return null;
    amountStr = suffixMatch[1];
    fromAlias = suffixMatch[2];
    toAlias = suffixMatch[3];
  }

  const from = CURRENCY_ALIASES[fromAlias.toLowerCase()];
  if (!from) return null;

  const to: CurrencyCode = toAlias
    ? (CURRENCY_ALIASES[toAlias.toLowerCase()] ?? (null as unknown as CurrencyCode))
    : from === 'RUB'
      ? 'USD'
      : 'RUB';
  if (!to || from === to) return null;

  const amount = Number.parseFloat(amountStr.replace(/\s+/g, '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount < 0) return null;

  const rateInRub = (code: CurrencyCode): number | null => {
    if (code === 'RUB') return 1;
    if (code === 'USD') return usdToRub;
    if (code === 'EUR') return eurToRub;
    return null;
  };

  const fromRub = rateInRub(from);
  const toRub = rateInRub(to);
  if (!fromRub || !toRub) return null;

  const converted = (amount * fromRub) / toRub;
  const crossRate = fromRub / toRub;

  const formattedAmount = formatNumber(amount, 2, locale);
  const formattedResult = formatNumber(converted, 2, locale);
  const formattedRate = formatNumber(crossRate, crossRate < 1 ? 4 : 2, locale);

  return {
    kind: 'currency',
    expression: `${formattedAmount} ${from}`,
    result: `${formattedResult} ${CURRENCY_SYMBOL[to]}`,
    rawResult: formatRawNumber(converted, 2),
    subtitle: `1 ${from} = ${formattedRate} ${CURRENCY_SYMBOL[to]}`,
  };
}

// ─── 2. Перевод единиц измерения ───────────────────────────────────────────

type UnitCategory = 'length' | 'mass' | 'temp' | 'data' | 'speed';

interface UnitDef {
  id: string;
  category: UnitCategory;
  label: { ru: string; en: string; be: string };
  /** Множитель к базовой единице категории (для temp не используется). */
  factor: number;
  aliases: string[];
}

const UNITS: UnitDef[] = [
  // Длина (база: метр)
  { id: 'mm', category: 'length', label: { ru: 'мм', en: 'mm', be: 'мм' }, factor: 0.001, aliases: ['мм', 'mm', 'миллиметр', 'миллиметра', 'миллиметров', 'millimeter', 'millimeters'] },
  { id: 'cm', category: 'length', label: { ru: 'см', en: 'cm', be: 'см' }, factor: 0.01, aliases: ['см', 'cm', 'сантиметр', 'сантиметра', 'сантиметров', 'centimeter', 'centimeters'] },
  { id: 'm', category: 'length', label: { ru: 'м', en: 'm', be: 'м' }, factor: 1, aliases: ['м', 'm', 'метр', 'метра', 'метров', 'meter', 'meters', 'metre', 'metres'] },
  { id: 'km', category: 'length', label: { ru: 'км', en: 'km', be: 'км' }, factor: 1000, aliases: ['км', 'km', 'километр', 'километра', 'километров', 'кіламетр', 'кіламетраў', 'kilometer', 'kilometers'] },
  { id: 'in', category: 'length', label: { ru: 'дюйм', en: 'in', be: 'цаля' }, factor: 0.0254, aliases: ['in', 'inch', 'inches', 'дюйм', 'дюйма', 'дюймов', 'дюймы', 'цаля', 'цалі', 'цаляў'] },
  { id: 'ft', category: 'length', label: { ru: 'фут', en: 'ft', be: 'фут' }, factor: 0.3048, aliases: ['ft', 'foot', 'feet', 'фут', 'фута', 'футов', 'футы'] },
  { id: 'mi', category: 'length', label: { ru: 'миль', en: 'mi', be: 'міль' }, factor: 1609.344, aliases: ['mi', 'mile', 'miles', 'миля', 'мили', 'миль', 'міля', 'мілі', 'міль'] },

  // Масса (база: грамм)
  { id: 'mg', category: 'mass', label: { ru: 'мг', en: 'mg', be: 'мг' }, factor: 0.001, aliases: ['мг', 'mg', 'миллиграмм', 'миллиграммов'] },
  { id: 'g', category: 'mass', label: { ru: 'г', en: 'g', be: 'г' }, factor: 1, aliases: ['г', 'гр', 'g', 'gram', 'grams', 'грамм', 'грамма', 'граммов'] },
  { id: 'kg', category: 'mass', label: { ru: 'кг', en: 'kg', be: 'кг' }, factor: 1000, aliases: ['кг', 'kg', 'килограмм', 'килограмма', 'килограммов', 'кілаграм', 'kilogram', 'kilograms'] },
  { id: 't', category: 'mass', label: { ru: 'т', en: 't', be: 'т' }, factor: 1_000_000, aliases: ['т', 't', 'тонна', 'тонны', 'тонн', 'ton', 'tons', 'tonne', 'tonnes'] },
  { id: 'lb', category: 'mass', label: { ru: 'фунт', en: 'lb', be: 'фунт' }, factor: 453.59237, aliases: ['lb', 'lbs', 'pound', 'pounds', 'фунт', 'фунта', 'фунтов', 'фунты'] },
  { id: 'oz', category: 'mass', label: { ru: 'унц.', en: 'oz', be: 'унц.' }, factor: 28.349523125, aliases: ['oz', 'ounce', 'ounces', 'унция', 'унции', 'унций'] },

  // Температура
  { id: 'c', category: 'temp', label: { ru: '°C', en: '°C', be: '°C' }, factor: 1, aliases: ['c', '°c', 'с', '°с', 'цельсий', 'цельсия', 'celsius'] },
  { id: 'f', category: 'temp', label: { ru: '°F', en: '°F', be: '°F' }, factor: 1, aliases: ['f', '°f', 'фаренгейт', 'фаренгейта', 'fahrenheit'] },
  { id: 'k', category: 'temp', label: { ru: 'K', en: 'K', be: 'K' }, factor: 1, aliases: ['k', 'кельвин', 'кельвина', 'кельвинов', 'kelvin'] },

  // Данные (база: байт, двоичные 1024)
  { id: 'b', category: 'data', label: { ru: 'Б', en: 'B', be: 'Б' }, factor: 1, aliases: ['б', 'b', 'байт', 'байта', 'байтов', 'byte', 'bytes'] },
  { id: 'kb', category: 'data', label: { ru: 'КБ', en: 'KB', be: 'КБ' }, factor: 1024, aliases: ['кб', 'kb', 'килобайт', 'kilobyte', 'kilobytes'] },
  { id: 'mb', category: 'data', label: { ru: 'МБ', en: 'MB', be: 'МБ' }, factor: 1024 ** 2, aliases: ['мб', 'mb', 'мегабайт', 'megabyte', 'megabytes'] },
  { id: 'gb', category: 'data', label: { ru: 'ГБ', en: 'GB', be: 'ГБ' }, factor: 1024 ** 3, aliases: ['гб', 'gb', 'гигабайт', 'gigabyte', 'gigabytes'] },
  { id: 'tb', category: 'data', label: { ru: 'ТБ', en: 'TB', be: 'ТБ' }, factor: 1024 ** 4, aliases: ['тб', 'tb', 'терабайт', 'terabyte', 'terabytes'] },

  // Скорость (база: м/с)
  { id: 'ms', category: 'speed', label: { ru: 'м/с', en: 'm/s', be: 'м/с' }, factor: 1, aliases: ['м/с', 'm/s', 'ms'] },
  { id: 'kmh', category: 'speed', label: { ru: 'км/ч', en: 'km/h', be: 'км/г' }, factor: 1000 / 3600, aliases: ['км/ч', 'км/г', 'km/h', 'kmh', 'kph'] },
  { id: 'mph', category: 'speed', label: { ru: 'миль/ч', en: 'mph', be: 'міль/г' }, factor: 1609.344 / 3600, aliases: ['mph', 'миль/ч', 'мили/ч'] },
];

const UNIT_ALIAS_MAP = new Map<string, UnitDef>();
for (const u of UNITS) {
  for (const alias of u.aliases) {
    UNIT_ALIAS_MAP.set(alias.toLowerCase(), u);
  }
}

function convertTemperature(value: number, from: string, to: string): number {
  let celsius = value;
  if (from === 'f') celsius = (value - 32) * (5 / 9);
  else if (from === 'k') celsius = value - 273.15;

  if (to === 'f') return celsius * (9 / 5) + 32;
  if (to === 'k') return celsius + 273.15;
  return celsius;
}

function tryEvaluateUnits(input: string, langCode: string, locale: string): SearchInstantResult | null {
  const trimmed = input.trim();
  const match = trimmed.match(
    /^(-?\d[\d\s]*(?:[.,]\d+)?)\s*([°a-zа-яёўі/]+)\s+(?:в|у|to|in|->)\s+([°a-zа-яёўі/]+)$/i,
  );
  if (!match) return null;

  const fromUnit = UNIT_ALIAS_MAP.get(match[2].toLowerCase());
  const toUnit = UNIT_ALIAS_MAP.get(match[3].toLowerCase());
  if (!fromUnit || !toUnit || fromUnit.category !== toUnit.category || fromUnit.id === toUnit.id) {
    return null;
  }

  const amount = Number.parseFloat(match[1].replace(/\s+/g, '').replace(',', '.'));
  if (!Number.isFinite(amount)) return null;

  const converted = fromUnit.category === 'temp'
    ? convertTemperature(amount, fromUnit.id, toUnit.id)
    : (amount * fromUnit.factor) / toUnit.factor;

  const langKey: 'ru' | 'en' | 'be' = langCode === 'en' ? 'en' : langCode === 'be' ? 'be' : 'ru';
  const fromLabel = fromUnit.label[langKey];
  const toLabel = toUnit.label[langKey];
  const digits = Math.abs(converted) < 1 ? 4 : 2;

  return {
    kind: 'unit',
    expression: `${formatNumber(amount, 4, locale)} ${fromLabel}`,
    result: `${formatNumber(converted, digits, locale)} ${toLabel}`,
    rawResult: formatRawNumber(converted, digits),
  };
}

// ─── 3. Часовые пояса (время в городе) ─────────────────────────────────────

interface CityTimezone {
  iana: string;
  label: { ru: string; en: string; be: string };
  aliases: string[];
}

const CITY_TIMEZONES: CityTimezone[] = [
  { iana: 'Europe/Moscow', label: { ru: 'Москва', en: 'Moscow', be: 'Масква' }, aliases: ['москва', 'москве', 'мск', 'масква', 'маскве', 'moscow', 'msk'] },
  { iana: 'Europe/Minsk', label: { ru: 'Минск', en: 'Minsk', be: 'Мінск' }, aliases: ['минск', 'минске', 'мінск', 'мінску', 'minsk'] },
  { iana: 'Europe/Moscow', label: { ru: 'Санкт-Петербург', en: 'Saint Petersburg', be: 'Санкт-Пецярбург' }, aliases: ['питер', 'питере', 'спб', 'санкт-петербург', 'санкт-петербурге', 'петербург', 'петербурге'] },
  { iana: 'Asia/Yekaterinburg', label: { ru: 'Екатеринбург', en: 'Yekaterinburg', be: 'Екацярынбург' }, aliases: ['екатеринбург', 'екатеринбурге', 'екб', 'yekaterinburg'] },
  { iana: 'Asia/Novosibirsk', label: { ru: 'Новосибирск', en: 'Novosibirsk', be: 'Новасібірск' }, aliases: ['новосибирск', 'новосибирске', 'нск', 'novosibirsk'] },
  { iana: 'Asia/Vladivostok', label: { ru: 'Владивосток', en: 'Vladivostok', be: 'Уладзівасток' }, aliases: ['владивосток', 'владивостоке', 'vladivostok'] },
  { iana: 'Europe/Kaliningrad', label: { ru: 'Калининград', en: 'Kaliningrad', be: 'Калінінград' }, aliases: ['калининград', 'калининграде', 'kaliningrad'] },
  { iana: 'Europe/Kyiv', label: { ru: 'Киев', en: 'Kyiv', be: 'Кіеў' }, aliases: ['киев', 'киеве', 'кіеў', 'кіеве', 'kyiv', 'kiev'] },
  { iana: 'Asia/Almaty', label: { ru: 'Алматы', en: 'Almaty', be: 'Алматы' }, aliases: ['алматы', 'алмата', 'алмате', 'астана', 'астане', 'almaty', 'astana'] },
  { iana: 'Asia/Tashkent', label: { ru: 'Ташкент', en: 'Tashkent', be: 'Ташкент' }, aliases: ['ташкент', 'ташкенте', 'tashkent'] },
  { iana: 'Asia/Tbilisi', label: { ru: 'Тбилиси', en: 'Tbilisi', be: 'Тбілісі' }, aliases: ['тбилиси', 'тбілісі', 'tbilisi'] },
  { iana: 'Asia/Yerevan', label: { ru: 'Ереван', en: 'Yerevan', be: 'Ерэван' }, aliases: ['ереван', 'ереване', 'yerevan'] },
  { iana: 'Asia/Baku', label: { ru: 'Баку', en: 'Baku', be: 'Баку' }, aliases: ['баку', 'baku'] },
  { iana: 'Asia/Dubai', label: { ru: 'Дубай', en: 'Dubai', be: 'Дубай' }, aliases: ['дубай', 'дубае', 'dubai'] },
  { iana: 'Europe/Istanbul', label: { ru: 'Стамбул', en: 'Istanbul', be: 'Стамбул' }, aliases: ['стамбул', 'стамбуле', 'istanbul'] },
  { iana: 'Europe/London', label: { ru: 'Лондон', en: 'London', be: 'Лондан' }, aliases: ['лондон', 'лондоне', 'лондан', 'лондане', 'london'] },
  { iana: 'Europe/Paris', label: { ru: 'Париж', en: 'Paris', be: 'Парыж' }, aliases: ['париж', 'париже', 'парыж', 'парыжы', 'paris'] },
  { iana: 'Europe/Berlin', label: { ru: 'Берлин', en: 'Berlin', be: 'Берлін' }, aliases: ['берлин', 'берлине', 'берлін', 'берліне', 'berlin'] },
  { iana: 'Europe/Warsaw', label: { ru: 'Варшава', en: 'Warsaw', be: 'Варшава' }, aliases: ['варшава', 'варшаве', 'warsaw'] },
  { iana: 'Europe/Prague', label: { ru: 'Прага', en: 'Prague', be: 'Прага' }, aliases: ['прага', 'праге', 'prague'] },
  { iana: 'America/New_York', label: { ru: 'Нью-Йорк', en: 'New York', be: 'Нью-Ёрк' }, aliases: ['нью-йорк', 'нью-йорке', 'нью йорк', 'нью йорке', 'нью-ёрк', 'new york', 'nyc', 'est', 'edt'] },
  { iana: 'America/Los_Angeles', label: { ru: 'Лос-Анджелес', en: 'Los Angeles', be: 'Лос-Анджэлес' }, aliases: ['лос-анджелес', 'лос-анджелесе', 'лос анджелес', 'los angeles', 'la', 'pst', 'pdt'] },
  { iana: 'Asia/Tokyo', label: { ru: 'Токио', en: 'Tokyo', be: 'Токіа' }, aliases: ['токио', 'токіа', 'tokyo', 'jst'] },
  { iana: 'Asia/Seoul', label: { ru: 'Сеул', en: 'Seoul', be: 'Сеул' }, aliases: ['сеул', 'сеуле', 'seoul'] },
  { iana: 'Asia/Shanghai', label: { ru: 'Пекин', en: 'Beijing', be: 'Пекін' }, aliases: ['пекин', 'пекине', 'шанхай', 'шанхае', 'beijing', 'shanghai'] },
  { iana: 'Asia/Singapore', label: { ru: 'Сингапур', en: 'Singapore', be: 'Сінгапур' }, aliases: ['сингапур', 'сингапуре', 'singapore'] },
  { iana: 'Australia/Sydney', label: { ru: 'Сидней', en: 'Sydney', be: 'Сіднэй' }, aliases: ['сидней', 'сиднее', 'sydney'] },
  { iana: 'UTC', label: { ru: 'UTC', en: 'UTC', be: 'UTC' }, aliases: ['utc', 'gmt'] },
];

const CITY_TZ_MAP = new Map<string, CityTimezone>();
for (const city of CITY_TIMEZONES) {
  for (const alias of city.aliases) {
    CITY_TZ_MAP.set(alias.toLowerCase(), city);
  }
}

export function formatTimezoneNow(iana: string, locale: string, now: Date = new Date()): { time: string; subtitle: string } {
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: iana,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(now);
  const datePart = new Intl.DateTimeFormat(locale, {
    timeZone: iana,
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  }).format(now);
  const offsetPart = new Intl.DateTimeFormat('en-US', {
    timeZone: iana,
    timeZoneName: 'shortOffset',
  }).formatToParts(now).find((p) => p.type === 'timeZoneName')?.value ?? iana;
  return {
    time,
    subtitle: `${datePart} · ${offsetPart}`,
  };
}

function tryEvaluateTimezone(input: string, langCode: string, locale: string, now: Date): SearchInstantResult | null {
  const trimmed = input.trim();
  // «время в Токио», «сколько времени в Москве», «час у Мінску», «time in London», «время UTC»
  const match = trimmed.match(
    /^(?:сколько\s+времени|который\s+час|время|час|time)(?:\s+(?:в|во|у|ў|in|at))?\s+([a-zа-яёўі\s-]+?)[?!.]*$/i,
  );
  if (!match) return null;

  const cityKey = match[1].trim().replace(/\s+/g, ' ').toLowerCase();
  const city = CITY_TZ_MAP.get(cityKey);
  if (!city) return null;

  const langKey: 'ru' | 'en' | 'be' = langCode === 'en' ? 'en' : langCode === 'be' ? 'be' : 'ru';
  const label = city.label[langKey];
  const { time, subtitle } = formatTimezoneNow(city.iana, locale, now);

  return {
    kind: 'timezone',
    expression: label,
    result: time,
    rawResult: time,
    subtitle,
    timezone: { iana: city.iana, label },
  };
}

// ─── 4. Таймер ─────────────────────────────────────────────────────────────

function parseTimerSeconds(raw: string): number | null {
  const body = raw.trim();
  if (!body) return 300; // По умолчанию 5 минут при запросе «таймер»

  // Формат ЧЧ:ММ:СС или ММ:СС
  const colonMatch = body.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colonMatch) {
    const a = Number(colonMatch[1]);
    const b = Number(colonMatch[2]);
    const c = colonMatch[3] !== undefined ? Number(colonMatch[3]) : null;
    const total = c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
    return total > 0 && total <= 86400 ? total : null;
  }

  // Формат «1 ч 30 мин 15 сек», «5 минут», «90s», «2m 30s»
  const partRe = /(\d+(?:[.,]\d+)?)\s*(часов|часа|час|гадз|hours|hour|hrs|hr|ч|h|минуты|минута|минут|мин|хвілін|хв|minutes|minute|mins|min|м|m|секунды|секунда|секунд|сек|seconds|second|secs|sec|с|s)(?![a-zа-яёўі])/gi;
  let total = 0;
  let matched = false;
  let remainder = body;
  for (const m of body.matchAll(partRe)) {
    matched = true;
    remainder = remainder.replace(m[0], '');
    const val = Number.parseFloat(m[1].replace(',', '.'));
    const unit = m[2].toLowerCase();
    if (!Number.isFinite(val) || val < 0) return null;
    if (/^(ч|час|гадз|h)/.test(unit)) total += val * 3600;
    else if (/^(м|мин|хв|m)/.test(unit)) total += val * 60;
    else total += val;
  }
  if (matched && remainder.replace(/[\s,иand]+/gi, '') === '') {
    const rounded = Math.round(total);
    return rounded > 0 && rounded <= 86400 ? rounded : null;
  }

  // Просто число после «таймер 10» → минуты
  const bareNum = body.match(/^(\d{1,3})$/);
  if (bareNum) {
    const minutes = Number(bareNum[1]);
    return minutes > 0 && minutes <= 1440 ? minutes * 60 : null;
  }

  return null;
}

function tryEvaluateTimer(input: string, langCode: string): SearchInstantResult | null {
  const trimmed = input.trim();
  const match = trimmed.match(/^(?:таймер|timer)(?:\s+(?:на\s+)?(.+))?$/i);
  if (!match) return null;

  const seconds = parseTimerSeconds(match[1] ?? '');
  if (!seconds) return null;

  const label = langCode === 'en' ? 'Timer' : 'Таймер';
  const clock = formatDurationClock(seconds);

  return {
    kind: 'timer',
    expression: label,
    result: clock,
    rawResult: clock,
    timerSeconds: seconds,
  };
}

// ─── 5. Случайные числа, кубик, монетка ────────────────────────────────────

function tryEvaluateRandom(input: string, langCode: string): SearchInstantResult | null {
  const trimmed = input.trim().toLowerCase().replace(/[?!.]+$/g, '').trim();
  if (!trimmed) return null;

  // Кубик (1–6)
  if (/^(?:кубик|бросить\s+кубик|кинуть\s+кубик|кінуць\s+кубік|кубік|dice|roll\s+dice|roll\s+a\s+dice)$/.test(trimmed)) {
    const label = langCode === 'en' ? 'Dice' : langCode === 'be' ? 'Кубік' : 'Кубик';
    return {
      kind: 'random',
      expression: `${label} (1–6)`,
      result: '1–6',
      rawResult: '1',
      random: { mode: 'dice', min: 1, max: 6 },
    };
  }

  // Монетка
  if (/^(?:монетка|подбросить\s+монетку|ор[её]л\s+или\s+решка|манетка|flip\s+a?\s*coin|coin\s+flip)$/.test(trimmed)) {
    const label = langCode === 'en' ? 'Coin flip' : langCode === 'be' ? 'Манетка' : 'Монетка';
    return {
      kind: 'random',
      expression: label,
      result: langCode === 'en' ? 'Heads / Tails' : langCode === 'be' ? 'Арол / Рэшка' : 'Орёл / Решка',
      rawResult: '1',
      random: { mode: 'coin', min: 0, max: 1 },
    };
  }

  // Случайное число [от A до B | A-B | A B]
  const match = trimmed.match(
    /^(?:случайное\s+число|выпадковае\s+лік|рандом|random(?:\s+number)?)(?:\s+(?:(?:от|ад|from)\s+)?(-?\d+)\s*(?:до|to|-|–|—|\s)\s*(-?\d+))?$/,
  );
  if (!match) return null;

  let min = match[1] !== undefined ? Number(match[1]) : 1;
  let max = match[2] !== undefined ? Number(match[2]) : 100;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) return null;
  if (min > max) [min, max] = [max, min];
  if (max - min > 1_000_000_000) return null;

  const label = langCode === 'en' ? 'Random' : langCode === 'be' ? 'Выпадковае' : 'Случайное число';
  return {
    kind: 'random',
    expression: `${label} (${min}–${max})`,
    result: `${min}–${max}`,
    rawResult: String(min),
    random: { mode: 'number', min, max },
  };
}

// ─── 6. Калькулятор ────────────────────────────────────────────────────────

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | '%' }
  | { type: 'paren'; value: '(' | ')' };

function tokenizeMath(raw: string): Token[] | null {
  const normalized = raw
    .replace(/[×х]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/\*\*/g, '^')
    .replace(/,/g, '.');

  const tokens: Token[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/\d|\./.test(ch)) {
      let numStr = '';
      let dots = 0;
      while (i < normalized.length && (/\d|\./.test(normalized[i]) || (normalized[i] === ' ' && /\d/.test(normalized[i + 1] ?? '')))) {
        if (normalized[i] === ' ') {
          i += 1;
          continue;
        }
        if (normalized[i] === '.') {
          dots += 1;
          if (dots > 1) return null;
        }
        numStr += normalized[i];
        i += 1;
      }
      const value = Number.parseFloat(numStr);
      if (!Number.isFinite(value)) return null;
      tokens.push({ type: 'num', value });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

function parseMathTokens(tokens: Token[]): number | null {
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number | null {
    const first = parseTerm();
    if (first === null) return null;
    let left: number = first;

    while (true) {
      const tok = peek();
      if (!tok || tok.type !== 'op' || (tok.value !== '+' && tok.value !== '-')) break;
      consume();
      const rightTok = peek();
      const nextAfterRight = tokens[pos + 1];
      if (rightTok?.type === 'num' && nextAfterRight?.type === 'op' && nextAfterRight.value === '%') {
        consume();
        consume();
        const delta: number = left * (rightTok.value / 100);
        left = tok.value === '+' ? left + delta : left - delta;
        continue;
      }
      const right = parseTerm();
      if (right === null) return null;
      left = tok.value === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseUnary();
    if (left === null) return null;

    while (true) {
      const tok = peek();
      if (!tok || tok.type !== 'op' || (tok.value !== '*' && tok.value !== '/')) break;
      consume();
      const right = parseUnary();
      if (right === null) return null;
      if (tok.value === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parsePower(): number | null {
    const base = parsePostfix();
    if (base === null) return null;
    const tok = peek();
    if (tok && tok.type === 'op' && tok.value === '^') {
      consume();
      const exp = parseUnary();
      if (exp === null) return null;
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number | null {
    const tok = peek();
    if (tok && tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      consume();
      const inner = parseUnary();
      if (inner === null) return null;
      return tok.value === '-' ? -inner : inner;
    }
    return parsePower();
  }

  function parsePostfix(): number | null {
    let value = parsePrimary();
    if (value === null) return null;
    while (peek()?.type === 'op' && peek()?.value === '%') {
      consume();
      value /= 100;
    }
    return value;
  }

  function parsePrimary(): number | null {
    const tok = peek();
    if (!tok) return null;
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const inner = parseExpression();
      if (inner === null) return null;
      const close = peek();
      if (!close || close.type !== 'paren' || close.value !== ')') return null;
      consume();
      return inner;
    }
    return null;
  }

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function tryEvaluateMath(input: string, locale: string): SearchInstantResult | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const percentOfMatch = trimmed.match(/^(\d[\d\s]*(?:[.,]\d+)?)\s*%\s*(?:от|ад|of)\s*(\d[\d\s]*(?:[.,]\d+)?)$/i);
  if (percentOfMatch) {
    const p = Number.parseFloat(percentOfMatch[1].replace(/\s+/g, '').replace(',', '.'));
    const n = Number.parseFloat(percentOfMatch[2].replace(/\s+/g, '').replace(',', '.'));
    if (Number.isFinite(p) && Number.isFinite(n)) {
      const value = (p / 100) * n;
      return {
        kind: 'calc',
        expression: `${formatNumber(p, 4, locale)}% × ${formatNumber(n, 4, locale)}`,
        result: formatNumber(value, 6, locale),
        rawResult: formatRawNumber(value, 6),
      };
    }
  }

  const tokens = tokenizeMath(trimmed);
  if (!tokens || tokens.length === 0) return null;

  const hasOperator = tokens.some((tok) => tok.type === 'op');
  if (!hasOperator) return null;

  const value = parseMathTokens(tokens);
  if (value === null) return null;

  return {
    kind: 'calc',
    expression: trimmed.replace(/\s+/g, ' '),
    result: formatNumber(value, 6, locale),
    rawResult: formatRawNumber(value, 6),
  };
}

export function evaluateSearchInstant(
  input: string,
  currencies: HomeCurrencyCacheData | null | undefined,
  langCode = 'ru',
  now?: Date,
): SearchInstantResult | null {
  const locale = langCode === 'en' ? 'en-US' : 'ru-RU';
  return (
    tryEvaluateCurrency(input, currencies, locale)
    ?? tryEvaluateUnits(input, langCode, locale)
    ?? tryEvaluateTimezone(input, langCode, locale, now ?? new Date())
    ?? tryEvaluateTimer(input, langCode)
    ?? tryEvaluateRandom(input, langCode)
    ?? tryEvaluateMath(input, locale)
  );
}
