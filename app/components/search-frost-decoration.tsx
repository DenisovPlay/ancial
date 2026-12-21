'use client';

import { useEffect, useRef } from 'react';
import { useAppearanceMotion } from '../lib/use-appearance';
import styles from './search-frost-decoration.module.css';

const WALK_DURATION = 3000;
const STEP_DURATION = 150;
const FRAME_COUNT = 4;

/** Пиксельный Дед Мороз на домашней строке поиска, включается вместе со снегом. */
export default function SearchFrostDecoration() {
  const { snow } = useAppearanceMotion();
  const figureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const figure = figureRef.current;
    if (!snow || !figure) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frameRequest = 0;
    let restTimer = 0;
    let lastSprite = -1;

    const paint = (position: number, heading: 1 | -1, sprite: number) => {
      figure.style.transform = `translateX(calc(var(--walk-distance) * ${position})) scaleX(${heading})`;
      if (sprite !== lastSprite) {
        figure.style.backgroundPositionX = `${sprite / (FRAME_COUNT - 1) * 100}%`;
        lastSprite = sprite;
      }
    };

    const cancel = () => {
      window.cancelAnimationFrame(frameRequest);
      window.clearTimeout(restTimer);
    };

    const canMove = () => !reducedMotion.matches && !document.hidden;

    const walk = (heading: 1 | -1) => {
      if (!canMove()) return;
      let startedAt: number | undefined;

      const tick = (now: number) => {
        if (!canMove()) return;
        startedAt ??= now;
        const elapsed = now - startedAt;
        const progress = Math.min(1, elapsed / WALK_DURATION);
        const position = heading === 1 ? progress : 1 - progress;

        // Один кадр задаёт одновременно координату и изображение ног.
        if (progress < 1) {
          paint(position, heading, (1 + Math.floor(elapsed / STEP_DURATION)) % FRAME_COUNT);
          frameRequest = window.requestAnimationFrame(tick);
        } else {
          paint(position, heading, 0);
          restTimer = window.setTimeout(() => walk(heading === 1 ? -1 : 1), heading === 1 ? 2000 : 8000);
        }
      };

      frameRequest = window.requestAnimationFrame(tick);
    };

    const sync = () => {
      cancel();
      paint(0, 1, 0);
      if (canMove()) walk(1);
    };

    sync();
    reducedMotion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancel();
      reducedMotion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [snow]);

  if (!snow) return null;

  return (
    <div aria-hidden="true" className={styles.layer}>
      <div ref={figureRef} className={styles.walkFigure} />
    </div>
  );
}
