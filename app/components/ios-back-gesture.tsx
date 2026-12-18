'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import Icon from './svg-icon';
import { getAppBackTarget, performAppBack } from '../lib/app-back';

/** Жест начинается только у левого края, px. */
const EDGE = 24;
/** Сдвиг пальца, после которого отпускание = «назад», px. */
const TRIGGER = 72;
/** Пока палец не сдвинулся на столько, жест не решает, горизонтальный он или нет. */
const SLOP = 8;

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
 * Окно → меню → полный плеер → список диалогов из чата или шаг по истории.
 * За пальцем движется индикатор и только в диалоге — сама панель чата.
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
    let startedAtPath = pathnameRef.current;
    let startedTarget: ReturnType<typeof getAppBackTarget> = 'root';
    let chatPane: HTMLElement | null = null;
    let resetTimer = 0;
    let resettingPane: HTMLElement | null = null;

    const clearPane = (pane: HTMLElement) => {
      pane.style.removeProperty('transition');
      pane.style.removeProperty('translate');
    };
    const finishReset = () => {
      window.clearTimeout(resetTimer);
      if (resettingPane) clearPane(resettingPane);
      resettingPane = null;
    };

    const render = (dx: number, y: number, animate: boolean) => {
      const progress = Math.min(1, dx / TRIGGER);
      const armed = dx >= TRIGGER;
      indicator.style.transition = animate ? 'transform 250ms cubic-bezier(0.32,0.72,0,1), opacity 250ms ease-out' : 'none';
      indicator.style.opacity = String(progress);
      indicator.style.transform = `translate3d(${-48 + progress * 60}px, ${y - 24}px, 0) scale(${armed ? 1.1 : 0.85 + progress * 0.15})`;
      if (armed) indicator.dataset.armed = '';
      else delete indicator.dataset.armed;
    };

    const reset = (keepChatPosition = false) => {
      if (chatPane && !keepChatPosition) {
        chatPane.style.transition = 'translate 250ms cubic-bezier(0.32,0.72,0,1)';
        chatPane.style.translate = '0px';
        resettingPane = chatPane;
        resetTimer = window.setTimeout(finishReset, 260);
      }
      chatPane = null;
      render(0, startY, true);
      tracking = false;
      locked = false;
    };

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        if (tracking) reset();
        return;
      }
      const touch = event.touches[0];
      if (touch.clientX > EDGE || ownsHorizontalGesture(event.target)) return;
      startedAtPath = pathnameRef.current;
      startedTarget = getAppBackTarget(startedAtPath, true);
      if (startedTarget === 'root') return;
      finishReset();
      chatPane = startedTarget === 'chat-list' && window.innerWidth < 1024
        ? document.getElementById('dialog-bg-old') : null;
      startX = touch.clientX;
      startY = touch.clientY;
      tracking = true;
      locked = false;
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
          chatPane = null;
          return;
        }
        locked = true;
      }
      // Горизонтальный жест забран: страница под пальцем не прокручивается и ничего не выделяется.
      if (event.cancelable) event.preventDefault();
      if (chatPane) chatPane.style.translate = `${Math.min(window.innerWidth, Math.max(0, dx))}px`;
      render(Math.max(0, dx), touch.clientY, false);
    };

    const onEnd = (event: TouchEvent) => {
      if (!tracking) return;
      const touch = event.changedTouches[0];
      const dx = touch ? touch.clientX - startX : 0;
      const fire = locked && dx >= TRIGGER && startedAtPath === pathnameRef.current
        && startedTarget === getAppBackTarget(startedAtPath, true);
      reset(fire);
      if (fire) performAppBack(router, startedAtPath, { closeChat: true });
    };

    const onCancel = () => {
      if (tracking) reset();
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      finishReset();
      if (chatPane) clearPane(chatPane);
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
