type BackRouter = { back: () => void; replace: (href: string) => void };
type PulseWindow = Window & { PlayerMode?: (mode: 'full' | 'mini') => void };

/** Что сейчас закроет «назад»: окно, меню, полный плеер, шаг истории или ничего (корень). */
export type AppBackTarget = 'dialog' | 'menu' | 'player' | 'history' | 'root';

export function getAppBackTarget(pathname: string | null | undefined): AppBackTarget {
  if (typeof document === 'undefined') return 'root';
  if (document.querySelector('[role="dialog"][aria-modal="true"]')) return 'dialog';
  if (document.querySelector('[data-dropdown-menu]')) return 'menu';
  if (document.documentElement.classList.contains('pulse-player-full')) return 'player';
  const current = pathname ?? '/';
  return current === '/' || current === '' ? 'root' : 'history';
}

/**
 * Один «назад» для приложения — кнопка Android и жест от края на iOS:
 * сначала закрывается открытое (окно, меню, полный плеер), потом шаг по истории.
 * Возвращает, что сделано; 'root' — делать нечего (Android сворачивает приложение сам).
 */
export function performAppBack(router: BackRouter, pathname: string | null | undefined, canGoBack?: boolean): AppBackTarget {
  const target = getAppBackTarget(pathname);
  switch (target) {
    case 'dialog':
      // Modal и прочие окна закрываются по Escape.
      document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
      break;
    case 'menu':
      // Dropdown закрывается кликом мимо меню.
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
      break;
    case 'player':
      (window as PulseWindow).PlayerMode?.('mini');
      break;
    case 'history':
      if (canGoBack ?? window.history.length > 1) router.back();
      else router.replace('/');
      break;
    case 'root':
      break;
  }
  return target;
}

/**
 * Жест «назад» из открытого чата тянет сам чат за пальцем; после срабатывания анимация закрытия
 * (messages-content, exit) продолжает с этого места, а не прыгает обратно в 0.
 */
let backSwipeOffset = 0;
export function setBackSwipeOffset(px: number) {
  backSwipeOffset = px;
}
export function getBackSwipeOffset() {
  return backSwipeOffset;
}
