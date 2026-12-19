'use client';

import { useId, useLayoutEffect, useRef } from 'react';
import { useDragScroll } from '../../hooks/useDragScroll';
import { cn } from '../../lib/cn';
import { WavePickIcon, WavePickIconDefs } from './wave-pick-icons';
import { loopWavePickOffset, matchesWavePick, WAVE_PICKS, type WavePick } from './wave-picks';
import type { PulseWavePrefs } from './wave-utils';

export function wavePickWidth(pick: WavePick) {
  return pick.kind === 'genre' && pick.value === 'Russian Rap' ? 'w-28 lg:w-32' : 'w-24 lg:w-28';
}

function centerPick(reel: HTMLDivElement, item: Element, behavior: ScrollBehavior) {
  const rail = reel.getBoundingClientRect();
  const bounds = item.getBoundingClientRect();
  const offset = (bounds.left + bounds.right - rail.left - rail.right) / 2;
  if (Math.abs(offset) > 1) reel.scrollBy({ left: offset, behavior });
}

export default function WavePickReel({ wave, busy, onPick, title, pickName }: {
  wave: PulseWavePrefs;
  busy: boolean;
  onPick: (pick: WavePick) => void;
  title: string;
  pickName: (pick: WavePick) => string;
}) {
  const iconPrefix = useId();
  const reelRef = useDragScroll({ speed: 1.24 });
  const primaryRef = useRef<HTMLDivElement>(null);
  const pickedByClickRef = useRef(-1);
  const selectedIndex = WAVE_PICKS.findIndex((pick) => matchesWavePick(wave, pick));

  useLayoutEffect(() => {
    const reel = reelRef.current;
    const primary = primaryRef.current;
    if (!reel || !primary) return;
    let cycleWidth = 0;
    let viewportWidth = 0;
    let primaryCenters: number[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const arrange = () => {
      const nextWidth = primary.getBoundingClientRect().width;
      const nextViewport = reel.clientWidth;
      if (!nextWidth || !nextViewport || (nextWidth === cycleWidth && nextViewport === viewportWidth)) return;

      const children = Array.from(primary.children);
      const activeIndex = children.findIndex((item) => item.getAttribute('aria-pressed') === 'true');
      const active = children[activeIndex];
      const position = reel.scrollLeft;
      const left = reel.getBoundingClientRect().left;
      const nextCenters = children.map((item) => {
        const rect = item.getBoundingClientRect();
        return position + (rect.left + rect.right) / 2 - left;
      });
      if (cycleWidth) {
        const oldCenter = loopWavePickOffset(position + viewportWidth / 2, cycleWidth);
        const activeCenter = primaryCenters[activeIndex];
        if (active && Math.abs(oldCenter - activeCenter) <= 2) {
          centerPick(reel, active, 'instant');
        } else {
          // Keep the part of the reel the user was browsing when the viewport changes.
          const progress = (oldCenter - cycleWidth) / cycleWidth;
          reel.scrollLeft = nextWidth * (1 + progress) - nextViewport / 2;
        }
      } else {
        reel.scrollLeft = nextWidth;
        if (active) centerPick(reel, active, 'instant');
      }
      cycleWidth = nextWidth;
      viewportWidth = nextViewport;
      primaryCenters = nextCenters;
    };
    const rebase = () => {
      if (!cycleWidth || reel.classList.contains('dragging')) return;
      const half = reel.clientWidth / 2;
      // Anchor the seam to the viewport center so even the first item can stay centered in the middle copy.
      reel.scrollLeft = loopWavePickOffset(reel.scrollLeft + half, cycleWidth) - half;
    };
    const settle = () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(rebase, 140);
    };
    arrange();
    const observer = new ResizeObserver(arrange);
    observer.observe(primary);
    observer.observe(reel);
    reel.addEventListener('scroll', settle, { passive: true });
    document.addEventListener('mouseup', settle);
    return () => {
      observer.disconnect();
      reel.removeEventListener('scroll', settle);
      document.removeEventListener('mouseup', settle);
      if (timer !== null) clearTimeout(timer);
    };
  }, [reelRef]);

  useLayoutEffect(() => {
    const clicked = pickedByClickRef.current === selectedIndex;
    pickedByClickRef.current = -1;
    const reel = reelRef.current;
    const selected = primaryRef.current?.children[selectedIndex];
    // On a click, keep the smooth scroll to the specific copy the user clicked.
    if (!clicked && reel && selected) centerPick(reel, selected, 'instant');
  }, [reelRef, selectedIndex]);

  const activate = (item: HTMLButtonElement, pick: WavePick, index: number) => {
    const reel = reelRef.current;
    if (reel) {
      pickedByClickRef.current = index === selectedIndex ? -1 : index;
      centerPick(reel, item, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
    }
    onPick(pick);
  };

  return (
    <div
      ref={reelRef}
      role="group"
      aria-label={title}
      tabIndex={0}
      className="viewport dragscroll relative z-10 flex w-full min-w-0 overflow-x-auto overscroll-x-contain pt-6 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:cursor-grab lg:[mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]"
    >
      <WavePickIconDefs prefix={iconPrefix} />
      {[-1, 0, 1].map((copy) => (
        <div key={copy} ref={copy === 0 ? primaryRef : undefined} aria-hidden={copy === 0 ? undefined : true} className="flex shrink-0 gap-3 pr-3 lg:gap-6 lg:pr-6">
          {WAVE_PICKS.map((pick, index) => {
            const selected = index === selectedIndex;
            return (
              <button
                key={`${pick.kind}:${pick.value}`}
                type="button"
                tabIndex={copy === 0 ? undefined : -1}
                aria-pressed={selected}
                disabled={busy}
                onClick={(event) => activate(event.currentTarget, pick, index)}
                className={cn('flex shrink-0 cursor-pointer flex-col items-center justify-start gap-1.5 text-center duration-300 active:scale-95 disabled:cursor-wait motion-reduce:transition-none', wavePickWidth(pick), selected ? 'text-white' : 'text-white/75 hover:text-white')}
              >
                <WavePickIcon pick={pick} selected={selected} prefix={iconPrefix} />
                <span className={cn('text-sm leading-tight lg:text-[15px]', pick.kind === 'genre' && pick.value === 'Russian Rap' ? 'whitespace-nowrap' : 'line-clamp-2', selected ? 'font-bold' : 'font-normal')}>{pickName(pick)}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
