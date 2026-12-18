import Link from 'next/link';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import type { GameAchievement } from './game-achievements-model';
import { gameDetailsHref } from './game-details-route';

const cardClass = 'flex min-w-0 gap-3 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900';
const posterClass = 'w-24 shrink-0 self-stretch bg-zinc-800 sm:w-28';
const posterRatio = 'aspect-[611/785] w-full';
const textClass = 'flex min-w-0 flex-1 flex-col justify-center gap-3 p-3 pl-0';

export function GameAchievementsSkeleton() {
  return (
    <div aria-busy="true" className="flex min-w-0 flex-col gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} aria-hidden="true" data-achievement-skeleton className={cardClass}>
          <div className={posterClass}><div className={posterRatio} /></div>
          <div className={textClass}>
            <div className="h-5 w-1/2 rounded-full bg-zinc-800 motion-safe:animate-pulse" />
            <div className="h-4 w-3/4 rounded-full bg-zinc-800 motion-safe:animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function GameAchievementsList({ achievements, shelf = false }: {
  achievements: readonly GameAchievement[];
  shelf?: boolean;
}) {
  return (
    <ul className={`flex min-w-0 gap-3 ${shelf ? 'flex-nowrap' : 'flex-col'}`}>
      {achievements.map(item => {
        const href = gameDetailsHref(item.appId);
        if (!href) return null;
        return (
          <li key={`${item.appId}:${item.key}`} className={shelf ? 'flex w-[clamp(16rem,76vw,21rem)] shrink-0' : 'min-w-0'}>
            <Link href={href} prefetch={false} aria-label={`${item.title} · ${item.gameTitle}`}
              className={`${cardClass} w-full text-left duration-300 hover:bg-zinc-800 focus-visible:outline-none focus-visible:bg-zinc-800 focus-visible:underline active:scale-95`}>
              <span className={`relative block ${posterClass}`} aria-hidden="true">
                <span className={`block ${posterRatio}`} />
                {item.gameCover ? (
                  <AppImage src={item.gameCover} width={611} height={785} alt="" sizes="112px"
                    className="absolute inset-0 block size-full object-cover" loading="lazy" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Icon name="IC-app-star" className="size-8 fill-zinc-400" />
                  </span>
                )}
              </span>
              <span className={textClass}>
                <span className="break-words text-base font-semibold text-white sm:text-lg">{item.title}</span>
                {item.description ? <span className="break-words text-sm text-zinc-400">{item.description}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
