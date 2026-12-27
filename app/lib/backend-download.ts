'use client';

import { toBackendUrl } from './api-url';
import { openExternalUrl } from './native-browser';
import { IS_NATIVE_APP } from './platform';

/**
 * Скачивает файл напрямую с бэкенда (по одноразовому/временному токену в URL):
 * - в мобильном приложении (Capacitor) открывает системный браузер/загрузчик,
 * - в веб-браузере запускает прямую загрузку без проксирования через Next и без RAM-буфера.
 */
export async function triggerBackendFileDownload(downloadPath: string, filename?: string): Promise<void> {
  if (!downloadPath) return;
  const url = toBackendUrl(downloadPath);
  if (IS_NATIVE_APP) {
    await openExternalUrl(url);
    return;
  }
  const link = document.createElement('a');
  link.href = url;
  if (filename) link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
