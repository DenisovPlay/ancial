import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { KNOWN_SUBCATEGORIES_BY_CATEGORY, resolveKeyInfo } from '../../app/lib/cache.ts';
import { ru } from '../../app/locales/ru.ts';
import { en } from '../../app/locales/en.ts';
import { be } from '../../app/locales/be.ts';

test('resolveKeyInfo maps Pulse colon-delimited keys to clean subcategories', () => {
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_home_daily:42:2026-12-22'),
    { storageKey: 'ancial:pulse:pulse_home_daily:42:2026-12-22', category: 'pulse', subcategory: 'daily' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_search:madk1d'),
    { storageKey: 'ancial:pulse:pulse_search:madk1d', category: 'pulse', subcategory: 'search' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_search_tracks:madk1d'),
    { storageKey: 'ancial:pulse:pulse_search_tracks:madk1d', category: 'pulse', subcategory: 'search' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_search_artists:madk1d'),
    { storageKey: 'ancial:pulse:pulse_search_artists:madk1d', category: 'pulse', subcategory: 'search' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_search_playlists:madk1d'),
    { storageKey: 'ancial:pulse:pulse_search_playlists:madk1d', category: 'pulse', subcategory: 'search' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_shelf:pop'),
    { storageKey: 'ancial:pulse:pulse_shelf:pop', category: 'pulse', subcategory: 'shelves' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:pulse_user_playlists:andrey'),
    { storageKey: 'ancial:pulse:pulse_user_playlists:andrey', category: 'pulse', subcategory: 'playlists' },
  );
});

test('resolveKeyInfo keeps unknown colon segments in general and classifies locale_dict under locales', () => {
  assert.deepEqual(
    resolveKeyInfo('ancial:pulse:some_future_key:123'),
    { storageKey: 'ancial:pulse:some_future_key:123', category: 'pulse', subcategory: undefined },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:groups:profile:mygroup'),
    { storageKey: 'ancial:groups:profile:mygroup', category: 'groups', subcategory: 'profile' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:locale_dict:ru'),
    { storageKey: 'ancial:locale_dict:ru', category: undefined, subcategory: 'locales' },
  );
  assert.deepEqual(
    resolveKeyInfo('ancial:unknown_ns:something'),
    { storageKey: 'ancial:unknown_ns:something' },
  );
});

test('every CacheCategory and CacheSubcategory has a label in /settings/cache and ru/en/be locales', () => {
  const source = fs.readFileSync(new URL('../../app/settings/cache/cache-content.tsx', import.meta.url), 'utf8');

  for (const [category, subcats] of Object.entries(KNOWN_SUBCATEGORIES_BY_CATEGORY)) {
    assert.match(
      source,
      new RegExp(`\\b${category}\\s*:\\s*\\{\\s*label:\\s*lang\\?\\.([a-z0-9_]+)`),
      `category "${category}" must be defined in categoryMeta`,
    );
    const catKeyMatch = source.match(new RegExp(`\\b${category}\\s*:\\s*\\{\\s*label:\\s*lang\\?\\.([a-z0-9_]+)`));
    const catLocaleKey = catKeyMatch?.[1] ?? '';
    for (const [localeName, dict] of [['ru', ru], ['en', en], ['be', be]] as const) {
      assert.ok(
        dict[catLocaleKey as keyof typeof dict],
        `locale ${localeName} missing key "${catLocaleKey}" for category "${category}"`,
      );
    }

    for (const sub of subcats) {
      const scopedRe = new RegExp(`['"]${category}:${sub}['"]\\s*:\\s*lang\\?\\.([a-z0-9_]+)`);
      const plainRe = new RegExp(`\\b${sub}\\s*:\\s*lang\\?\\.([a-z0-9_]+)`);
      const match = source.match(scopedRe) ?? source.match(plainRe);
      assert.ok(match, `subcategory "${category}:${sub}" must be defined in subcategoryMeta`);
      const localeKey = match[1];
      for (const [localeName, dict] of [['ru', ru], ['en', en], ['be', be]] as const) {
        assert.ok(
          dict[localeKey as keyof typeof dict],
          `locale ${localeName} missing key "${localeKey}" for subcategory "${category}:${sub}"`,
        );
      }
    }
  }
});
