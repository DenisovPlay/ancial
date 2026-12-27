import assert from 'node:assert/strict';
import test from 'node:test';

import { detectWeatherIconKind, pickWeatherZippy } from '../../app/apps/included/weather/weather-model.ts';
import { formatCurrencyRate } from '../../app/lib/currency-format.ts';
import { doodleFor, isUserBirthdayOn } from '../../app/components/home-doodle/calendar.ts';
import { DOODLE_CATALOG } from '../../app/components/home-doodle/catalog.ts';
import { detectSearchEasterEgg } from '../../app/lib/search-easter-egg.ts';
import { evaluateSearchInstant, formatDurationClock } from '../../app/lib/search-instant.ts';

test('detectWeatherIconKind distinguishes thunderstorm from plain rain', () => {
  assert.equal(detectWeatherIconKind('Сильная гроза с дождём'), 'storm');
  assert.equal(detectWeatherIconKind('Thunderstorm'), 'storm');
  assert.equal(detectWeatherIconKind('Небольшой дождь'), 'rain');
  assert.equal(detectWeatherIconKind('Ясно'), 'clear');
  assert.equal(detectWeatherIconKind('Снег'), 'snow');
  assert.equal(detectWeatherIconKind('Туман'), 'fog');
});

test('formatCurrencyRate rounds numeric rates to 2 decimals', () => {
  assert.equal(formatCurrencyRate('89.4567'), '89.46');
  assert.equal(formatCurrencyRate('90,1'), '90.10');
  assert.equal(formatCurrencyRate(100), '100.00');
  assert.equal(formatCurrencyRate(''), '');
  assert.equal(formatCurrencyRate(null), '');
});

test('isUserBirthdayOn and doodleFor show personal birthday doodle only on matching date', () => {
  assert.equal(isUserBirthdayOn('1998-05-14', new Date(2026, 4, 14)), true);
  assert.equal(isUserBirthdayOn('1998-05-14', new Date(2026, 4, 15)), false);
  // 29 февраля в невисокосный год — 28 февраля
  assert.equal(isUserBirthdayOn('2000-02-29', new Date(2026, 1, 28)), true);
  assert.equal(isUserBirthdayOn('2000-02-29', new Date(2024, 1, 29)), true);
  assert.equal(isUserBirthdayOn(null, new Date(2026, 4, 14)), false);

  const personal = doodleFor(new Date(2026, 4, 14), { birthDate: '1998-05-14' });
  assert.equal(personal?.id, 'userBirthday');

  const guest = doodleFor(new Date(2026, 4, 14));
  assert.equal(guest, null);
});

test('detectSearchEasterEgg matches snow, fireworks, space, and Zippy across locales', () => {
  assert.equal(detectSearchEasterEgg('снег'), 'snow');
  assert.equal(detectSearchEasterEgg('Snowfall!'), 'snow');
  assert.equal(detectSearchEasterEgg('салют'), 'fireworks');
  assert.equal(detectSearchEasterEgg('fireworks'), 'fireworks');
  assert.equal(detectSearchEasterEgg('космос'), 'space');
  assert.equal(detectSearchEasterEgg('Зиппи'), 'zippy');
  assert.equal(detectSearchEasterEgg('zippy'), 'zippy');
  assert.equal(detectSearchEasterEgg('погода в москве'), null);
});

test('evaluateSearchInstant supports units, timezones, timers, and random numbers', () => {
  // Единицы измерения
  const kmToMi = evaluateSearchInstant('100 км в мили', null, 'ru');
  assert.equal(kmToMi?.kind, 'unit');
  assert.equal(kmToMi?.rawResult, '62.14');

  const temp = evaluateSearchInstant('0 c в f', null, 'ru');
  assert.equal(temp?.kind, 'unit');
  assert.equal(temp?.rawResult, '32');

  const data = evaluateSearchInstant('2048 мб в гб', null, 'ru');
  assert.equal(data?.kind, 'unit');
  assert.equal(data?.rawResult, '2');

  // Часовые пояса
  const fixedNow = new Date('2026-06-15T12:00:00.000Z');
  const tokyo = evaluateSearchInstant('время в Токио', null, 'ru', fixedNow);
  assert.equal(tokyo?.kind, 'timezone');
  assert.equal(tokyo?.timezone?.iana, 'Asia/Tokyo');
  assert.equal(tokyo?.rawResult, '21:00:00');

  const moscow = evaluateSearchInstant('time in Moscow', null, 'en', fixedNow);
  assert.equal(moscow?.kind, 'timezone');
  assert.equal(moscow?.timezone?.iana, 'Europe/Moscow');

  // Таймер
  const timer5m = evaluateSearchInstant('таймер 5 минут', null, 'ru');
  assert.equal(timer5m?.kind, 'timer');
  assert.equal(timer5m?.timerSeconds, 300);
  assert.equal(timer5m?.result, '05:00');

  const timerMixed = evaluateSearchInstant('timer 1h 30m', null, 'en');
  assert.equal(timerMixed?.kind, 'timer');
  assert.equal(timerMixed?.timerSeconds, 5400);
  assert.equal(formatDurationClock(5400), '01:30:00');

  // Случайные числа, кубик, монетка
  const rand = evaluateSearchInstant('случайное число от 5 до 20', null, 'ru');
  assert.equal(rand?.kind, 'random');
  assert.deepEqual(rand?.random, { mode: 'number', min: 5, max: 20 });

  const dice = evaluateSearchInstant('бросить кубик', null, 'ru');
  assert.equal(dice?.kind, 'random');
  assert.deepEqual(dice?.random, { mode: 'dice', min: 1, max: 6 });

  const coin = evaluateSearchInstant('монетка', null, 'ru');
  assert.equal(coin?.kind, 'random');
  assert.deepEqual(coin?.random, { mode: 'coin', min: 0, max: 1 });
});

test('pickWeatherZippy picks umbrella, ushanka, scarf, or sunglasses by weather and temperature', () => {
  assert.equal(pickWeatherZippy('rain', 14), '/img/zippy/zippy-umbrella.webp');
  assert.equal(pickWeatherZippy('snow', -2), '/img/zippy/zippy-ushanka.webp');
  assert.equal(pickWeatherZippy('clear', -10), '/img/zippy/zippy-ushanka.webp');
  assert.equal(pickWeatherZippy('cloudy', 8), '/img/zippy/zippy-scarf.webp');
  assert.equal(pickWeatherZippy('clear', 22), '/img/zippy/zippy-sunglasses.webp');
  assert.equal(pickWeatherZippy('cloudy', 24), '/img/zippy/zippy-sunglasses.webp');
});

test('DOODLE_CATALOG has unique IDs and covers userBirthday plus all seasons', () => {
  const ids = new Set(DOODLE_CATALOG.map((item) => item.id));
  assert.equal(ids.size, DOODLE_CATALOG.length);
  assert.equal(ids.has('userBirthday'), true);
  assert.equal(ids.has('birthday'), true);
  assert.equal(ids.has('space'), true);
  assert.equal(ids.has('halloween'), true);
});
