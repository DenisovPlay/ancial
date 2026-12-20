import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_CATEGORIES, appCategoryHref, appCategoryLabel, appCategorySlugFromPath, getAppCategory } from '../../app/apps/app-categories.ts';
import { be } from '../../app/locales/be.ts';
import { en } from '../../app/locales/en.ts';
import { ru } from '../../app/locales/ru.ts';

test('category URL, UI language, and the legacy API value are independent', () => {
  const category = getAppCategory('adventures');
  assert.ok(category);
  assert.equal(appCategoryHref(category.slug), '/apps/category/adventures');
  assert.equal(appCategoryLabel(category, en), 'Adventures');
  assert.equal(appCategoryLabel(category, ru), 'Приключения');
  assert.equal(appCategoryLabel(category, be), 'Прыгоды');
  assert.equal(category.apiValue, 'Приключения');

  for (const entry of APP_CATEGORIES) {
    for (const locale of [en, ru, be]) {
      assert.ok(locale[entry.key], `Missing ${locale.langname} label for ${entry.slug}`);
      assert.equal(appCategoryLabel(entry, locale), locale[entry.key]);
    }
    assert.equal(getAppCategory(entry.slug), entry);
    assert.match(entry.slug, /^[a-z]+(?:-[a-z]+)*$/);
    assert.equal(appCategoryLabel(entry, null), entry.apiValue);
  }
  assert.equal(new Set(APP_CATEGORIES.map((entry) => entry.slug)).size, APP_CATEGORIES.length);
});

test('category clicks exit text search but keep unrelated URL parameters', () => {
  assert.equal(appCategoryHref('adventures', 'q=snake&sort=popular&tag=a&tag=b'), '/apps/category/adventures?sort=popular&tag=a&tag=b');
});

test('unknown or malformed category slugs do not become API categories', () => {
  for (const slug of [null, undefined, '', 'not-a-category', 'adventures/extra', '%E0%A4%A']) {
    assert.equal(getAppCategory(slug), null);
  }
});


test('category state is read from the canonical location, including historical entries', () => {
  assert.equal(appCategorySlugFromPath('/apps/category/races'), 'races');
  assert.equal(appCategorySlugFromPath('/apps/category/role-playing/'), 'role-playing');
  assert.equal(appCategorySlugFromPath('/apps'), undefined);
  assert.equal(appCategorySlugFromPath('/apps/game/5'), undefined);
  assert.equal(appCategorySlugFromPath('/apps/category/extra/segment'), undefined);
  assert.equal(getAppCategory(appCategorySlugFromPath('/apps/category/%E0%A4%A')), null);
});
