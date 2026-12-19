'use client';

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { m, useMotionTemplate, useMotionValue } from 'framer-motion';

import Icon from '../../components/svg-icon';
import { NavItem } from '../../components/navigation';
import { usePulsePlayerOptional } from '../../context/PulsePlayerContext';
import { cn } from '../../lib/cn';
import { useAppearanceMotion } from '../../lib/use-appearance';
import { PULSE_COVER_IMAGE_SIZES, PulseCoverImage } from '../pulse-image';
import { getPlayerTrackArtwork } from './player-utils';
import { usePulseTint } from './use-pulse-tint';

/** Обложка с перетеканием: новая проявляется поверх старой за 500 мс (как смена цвета пилюли), старая убирается после. */
function RailCover({ src }: { src: string }) {
  const [layers, setLayers] = useState<string[]>(src ? [src] : []);
  if (src && layers[layers.length - 1] !== src) setLayers([...layers.slice(-1), src]);
  useEffect(() => {
    if (layers.length < 2) return;
    const timer = window.setTimeout(() => setLayers((prev) => prev.slice(-1)), 550);
    return () => window.clearTimeout(timer);
  }, [layers]);
  return (
    <>
      {layers.map((layer) => (
        <span key={layer} className="absolute inset-0 transition-opacity duration-500 ease-out starting:opacity-0">
          <PulseCoverImage alt="" className="rounded-full" sizes={PULSE_COVER_IMAGE_SIZES.miniPlayer} src={layer} />
        </span>
      ))}
    </>
  );
}

/** Кнопка, которая плавно схлопывается по высоте (grid 0fr↔1fr), а не пропадает рывком. */
function RailSlot({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div
      aria-hidden={!open}
      className={cn(
        'grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
        open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none -my-0.5 grid-rows-[0fr] opacity-0',
      )}
    >
      {/* Обрезка — только пока кнопка схлопнута: открытой не мешает «желе»/магниту NavItem выходить за круг. */}
      <div className={cn('min-h-0', open ? 'overflow-visible' : 'overflow-hidden')}>{children}</div>
    </div>
  );
}

/** ПК: вертикальный мини-плеер под навигацией. Кнопки — те же NavItem (магнит, блик, «желе» по настройке «Анимации»). */
export function PulsePlayerRail({ top, active }: { top: number; active: boolean }) {
  const player = usePulsePlayerOptional();
  const currentTrackObj = player?.currentTrackObj ?? null;
  const isOpen = player?.isOpen ?? false;
  const isPlaying = player?.isPlaying ?? false;
  const mode = player?.mode ?? 'mini';
  const setMode = player?.setMode;
  const togglePlay = player?.togglePlay;
  const artwork = currentTrackObj ? getPlayerTrackArtwork(currentTrackObj) : '';
  const tint = usePulseTint(artwork, currentTrackObj?.mood);
  // Высота окна: 4 кнопки 56px + зазоры ≈ 244px, без «назад/вперёд» ≈ 124px. Не влезает и так — плеер снизу.
  const [viewportH, setViewportH] = useState(0);
  useEffect(() => {
    const update = () => setViewportH(window.innerHeight);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const room = viewportH - top - 12;
  const full = room >= 244;
  const fits = room >= 124;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-pulse-rail-off', viewportH > 0 && !fits);
  }, [fits, viewportH]);
  const visible = Boolean(isOpen && currentTrackObj && mode !== 'full' && top > 0 && active && fits);

  // Блик по пилюле — как у пилюли навигации.
  const responsive = useAppearanceMotion().nav;
  const ref = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);
  const sheen = useMotionTemplate`radial-gradient(130px circle at ${mouseX}px ${mouseY}px, rgba(255, 255, 255, 0.12), rgba(255, 255, 255, 0.01) 50%, transparent 80%)`;
  const onMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!responsive || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    mouseX.set(event.clientX - rect.left);
    mouseY.set(event.clientY - rect.top);
  };
  const onLeave = () => {
    mouseX.set(-200);
    mouseY.set(-200);
  };

  return (
    <div
      ref={ref}
      onMouseMove={responsive ? onMove : undefined}
      onMouseLeave={responsive ? onLeave : undefined}
      className={cn(
        // Выезжает из-под пилюли навигации (она выше по z) и уходит под неё же.
        'pulse-player-mini-host fixed left-3 z-[49] hidden origin-top flex-col items-center gap-1 rounded-full border border-zinc-600/30 p-1 transition-[translate,scale,opacity] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none lg:flex',
        visible ? 'translate-y-0 scale-100 opacity-100 duration-500' : 'pointer-events-none -translate-y-[calc(100%_+_12px)] scale-90 opacity-0 duration-300',
      )}
      style={{ top }}
    >
      <div className="glass-nav absolute inset-0 z-[-1] rounded-full" />
      <span className="pointer-events-none absolute inset-0 z-[-1] rounded-full opacity-50 transition-colors ease-[ease] duration-500" style={{ backgroundColor: tint ?? 'transparent' }} />
      {responsive ? <m.div className="pointer-events-none absolute inset-0 z-0 rounded-full opacity-80" style={{ background: sheen }} /> : null}

      <NavItem
        onClick={() => setMode?.('full')}
        isActive={false}
        content={(
          <span className="group/cover relative block h-full w-full overflow-hidden rounded-full">
            <RailCover src={artwork} />
            <span className="absolute inset-0 z-10 flex items-center justify-center bg-zinc-900/80 opacity-0 transition-[background-color,opacity] ease-[ease] duration-300 group-hover/cover:opacity-100">
              <Icon name="IC-full-mode" className="h-6 w-6 fill-white" />
            </span>
          </span>
        )}
      />
      <RailSlot open={full}><NavItem onClick={() => window.prevplaylisttrack?.()} icon="IC-moveback" isActive={false} /></RailSlot>
      <NavItem
        onClick={() => togglePlay?.()}
        icon={isPlaying ? 'IC-pause' : 'IC-play'}
        isActive
        style={tint ? ({ '--nav-active-bg': `color-mix(in srgb, ${tint} 70%, rgb(39 39 42))` } as CSSProperties) : undefined}
      />
      <RailSlot open={full}><NavItem onClick={() => window.nextplaylisttrack?.()} icon="IC-moveforward" isActive={false} /></RailSlot>
    </div>
  );
}
