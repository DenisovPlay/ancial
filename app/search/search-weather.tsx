'use client';

import Link from "@/app/components/app-link";
import { useMemo, useSyncExternalStore } from 'react';

import { isDayTime } from '../apps/included/weather/weather-model';
import AnimatedWeatherIcon, { detectWeatherIconKind } from '../components/animated-weather-icon';
import { readCachedWeather, readLastCity, readWeatherBackup } from '../lib/home-info-cache';

type Lang = Record<string, string> | null | undefined;

const subscribeNothing = () => () => {};

/** Погода из localStorage (кэш главной): строкой, чтобы снимок был стабилен между рендерами; на сервере — пусто. */
function readSnapshot(): string {
  try {
    const city = readLastCity() ?? '';
    const data = (city ? readCachedWeather(city) : null) ?? readWeatherBackup();
    return JSON.stringify({ city: data?.city || city, day: isDayTime(), temp: data?.temp ?? null, weather: data?.weather ?? '' });
  } catch {
    return '';
  }
}

/** Виджет «Погода» над выдачей на запрос «погода»: данные из кэша главной (если есть) и кнопка в приложение. */
export default function SearchWeather({ lang }: { lang: Lang }) {
  const snapshot = useSyncExternalStore(subscribeNothing, readSnapshot, () => '');
  const data = useMemo(() => {
    if (!snapshot) return null;
    try {
      return JSON.parse(snapshot) as { city: string; day: boolean; temp: number | null; weather: string };
    } catch {
      return null;
    }
  }, [snapshot]);

  const hasTemp = data?.temp !== null && data?.temp !== undefined;
  const kind = detectWeatherIconKind(data?.weather);
  const description = data?.weather ? data.weather.charAt(0).toUpperCase() + data.weather.slice(1) : '';

  return (
    <section className="flex w-full items-center gap-3 rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3">
      <AnimatedWeatherIcon day={data?.day ?? true} kind={hasTemp ? kind : 'default'} className="h-14 w-14 lg:h-16 lg:w-16" />
      <div className="flex min-w-0 flex-1 flex-col">
        {data?.city ? <span className="truncate text-sm text-zinc-400 lg:text-base">{data.city}</span> : null}
        {hasTemp ? (
          <>
            <span className="text-3xl font-black leading-none text-white lg:text-4xl">{`${data?.temp}°C`}</span>
            {description ? <span className="truncate text-sm text-zinc-300 lg:text-base">{description}</span> : null}
          </>
        ) : (
          <span className="text-sm text-zinc-300 lg:text-lg">{lang?.search_weather_hint || 'Прогноз на сегодня и ближайшие дни'}</span>
        )}
      </div>
      <Link
        href="/apps/overlay/weather"
        className="shrink-0 cursor-pointer rounded-full border border-zinc-600/30 bg-zinc-700 px-4 py-2 text-sm font-semibold text-white transition-[background-color,font-size,line-height,padding,scale,transform] ease-[ease] duration-300 hover:bg-zinc-600 lg:px-5 lg:text-base active:scale-95"
      >
        {lang?.search_weather_open || 'Открыть'}
      </Link>
    </section>
  );
}
