/**
 * Умный клиентский поиск с поддержкой:
 * - регистра и ё/е,
 * - неверной раскладки клавиатуры (QWERTY ↔ ЙЦУКЕН: "CMH" ↔ "СЬР"),
 * - визуально похожих букв кириллицы/латиницы (омоглифы: "CMH" ↔ "СМН"),
 * - фонетической транслитерации ("morgen" ↔ "морген", "дк" ↔ "dk").
 */

const EN_TO_RU_LAYOUT: Record<string, string> = {
  q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з',
  a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'о', k: 'л', l: 'д',
  z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь',
  '[': 'х', ']': 'ъ', ';': 'ж', "'": 'э', ',': 'б', '.': 'ю', '`': 'ё',
};

const RU_TO_EN_LAYOUT: Record<string, string> = {
  й: 'q', ц: 'w', у: 'e', к: 'r', е: 't', н: 'y', г: 'u', ш: 'i', щ: 'o', з: 'p',
  ф: 'a', ы: 's', в: 'd', а: 'f', п: 'g', р: 'h', о: 'j', л: 'k', д: 'l',
  я: 'z', ч: 'x', с: 'c', м: 'v', и: 'b', т: 'n', ь: 'm',
  х: '[', ъ: ']', ж: ';', э: "'", б: ',', ю: '.', ё: '`',
};

const CYR_TO_LAT_HOMOGLYPH: Record<string, string> = {
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', к: 'k', м: 'm', о: 'o', р: 'p', т: 't', х: 'x', у: 'y',
};

const LAT_TO_CYR_HOMOGLYPH: Record<string, string> = {
  a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у',
};

const LAT_TO_CYR_DIGRAPHS: ReadonlyArray<readonly [string, string]> = [
  ['shch', 'щ'], ['sch', 'щ'], ['zh', 'ж'], ['kh', 'х'],
  ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['ya', 'я'],
  ['yu', 'ю'], ['yo', 'е'], ['ye', 'е'],
];

const LAT_TO_CYR_SINGLE: Record<string, string> = {
  a: 'а', b: 'б', c: 'ц', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'й',
  k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р', s: 'с', t: 'т',
  u: 'у', v: 'в', w: 'в', x: 'х', y: 'й', z: 'з',
};

const CYR_TO_LAT: Record<string, string> = {
  щ: 'shch', ж: 'zh', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', я: 'ya', ю: 'yu', ё: 'yo',
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', э: 'e', ы: 'y', ъ: '', ь: '',
};

function mapChars(input: string, table: Record<string, string>): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    out += table[ch] ?? ch;
  }
  return out;
}

export function normalizeSearchText(input: string): string {
  return input.toLowerCase().replace(/ё/g, 'е');
}

export function layoutEnToRu(input: string): string {
  return normalizeSearchText(mapChars(input.toLowerCase(), EN_TO_RU_LAYOUT));
}

export function layoutRuToEn(input: string): string {
  return normalizeSearchText(mapChars(input.toLowerCase(), RU_TO_EN_LAYOUT));
}

export function foldHomoglyphsToLat(input: string): string {
  return mapChars(normalizeSearchText(input), CYR_TO_LAT_HOMOGLYPH);
}

export function foldHomoglyphsToCyr(input: string): string {
  return mapChars(normalizeSearchText(input), LAT_TO_CYR_HOMOGLYPH);
}

export function translitLatToCyr(input: string): string {
  const lower = normalizeSearchText(input);
  let out = '';
  let i = 0;
  while (i < lower.length) {
    let matched = false;
    for (const [pat, repl] of LAT_TO_CYR_DIGRAPHS) {
      if (lower.startsWith(pat, i)) {
        out += repl;
        i += pat.length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const ch = lower[i];
      out += LAT_TO_CYR_SINGLE[ch] ?? ch;
      i += 1;
    }
  }
  return out;
}

export function translitCyrToLat(input: string): string {
  return mapChars(normalizeSearchText(input), CYR_TO_LAT);
}

/** Собирает уникальные варианты одного слова запроса (оригинал, раскладка, омоглифы, транслит). */
export function buildSearchTermVariants(rawTerm: string): string[] {
  const base = normalizeSearchText(rawTerm.trim());
  if (!base) return [];

  const set = new Set<string>();
  const add = (value: string) => {
    const clean = value.trim();
    if (clean) set.add(clean);
  };

  add(base);

  const asRuLayout = layoutEnToRu(base);
  const asEnLayout = layoutRuToEn(base);
  add(asRuLayout);
  add(asEnLayout);

  const homoLat = foldHomoglyphsToLat(base);
  const homoCyr = foldHomoglyphsToCyr(base);
  add(homoLat);
  add(homoCyr);

  // Цепочки раскладка ↔ омоглифы: "СМН" → "cmh" → "сьр" и "СЬР" → "cmh" → "смн".
  add(layoutEnToRu(homoLat));
  add(foldHomoglyphsToCyr(asEnLayout));
  add(foldHomoglyphsToLat(asRuLayout));

  // Фонетический транслит (в т.ч. поверх исправленной раскладки).
  const cyrTranslit = translitLatToCyr(base);
  add(cyrTranslit);
  add(cyrTranslit.replace(/й(?=[а-яa-z])/g, 'ы'));
  add(translitCyrToLat(base));
  add(translitLatToCyr(asEnLayout));
  add(translitCyrToLat(asRuLayout));

  return Array.from(set);
}

export type PreparedSearchTarget = {
  raw: string;
  foldedLat: string;
};

/** Предвычисляет поля для быстрого поиска по списку треков/элементов. */
export function prepareSearchTarget(text: string): PreparedSearchTarget {
  const raw = normalizeSearchText(text);
  return {
    raw,
    foldedLat: foldHomoglyphsToLat(raw),
  };
}

/** Готовит многословный запрос: каждое слово должно совпасть хотя бы одним вариантом. */
export function prepareSmartSearchQuery(query: string): string[][] {
  return query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(buildSearchTermVariants)
    .filter((variants) => variants.length > 0);
}

export function matchesSmartSearch(target: PreparedSearchTarget, tokenGroups: string[][]): boolean {
  if (!tokenGroups.length) return true;
  for (const variants of tokenGroups) {
    let matched = false;
    for (const variant of variants) {
      if (target.raw.includes(variant) || target.foldedLat.includes(variant)) {
        matched = true;
        break;
      }
    }
    if (!matched) return false;
  }
  return true;
}
