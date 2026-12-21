'use client';

import NextImage, { type ImageProps } from 'next/image';
import {
  useCallback,
  useState,
  useRef,
  useSyncExternalStore,
  type AnimationEvent,
  type CSSProperties,
  type Ref,
  type SyntheticEvent,
} from 'react';

import { cn } from '../lib/cn';
import { canOptimizeImage } from '../lib/image-hosts';
import { abortImageLoadIfDetached, isSvgSrc, TRANSPARENT_PIXEL, unwatchImageSkeleton, wasSlowNetworkLoad, watchImageSkeleton } from '../lib/image-loading';
import { useNativeImageSrc } from '../lib/use-native-image-src';

type LoadStatus = 'loading' | 'loaded' | 'revealed' | 'error';

type LoaderOptions = {
  src: string | null | undefined;
  fallbackSrc?: string;
  className?: string;
  style?: CSSProperties;
  pendingStyle?: CSSProperties;
  skeleton: boolean;
  showErrorPlaceholder: boolean;
  onLoad?: (event: SyntheticEvent<HTMLImageElement>) => void;
  onError?: (event: SyntheticEvent<HTMLImageElement>) => void;
  onAnimationEnd?: (event: AnimationEvent<HTMLImageElement>) => void;
};

const subscribeNothing = () => () => {};
const LOADED_IMAGE_CACHE_LIMIT = 600;
const loadedImageUrls = new Set<string>();

function rememberLoadedImage(src: string | null | undefined) {
  if (!src || src === TRANSPARENT_PIXEL) return;
  if (loadedImageUrls.has(src)) return;
  loadedImageUrls.add(src);
  if (loadedImageUrls.size > LOADED_IMAGE_CACHE_LIMIT) {
    const first = loadedImageUrls.values().next().value;
    if (first !== undefined) loadedImageUrls.delete(first);
  }
}

/**
 * Состояние загрузки картинки: скелетон → (из кэша сразу | из сети с проявлением) → ошибка/фолбэк.
 * Классы вешаются на сам <img>, поэтому внешний вид (размер, скругления, border) задаёт вызывающий код.
 */
function useImageLoader({
  src,
  fallbackSrc,
  className,
  style,
  pendingStyle,
  skeleton,
  showErrorPlaceholder,
  onLoad,
  onError,
  onAnimationEnd,
}: LoaderOptions) {
  // Пиксели прячем только после гидрации: SSR-картинка из кэша видна сразу, ещё до загрузки JS.
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);

  const primary = src || fallbackSrc || '';
  const initialStatus: LoadStatus = primary && loadedImageUrls.has(primary) ? 'loaded' : 'loading';
  // direct — оптимизатор не отдал картинку (403/504/недоступный хост): грузим оригинал браузером.
  const [state, setState] = useState<{ primary: string; fallback: boolean; direct: boolean; status: LoadStatus }>({
    primary,
    fallback: false,
    direct: false,
    status: initialStatus,
  });
  let { fallback, direct, status } = state;
  if (state.primary !== primary) {
    setState({ primary, fallback: false, direct: false, status: initialStatus });
    fallback = false;
    direct = false;
    status = initialStatus;
  }

  let currentSrc = fallback && fallbackSrc ? fallbackSrc : primary;
  if (!currentSrc) status = 'error';
  if (status === 'error') currentSrc = TRANSPARENT_PIXEL;
  // SVG (логотипы, иконки) — без скелетона и проявления: вектор отрисовывается сразу.
  const withSkeleton = skeleton && !isSvgSrc(currentSrc);

  // Из памяти картинка готова синхронно (и SSR-картинка, загрузившаяся до гидрации):
  // показываем её до первой отрисовки, без скелетона и анимации.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0 && img.src !== TRANSPARENT_PIXEL) {
      rememberLoadedImage(primary);
      setState((prev) => (prev.status === 'loading' ? { ...prev, status: 'loaded' } : prev));
    }
  }, [primary]);

  // Скелетон за экраном — на паузе (перелив невидимых ленивых картинок постоянно грузил CPU).
  const watchSkeleton = status === 'loading' && withSkeleton;
  const skeletonRef = useCallback((img: HTMLImageElement) => {
    if (!watchSkeleton) return undefined;
    watchImageSkeleton(img);
    return () => unwatchImageSkeleton(img);
  }, [watchSkeleton]);

  const handleLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    if (event.currentTarget.src === TRANSPARENT_PIXEL) return;
    rememberLoadedImage(primary);
    rememberLoadedImage(currentSrc);
    const slow = withSkeleton && wasSlowNetworkLoad(event.currentTarget.currentSrc);
    setState((prev) => (prev.status === 'loading' ? { ...prev, status: slow ? 'revealed' : 'loaded' } : prev));
    onLoad?.(event);
  };

  const handleError = (event: SyntheticEvent<HTMLImageElement>) => {
    if (event.currentTarget.src === TRANSPARENT_PIXEL) return;
    // Сначала — тот же файл напрямую (оптимизатор ходит без куки пользователя и через сеть сервера),
    // потом фолбэк, потом заглушка ошибки.
    const viaOptimizer = event.currentTarget.currentSrc.includes('/_next/image');
    const willRetryDirect = viaOptimizer && !direct;
    const willRetryFallback = !willRetryDirect && !fallback && Boolean(fallbackSrc) && fallbackSrc !== primary;

    setState((prev) => {
      if (viaOptimizer && !prev.direct) return { ...prev, direct: true, status: 'loading' };
      if (!prev.fallback && fallbackSrc && fallbackSrc !== prev.primary) return { ...prev, fallback: true, status: 'loading' };
      return { ...prev, status: 'error' };
    });

    if (!willRetryDirect && !willRetryFallback) {
      onError?.(event);
    }
  };

  // Класс проявления снимаем после анимации: иначе он перебивал бы собственные animate-* картинки.
  const handleAnimationEnd = (event: AnimationEvent<HTMLImageElement>) => {
    if (event.animationName === 'img-reveal') {
      setState((prev) => (prev.status === 'revealed' ? { ...prev, status: 'loaded' } : prev));
    }
    onAnimationEnd?.(event);
  };

  const pending = status === 'loading' || status === 'error';

  return {
    key: `${direct ? 'direct:' : ''}${currentSrc}`,
    direct,
    status,
    skeletonRef,
    props: {
      ref,
      src: currentSrc,
      className: cn(
        className,
        status === 'loading' && withSkeleton && 'img-skeleton',
        status === 'loading' && withSkeleton && isClient && 'img-loading',
        status === 'revealed' && 'img-reveal',
        status === 'error' && showErrorPlaceholder && 'img-error',
      ) || undefined,
      style: pending && pendingStyle ? { ...style, ...pendingStyle } : style,
      onLoad: handleLoad,
      onError: handleError,
      onAnimationEnd: handleAnimationEnd,
    },
  };
}

/**
 * Размер обязателен (иначе next/image не знает пропорций и рисует картинку в 100vw):
 * - width + height — пропорции и база srcset 1x/2x; видимый размер всё равно задаёт CSS;
 * - fill — картинка заполняет позиционированного родителя (плюс sizes для резиновых блоков).
 */
type SizeProps =
  | { width: number; height: number; fill?: never }
  | { fill: true; width?: never; height?: never };

export type AppImageProps = Omit<ImageProps, 'src' | 'alt' | 'width' | 'height' | 'fill' | 'ref'> & SizeProps & {
  src: string | null | undefined;
  alt?: string;
  /** Подставляется, если src пустой или не загрузился (аватар/обложка по умолчанию). */
  fallbackSrc?: string;
  /** Стиль на время загрузки и ошибки — место под картинку, размер которой заранее неизвестен. */
  pendingStyle?: CSSProperties;
  /** false — без скелетона: декоративные слои (размытое свечение, прозрачный оверлей поверх карты). */
  skeleton?: boolean;
  ref?: Ref<HTMLImageElement>;
};

function assignRef(ref: Ref<HTMLImageElement> | undefined, img: HTMLImageElement | null) {
  if (typeof ref === 'function') ref(img);
  else if (ref) ref.current = img;
}

/**
 * Единственный способ рисовать картинки в проекте: next/image + прелоадер.
 * Хосты из белого списка (lib/image-hosts) идут через оптимизатор (ресайз, webp/avif, srcset),
 * остальные, а также blob:/data:/svg — через тот же компонент как есть (unoptimized).
 */
export default function AppImage({
  src,
  fallbackSrc,
  className,
  style,
  pendingStyle,
  skeleton = true,
  onLoad,
  onError,
  onAnimationEnd,
  alt = '',
  unoptimized,
  ref,
  ...rest
}: AppImageProps) {
  // Готовые WebP Зиппи с альфа-каналом загружаются напрямую, без квадратной подложки.
  const isZippy = Boolean(src?.startsWith('/img/zippy/'));
  // Приложение: пути бэкенда — абсолютные, приватные медиа — через Bearer (на сайте src как есть).
  const image = useRef<HTMLImageElement | null>(null);
  const nativeSrc = useNativeImageSrc(src, image, Boolean(rest.priority || rest.preload || rest.loading === 'eager'));
  const loader = useImageLoader({
    src: nativeSrc, fallbackSrc, className, style, pendingStyle,
    skeleton: skeleton && !isZippy, showErrorPlaceholder: !isZippy,
    onLoad, onError, onAnimationEnd,
  });
  const loaderRef = loader.props.ref;
  const { skeletonRef } = loader;
  const mergedRef = useCallback((img: HTMLImageElement) => {
    image.current = img;
    loaderRef(img);
    assignRef(ref, img);
    const stopSkeleton = skeletonRef(img);
    return () => {
      stopSkeleton?.();
      image.current = null;
      assignRef(ref, null);
      // Страницу закрыли, а картинка ещё едет — запрос сбрасываем (иначе занимает соединения новой странице).
      if (img) abortImageLoadIfDetached(img);
    };
  }, [loaderRef, ref, skeletonRef]);

  // Ошибка подменяет src прозрачным пикселем 1×1, и браузер берёт его пропорции: логотип/баннер превращался в
  // серый квадрат. Возвращаем пропорции из width/height (у fill размер задаёт родитель).
  const errorStyle = loader.status === 'error' && !rest.fill && rest.width && rest.height
    ? { ...loader.props.style, aspectRatio: `${rest.width} / ${rest.height}` }
    : loader.props.style;

  const isAlreadyLoaded = loader.status === 'loaded';

  return (
    <NextImage
      key={loader.key}
      {...rest}
      {...loader.props}
      loading={rest.loading ?? (isAlreadyLoaded ? 'eager' : undefined)}
      decoding={rest.decoding ?? (isAlreadyLoaded ? 'sync' : undefined)}
      style={errorStyle}
      ref={mergedRef}
      alt={alt}
      unoptimized={unoptimized ?? (isZippy || loader.direct || !canOptimizeImage(loader.props.src))}
    />
  );
}
