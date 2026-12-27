'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DOODLE_CATALOG, type DoodleCatalogItem } from '../../components/home-doodle/catalog';
import type { DoodleTheme } from '../../components/home-doodle/calendar';
import { useAuth } from '../../context/AuthContext';
import { useDragScroll } from '../../hooks/useDragScroll';
import { listFilterTabClass } from '../../lib/list-filter-tab';
import { useAppearanceMotion } from '../../lib/use-appearance';

type SeasonFilter = 'all' | DoodleTheme;

function DoodleCard({
  item,
  locale,
  lang,
}: {
  item: DoodleCatalogItem;
  locale: 'ru' | 'en' | 'be';
  lang: Record<string, string> | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { snow } = useAppearanceMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !lang) return undefined;
    let cancelled = false;
    let stop: (() => void) | undefined;
    void import('../../components/home-doodle/player')
      .then(({ playDoodle }) => {
        if (!cancelled) {
          stop = playDoodle(
            canvas,
            { id: item.id, bundle: item.bundle, days: item.days ?? 3 },
            lang,
            snow,
          );
        }
      })
      .catch((error: unknown) => console.error('Doodle gallery player', error));
    return () => {
      cancelled = true;
      stop?.();
      delete canvas.dataset.ready;
    };
  }, [item.bundle, item.days, item.id, lang, snow]);

  const dateText = item.date[locale];

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900">
      <div className="flex w-full items-center justify-center overflow-hidden rounded-3xl bg-zinc-950">
        <canvas
          ref={canvasRef}
          width={720}
          height={267}
          aria-hidden="true"
          className="block aspect-[720/267] w-full"
        />
      </div>
      <div className="mt-3 mb-3 flex flex-col px-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold text-white">{item.title[locale]}</h2>
          {dateText ? <span className="shrink-0 text-xs text-zinc-400">{dateText}</span> : null}
        </div>
        <p className="text-sm text-zinc-300">{item.description[locale]}</p>
      </div>
    </article>
  );
}

export default function DoodlesContent() {
  const { lang, langCode } = useAuth();
  const [season, setSeason] = useState<SeasonFilter>('all');
  const filterScrollRef = useDragScroll({ speed: 2 });

  const locale: 'ru' | 'en' | 'be' = langCode === 'en' ? 'en' : langCode === 'be' ? 'be' : 'ru';

  const items = useMemo(
    () => (season === 'all' ? DOODLE_CATALOG : DOODLE_CATALOG.filter((item) => item.season === season)),
    [season],
  );

  const seasonLabels: Record<SeasonFilter, string> = {
    all: lang?.doodles_filter_all || 'Все',
    winter: lang?.doodles_season_winter || 'Зима',
    spring: lang?.doodles_season_spring || 'Весна',
    summer: lang?.doodles_season_summer || 'Лето',
    autumn: lang?.doodles_season_autumn || 'Осень',
  };

  return (
    <div className="flex w-full flex-col items-center gap-3 pt-3 pb-24 lg:pb-6">
      <div
        ref={filterScrollRef}
        role="tablist"
        aria-label={lang?.doodles || 'Дудлы'}
        className="drag-scroll viewport flex w-full max-w-3xl flex-nowrap overflow-x-auto px-3 lg:px-0"
      >
        <div className="flex flex-shrink-0 flex-row flex-nowrap gap-3">
          {(['all', 'winter', 'spring', 'summer', 'autumn'] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={season === key}
              onClick={() => setSeason(key)}
              className={listFilterTabClass(season === key)}
            >
              {seasonLabels[key]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid w-full max-w-3xl grid-cols-1 gap-3 px-3 sm:grid-cols-2 lg:px-0">
        {items.map((item) => (
          <DoodleCard key={item.id} item={item} locale={locale} lang={lang} />
        ))}
      </div>
    </div>
  );
}
