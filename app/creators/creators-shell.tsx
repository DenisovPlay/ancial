'use client';

import React, { useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { goBackOr } from '../lib/go-back';
import { useDragScroll } from '../hooks/useDragScroll';
import { cn } from '../lib/cn';
import AppImage from '../components/app-image';
import Icon from '../components/svg-icon';
import { Dropdown, DropdownItem } from '../components/navigation';
import { isCreatorsNavItemActive, isCreatorsNavTabActive, type CreatorsNavTab } from './creators-navigation';

const tabAccents = {
  music: {
    icon: 'text-purple-400',
    active: 'border-purple-400/40 bg-purple-400/15 text-purple-200 shadow',
    inactive: 'border-zinc-600/30 bg-zinc-900/20 text-zinc-300 hover:border-purple-400/40 hover:bg-purple-400/10 hover:text-purple-100',
  },
  games: {
    icon: 'text-lime-400',
    active: 'border-lime-400/40 bg-lime-400/15 text-lime-200 shadow',
    inactive: 'border-zinc-600/30 bg-zinc-900/20 text-zinc-300 hover:border-lime-400/40 hover:bg-lime-400/10 hover:text-lime-100',
  },
  oauth: {
    icon: 'text-blue-400',
    active: 'border-blue-400/40 bg-blue-400/15 text-blue-200 shadow',
    inactive: 'border-zinc-600/30 bg-zinc-900/20 text-zinc-300 hover:border-blue-400/40 hover:bg-blue-400/10 hover:text-blue-100',
  },
  support: {
    icon: 'text-sky-400',
    active: 'border-sky-400/40 bg-sky-400/15 text-sky-200 shadow',
    inactive: 'border-zinc-600/30 bg-zinc-900/20 text-zinc-300 hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-sky-100',
  },
} as const;

type CreatorsShellProps = {
  backHref: string;
  backLabel: string;
  action: React.ReactNode;
  tabs: readonly CreatorsNavTab[];
  children: React.ReactNode;
};

export default function CreatorsShell({ backHref, backLabel, action, tabs, children }: CreatorsShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const navScrollRef = useDragScroll({ speed: 2 });
  const leftGradRef = useRef<HTMLDivElement | null>(null);
  const rightGradRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;

    const updateGradients = () => {
      const canScrollLeft = el.scrollLeft > 4;
      const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      if (leftGradRef.current) {
        leftGradRef.current.style.opacity = canScrollLeft ? '1' : '0';
      }
      if (rightGradRef.current) {
        rightGradRef.current.style.opacity = canScrollRight ? '1' : '0';
      }
    };

    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateGradients();
      });
    };

    updateGradients();

    el.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleUpdate) : null;
    ro?.observe(el);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      ro?.disconnect();
    };
  }, [navScrollRef]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const container = navScrollRef.current;
      const activeButton = container?.querySelector<HTMLElement>('[data-topic-active="true"]');

      if (!container || !activeButton) return;

      const scrollLeft =
        container.scrollLeft + activeButton.getBoundingClientRect().left - container.getBoundingClientRect().left
        - (container.clientWidth - activeButton.offsetWidth) / 2;

      container.scrollTo({
        left: scrollLeft,
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [pathname, navScrollRef]);

  return (
    <div className="flex flex-col justify-start items-center gap-3 pb-24 duration-300 min-h-screen">
      <div
        className="w-full flex items-center justify-center bg-gradient-to-b from-black via-black/90 to-transparent pt-3"
        style={{ zIndex: 20 }}
      >
        <div className="w-full max-w-screen-2xl px-3 lg:px-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => goBackOr(router, backHref)}
              aria-label={backLabel}
              className="flex items-center gap-3 hover:opacity-80 duration-300 cursor-pointer active:scale-95"
            >
              <Icon name="IC-chevron-left" className="inline w-8 h-8 fill-white shrink-0" />
              <AppImage width={166} height={28} src="/img/logos/creators.svg" alt="Creators" className="h-6 w-auto sm:h-7 object-contain shrink-0" />
            </button>
          </div>

          {action}
        </div>
      </div>

      <div className="flex flex-col w-full gap-3 duration-300 max-w-screen-2xl">
        <nav aria-label="Creators" className="w-full sticky top-0 py-3 -my-3 bg-gradient-to-b from-black via-black/90 to-transparent z-40 flex items-center">
          <div
            ref={leftGradRef}
            className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 hidden w-16 bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity duration-300 lg:block"
          />
          <div
            ref={rightGradRef}
            className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 hidden w-16 bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity duration-300 lg:block"
          />
          <div
            ref={navScrollRef}
            className="drag-scroll overflow-x-auto viewport px-3 lg:px-0 w-full flex flex-nowrap gap-3"
          >
            {tabs.map((tab) => {
              const isActive = isCreatorsNavTabActive(tab, pathname);
              const accent = tab.accent ? tabAccents[tab.accent] : null;
              const tabClass = cn(
                'glass-panel [--glass-alpha:0] [--glass-sat:2] text-lg px-3 py-2 cursor-pointer shrink-0 flex items-center justify-center gap-2 border active:scale-95 duration-300 rounded-full',
                isActive
                  ? (accent?.active ?? 'border-zinc-600/30 bg-zinc-700/80 text-white shadow')
                  : (accent?.inactive ?? 'border-zinc-600/30 bg-zinc-900/20 text-zinc-300 hover:bg-zinc-700 hover:text-white'),
              );
              const label = (
                <>
                  <Icon name={tab.icon} className={cn('h-5 w-5 shrink-0 fill-current', accent?.icon)} />
                  {tab.label}
                </>
              );
              if ('items' in tab) {
                return (
                  <div key={tab.id} className="shrink-0" data-topic-active={isActive ? 'true' : 'false'}>
                    <Dropdown
                      position="bottom"
                      portal
                      width="auto"
                      triggerSize="sm"
                      triggerAriaLabel={tab.label}
                      triggerClassName={cn('!h-auto !w-auto !rounded-full [&[aria-expanded=true]_svg:last-child]:rotate-180', tabClass)}
                      triggerNode={<>{label}<Icon name="IC-chevron-down" className="h-4 w-4 shrink-0 fill-current transition-transform duration-300 motion-reduce:transition-none" /></>}
                    >
                      {tab.items.map(item => (
                        <DropdownItem key={item.href} href={item.href} icon={item.icon} active={isCreatorsNavItemActive(item, pathname)}>
                          {item.label}
                        </DropdownItem>
                      ))}
                    </Dropdown>
                  </div>
                );
              }
              return (
                <Link key={tab.href} href={tab.href} aria-current={isActive ? 'page' : undefined}
                  data-topic-active={isActive ? 'true' : 'false'} className={tabClass}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="px-3 lg:px-0 w-full flex flex-col gap-3">
          {children}
        </div>
      </div>
    </div>
  );
}
