import assert from 'node:assert/strict';
import test from 'node:test';

import {
  matchesSmartSearch,
  prepareSearchTarget,
  prepareSmartSearchQuery,
} from '../../app/lib/text-search.ts';

function matches(haystack: string, query: string) {
  return matchesSmartSearch(prepareSearchTarget(haystack), prepareSmartSearchQuery(query));
}

test('CMH = СЬР = СМН во всех направлениях', () => {
  const targets = ['CMH — Новый трек', 'СЬР — Новый трек', 'СМН — Новый трек', 'СMН (смешанный)'];
  const queries = ['CMH', 'cmh', 'СЬР', 'сьр', 'СМН', 'смн'];

  for (const target of targets) {
    for (const query of queries) {
      assert.equal(matches(target, query), true, `Expected "${query}" to match "${target}"`);
    }
  }
});

test('раскладка клавиатуры, транслит, ё/е и многословный поиск', () => {
  assert.equal(matches('DK, CMH — Безумие', 'вл сьр'), true);
  assert.equal(matches('DK, CMH — Безумие', 'дк смн'), true);
  assert.equal(matches('ЛСП — Монетка', 'kcg vjytnrf'), true);
  assert.equal(matches('Елка — Прованс', 'ёлка'), true);
  assert.equal(matches('Ёлка — Прованс', 'елка'), true);
  assert.equal(matches('Моргенштерн — Кадиллак', 'morgen'), true);
  assert.equal(matches('CMH — Песня', 'gspd'), false);
});
