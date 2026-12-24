/**
 * Убирает завершающий слэш (кроме корня `/`), чтобы проверки маршрутов одинаково
 * работали на сайте и в статическом экспорте Capacitor (`trailingSlash: true`).
 */
export function normalizePathname(pathname: string | null | undefined): string {
  if (!pathname) return '';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }
  return pathname;
}
