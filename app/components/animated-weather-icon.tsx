'use client';

import type { ReactNode } from 'react';
import { detectWeatherIconKind, type WeatherIconKind } from '../apps/included/weather/weather-model';
import { cn } from '../lib/cn';

export { detectWeatherIconKind, type WeatherIconKind };

const CLOUD = 'M19 47a9 9 0 0 1-1.4-17.9A13 13 0 0 1 43 26.5 10.5 10.5 0 0 1 45 47z';

/**
 * Живая иконка погоды (только CSS-анимации `.wx-*`):
 * мягкое вращение лучей, дрейф облака, капли дождя, снежинки, туман и вспышки молнии.
 * Уважает `prefers-reduced-motion` и настройку «Интерфейс → Анимации → Декоративные эффекты».
 */
export default function AnimatedWeatherIcon({
  day = true,
  kind,
  className = 'h-14 w-14',
}: {
  day?: boolean;
  kind: WeatherIconKind;
  className?: string;
}) {
  const sun = (cx: number, cy: number, r: number, scale = 1) => (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
      <g className="wx-spin" stroke="#fcd34d" strokeWidth="3" strokeLinecap="round">
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1="0" y1={-(r + 5)} x2="0" y2={-(r + 10)} transform={`rotate(${i * 45})`} />
        ))}
      </g>
      <circle className="wx-pulse" r={r} fill="#fcd34d" />
    </g>
  );

  const moon = (
    <g>
      <path className="wx-pulse" d="M40 34a14 14 0 1 1-14-20 11 11 0 0 0 14 20z" fill="#e4e4e7" />
      <circle className="wx-twinkle" cx="47" cy="17" r="1.6" fill="#fff" />
      <circle className="wx-twinkle wx-d2" cx="52" cy="29" r="1.2" fill="#fff" />
      <circle className="wx-twinkle wx-d3" cx="20" cy="12" r="1.2" fill="#fff" />
    </g>
  );

  let content: ReactNode;
  if (kind === 'clear') {
    content = day ? sun(32, 32, 10) : <g transform="translate(0 6)">{moon}</g>;
  } else if (kind === 'storm') {
    content = (
      <>
        <path className="wx-drift" d={CLOUD} transform="translate(0 -7)" fill="#a1a1aa" />
        <line className="wx-drop" x1="22" y1="45" x2="20" y2="51" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" />
        <line className="wx-drop wx-d3" x1="42" y1="45" x2="40" y2="51" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" />
        <polygon className="wx-flash" points="34,37 27,48 32,48 29,56 39,45 34,45" fill="#fde047" />
      </>
    );
  } else if (kind === 'rain') {
    content = (
      <>
        <path className="wx-drift" d={CLOUD} transform="translate(0 -6)" fill="#d4d4d8" />
        {[0, 1, 2].map((i) => (
          <line key={i} className={`wx-drop wx-d${i + 1}`} x1={24 + i * 9} y1="46" x2={22 + i * 9} y2="52" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" />
        ))}
      </>
    );
  } else if (kind === 'snow') {
    content = (
      <>
        <path className="wx-drift" d={CLOUD} transform="translate(0 -6)" fill="#d4d4d8" />
        {[0, 1, 2].map((i) => (
          <circle key={i} className={`wx-flake wx-d${i + 1}`} cx={24 + i * 9} cy="46" r="2.2" fill="#fff" />
        ))}
      </>
    );
  } else if (kind === 'fog') {
    content = (
      <g stroke="#d4d4d8" strokeWidth="3.5" strokeLinecap="round">
        <line className="wx-fog" x1="14" y1="24" x2="46" y2="24" />
        <line className="wx-fog wx-d2" x1="20" y1="34" x2="52" y2="34" />
        <line className="wx-fog wx-d3" x1="14" y1="44" x2="42" y2="44" />
      </g>
    );
  } else {
    content = (
      <>
        {day ? sun(40, 24, 8, 0.9) : <g transform="translate(6 -2) scale(0.7)">{moon}</g>}
        <path className="wx-drift" d={CLOUD} transform="translate(0 -2)" fill={kind === 'cloudy' ? '#d4d4d8' : '#e4e4e7'} />
      </>
    );
  }

  return (
    <svg viewBox="6 4 52 52" className={cn('shrink-0', className)} aria-hidden="true">
      {content}
    </svg>
  );
}
