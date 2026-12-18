'use client';

import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { m, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';

import { cn } from '../lib/cn';
import { useAppearanceMotion } from '../lib/use-appearance';

/**
 * Кнопка-пункт меню с той же «отзывчивостью», что у DropdownItem в навигации:
 * блик под курсором, микро-магнит к курсору и «желе» при нажатии. Включается настройкой
 * «Интерфейс → Анимации» (useAppearanceMotion().menu), иначе — обычная кнопка.
 */
export default function MenuButton({
  children,
  className,
  wrapperClassName,
  contentClassName,
  dataIndex,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode; wrapperClassName?: string; contentClassName?: string; dataIndex?: number }) {
  const responsive = useAppearanceMotion().menu;
  const ref = useRef<HTMLDivElement | null>(null);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mouseX = useMotionValue(-100);
  const mouseY = useMotionValue(-100);
  const springX = useSpring(rawX, { stiffness: 400, damping: 24 });
  const springY = useSpring(rawY, { stiffness: 400, damping: 24 });
  const pressX = useMotionValue(1);
  const pressY = useMotionValue(1);
  const springPressX = useSpring(pressX, { stiffness: 500, damping: 30 });
  const springPressY = useSpring(pressY, { stiffness: 500, damping: 30 });
  const sheen = useMotionTemplate`radial-gradient(60px circle at ${mouseX}px ${mouseY}px, rgba(255, 255, 255, 0.12), transparent 70%)`;

  const onMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!responsive || !el) return;
    const rect = el.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    mouseX.set(relX);
    mouseY.set(relY);
    rawX.set(Math.max(-2, Math.min(2, (relX - rect.width / 2) * 0.05)));
    rawY.set(Math.max(-1.5, Math.min(1.5, (relY - rect.height / 2) * 0.05)));
  };
  const onLeave = () => {
    if (!responsive) return;
    rawX.set(0);
    rawY.set(0);
    mouseX.set(-100);
    mouseY.set(-100);
  };
  const pressStart = () => {
    if (!responsive || disabled || props['aria-disabled'] === true || props['aria-disabled'] === 'true') return;
    pressX.set(1.01);
    pressY.set(0.97);
  };
  const pressEnd = () => {
    if (!responsive) return;
    pressX.set(1);
    pressY.set(1);
  };

  return (
    <m.div
      ref={ref}
      data-index={dataIndex}
      onMouseMove={responsive ? onMove : undefined}
      onMouseLeave={responsive ? onLeave : undefined}
      onTouchEnd={responsive ? onLeave : undefined}
      onTouchCancel={responsive ? onLeave : undefined}
      onPointerDown={responsive ? pressStart : undefined}
      onPointerUp={responsive ? pressEnd : undefined}
      onPointerCancel={responsive ? pressEnd : undefined}
      onPointerLeave={responsive ? pressEnd : undefined}
      style={responsive ? { x: springX, y: springY, scaleX: springPressX, scaleY: springPressY } : undefined}
      // Своя ширина обёртки заменяет w-full целиком (иначе w-full и w-auto конфликтуют в cn без merge).
      className={wrapperClassName ?? 'w-full'}
    >
      <button type="button" {...props} disabled={disabled} className={cn('relative overflow-hidden', className)}>
        {responsive ? (
          <m.span className="pointer-events-none absolute inset-0 z-0 rounded-3xl opacity-75" style={{ background: sheen }} />
        ) : null}
        <span className={cn('relative z-10 flex h-full w-full items-center gap-2', contentClassName)}>{children}</span>
      </button>
    </m.div>
  );
}
