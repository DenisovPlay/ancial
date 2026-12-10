/**
 * Свободное место между пилюлями нижней навигации (телефон). Пишет navigation.tsx, читает мини-плеер:
 * влезает — плеер встаёт между пилюлями, нет (null) — остаётся над навигацией.
 */
export type NavDockRect = { left: number; width: number; bottom: number; height: number };

let current: NavDockRect | null = null;
const listeners = new Set<() => void>();

const same = (a: NavDockRect | null, b: NavDockRect | null) =>
  a === b || (!!a && !!b && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.bottom - b.bottom) < 0.5 && Math.abs(a.height - b.height) < 0.5);

export function setNavDock(next: NavDockRect | null) {
  if (same(current, next)) return;
  current = next;
  // Для CSS: плеер не над навигацией — плюс, тосты и запас снизу у страниц не поднимаются под него.
  if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-player-in-nav', !!next);
  listeners.forEach((fn) => fn());
}

export function subscribeNavDock(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export const getNavDock = () => current;
export const getServerNavDock = (): NavDockRect | null => null;
