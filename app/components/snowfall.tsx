'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { useAppearanceMotion } from '../lib/use-appearance';
import styles from './snowfall.module.css';

// Отрицательная задержка распределяет снег по экрану уже в первом кадре.
// Фиксированные позиции сохраняют траектории при переходах между страницами.
const flakes = Array.from({ length: 48 }, (_, i) => {
  const size = 1.5 + ((i * 13) % 17) / 8;
  const duration = 24 - size * 3 + (i % 5);
  return (
    <span
      key={i}
      className="absolute rounded-full bg-white"
      style={{
        left: `${(i * 61.803 + 3) % 100}%`,
        width: size,
        height: size,
        opacity: size * 0.1,
        animationDuration: `${duration}s`,
        animationDelay: `${-duration * ((i * 37 + 7) % 53) / 53}s`,
      }}
    />
  );
});

export default function Snowfall() {
  const { snow } = useAppearanceMotion();
  const pathname = usePathname();
  const visible = snow && !/^\/(cinema|call)(\/|$)/.test(pathname);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const pauseWhenHidden = () => layer.toggleAttribute('data-paused', document.hidden);
    pauseWhenHidden();
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, [visible]);

  if (!visible) return null;

  return (
    <div ref={layerRef} aria-hidden="true" className={`${styles.snow} pointer-events-none fixed inset-0 z-10 overflow-hidden select-none`}>
      {flakes}
    </div>
  );
}
