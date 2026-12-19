'use client';

import { useEffect } from 'react';

let spriteFetchPromise: Promise<string | null> | null = null;
let spriteApplied = false;

function loadFullSprite(): Promise<string | null> {
  if (!spriteFetchPromise) {
    spriteFetchPromise = fetch('/icons.svg', { cache: 'force-cache' })
      .then((res) => (res.ok ? res.text() : null))
      .catch(() => null);
  }
  return spriteFetchPromise;
}

/**
 * Догружает полный /icons.svg один раз на сессию после гидратации.
 * На первом кадре в HTML уже есть базовые иконки навигации/управления (без мигания),
 * а полный спрайт (263 КБ) кэшируется браузером/SW и не раздувает каждый HTML-ответ.
 */
export default function IconSpriteLoader() {
  useEffect(() => {
    if (spriteApplied) return;
    let cancelled = false;
    void loadFullSprite().then((markup) => {
      if (cancelled || !markup || spriteApplied) return;
      const root = document.getElementById('icon-sprite-root');
      if (!root) return;
      root.innerHTML = markup;
      spriteApplied = true;
      spriteFetchPromise = null; // Строка SVG больше не нужна после вставки в DOM.
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
