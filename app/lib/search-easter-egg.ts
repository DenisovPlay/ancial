export type SearchEasterEggKind = 'snow' | 'fireworks' | 'space' | 'zippy';

const TRIGGERS: Array<{ kind: SearchEasterEggKind; words: readonly string[] }> = [
  { kind: 'snow', words: ['снег', 'снегопад', 'снегапад', 'snow', 'snowfall'] },
  { kind: 'fireworks', words: ['салют', 'фейерверк', 'фейерверки', 'феерверк', 'феерверкі', 'fireworks', 'firework'] },
  { kind: 'space', words: ['космос', 'космас', 'галактика', 'галактыка', 'space', 'cosmos', 'galaxy'] },
  { kind: 'zippy', words: ['зиппи', 'зіпі', 'zippy'] },
];

/** Определяет короткий декоративный эффект для поискового запроса («снег», «салют», «космос», «Зиппи»). */
export function detectSearchEasterEgg(query: string): SearchEasterEggKind | null {
  const normalized = query
    .trim()
    .toLowerCase()
    .replace(/[!?.…]+$/g, '')
    .trim();
  if (!normalized) return null;
  for (const entry of TRIGGERS) {
    if (entry.words.includes(normalized)) return entry.kind;
  }
  return null;
}
