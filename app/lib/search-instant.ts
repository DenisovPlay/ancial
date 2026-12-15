import type { HomeCurrencyCacheData } from './home-info-cache';

export type SearchInstantResult = {
  kind: 'calc' | 'currency';
  expression: string;
  result: string;
  rawResult: string;
  subtitle?: string;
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

  // Вариант 1: "$100" или "€ 50 в rub"
  const prefixMatch = trimmed.match(
    /^([$€₽])\s*(\d[\d\s]*(?:[.,]\d+)?)\s*(?:(?:в|у|to|in|->)\s*([a-zа-яёўі$€₽]+))?$/i,
  );
  if (prefixMatch) {
    fromAlias = prefixMatch[1];
    amountStr = prefixMatch[2];
    toAlias = prefixMatch[3];
  } else {
    // Вариант 2: "100 usd в rub", "100$ в €", "5000 руб в доллары"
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
      // Поддержка "2000 + 15%" / "2000 - 15%" как процент от базового числа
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
    let left = parsePower();
    if (left === null) return null;

    while (true) {
      const tok = peek();
      if (!tok || tok.type !== 'op' || (tok.value !== '*' && tok.value !== '/')) break;
      consume();
      const right = parsePower();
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
    const base = parseUnary();
    if (base === null) return null;
    const tok = peek();
    if (tok && tok.type === 'op' && tok.value === '^') {
      consume();
      const exp = parsePower();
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
    return parsePostfix();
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

  // Отдельный кейс: "15% от 2000" / "15% ад 2000" / "15% of 2000"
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

  // Не срабатываем на одиночное число без операторов (чтобы "2026" не открывал калькулятор)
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
): SearchInstantResult | null {
  const locale = langCode === 'en' ? 'en-US' : 'ru-RU';
  return tryEvaluateCurrency(input, currencies, locale) ?? tryEvaluateMath(input, locale);
}
