import Link from 'next/link';
import AppImage from '../components/app-image';
import { SkeletonRows } from '../components/skeletons';
import Icon from '../components/svg-icon';
import type { GameAchievement } from './game-achievements-model';
import { gameDetailsHref } from './game-details-route';

const achievementCardClass = 'rounded-3xl border border-zinc-600/30 bg-zinc-900 p-3';

export function GameAchievementsSkeleton() {
  return <SkeletonRows rows={3} media="square" rowClassName={achievementCardClass} />;
}

export default function GameAchievementsList({ achievements }: { achievements: readonly GameAchievement[] }) {
  return (
    <ul className="flex min-w-0 flex-col gap-3">
      {achievements.map(item => {
        const href = gameDetailsHref(item.appId);
        if (!href) return null;
        return (
          <li key={`${item.appId}:${item.key}`}>
            <Link href={href} prefetch={false} className={`flex min-w-0 items-center gap-3 duration-300 hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-purple-400 ${achievementCardClass}`}>
              {item.gameCover ? <AppImage src={item.gameCover} width={48} height={48} alt="" className="h-12 w-12 shrink-0 rounded-3xl object-cover" loading="lazy" />
                : <Icon name="IC-app-star" className="h-8 w-8 shrink-0 fill-purple-300" />}
              <div className="flex min-w-0 flex-col">
                <span className="break-words text-sm font-semibold text-white">{item.title}</span>
                <span className="break-words text-xs text-purple-300">{item.gameTitle}</span>
                {item.description ? <span className="mt-3 break-words text-sm text-zinc-400">{item.description}</span> : null}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
