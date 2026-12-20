import Link from "@/app/components/app-link";
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import type { GameAchievement } from './game-achievements-model';
import { gameDetailsHref } from './game-details-route';

const cardClass = 'flex min-w-0 gap-3 overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-900';
const posterClass = 'w-24 shrink-0 self-stretch bg-zinc-800 sm:w-28';
const posterRatio = 'aspect-[611/785] w-full';
const textClass = 'flex min-w-0 flex-1 flex-col justify-center p-3 pl-0';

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

export default function GameAchievementsList({ achievements, variant = 'library', onOpen }: {
  achievements: readonly GameAchievement[];
  variant?: 'library' | 'profile-preview' | 'profile-list';
  onOpen?: () => void;
}) {
  const preview = variant === 'profile-preview';
  const compact = variant === 'profile-list';
  const coverWidth = preview ? 36 : compact ? 44 : 112;
  return (
    <ul className={`flex min-w-0 gap-3 ${preview ? 'flex-nowrap' : 'flex-col'}`}>
      {achievements.map(item => {
        const href = gameDetailsHref(item.appId);
        if (!href) return null;
        const label = `${item.title} · ${item.gameTitle}`;
        const content = (
          <>
            <span className={`relative block ${preview ? 'aspect-[611/785] w-9 bg-zinc-800' : compact ? 'w-11 shrink-0 self-stretch bg-zinc-800' : posterClass}`} aria-hidden="true">
              {!preview && <span className={`block ${posterRatio}`} />}
              {item.gameCover ? (
                <AppImage src={item.gameCover} width={611} height={785} alt="" sizes={`${coverWidth}px`}
                  className={`absolute inset-0 block size-full object-cover ${preview ? 'transition-opacity duration-300 group-hover:opacity-80 group-focus-visible:opacity-70' : ''}`} loading="lazy" />
              ) : (
                <span className={`absolute inset-0 flex items-center justify-center ${preview ? 'duration-300 group-focus-visible:bg-zinc-700' : ''}`}>
                  <Icon name="IC-app-star" className={`${preview || compact ? 'size-5' : 'size-8'} fill-zinc-400`} />
                </span>
              )}
            </span>
            {!preview && (
              <span className={compact ? 'flex min-w-0 flex-1 flex-col justify-center pr-3' : textClass}>
                <span className="break-words text-base font-semibold text-white sm:text-lg">{item.title}</span>
                {item.description ? <span className="break-words text-sm text-zinc-400">{item.description}</span> : null}
              </span>
            )}
          </>
        );
        return (
          <li key={`${item.appId}:${item.key}`} className={preview ? 'shrink-0' : 'min-w-0'}>
            {preview ? (
              <button type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={label}
                className="group block cursor-pointer overflow-hidden rounded-2xl transition-[outline-color,scale,transform] ease-[ease] duration-300 focus-visible:outline-none active:scale-95">
                {content}
              </button>
            ) : (
              <Link href={href} prefetch={false} aria-label={label}
                className={`${cardClass} w-full text-left duration-300 hover:bg-zinc-800 focus-visible:outline-none focus-visible:bg-zinc-800 focus-visible:underline active:scale-95`}>
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
