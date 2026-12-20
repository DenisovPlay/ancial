/** В URL — стабильный slug, в интерфейсе — перевод, в старом API — значение genres. */
export const APP_CATEGORIES = [
  { slug: 'adventures', key: 'adventure', apiValue: 'Приключения', animationClass: 'mancard' },
  { slug: 'sandboxes', key: 'sandbox', apiValue: 'Песочницы', animationClass: 'shovelcard' },
  { slug: 'races', key: 'racing', apiValue: 'Гонки', animationClass: 'carcard' },
  { slug: 'arcades', key: 'arcade', apiValue: 'Аркады', animationClass: 'retrocard' },
  { slug: 'role-playing', key: 'roleplay', apiValue: 'Ролевые', animationClass: 'roleplaycard' },
  { slug: 'classic', key: 'classic', apiValue: 'Классика', animationClass: 'classiccard' },
  { slug: 'social', key: 'social', apiValue: 'Социальные', animationClass: 'socialcard' },
] as const;

export type AppCategory = (typeof APP_CATEGORIES)[number];
export type AppCategorySlug = AppCategory['slug'];

export function getAppCategory(slug: string | null | undefined): AppCategory | null {
  return APP_CATEGORIES.find((category) => category.slug === slug) ?? null;
}

export function appCategoryLabel(category: AppCategory, lang: Record<string, string> | null | undefined): string {
  return lang?.[category.key] || category.apiValue;
}

export function appCategoryHref(slug: AppCategorySlug, search = ''): string {
  const params = new URLSearchParams(search);
  // Как раньше: клик по категории выходит из отдельного режима поиска.
  params.delete('q');
  params.delete('category');
  const query = params.toString();
  return `/apps/category/${slug}${query ? `?${query}` : ''}`;
}

/** Use the current catalogue path, including shallow pushes and browser history. */
export function appCategorySlugFromPath(pathname: string): string | undefined {
  const match = /^\/apps\/category\/([^/]+)\/?$/.exec(pathname);
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}
