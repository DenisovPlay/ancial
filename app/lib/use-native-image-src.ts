'use client';

import { useEffect, useState, type RefObject } from 'react';

import { createBlobUrlCache } from './blob-url-cache';
import { isBackendPath, toBackendUrl } from './api-url';
import { backendFetch } from './auth-fetch';
import { isPrivateMediaSrc } from './image-host-match';
import { TRANSPARENT_PIXEL } from './image-loading';
import { IS_NATIVE_APP } from './platform';

const privateBlobUrls = createBlobUrlCache(120, 24 * 1024 * 1024);
const privateBlobRequests = new Map<string, Promise<string>>();

if (IS_NATIVE_APP && typeof window !== 'undefined') {
  window.addEventListener('zypoMemoryWarning', privateBlobUrls.clearUnused);
}

/** Приватная картинка бэкенда: запрос с Bearer (у <img> заголовков нет) → blob: URL. */
function loadPrivateImage(src: string): Promise<string> {
  const cached = privateBlobUrls.get(src);
  if (cached) return Promise.resolve(cached);
  let request = privateBlobRequests.get(src);
  if (!request) {
    request = backendFetch(src)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Private image request failed with status ${response.status}`);
        return privateBlobUrls.put(src, await response.blob());
      })
      .finally(() => {
        privateBlobRequests.delete(src);
      });
    privateBlobRequests.set(src, request);
  }
  return request;
}

/**
 * Адрес картинки для <img> в приложении. Сайт: как есть (пути бэкенда проксирует Next, приватные
 * медиа авторизует кука). Приложение: пути бэкенда — абсолютные, приватные медиа (вложения чатов) —
 * через blob, пока грузится — прозрачный пиксель (AppImage держит скелетон).
 */
export function useNativeImageSrc(src: string | null | undefined, image: RefObject<HTMLImageElement | null>, eager: boolean): string | null | undefined {
  const isPrivate = IS_NATIVE_APP && Boolean(src) && isPrivateMediaSrc(String(src));
  const [resolved, setResolved] = useState<{ src: string; url: string } | null>(null);

  useEffect(() => {
    if (!isPrivate || !src) return undefined;
    let active = true;
    let release: (() => void) | undefined;
    const load = () => {
      if (!active || release) return;
      release = privateBlobUrls.retain(src);
      void loadPrivateImage(src)
        .then((url) => {
          if (active) setResolved({ src, url });
        })
        .catch((error: unknown) => {
          console.error('Failed to load private image', error);
          // Ошибка: отдаём прямой адрес — AppImage покажет фолбэк/заглушку.
          if (active) setResolved({ src, url: toBackendUrl(src) });
        });
    };
    // Заранее запускаем Bearer-запрос за экран до появления вложения.
    const element = image.current;
    let observer: IntersectionObserver | undefined;
    if (eager || !element || privateBlobUrls.get(src) || typeof IntersectionObserver === 'undefined') {
      load();
    } else {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer?.disconnect();
          load();
        }
      }, { rootMargin: '900px' });
      observer.observe(element);
    }
    return () => {
      active = false;
      observer?.disconnect();
      release?.();
    };
  }, [isPrivate, src, image, eager]);

  if (!IS_NATIVE_APP || !src) return src;
  if (isPrivate) {
    if (resolved?.src === src) return resolved.url;
    return privateBlobUrls.get(src) ?? TRANSPARENT_PIXEL;
  }
  return isBackendPath(src) ? toBackendUrl(src) : src;
}
