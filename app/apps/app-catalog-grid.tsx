import Link from "@/app/components/app-link";
import type { ReactNode } from 'react';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { toBooleanFlag, type LegacyAppSummary } from './apps-model';
import { gameDetailsHref } from './game-details-route';

type CatalogGame = Pick<LegacyAppSummary, 'id' | 'name'> & Partial<Pick<LegacyAppSummary, 'cover' | 'desk' | 'red_chois'>>;
const cardFrame = 'border border-zinc-600/30 w-full rounded-3xl overflow-hidden relative';
const cardClass = `${cardFrame} group bg-zinc-900/20 hover:bg-zinc-900 hover:-translate-y-1 active:scale-95 duration-300 cursor-pointer text-left`;
const posterClass = 'aspect-[611/785] w-full rounded-3xl';

export const appCatalogGridClass = 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 w-full px-3 lg:px-0 max-w-screen-2xl';
export const appCatalogCompactGridClass = 'grid grid-cols-4 md:grid-cols-6 lg:grid-cols-10 gap-3 w-full px-3 lg:px-0 max-w-screen-2xl';

export function AppCatalogHeading({ id, children, touchChrome = false }: { id?: string; children: ReactNode; touchChrome?: boolean }) {
  return (
    <h2 id={id} data-zynt-touch-chrome={touchChrome || undefined} className="text-2xl lg:text-3xl xl:text-4xl w-full max-w-screen-2xl font-black px-3 lg:px-0">
      {children}
    </h2>
  );
}

export function AppCatalogGridSkeleton({ compact = false, count = 10 }: { compact?: boolean; count?: number }) {
  return (
    <div aria-busy="true" className={compact ? appCatalogCompactGridClass : appCatalogGridClass}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className={`${cardFrame} ${posterClass} bg-zinc-800 motion-safe:animate-pulse`} />
      ))}
    </div>
  );
}

export function AppCatalogGrid({ apps, compact = false, onOpen }: {
  apps: readonly CatalogGame[];
  compact?: boolean;
  onOpen?: (id: CatalogGame['id']) => void;
}) {
  return (
    <div className={compact ? appCatalogCompactGridClass : appCatalogGridClass}>
      {apps.map(app => {
        const href = gameDetailsHref(app.id);
        const card = (
          <>
            {app.cover
              ? <AppImage width={611} height={785} sizes={compact ? '(max-width: 768px) 25vw, 128px' : '(max-width: 768px) 50vw, 256px'} alt="" className={`${posterClass} object-cover`} src={app.cover} />
              : <div className={`${posterClass} flex items-center justify-center bg-zinc-800`}><Icon name="IC-app-gamepad" className={compact ? 'size-8 fill-zinc-400' : 'size-12 fill-zinc-400'} /></div>}
            <div className={`glass-panel [--glass-blur:0px] group-hover:[--glass-blur:12px] group-focus-visible:[--glass-blur:12px] absolute inset-0 flex scale-0 flex-col rounded-3xl opacity-0 transition-[var(--glass-filter-transition,backdrop-filter),background-color,opacity,scale,transform] ease-[ease] duration-300 group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100${compact ? ' items-center justify-center p-2 text-center' : ''}`}>
              {compact ? (
                <span className="line-clamp-3 break-words text-sm font-bold leading-tight text-white">{app.name}</span>
              ) : (
                <>
                  <span className="shrink-0 break-words pt-3 pr-8 pl-3 text-2xl font-bold text-white">{app.name}</span>
                  {app.desk ? (
                    <div className="relative flex h-full overflow-hidden rounded-3xl p-3">
                      <span className="text-lg text-zinc-200">{app.desk}</span>
                      <div className="absolute inset-0 rounded-3xl bg-gradient-to-b from-transparent via-transparent to-zinc-900" />
                    </div>
                  ) : null}
                  {toBooleanFlag(app.red_chois) ? (
                    <div className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-zinc-700 p-1">
                      <Icon name="IC-app-star" className="size-5 fill-white" />
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </>
        );
        return onOpen ? (
          <button key={String(app.id)} type="button" className={cardClass} aria-label={app.name} data-zynt-touch-chrome onClick={() => onOpen(app.id)}>{card}</button>
        ) : href ? (
          <Link key={String(app.id)} href={href} className={cardClass} aria-label={app.name} data-zynt-touch-chrome>{card}</Link>
        ) : null;
      })}
    </div>
  );
}
