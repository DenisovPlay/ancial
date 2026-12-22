'use client';

import { BoundedMap } from '../../lib/bounded-map.ts';
import { useEffect, useState } from 'react';

import { apiUrl } from '../../lib/api-url';
import { canOptimizeImage } from '../../lib/image-hosts';
import { IS_NATIVE_APP } from '../../lib/platform';

const SIZE = 24;
const cache = new BoundedMap<string, string>(512);
const retryAfter = new Map<string, number>();
const pending = new Map<string, Promise<string | null>>();

function isCrossOriginUrl(src: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URL(src, window.location.href).origin !== window.location.origin;
  } catch {
    return false;
  }
}

/**
 * Повторная загрузка внешней обложки через CORS fetch в обход no-cors записи
 * в HTTP-кэше браузера (когда CDN шлёт ACAO: *, но без Vary: Origin) и opaque-кэша SW.
 */
async function loadCorsBlobImage(src: string): Promise<HTMLImageElement> {
  const winFetch = typeof window !== 'undefined' && typeof window.fetch === 'function' ? window.fetch.bind(window) : null;
  const winUrl = typeof window !== 'undefined' ? window.URL : null;
  if (!winFetch || typeof winUrl?.createObjectURL !== 'function') {
    throw new Error('cover_cors_fetch_unavailable');
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = window.setTimeout(() => controller?.abort(), 4000);
  try {
    const res = await winFetch(src, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (!res.ok) throw new Error('cover_fetch_failed');
    const blob = await res.blob();
    const objectUrl = winUrl.createObjectURL(blob);
    try {
      return await loadImage(objectUrl);
    } finally {
      winUrl.revokeObjectURL(objectUrl);
    }
  } finally {
    window.clearTimeout(timer);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Хост завис — не ждём вечно: без цвета остаётся запасной (настроение).
    const timer = window.setTimeout(() => reject(new Error('cover_load_timeout')), 4000);
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('cover_load_failed'));
    };
    image.src = src;
  });
}

/** Средний «яркий» цвет картинки: пиксели весом насыщенности, серые и почти чёрные/белые почти не влияют. */
function dominantColor(image: HTMLImageElement): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, SIZE, SIZE);
  let data: Uint8ClampedArray;
  try {
    data = context.getImageData(0, 0, SIZE, SIZE).data;
  } catch {
    return null; // картинка с чужого домена без CORS — canvas «испорчен», цвета не достать
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    const min = Math.min(data[i], data[i + 1], data[i + 2]);
    const lightness = (max + min) / 510;
    const saturation = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
    const weight = 0.05 + saturation * (1 - Math.abs(2 * lightness - 1));
    r += data[i] * weight;
    g += data[i + 1] * weight;
    b += data[i + 2] * weight;
    total += weight;
  }
  if (!total) return null;
  r /= total;
  g /= total;
  b /= total;
  // В HSL: оттенок берём из обложки, насыщенность и яркость держим в рамках — чтобы текст поверх оставался читаемым.
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const delta = max - min;
  let hue = 0;
  if (delta > 0) {
    if (max === r / 255) hue = ((g - b) / 255 / delta) % 6;
    else if (max === g / 255) hue = (b - r) / 255 / delta + 2;
    else hue = (r - g) / 255 / delta + 4;
  }
  const rawSaturation = delta === 0 ? 0 : delta / (1 - Math.abs(max + min - 1));
  // Чёрно-белые/ахроматичные обложки оставляем нейтрально-серыми, не усиливая шум JPEG до цветного оттенка.
  const saturation = rawSaturation < 0.08 ? rawSaturation : Math.min(0.75, Math.max(0.3, rawSaturation));
  return `hsl(${Math.round((hue * 60 + 360) % 360)} ${Math.round(saturation * 100)}% 34%)`;
}

/** Обложка уже на странице — берём её же, без нового запроса (в браузере она в кэше, офлайн — в хранилище). Если ещё грузится, ждём до 1,5 с. */
function findPageImage(resolved: string): Promise<HTMLImageElement | null> {
  // Адрес мог попасть в оптимизатор и абсолютным, и путём от корня сайта — ищем оба вида.
  const relative = resolved.startsWith(window.location.origin) ? resolved.slice(window.location.origin.length) : null;
  const needles = [encodeURIComponent(resolved), ...(relative ? [encodeURIComponent(relative)] : [])];
  const matches = (value: string) => value === resolved || needles.some((needle) => value.includes(needle));
  const matchesImage = (item: HTMLImageElement) => matches(item.currentSrc || item.src);
  const image = Array.from(document.images).find(matchesImage);
  if (!image) return Promise.resolve(null);
  if (image.complete) return Promise.resolve(image.naturalWidth > 0 ? image : null);
  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      image.removeEventListener('load', onLoad);
      image.removeEventListener('error', onError);
      window.clearTimeout(timer);
      resolve(ok && matchesImage(image) && image.naturalWidth > 0 ? image : null);
    };
    const onLoad = () => finish(true);
    const onError = () => finish(false);
    const timer = window.setTimeout(() => finish(false), 1500);
    image.addEventListener('load', onLoad);
    image.addEventListener('error', onError);
  });
}

async function extract(url: string): Promise<string | null> {
  const resolved = apiUrl(url);
  // 1. Уже отрисованная обложка: оптимизатор Next отдаёт её с нашего домена, canvas не «портится».
  const loaded = await findPageImage(resolved);
  const fromLoaded = loaded ? dominantColor(loaded) : null;
  if (fromLoaded) return fromLoaded;
  // 2. Try the real image (including anonymous CORS) and only use the Next
  // optimizer for hosts it actually supports.
  const candidates = !IS_NATIVE_APP && /^(https?:)?\/\//.test(resolved) && canOptimizeImage(resolved)
    ? [`/_next/image?url=${encodeURIComponent(resolved)}&w=64&q=75`, resolved]
    : [resolved];
  // ImgBB is deliberately unoptimized. If it displays but canvas cannot read
  // it, sample the same artwork through a narrowly scoped backend endpoint.
  if (/^(?:https?:)?\/\/i\.ibb\.co\//i.test(resolved)) {
    candidates.push(apiUrl(`/api/V2/pulse/TrackCoverSample.php?src=${encodeURIComponent(resolved)}`));
  }
  for (const candidate of candidates) {
    try {
      const color = dominantColor(await loadImage(candidate));
      if (color) return color;
    } catch {
      if (isCrossOriginUrl(candidate)) {
        try {
          const color = dominantColor(await loadCorsBlobImage(candidate));
          if (color) return color;
        } catch {
          // следующий источник
        }
      }
    }
  }
  return null;
}

/** Share cached colors and in-flight sampling across all Pulse surfaces. */
function sampleCover(key: string): Promise<string | null> {
  const cached = cache.get(key);
  if (cached !== undefined) return Promise.resolve(cached);
  const running = pending.get(key);
  if (running) return running;
  if ((retryAfter.get(key) ?? 0) > Date.now()) return Promise.resolve(null);
  retryAfter.delete(key);
  const job = extract(key).catch(() => null).then((color) => {
    if (color) cache.set(key, color);
    else {
      if (retryAfter.size >= 256) retryAfter.delete(retryAfter.keys().next().value!);
      retryAfter.set(key, Date.now() + 30_000);
    }
    pending.delete(key);
    return color;
  });
  pending.set(key, job);
  return job;
}

/**
 * Keep the last displayed color while sampling. An inaccessible primary always
 * samples the fallback, even if an earlier track left us with a valid color.
 */
export function useCoverColorState(
  url: string | null | undefined,
  enabled: boolean,
  fallbackUrl?: string,
): { color: string | null; failed: boolean } {
  const fallback = enabled ? (fallbackUrl ?? '').trim() : '';
  const key = enabled ? String(url ?? '').trim() || fallback : '';
  const [color, setColor] = useState<string | null>(() => {
    if (!key) return null;
    return cache.get(key) ?? null;
  });
  const [failedKey, setFailedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    void (async () => {
      let value = await sampleCover(key);
      if (cancelled) return;
      if (!value && fallback && fallback !== key) value = await sampleCover(fallback);
      if (cancelled) return;
      if (value) {
        setColor(value);
        setFailedKey(null);
      } else {
        setFailedKey(key);
      }
    })();
    return () => { cancelled = true; };
  }, [key, fallback]);

  const failed = Boolean(key) && failedKey === key;
  return { color: enabled && !failed ? color : null, failed };
}

export function useCoverColor(url: string | null | undefined, enabled: boolean): string | null {
  return useCoverColorState(url, enabled).color;
}
