'use client';

import { m } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAppearanceMotion } from '../../lib/use-appearance';
import AppImage from '../app-image';
import { doodleFor } from './calendar';
import styles from './home-doodle.module.css';

export default function HomeDoodle({ active, day }: { active: boolean; day: number | null }) {
  const { lang } = useAuth();
  const { snow } = useAppearanceMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!active || !lang || !canvas || day === null) return;
    const doodle = doodleFor(new Date(day));
    if (!doodle) return;

    let cancelled = false;
    let stop: (() => void) | undefined;
    import('./player')
      .then(({ playDoodle }) => {
        if (!cancelled) stop = playDoodle(canvas, doodle, lang, snow);
      })
      .catch((error: unknown) => console.error('Home doodle', error));
    return () => {
      cancelled = true;
      stop?.();
      delete canvas.dataset.ready;
    };
  }, [active, day, lang, snow]);

  return (
    <div className="relative flex h-8 w-full items-center justify-center lg:h-10">
      <canvas ref={canvasRef} aria-hidden="true" width={720} height={267} className={styles.art} />
      {active && (
        <m.div
          layoutId="home-logo"
          transition={{ type: 'spring', stiffness: 600, damping: 50 }}
          className="inline-flex pointer-events-none"
        >
          <AppImage
            width={132}
            height={40}
            loading="eager"
            src="/img/zypo/letter.svg"
            skeleton={false}
            className={styles.logo + ' h-8 lg:h-10 w-auto inline select-none'}
            draggable={false}
            alt="Zypo"
          />
        </m.div>
      )}
    </div>
  );
}
