'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import Icon from './svg-icon';
import { getAppBackTarget, performAppBack, setBackSwipeOffset } from '../lib/app-back';

/** Жест начинается только у левого края, px. */
const EDGE = 24;
/** Сдвиг пальца, после которого отпускание = «назад», px. */
const TRIGGER = 72;
/** Пока палец не сдвинулся на столько, жест не решает, горизонтальный он или нет. */
const SLOP = 8;
/** Насколько за пальцем едет страница (только при шаге по истории). */
const PAGE_SHIFT = 0.18;

/** Касание, у которого свой горизонтальный жест: ползунки, карты, видео, листаемые ряды, свайп строк. */
function ownsHorizontalGesture(target: EventTarget | null): boolean {
  const el = target instanceof Element ? target : null;
  if (!el) return false;
  if (el.closest('input[type="range"], video, canvas, [data-no-back-swipe], .leaflet-container, .maplibregl-map')) return true;
  // Горизонтально листаемый ряд, который ещё можно листать влево, — его жест.
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 1 && node.scrollLeft > 0) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
  }
  return false;
}

/**
 * iOS: «назад» свайпом от левого края — как в системных приложениях.
 * Действие то же, что у кнопки «назад» Android (performAppBack): окно → меню → полный плеер → история.
 * На корне жест не срабатывает. Индикатор — стеклянный кружок со стрелкой у края; при шаге по истории
 * страница слегка едет за пальцем.
 */
export default function IosBackGesture() {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const indicatorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const indicator = indicatorRef.current;
    if (!indicator) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;
    let locked = false;
    let target: ReturnType<typeof getAppBackTarget> = 'root';
    let page: HTMLElement | null = null;
    // Открытый чат на телефоне: едет за пальцем целиком (под ним — список диалогов), а не вся страница на 18%.
    let pageShift = PAGE_SHIFT;

    const render = (dx: number, y: number, animate: boolean) => {
      const progress = Math.min(1, dx / TRIGGER);
      const armed = dx >= TRIGGER;
      indicator.style.transition = animate ? 'transform 250ms cubic-bezier(0.32,0.72,0,1), opacity 250ms ease-out' : 'none';
      indicator.style.opacity = String(progress);
      indicator.style.transform = `translate3d(${-48 + progress * 60}px, ${y - 24}px, 0) scale(${armed ? 1.1 : 0.85 + progress * 0.15})`;
      if (armed) indicator.dataset.armed = '';
      else delete indicator.dataset.armed;
      if (page) {
        page.style.transition = animate ? 'transform 250ms cubic-bezier(0.32,0.72,0,1)' : 'none';
        page.style.transform = dx > 0 ? `translate3d(${pageShift === 1 ? dx : Math.min(dx, TRIGGER * 1.5) * pageShift}px, 0, 0)` : '';
      }
    };

    // Сдвинутая страница/чат не должна давать горизонтальную прокрутку — на время жеста режем overflow-x.
    let clipTimer = 0;
    const clipX = (on: boolean) => {
      window.clearTimeout(clipTimer);
      const apply = (value: string) => {
        document.documentElement.style.overflowX = value;
        document.body.style.overflowX = value;
      };
      if (on) apply('clip');
      else clipTimer = window.setTimeout(() => apply(''), 650);
    };

    const reset = () => {
      clipX(false);
      render(0, startY, true);
      const shifted = page;
      window.setTimeout(() => {
        if (shifted && !tracking) {
          shifted.style.transition = '';
          shifted.style.transform = '';
        }
      }, 260);
      tracking = false;
      locked = false;
      page = null;
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (touch.clientX > EDGE || ownsHorizontalGesture(event.target)) return;
      target = getAppBackTarget(pathnameRef.current);
      if (target === 'root') return;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
      locked = false;
      // Страница едет за пальцем только при шаге по истории: под окном и плеером она не видна.
      const chat = target === 'history' && window.innerWidth < 1024 ? document.getElementById('dialog-bg-old') : null;
      pageShift = chat ? 1 : PAGE_SHIFT;
      page = chat ?? (target === 'history' ? document.getElementById('main-content') : null);
    };

    const onMove = (event: TouchEvent) => {
      if (!tracking) return;
      const touch = event.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (!locked) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        // Вертикальное движение — это прокрутка, жест «назад» отпускаем.
        if (Math.abs(dy) > Math.abs(dx) || dx < 0) {
          tracking = false;
          page = null;
          return;
        }
        locked = true;
        clipX(true);
      }
      // Горизонтальный жест забран: страница под пальцем не прокручивается и ничего не выделяется.
      if (event.cancelable) event.preventDefault();
      render(Math.max(0, dx), touch.clientY, false);
    };

    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      const touch = event.changedTouches[0];
      const dx = touch ? touch.clientX - startX : 0;
      const fire = locked && dx >= TRIGGER;
      if (fire && pageShift === 1 && page) {
        // Чат: не возвращаем его на место — закрытие продолжит движение с текущего сдвига.
        setBackSwipeOffset(dx);
        clipX(false);
        page = null;
        render(0, startY, true);
        tracking = false;
        locked = false;
        performAppBack(router, pathnameRef.current);
        window.setTimeout(() => setBackSwipeOffset(0), 600);
        return;
      }
      reset();
      if (fire) performAppBack(router, pathnameRef.current);
    };

    const onCancel = () => {
      if (tracking) reset();
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, [router]);

  return (
    <div
      ref={indicatorRef}
      aria-hidden="true"
      // Выше окон и полного плеера: жест закрывает и их.
      className="glass-panel [--glass-alpha:0.6] [--glass-sat:2] pointer-events-none fixed left-0 top-0 z-[10000] flex h-12 w-12 items-center justify-center rounded-full border border-zinc-600/30 opacity-0 shadow data-[armed]:[--glass-tint:var(--color-purple-600)]"
      style={{ transform: 'translate3d(-48px, 0, 0)' }}
    >
      <Icon name="IC-chevron-left" className="h-7 w-7 fill-white" />
    </div>
  );
}
