'use client';

import { useState } from 'react';
import { cn } from '../lib/cn';
import { formatCurrencyRate } from '../lib/currency-format';
import { useAppearanceMotion } from '../lib/use-appearance';

export { formatCurrencyRate };

/**
 * Выводит курс валюты с округлением до 2 знаков и плавно анимирует
 * только те позиции цифр, которые действительно изменились при обновлении.
 */
export default function AnimatedRate({
  value,
  className,
}: {
  value: string | number | null | undefined;
  className?: string;
}) {
  const { decorative } = useAppearanceMotion();
  const formatted = formatCurrencyRate(value);

  const [tracker, setTracker] = useState<{
    current: string;
    prev: string;
    direction: 'up' | 'down';
    gen: number;
  }>({
    current: formatted,
    prev: formatted,
    direction: 'up',
    gen: 0,
  });

  if (formatted !== tracker.current) {
    const prevNum = Number.parseFloat(tracker.current);
    const nextNum = Number.parseFloat(formatted);
    const direction = Number.isFinite(prevNum) && Number.isFinite(nextNum) && nextNum < prevNum ? 'down' : 'up';
    setTracker({
      current: formatted,
      prev: tracker.current,
      direction,
      gen: tracker.gen + 1,
    });
  }

  if (!formatted) return null;

  const chars = formatted.split('');
  const prevChars = tracker.prev.split('');
  // Выравниваем от правого края, чтобы при смене 99.90 → 100.10 сравнивались разряды корректно.
  const offset = chars.length - prevChars.length;

  return (
    <span className={cn('inline-flex items-baseline tabular-nums', className)}>
      {chars.map((ch, index) => {
        const prevCh = prevChars[index - offset];
        const changed = decorative && tracker.gen > 0 && prevCh !== undefined && prevCh !== ch;
        return (
          <span
            key={changed ? `${index}-${tracker.gen}` : String(index)}
            className={cn(
              'inline-block',
              changed && (tracker.direction === 'up' ? 'rate-digit-up' : 'rate-digit-down'),
            )}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}
