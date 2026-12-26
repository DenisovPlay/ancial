import { decodeHtmlEntities } from '../../seo.ts';

/**
 * Превью поста/комментария в уведомлении — только текст. Зеркало notify_clean_preview() на бэкенде:
 * старые записи (до серверной чистки) приходят с BBCode каруселей, HTML-разметкой и адресами картинок.
 */
export function cleanNotificationPreview(value?: string | null): string | null {
  if (!value) return null;
  const decoded = decodeHtmlEntities(value);
  const text = decodeHtmlEntities(
    decoded
      .replace(/\[(carousel|collage|table)\][\s\S]*?\[\/\1\]/gi, ' ')
      .replace(/\[\/?(?:b|i|s|u|h[1-6]|quote|fn|spoiler)(?:=[^\]]*)?\]/gi, '')
      .replace(/\[[^\]|]+\|([^\]]+)\]/g, '$1')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/<\/?(?:br|p|div|li|ul|ol|h[1-6]|blockquote|tr|td|th)\b[^>]*>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/(?:https?:\/\/\S+|\/)?image\.php\?\S*|\S+\.(?:png|jpe?g|webp|gif|avif)(?:\?\S*)?/gi, ' ')
      .replace(/\|\|/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  return text || null;
}
