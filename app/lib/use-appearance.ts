'use client';

import { useSyncExternalStore } from 'react';

import { APPEARANCE_CHANGE_EVENT, type LyricsMotion, type PulseColorSetting } from './appearance';

export type AppearanceMotion = {
  snow: boolean;
  /** Отзывчивое меню: магнит, блик и «желе» нав-пиллов и панелей звонка. */
  nav: boolean;
  /** Отзывчивые дропдауны: те же эффекты у пунктов меню. */
  menu: boolean;
  tooltips: 'smooth' | 'instant';
  lyrics: LyricsMotion;
  /** Плавное раскрытие длинных постов и разделов. */
  expand: boolean;
  /** Декоративные эффекты: анимация погоды, курсов валют, пасхалки поиска. */
  decorative: boolean;
  /** Телефон: панели навигации прячутся при прокрутке вниз. */
  scrollHide: boolean;
  /** Чем Pulse подкрашивает плееры и страницы. */
  pulseColor: PulseColorSetting;
};

// SSR не знает настроек устройства: рендерим как «по умолчанию на ПК», клиент уточнит после гидратации.
const SERVER_SNAPSHOT = parseMotion('on|on|smooth|words|on|on|off|cover|off');
const listeners = new Set<() => void>();
let current: AppearanceMotion | undefined;
let lastKey: string | undefined;

function refresh() {
  const key = readKey();
  if (key === lastKey) return;
  lastKey = key;
  current = parseMotion(key);
  listeners.forEach(notify => notify());
}

function subscribe(onChange: () => void) {
  if (!listeners.size) {
    window.addEventListener(APPEARANCE_CHANGE_EVENT, refresh);
    refresh();
  }
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (!listeners.size) {
      window.removeEventListener(APPEARANCE_CHANGE_EVENT, refresh);
      lastKey = undefined;
      current = undefined;
    }
  };
}

/** Флаги пишет на <html> applyAppearance (inline-скрипт и сохранение настроек) — читаем их оттуда. */
function readKey() {
  const root = document.documentElement;
  return [
    root.getAttribute('data-motion-nav') ?? 'on',
    root.getAttribute('data-motion-menu') ?? 'on',
    root.getAttribute('data-motion-tooltips') ?? 'smooth',
    root.getAttribute('data-motion-lyrics') ?? 'words',
    root.getAttribute('data-motion-expand') ?? 'on',
    root.getAttribute('data-motion-decorative') ?? 'on',
    root.getAttribute('data-motion-scrollhide') ?? 'off',
    root.getAttribute('data-pulse-color') ?? 'cover',
    root.getAttribute('data-motion-snow') ?? 'off',
  ].join('|');
}

function parseMotion(snapshot: string): AppearanceMotion {
  const [nav, menu, tooltips, lyrics, expand, decorative, scrollHide, pulseColor, snow] = snapshot.split('|');
  return {
    snow: snow === 'on',
    nav: nav === 'on',
    menu: menu === 'on',
    tooltips: tooltips === 'instant' ? 'instant' : 'smooth',
    lyrics: lyrics === 'lines' ? 'lines' : 'words',
    expand: expand !== 'off',
    decorative: decorative !== 'off',
    scrollHide: scrollHide === 'on',
    pulseColor: pulseColor === 'mood' || pulseColor === 'off' ? pulseColor : 'cover',
  };
}

// Все карточки используют один снимок. До первой подписки читаем актуальные флаги
// при каждом вызове, чтобы не потерять изменения между рендером и подпиской.
function getSnapshot() {
  if (!listeners.size) refresh();
  return current!;
}

export function useAppearanceMotion(): AppearanceMotion {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}
