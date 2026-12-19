'use client';

import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { IS_NATIVE_APP } from '../lib/platform';

const SIZES = { sm: 'h-8', md: 'h-12', lg: 'h-16' } as const;

type SplashWindow = Window & { __zypoSplashY?: number };

/**
 * iOS-приложение: координата центра логотипа нативного сплеша от верха WebView (считает MainViewController,
 * кладёт в window.__zypoSplashY — не в атрибуты <html>, которые React может сбросить при гидратации).
 * null — не iOS-приложение; -1 — нативка ещё не отдала значение (работает CSS-запасной вариант).
 */
function useIosSplash(enabled: boolean) {
  const [splash, setSplash] = useState<{ y: number; host: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    if (!enabled || !IS_NATIVE_APP || !/iPhone|iPad/.test(navigator.userAgent)) return undefined;
    const read = () => {
      const value = Number((window as SplashWindow).__zypoSplashY);
      const y = value > 0 ? value : -1;
      const host = document.body;
      setSplash(prev => prev?.y === y && prev.host === host ? prev : { y, host });
    };
    // Значение от нативки нужно до первой отрисовки после гидратации — иначе логотип мигнёт не на месте.
    read();
    window.addEventListener('zypo:splash-y', read);
    return () => window.removeEventListener('zypo:splash-y', read);
  }, [enabled]);
  return enabled ? splash : null;
}

/**
 * Единый индикатор загрузки страницы/блока: логотип Zypo с бегущей белой полосой (стили — .brand-loader).
 * Один на экран: у страниц, поделённых на блоки со скелетонами, остаются скелетоны. В кнопках — мини-крутилка.
 * `screen` — по центру всего экрана, `page` — по центру области страницы (заглушки Suspense целых страниц).
 * В iOS-приложении оба варианта выносятся порталом в body и встают ровно на логотип нативного сплеша:
 * предки страницы (анимация входа в template.tsx) имеют transform, и fixed внутри них считался бы от них.
 */
export default function BrandLoader({ className, page = false, screen = false, size = 'md' }: { className?: string; page?: boolean; screen?: boolean; size?: keyof typeof SIZES }) {
  const { lang } = useAuth();
  const splash = useIosSplash(page || screen);
  const loader = <span role="status" aria-label={lang?.['loading...'] || 'Загрузка...'} className={cn('brand-loader', SIZES[size], className)} />;
  const content = splash !== null
    ? createPortal(<div className="brand-loader-splash" style={splash.y > 0 ? { top: splash.y } : undefined}>{loader}</div>, splash.host)
    : loader;
  if (screen) return <div className="brand-loader-screen flex min-h-dvh w-full items-center justify-center">{content}</div>;
  if (page) return <div className="brand-loader-page flex min-h-[calc(100dvh-5rem)] lg:min-h-dvh w-full items-center justify-center">{content}</div>;
  return loader;
}
