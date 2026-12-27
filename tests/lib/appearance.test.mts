import test from 'node:test';
import assert from 'node:assert/strict';

const { applyAppearance, DEFAULT_APPEARANCE } = await import('../../app/lib/appearance.ts');

const DESKTOP = { userAgent: 'Mozilla/5.0 (Macintosh)', deviceMemory: 8, hardwareConcurrency: 8 };
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 14)', deviceMemory: 8, hardwareConcurrency: 8 };
const WEAK_ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 11)', deviceMemory: 2, hardwareConcurrency: 4 };

test('по умолчанию на ПК — полное стекло как в дизайне и отзывчивые эффекты', () => {
  const r = applyAppearance(DEFAULT_APPEARANCE, false, DESKTOP);
  assert.equal(r.preset, 'full');
  assert.deepEqual(r.factors.nav, { blur: 1, sat: 1, clarity: 1 });
  assert.deepEqual(r.motion, { snow: true, nav: true, menu: true, tooltips: 'smooth', lyrics: 'words', expand: true, decorative: true, scrollHide: false, pulseColor: 'cover' });
});

test('Снег включён в старых профилях и запоминает отключение', () => {
  assert.equal(applyAppearance({ motion: {} }, false, DESKTOP).motion.snow, true);
  assert.equal(applyAppearance({ motion: { snow: false } }, false, ANDROID).motion.snow, false);
});

test('На Android с восемью ядрами и скрытой RAM работает автонастройка слабого устройства', () => {
  const webView = { ...ANDROID, deviceMemory: undefined };
  const weak = applyAppearance(DEFAULT_APPEARANCE, false, webView);
  assert.equal(weak.device.weak, true);
  assert.equal(weak.motion.snow, false);
  assert.equal(weak.motion.expand, false);
  assert.equal(weak.motion.lyrics, 'lines');
  const override = applyAppearance({ motion: { snow: true, expand: 'on', lyrics: 'words' } }, false, webView);
  assert.equal(override.motion.snow, true);
  assert.equal(override.motion.expand, true);
  assert.equal(override.motion.lyrics, 'words');
  assert.equal(applyAppearance(DEFAULT_APPEARANCE, false, { ...ANDROID, deviceMemory: 4 }).device.weak, true);
  assert.equal(applyAppearance(DEFAULT_APPEARANCE, false, { ...DESKTOP, deviceMemory: undefined }).device.weak, false);
});

test('«Прятать панели при прокрутке» — только по желанию и не при «уменьшить движение»', () => {
  const on = { ...DEFAULT_APPEARANCE, motion: { ...DEFAULT_APPEARANCE.motion, scrollHide: 'on' as const } };
  assert.equal(applyAppearance(on, false, DESKTOP).motion.scrollHide, true);
  assert.equal(applyAppearance(on, false, { ...DESKTOP, reducedMotion: true }).motion.scrollHide, false);
});

test('«Авто» на Android отключает стекло, а настройки анимаций учитывают устройство', () => {
  const r = applyAppearance(DEFAULT_APPEARANCE, false, ANDROID);
  assert.equal(r.preset, 'off');
  assert.deepEqual(r.factors.nav, { blur: 0, sat: 0, clarity: 0 });
  assert.equal(r.motion.nav, false);
  assert.equal(r.motion.menu, false);
  // На обычном Android раскрытие и текст по словам остаются; на слабом — по умолчанию выключены.
  assert.equal(r.motion.expand, true);
  assert.equal(r.motion.lyrics, 'words');
  const weak = applyAppearance(DEFAULT_APPEARANCE, false, WEAK_ANDROID);
  assert.equal(weak.preset, 'off');
  assert.equal(weak.motion.expand, false);
  assert.equal(weak.motion.lyrics, 'lines');
  assert.equal(applyAppearance({ motion: { expand: 'on', lyrics: 'words' } }, false, WEAK_ANDROID).motion.expand, true);
  // Явное «включено» пересиливает Android.
  assert.equal(applyAppearance({ motion: { nav: 'on' } }, false, ANDROID).motion.nav, true);
});

test('Ручной «Лайт» сохраняет размытие и прозрачность даже на слабом Android', () => {
  const r = applyAppearance({ glass: { preset: 'lite' } }, false, WEAK_ANDROID);
  assert.equal(r.preset, 'lite');
  assert.deepEqual(r.global, { blur: 0.33, clarity: 1, saturate: 0.2 });
  assert.deepEqual(r.factors.panel, { blur: 0.33, sat: 0.2, clarity: 1 });
});

test('«Выкл»: без размытия, подложки полностью непрозрачные, затемнение остаётся затемнением', () => {
  const r = applyAppearance({ glass: { preset: 'off' } }, false, DESKTOP);
  assert.deepEqual(r.factors.menu, { blur: 0, sat: 0, clarity: 0 });
  assert.deepEqual(r.global, { blur: 0, clarity: 0, saturate: 0 });
  assert.equal(r.factors.overlay.clarity, 0.75);
  // «Свой», начатый из «Выкл», — те же нули, и ползунок сразу меняет вид.
  const custom = applyAppearance({ glass: { preset: 'custom', blur: 0, clarity: 0.4, saturate: 0 } }, false, DESKTOP);
  assert.equal(custom.factors.panel.clarity, 0.4);
  assert.equal(custom.factors.overlay.clarity, 0.75);
});

test('«Свой»: общие множители × уровень роли, выключенная роль, ограничение 0–2', () => {
  const r = applyAppearance({
    glass: { preset: 'custom', blur: 1.5, clarity: 0.5, saturate: 5, roles: { nav: { on: true, level: 2 }, input: { on: false } } },
  }, false, DESKTOP);
  assert.deepEqual(r.global, { blur: 1.5, clarity: 0.5, saturate: 2 });
  assert.deepEqual(r.factors.nav, { blur: 3, sat: 4, clarity: 0.5 });
  assert.deepEqual(r.factors.panel, { blur: 1.5, sat: 2, clarity: 0.5 });
  assert.deepEqual(r.factors.input, { blur: 0, sat: 0, clarity: 0 });
  // Настройки ролей действуют только в «Своём».
  assert.equal(applyAppearance({ glass: { preset: 'full', roles: { nav: { on: false } } } }, false, DESKTOP).factors.nav.blur, 1);
});

test('reduced motion и мусор в настройках', () => {
  const r = applyAppearance({ motion: { tooltips: 'weird', lyrics: 'lines' } }, false, { ...DESKTOP, reducedMotion: true });
  assert.equal(r.motion.nav, false);
  assert.equal(r.motion.tooltips, 'instant');
  assert.equal(r.motion.lyrics, 'lines');
  assert.equal(r.motion.expand, false);
  assert.equal(applyAppearance({ glass: { preset: 'bogus' } }, false, DESKTOP).preset, 'full');
});

test('функция самодостаточна: работает из toString(), как в inline-скрипте', () => {
  const compile = new Function('globalThis', `return (${applyAppearance.toString()})`);
  const preferences = new Map([['zypo_glass_mode', 'off']]);
  const fn = compile({
    window: {
      navigator: { ...ANDROID, deviceMemory: undefined },
      localStorage: { getItem: (key: string) => preferences.get(key) ?? null },
    },
  });
  assert.equal(fn(undefined, false).preset, 'off');
  preferences.set('zypo_appearance', JSON.stringify({ glass: { preset: 'full' }, motion: { snow: true } }));
  assert.equal(fn(undefined, false).preset, 'full');
  preferences.delete('zypo_appearance');
  preferences.set('zypo_glass_mode', 'lite');
  assert.equal(fn(undefined, false).preset, 'lite');
  preferences.clear();
  assert.equal(fn(undefined, false).preset, 'off');
  assert.equal(fn(undefined, false).motion.snow, false);
});

test('подключение: скрипт в <head>, синхронизация и никаких старых костылей стекла', async () => {
  const { readFileSync } = await import('node:fs');
  const layout = readFileSync(new URL('../../app/layout.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8');
  assert.match(layout, /APPEARANCE_BOOT_SCRIPT/);
  assert.match(layout, /<AppearanceSync \/>/);
  assert.doesNotMatch(css, /android-glass|!important[^;]*backdrop/);
  for (const role of ['nav', 'menu', 'tooltip', 'input', 'panel', 'overlay']) {
    assert.match(css, new RegExp(`@utility glass-${role} \\{`));
  }
});
