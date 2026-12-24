'use client';

// Клиентский компонент: в приложении страница — общая заготовка, настоящий gameId подставляет AppRouteShell
// уже на клиенте. Серверный вариант рендерился при сборке с заготовкой, не находил игру и отдавал 404
// (чёрный экран с нижним меню вместо погоды и игр). На сайте разметка та же — SSR клиентского компонента.

import Link from "@/app/components/app-link";
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';

import { getOverlayGame } from '../apps-model';
import WeatherContent from '../included/weather/weather-content';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { parseGameDetailsId } from '../game-details-route';
import PublishedGame from './published-game';
import { gameOverlayFrameClass } from './game-overlay-frame';

type AppsOverlayProps = {
  gameId: string;
};

export default function AppsOverlay({ gameId }: AppsOverlayProps) {
  const publishedId = parseGameDetailsId(gameId);
  if (publishedId !== null) {
    return <GameOverlayShell backHref="/apps"><PublishedGame key={publishedId} id={publishedId} /></GameOverlayShell>;
  }

  const game = getOverlayGame(gameId);

  if (!game) {
    notFound();
  }

  if (gameId === 'weather') {
    return (
      <div className="apps-overlay-route no-mobile-nav-padding no-pc-nav-padding min-h-screen w-full relative bg-black">
        <Link
          aria-label="Назад"
          className="glass-panel [--glass-alpha:0.4] [--glass-sat:2] p-1.5 flex items-center group justify-center rounded-full fixed top-3 left-3 cursor-pointer active:scale-95 transition-[var(--glass-filter-transition,backdrop-filter),background-color,scale,transform] ease-[ease] duration-300 border border-zinc-600/30 hover:[--glass-tint:var(--color-zinc-700)] hover:[--glass-alpha:1] h-10 w-10 z-[9999]"
          href={game.backHref || '/'}
        >
          <Icon name="IC-chevron-left" className="w-6 h-6 fill-white inline shrink-0" />
        </Link>
        <WeatherContent />
      </div>
    );
  }

  return (
    <GameOverlayShell backHref={game.backHref}>
      <iframe
        allow="fullscreen; gamepad; autoplay; clipboard-read; clipboard-write"
        className={gameOverlayFrameClass}
        src={game.src}
        title={game.name}
      />
    </GameOverlayShell>
  );
}

function GameOverlayShell({ backHref, children }: { backHref: string; children: ReactNode }) {
  return (
    <div className="apps-overlay-route no-mobile-nav-padding no-pc-nav-padding flex h-dvh justify-center overflow-hidden relative bg-black">
      <div className="flex flex-col gap-3 flex-grow items-center w-full md:max-w-screen-2xl">
        <Link
          aria-label="Назад"
          className={`p-1.5 flex items-center group justify-center rounded-full absolute top-3 left-3 cursor-pointer active:scale-95 duration-300 glass-panel [--glass-alpha:0.2] [--glass-sat:2] border border-zinc-600/30 hover:bg-zinc-700 h-8 w-8 z-[9999] ${backHref !== '/' ? 'hover:w-24' : ''}`}
          href={backHref}
        >
          <Icon name="IC-chevron-left" className="w-6 h-6 fill-white inline shrink-0" />
          {backHref !== '/' && (
            <AppImage
              width={358}
              height={154}
              alt="Zynt"
              className="group-hover:ml-1.5 shrink-0 w-0 group-hover:w-16 transition-[margin,opacity,width] ease-[ease] duration-300"
              src="/img/logos/zynt.svg"
            />
          )}
        </Link>
        {children}
      </div>
    </div>
  );
}
