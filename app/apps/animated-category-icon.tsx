import { useId } from 'react';

type AnimatedCategoryKey = 'adventure' | 'arcade';

const NEEDLE = 'M126 50 L116 76 L90 86 L100 60 Z';
const SMEAR_LAYERS = [
  [-26, -8, 0.18, 0.22],
  [-16, -5, 0.36, 0.42],
  [-8, -2.5, 0.58, 0.65],
] as const;

export function AnimatedCategoryIcon({ category, filled, className }: {
  category: AnimatedCategoryKey;
  filled: boolean;
  className: string;
}) {
  const id = useId();
  const compass = category === 'adventure';
  const [dark, medium, light, glow, highlight] = compass
    ? ['#0284C7', '#38BDF8', '#BAE6FD', '#0EA5E9', '#7DD3FC']
    : ['#7E22CE', '#A855F7', '#D8B4FE', '#9333EA', '#C084FC'];
  const body = `url(#${id}-body)`;
  const rim = `url(#${id}-rim)`;
  const cutout = `url(#${id}-cut)`;
  const handle = (
    <>
      <circle cx="108" cy="36" r={filled ? 15 : 14} />
      {filled ? <rect x="103" y="48" width="10" height="28" rx="3" /> : <path d="M108 50 V74" />}
    </>
  );
  const arcadeBase = <rect x="64" y="74" width="88" height="34" rx="14" />;

  return (
    <svg viewBox="0 0 180 140" width="180" height="140" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-body`} {...(compass
          ? { x1: '0%', y1: '0%', x2: '100%', y2: '100%' }
          : { gradientUnits: 'userSpaceOnUse', x1: 60, y1: 20, x2: 156, y2: 112 }
        )}>
          <stop offset="0%" stopColor={dark} />
          <stop offset="48%" stopColor={medium} />
          <stop offset="100%" stopColor={light} />
        </linearGradient>
        <linearGradient id={`${id}-smear`}>
          <stop offset="0%" stopColor="#000" stopOpacity="0" />
          <stop offset="28%" stopColor="#fff" stopOpacity="0.32" />
          <stop offset="72%" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#fff" />
        </linearGradient>
        <linearGradient id={`${id}-rim`} {...(compass
          ? { x1: '15%', y1: '10%', x2: '100%', y2: '90%' }
          : { gradientUnits: 'userSpaceOnUse', x1: 70, y1: 26, x2: 156, y2: 112 }
        )}>
          <stop offset="0%" stopColor="#fff" stopOpacity="0" />
          <stop offset="52%" stopColor={highlight} stopOpacity={filled && compass ? 0.18 : 0.14} />
          <stop offset="84%" stopColor="#fff" stopOpacity={filled && compass ? 0.58 : 0.54} />
          <stop offset="100%" stopColor="#fff" stopOpacity={filled && compass ? 0.82 : 0.76} />
        </linearGradient>
        <filter id={`${id}-blur`} x="-55%" y="-35%" width="200%" height="170%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="9 1.6" />
        </filter>
        <mask id={`${id}-trail`} maskUnits="userSpaceOnUse" x="-40" y="-20" width="240" height="180">
          <rect x="-40" y="-20" width="240" height="180" fill={`url(#${id}-smear)`} />
        </mask>
        {filled && (
          <mask id={`${id}-cut`} maskUnits="userSpaceOnUse" x="0" y="0" width="180" height="140">
            <rect width="180" height="140" fill="#fff" />
            {compass ? (
              <path className="zynt-compass-needle" d={NEEDLE} fill="#000" />
            ) : (
              <g fill="#000"><circle cx="88" cy="91" r="5" /><circle cx="128" cy="91" r="5" /></g>
            )}
          </mask>
        )}
      </defs>
      <g transform={compass ? 'translate(-18 2) rotate(-14 108 68)' : 'translate(-18 5) rotate(-14 108 65)'}>
        <g mask={`url(#${id}-trail)`} filter={`url(#${id}-blur)`}
          fill={filled ? glow : 'none'} stroke={filled ? undefined : glow} strokeWidth="6.5"
          strokeLinecap="round" strokeLinejoin="round"
        >
          {SMEAR_LAYERS.map(([x, y, outlineOpacity, filledOpacity]) => (
            <g key={x} opacity={filled ? filledOpacity : outlineOpacity} transform={`translate(${x} ${y})`}>
              {compass ? (
                <>
                  <circle cx="108" cy="68" r="42" />
                  {!filled && <path className="zynt-compass-needle" d={NEEDLE} />}
                </>
              ) : (
                <><g className="zynt-arcade-handle">{handle}</g>{arcadeBase}</>
              )}
            </g>
          ))}
        </g>
        <g fill={filled ? body : 'none'} stroke={filled ? undefined : body} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round">
          {compass ? (
            <>
              <circle cx="108" cy="68" r="42" mask={filled ? cutout : undefined} />
              {!filled && <path className="zynt-compass-needle" d={NEEDLE} />}
              <circle cx="108" cy="68" r={filled ? 5 : 4} fill={body} />
            </>
          ) : (
            <>
              <g className="zynt-arcade-handle">{handle}</g>
              <g mask={filled ? cutout : undefined}>{arcadeBase}</g>
              {!filled && <g fill={body} stroke="none"><circle cx="88" cy="91" r="6" /><circle cx="128" cy="91" r="6" /></g>}
            </>
          )}
        </g>
        <g fill="none" stroke={rim} strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round">
          {compass ? (
            <>
              <circle cx="108" cy="68" r="42" />
              {!filled && <path className="zynt-compass-needle" d={NEEDLE} />}
            </>
          ) : (
            <>
              <g className="zynt-arcade-handle">
                <circle cx="108" cy="36" r={filled ? 15 : 14} />
                {!filled && <path d="M108 50 V74" />}
              </g>
              {arcadeBase}
            </>
          )}
        </g>
      </g>
    </svg>
  );
}
