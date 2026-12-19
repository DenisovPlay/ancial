import { hasPreviousInAppEntry } from './entry-nav.ts';

type BackRouter = {
  back: () => void;
  push: (href: string) => void;
};

/**
 * Кнопка «назад» в шапке: настоящий шаг по истории, а если страницу открыли напрямую
 * (новая вкладка, внешняя ссылка) и возвращаться некуда — запасной маршрут.
 */
export function goBackOr(router: BackRouter, fallbackHref: string, { internalOnly = false } = {}) {
  if (internalOnly ? hasPreviousInAppEntry() : typeof window !== 'undefined' && window.history.length > 1) {
    router.back();
    return;
  }

  router.push(fallbackHref);
}
