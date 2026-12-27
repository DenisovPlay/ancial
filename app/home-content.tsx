'use client';

import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { m } from 'framer-motion';
import Link from "@/app/components/app-link";
import Image from 'next/image';
import { useAuth } from './context/AuthContext';
import { sanitizeUserHtml } from './lib/sanitize-html';
import { classifySearchInput, searchHref } from './lib/search-query';
import {
  readCachedCurrency,
  readCachedWeather,
  readLastCity,
  writeLastCity,
  readWeatherBackup,
  writeWeatherBackup,
  readCurrencyBackup,
  writeCurrencyBackup,
  type HomeCurrencyCacheData,
  type HomeWeatherCacheData,
  writeCachedCurrency,
  writeCachedWeather,
} from './lib/home-info-cache';
import { safeFetchJson } from './lib/safe-fetch-json';
import SearchBox from './components/search-box';
import { seasonFor } from './components/home-doodle/calendar';
import { useHomeDay } from './components/home-doodle/use-home-day';
import HomeDoodle from './components/home-doodle/home-doodle';
import AnimatedRate from './components/animated-rate';
import AnimatedWeatherIcon, { detectWeatherIconKind } from './components/animated-weather-icon';
import { isDayTime } from './apps/included/weather/weather-model';
import WeatherMarkerOnboarding from './components/weather-marker-onboarding';
import Icon from './components/svg-icon';
import SearchContent from './search/search-content';

interface HomeApiResponse<T> {
  success: boolean;
  data: T | null;
}

interface LocationData {
  city: string | null;
}

// Совпадает с Tailwind lg: на узком экране отображается только статичный фон.
const HOME_VIDEO_QUERY = '(min-width: 64rem)';

function subscribeHomeVideo(onChange: () => void) {
  const query = window.matchMedia(HOME_VIDEO_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function readHomeVideoViewport() {
  return window.matchMedia(HOME_VIDEO_QUERY).matches;
}

// Мобильные фото под Unsplash License. Летний фон остаётся прежним.
const mobileBackgrounds = {
  winter: '/img/backgrounds/home-winter.webp', // Alexandra, https://unsplash.com/photos/Jl0SA1Axyrw
  spring: '/img/backgrounds/home-spring.webp', // @andyadcon, https://unsplash.com/photos/Nckk1H_yrOY
  summer: '/img/backgrounds/bg.webp',
  autumn: '/img/backgrounds/home-autumn.webp', // Volodymyr Leush, https://unsplash.com/photos/t3TV-MCWUZo
};

function HomeBackground({ day }: { day: number | null }) {
  // До определения ширины не скачиваем MP4 и не создаём видеоплеер.
  const showVideo = useSyncExternalStore(subscribeHomeVideo, readHomeVideoViewport, () => false);
  if (showVideo) return <WideHomeBackgroundVideo />;
  if (day === null) return null;
  const season = seasonFor(new Date(day));
  return (
    <Image
      src={mobileBackgrounds[season]}
      style={season === 'summer' ? undefined : {
        maskImage: 'linear-gradient(black 18%, rgb(0 0 0 / 45%) 40%, black 68%)',
      }}
      fill
      unoptimized
      loading="eager"
      alt=""
      className="pointer-events-none absolute inset-0 -z-10 h-full w-full select-none object-cover opacity-40 lg:hidden"
      draggable={false}
    />
  );
}

function WideHomeBackgroundVideo() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let url: string | null = null;

    // Публичный прокси может проигнорировать Range. Для короткого фона
    // скачиваем файл одним GET и даём плееру локальный источник для чтения.
    const loadVideo = async () => {
      const response = await fetch('/img/backgrounds/ygX.mp4', { signal: abort.signal });
      if (response.status !== 200) return;
      const blob = await response.blob();
      if (abort.signal.aborted || !blob.size || blob.type !== 'video/mp4') return;
      url = URL.createObjectURL(blob);
      setSource(url);
    };
    const frame = window.requestAnimationFrame(() => {
      void loadVideo().catch(() => { /* Оставляем статичный фон. */ });
    });

    return () => {
      window.cancelAnimationFrame(frame);
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!source || !video) return;
    // WebKit проверяет свойство muted, а не только HTML-атрибут.
    video.muted = true;
    const syncPlayback = () => {
      if (document.hidden) video.pause();
      else void video.play().catch(() => { /* Ограничение автозапуска: оставляем статичный фон. */ });
    };
    syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
      video.pause();
    };
  }, [source]);

  // Desktop always shows this same scene, even before a video frame is decoded.
  return (
    <div
      aria-hidden="true"
      data-home-desktop-background
      className="pointer-events-none absolute inset-0 -z-10 bg-[url(/img/backgrounds/ygX-poster.webp)] bg-cover bg-center opacity-50"
    >
      {source ? (
        <video
          ref={videoRef}
          id="videobackground"
          data-playing={playing || undefined}
          onPlaying={() => setPlaying(true)}
          onError={() => setPlaying(false)}
          muted
          loop
          playsInline
          className="absolute inset-0 h-full w-full select-none object-cover opacity-0 data-[playing]:opacity-100"
          src={source}
        />
      ) : null}
    </div>
  );
}

export default function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const day = useHomeDay();
  const queryParam = searchParams.get('q') || '';

  const { langCode } = useAuth();

  const [currencies, setCurrencies] = useState<HomeCurrencyCacheData | null>(null);
  const [weather, setWeather] = useState<HomeWeatherCacheData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  // ─── Currency: кэш → показ → фоновое обновление ──────────────────────────
  useEffect(() => {
    // 1. Мгновенно показываем закэшированное
    let cachedCurrency = readCachedCurrency();
    if (!cachedCurrency) {
      try { cachedCurrency = readCurrencyBackup(); } catch { }
    }
    // SWR: мгновенный показ кэша до фоновой перезаливки — сеттлер здесь источник правды.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cachedCurrency) setCurrencies(cachedCurrency);

    // 2. Фоновое обновление (не ждём)
    void (async () => {
      try {
        const res = await safeFetchJson<HomeApiResponse<HomeCurrencyCacheData>>('/api/V2/info/GetCurrency.php');
        if (res?.success && res.data) {
          const ratesData = { usd: res.data.usd, eur: res.data.eur };
          setCurrencies(ratesData);
          writeCachedCurrency(ratesData);
          try { writeCurrencyBackup(ratesData); } catch { }
        }
      } catch (err) {
        console.error('[Currency] Fetch failed', err);
        // Если вообще ничего нет — попробуем бэкап ещё раз
        if (!cachedCurrency) {
          try {
            const backup = readCurrencyBackup();
            if (backup) setCurrencies(backup);
          } catch { }
        }
      }
    })();
  }, []);

  // ─── Weather: кэш → показ → фоновое обновление (полностью независимо от курсов)
  useEffect(() => {
    // 1. Мгновенно показываем из кэша, если есть
    let hadCache = false;
    try {
      const lastCity = readLastCity();
      let cachedWeather: HomeWeatherCacheData | null = null;
      if (lastCity) cachedWeather = readCachedWeather(lastCity);
      if (!cachedWeather) {
        try { cachedWeather = readWeatherBackup(); } catch { }
      }
      if (cachedWeather) {
        // SWR: мгновенный показ кэша до фоновой перезаливки — сеттлер здесь источник правды.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setWeather(cachedWeather);
        hadCache = true;
      }
    } catch { }

    if (!hadCache) setWeatherLoading(true);

    // 2. Фоновое обновление: геолокация + погода (не ждём курсы)
    void (async () => {
      try {
        // Офлайн — только кэш, не идём в сеть
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          if (!hadCache) {
            try {
              const backup = readWeatherBackup();
              if (backup) setWeather(backup);
            } catch { }
          }
          return;
        }

        // Определяем город
        let city = '';
        try {
          const locationRes = await safeFetchJson<HomeApiResponse<LocationData>>('/api/V2/info/GetLocation.php');
          if (locationRes?.success && locationRes.data?.city) {
            city = locationRes.data.city;
            try { writeLastCity(city); } catch { }
          }
        } catch (locationErr) {
          console.error('[Location] Fetch failed', locationErr);
        }

        // Фоллбэк: последний известный город
        if (!city) {
          try { city = readLastCity() ?? ''; } catch { }
        }

        if (!city) {
          // Совсем ничего нет — показываем бэкап
          try {
            const backup = readWeatherBackup();
            if (backup) setWeather(backup);
          } catch { }
          return;
        }

        // Запрашиваем погоду
        const weatherRes = await safeFetchJson<HomeApiResponse<HomeWeatherCacheData>>(
          `/api/V2/info/Weather.php?city=${encodeURIComponent(city)}`
        );
        if (weatherRes?.success && weatherRes.data) {
          const wd = {
            temp: weatherRes.data.temp,
            wfont: weatherRes.data.wfont,
            city: weatherRes.data.city ?? city,
            weather: weatherRes.data.weather ?? null,
          };
          setWeather(wd);
          writeCachedWeather(city, weatherRes.data);
          try { writeWeatherBackup(weatherRes.data); } catch { }
        } else if (!hadCache) {
          try {
            const backup = readWeatherBackup();
            if (backup) setWeather(backup);
          } catch { }
        }
      } catch (err) {
        console.error('[Weather/Location] Process failed', err);
        if (!hadCache) {
          try {
            const backup = readWeatherBackup();
            if (backup) setWeather(backup);
          } catch { }
        }
      } finally {
        setWeatherLoading(false);
      }
    })();
  }, []);


  const handleSearch = (input: string) => {
    const parsed = classifySearchInput(input);
    if (parsed.kind === 'url') {
      window.open(parsed.url, '_blank', 'noopener,noreferrer');
    } else if (parsed.kind === 'query') {
      router.push(searchHref(parsed.query));
    }
  };

  return (
    <div className="home-route relative isolate h-screen min-h-screen max-h-screen h-[100dvh] max-h-[100dvh] min-h-[100dvh] w-full flex flex-col items-center overflow-hidden overscroll-none transition ease-[ease] duration-300">
      {/* 1. Главная (скрыта, пока задан запрос) */}
      <div className={`w-full h-full flex flex-col items-center justify-center p-3 md:p-0 gap-3 absolute inset-0 duration-300 transition-opacity ${queryParam ? 'opacity-0 pointer-events-none z-0' : 'opacity-100 z-10'}`}>
        {/* Backgrounds */}
        <HomeBackground day={day} />

        {/* Общий логотип остаётся на месте до перехода в выдачу. */}
        <m.div
          initial={false}
          animate={{ opacity: queryParam ? 0 : 1, y: queryParam ? -20 : 0 }}
          transition={{ duration: 0.3 }}
          className="-mt-32 w-full max-w-screen-md flex items-center gap-3 relative z-10 select-none"
        >
          <HomeDoodle day={day} active={!queryParam} />
        </m.div>

        {/* Search Input Container */}
        {!queryParam && (
          <m.div layoutId="search-bar" transition={{ type: 'spring', stiffness: 600, damping: 50 }} className="relative flex w-full max-w-screen-md flex-col z-[99999]">
            <SearchBox onSearch={handleSearch} />
          </m.div>
        )}

        {/* Information Widgets below Search */}
        <m.div
          initial={false}
          animate={{ opacity: queryParam ? 0 : 1, y: queryParam ? 20 : 0 }}
          transition={{ duration: 0.3 }}
          className="w-full max-w-screen-md flex items-center gap-3 opacity-80 z-10 text-sm"
        >
          {/* Weather Widget */}
          <WeatherMarkerOnboarding>
            <Link
              suppressHydrationWarning
              href="/apps/overlay/weather"
              className="flex items-center justify-center gap-1.5 cursor-pointer duration-300 active:scale-95 hover:bg-zinc-800/70 hover:px-2 py-0.5 rounded-full border border-transparent hover:border-zinc-600/30 transition-[background-color,border-color,padding,scale,transform]"
            >
              {weatherLoading ? (
                <Icon name="IC-loader" className="w-5 h-5 inline animate-spin fill-zinc-300" />
              ) : weather && weather.weather ? (
                <AnimatedWeatherIcon
                  day={isDayTime()}
                  kind={detectWeatherIconKind(weather.weather)}
                  className="h-6 w-6 animate-fade-in"
                />
              ) : weather && weather.wfont ? (
                <span
                  suppressHydrationWarning
                  className="flex items-center justify-center w-5 h-5 shrink-0 animate-fade-in"
                  dangerouslySetInnerHTML={{ __html: sanitizeUserHtml(weather.wfont) }}
                />
              ) : (
                <Icon name="IC-weather-default" suppressHydrationWarning className="w-5 h-5 fill-white inline animate-fade-in" />
              )}
              <span suppressHydrationWarning className="text-white font-medium">
                {weatherLoading ? '' : (weather?.temp !== null && weather?.temp !== undefined ? `${weather.temp}°C` : '')}
              </span>
            </Link>
          </WeatherMarkerOnboarding>

          {/* Currency Rates Widgets (ru language only) */}
          {langCode === 'ru' && currencies && (
            <>
              {/* USD Widget */}
              <div className="flex items-center justify-center gap-1">
                <Icon name="IC-dollar" className="w-4 h-4 fill-zinc-400 inline" />
                <AnimatedRate value={currencies.usd} className="text-zinc-300 font-medium" />
              </div>

              {/* EUR Widget */}
              <div className="flex items-center justify-center gap-1">
                <Icon name="IC-euro" className="w-4 h-4 fill-zinc-400 inline" />
                <AnimatedRate value={currencies.eur} className="text-zinc-300 font-medium" />
              </div>
            </>
          )}
        </m.div>
      </div>

      {/* 2. Выдача (рисуется поверх, пока задан запрос; шапка с логотипом и строкой — общая с главной по layoutId) */}
      <div className={`w-full h-full overflow-y-auto absolute inset-0 duration-300 transition-opacity ${queryParam ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'}`}>
        {queryParam ? <SearchContent /> : null}
      </div>
    </div>
  );
}
