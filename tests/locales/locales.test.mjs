import test from 'node:test';
import assert from 'node:assert/strict';
import { WAVE_PICKS } from '../../app/pulse/wave/wave-picks.ts';
import { availableLocales, defaultLocaleDict, isSupportedLang, loadLocaleDict } from '../../app/locales/index.ts';

test('словарь по умолчанию — русский, доступен сразу', () => {
  assert.equal(defaultLocaleDict.langname, 'ru');
});

test('названия языков в селекте совпадают с langtitle самих словарей', async () => {
  assert.ok(availableLocales.length >= 3);
  for (const locale of availableLocales) {
    const dict = await loadLocaleDict(locale.code);
    assert.equal(dict.langname, locale.code, `langname у ${locale.code}`);
    assert.equal(dict.langtitle, locale.title, `langtitle у ${locale.code}`);
  }
});

test('isSupportedLang validates language codes', () => {
  assert.equal(isSupportedLang('ru'), true);
  assert.equal(isSupportedLang('en'), true);
  assert.equal(isSupportedLang('be'), true);
  assert.equal(isSupportedLang('invalid_code_123'), false);
  assert.equal(isSupportedLang(null), false);
  assert.equal(isSupportedLang(undefined), false);
});

test('loadLocaleDict: неизвестный код — русский', async () => {
  assert.equal((await loadLocaleDict('en')).langname, 'en');
  assert.equal(await loadLocaleDict('unknown'), defaultLocaleDict);
  assert.equal(await loadLocaleDict(undefined), defaultLocaleDict);
});

test('Wave quick picks are localized in all supported languages', async () => {
  const keys = ['pulse_wave_quick_picks', ...WAVE_PICKS.flatMap(pick => pick.kind === 'genre' ? [pick.labelKey] : [])];
  for (const { code } of availableLocales) {
    const dict = await loadLocaleDict(code);
    for (const key of keys) assert.ok(dict[key]?.trim(), `${code}: ${key}`);
  }
  const be = await loadLocaleDict('be');
  assert.equal(be.pulse_wave_quick_picks, 'Падборкі');
  assert.equal(be.pulse_wave_pick_house, 'Хаўс');
  assert.equal(be.pulse_wave_pick_electronic, 'Электроніка');
});
