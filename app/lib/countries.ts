export interface CountryOption {
  code: string;
  name: string;
  searchText: string;
}

/** Официальные коды стран ISO 3166-1 alpha-2. */
const ISO_COUNTRY_CODES = [
  'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ',
  'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS',
  'BT', 'BV', 'BW', 'BY', 'BZ',
  'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN', 'CO', 'CR', 'CU', 'CV', 'CW',
  'CX', 'CY', 'CZ',
  'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ',
  'EC', 'EE', 'EG', 'EH', 'ER', 'ES', 'ET',
  'FI', 'FJ', 'FK', 'FM', 'FO', 'FR',
  'GA', 'GB', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT',
  'GU', 'GW', 'GY',
  'HK', 'HM', 'HN', 'HR', 'HT', 'HU',
  'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT',
  'JE', 'JM', 'JO', 'JP',
  'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ',
  'LA', 'LB', 'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY',
  'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK', 'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS',
  'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ',
  'NA', 'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ',
  'OM',
  'PA', 'PE', 'PF', 'PG', 'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY',
  'QA',
  'RE', 'RO', 'RS', 'RU', 'RW',
  'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS',
  'ST', 'SV', 'SX', 'SY', 'SZ',
  'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO', 'TR', 'TT', 'TV', 'TZ',
  'UA', 'UG', 'UM', 'US', 'UY', 'UZ',
  'VA', 'VC', 'VE', 'VG', 'VI', 'VN', 'VU',
  'WF', 'WS',
  'YE', 'YT',
  'ZA', 'ZM', 'ZW',
] as const;

const displayNamesCache = new Map<string, Intl.DisplayNames | null>();
const optionsCache = new Map<string, CountryOption[]>();

function getDisplayNames(locale: string): Intl.DisplayNames | null {
  if (displayNamesCache.has(locale)) {
    return displayNamesCache.get(locale) ?? null;
  }
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const instance = new Intl.DisplayNames([locale], { type: 'region' });
      displayNamesCache.set(locale, instance);
      return instance;
    }
  } catch {
    // Fallback below if locale tag or Intl.DisplayNames is unsupported
  }
  displayNamesCache.set(locale, null);
  return null;
}

/** Возвращает локализованное название страны по ISO-коду (или исходное значение, если код неизвестен). */
export function getCountryName(code: string | null | undefined, locale = 'ru'): string {
  const trimmed = (code ?? '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return trimmed;
  const dn = getDisplayNames(locale);
  const resolved = dn?.of(upper);
  return resolved && resolved !== upper ? resolved : upper;
}

/** Возвращает отсортированный по локали список стран с текстом для поиска. */
export function getCountryOptions(locale = 'ru'): CountryOption[] {
  const key = locale || 'ru';
  const cached = optionsCache.get(key);
  if (cached) return cached;

  const dnLocale = getDisplayNames(key);
  const dnEn = key === 'en' ? dnLocale : getDisplayNames('en');

  const list: CountryOption[] = ISO_COUNTRY_CODES.map((code) => {
    const name = dnLocale?.of(code) || code;
    const enName = dnEn?.of(code) || code;
    return {
      code,
      name,
      searchText: `${name} ${enName} ${code}`.toLowerCase(),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, key));

  optionsCache.set(key, list);
  return list;
}
