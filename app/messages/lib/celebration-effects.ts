export type ChatCelebrationKind =
  | 'balloons'
  | 'confetti'
  | 'fireworks'
  | 'hearts'
  | 'petals'
  | 'sparkles';

const MAX_MESSAGE_LENGTH = 200;

function stripToPlainText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function phrasePattern(phrases: string[]): RegExp {
  const escaped = phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
  return new RegExp(`(?<![a-zа-яёўі0-9])(?:${escaped.join('|')})(?![a-zа-яёўі0-9])`, 'i');
}

const RULES: Array<{ kind: ChatCelebrationKind; pattern: RegExp }> = [
  {
    kind: 'balloons',
    pattern: phrasePattern([
      'с днём рождения',
      'с днем рождения',
      'с др',
      'с днюхой',
      'с днюшкой',
      'happy birthday',
      'з днём нараджэння',
    ]),
  },
  {
    kind: 'fireworks',
    pattern: phrasePattern([
      'с новым годом',
      'с наступающим',
      'с рождеством',
      'happy new year',
      'merry christmas',
      'з новым годам',
      'з калядамі',
    ]),
  },
  {
    kind: 'petals',
    pattern: phrasePattern([
      'с 8 марта',
      'с восьмым марта',
      'с женским днём',
      'с женским днем',
      'с днём матери',
      'с днем матери',
      "happy women's day",
      'happy womens day',
      'з 8 сакавіка',
    ]),
  },
  {
    kind: 'hearts',
    pattern: phrasePattern([
      'люблю тебя',
      'я тебя люблю',
      'с 14 февраля',
      'с днём влюблённых',
      'с днем влюбленных',
      'love you',
      'happy valentine',
      'кахаю цябе',
    ]),
  },
  {
    kind: 'sparkles',
    pattern: phrasePattern([
      'с годовщиной',
      'с юбилеем',
      'с 23 февраля',
      'с 9 мая',
      'с днём победы',
      'с днем победы',
      'happy anniversary',
      'з гадавінай',
    ]),
  },
  {
    kind: 'confetti',
    pattern: phrasePattern([
      'поздравляю',
      'поздравляем',
      'с праздником',
      'с повышением',
      'с защитой',
      'congrats',
      'congratulations',
      'віншую',
      'са святам',
    ]),
  },
];

/**
 * Определяет короткий поздравительный эффект для текста нового сообщения в чате.
 * Игнорирует длинные тексты (> 200 символов) и ссылки; совпадения проверяет строго по границам слов.
 */
export function detectChatCelebration(rawText: string | null | undefined): ChatCelebrationKind | null {
  if (!rawText) return null;
  const plain = stripToPlainText(rawText);
  if (!plain || plain.length > MAX_MESSAGE_LENGTH) return null;

  for (const rule of RULES) {
    if (rule.pattern.test(plain)) return rule.kind;
  }
  return null;
}
