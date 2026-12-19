'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { cn } from '../../lib/cn';
import { usePulseLayerTint } from '../player/use-pulse-tint';
import { drawWaveLiquid } from './wave-liquid';
import { PALETTE_DEFAULT, effectiveAmp, paletteFromCss, paletteFromPageRgb, initialWaveState, rgbCss, stepWave, waveOffset, waveTarget, type Rgb, type WaveState, type WaveTarget } from './wave-motion';

/**
 * Живой фон Вейва: три слоя волн на canvas. Движение и цвет задают только метаданные (играет ли, настроение/жанр
 * трека, смена трека) — к <audio> не подключаемся (Web Audio ломал воспроизведение в iOS PWA). Подложка подкрашена
 * тем же цветом, что и страница Pulse под это настроение, волны — соседние оттенки. Кадры идут, пока блок виден,
 * вкладка открыта и нет «меньше движения»; иначе рисуется один статичный кадр.
 */
const LAYERS = [
  { base: 0.5, depth: 0.2, alpha: 0.4, amp: 1 },
  { base: 0.62, depth: 0.16, alpha: 0.32, amp: 0.8 },
  { base: 0.74, depth: 0.12, alpha: 0.24, amp: 0.6 },
] as const;
const SEGMENTS = 48;
/** Canvas 2D converts both HSL artwork and Tailwind's OKLCH tokens to the same sRGB. */
function resolvePageRgb(element: HTMLElement, tone: string | null | undefined): Rgb | null {
  if (!tone) return null;
  const token = /^var\((--[\w-]+)\)$/.exec(tone)?.[1];
  const color = token ? getComputedStyle(element).getPropertyValue(token).trim() : tone;
  if (!color) return null;
  const swatch = document.createElement('canvas');
  swatch.width = swatch.height = 1;
  const context = swatch.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

interface Props {
  playing: boolean;
  /** Блок на экране */
  live: boolean;
  /** Обложка играющего трека — для подкраски «по обложке» (настройка «Цвет Pulse»). */
  artwork?: string;
  /** Цвет подложки главной страницы: используется для варианта liquid. */
  pageTone?: string | null;
  mood?: string;
  genre?: string;
  /** Меняется со сменой трека — запускает «перекат» */
  trackKey?: string | number;
  className?: string;
  variant?: 'waves' | 'liquid';
}

function draw(ctx: CanvasRenderingContext2D, width: number, height: number, state: WaveState) {
  ctx.clearRect(0, 0, width, height);
  const amp = effectiveAmp(state);
  LAYERS.forEach((layer, index) => {
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, rgbCss(state.from, layer.alpha));
    gradient.addColorStop(1, rgbCss(state.to, layer.alpha));
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= SEGMENTS; i++) {
      const x = i / SEGMENTS;
      ctx.lineTo(x * width, height * (layer.base + layer.depth * waveOffset(x, state.phase, index, amp * layer.amp) - 0.08));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  });
}

export default function WaveBackdrop({ playing, live, artwork, pageTone, mood, genre, trackKey, className, variant = 'waves' }: Props) {
  const tint = usePulseLayerTint(artwork, mood, Boolean(artwork));
  // Волны под цвет подкраски: по обложке — её оттенки, «не менять» — нейтральные, по настроению — палитра настроения.
  const palette = useMemo(() => {
    if (tint.mode === 'off') return PALETTE_DEFAULT;
    if (tint.mode === 'cover' && tint.color) return paletteFromCss(tint.color) ?? undefined;
    return undefined;
  }, [tint.color, tint.mode]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [initialTarget] = useState(() => waveTarget({ playing, mood, genre, palette }));
  const targetRef = useRef<WaveTarget>(initialTarget);
  const stateRef = useRef<WaveState | null>(null);
  const lastTrackRef = useRef(trackKey);

  // Цель и «перекат» — в эффекте (не в рендере): рефы в теле компонента не пишем.
  useEffect(() => {
    const canvas = canvasRef.current;
    const rgb = variant === 'liquid' && canvas ? resolvePageRgb(canvas, pageTone) : null;
    const nextPalette = variant === 'liquid' ? (rgb ? paletteFromPageRgb(rgb) : PALETTE_DEFAULT) : palette;
    targetRef.current = waveTarget({ playing, mood, genre, palette: nextPalette });
  }, [playing, mood, genre, palette, pageTone, variant]);
  useEffect(() => {
    if (lastTrackRef.current === trackKey) return;
    lastTrackRef.current = trackKey;
    if (stateRef.current && playing) stateRef.current.kick = 1;
  }, [trackKey, playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const state = stateRef.current ?? (stateRef.current = initialWaveState(targetRef.current));
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 64rem)');
    const paint = variant === 'liquid'
      ? (context: CanvasRenderingContext2D, width: number, height: number, next: WaveState) => drawWaveLiquid(context, width, height, next, wide.matches)
      : draw;
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastPaint: number | null = null;
    let nextPaintAt = 0;
    let running = false;

    const resize = () => {
      // Под blur 16–22px достаточно одного пикселя на CSS-пиксель. Чёткие волны остаются Retina.
      const ratio = variant === 'liquid' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (motion.matches) stateRef.current = initialWaveState(targetRef.current);
      paint(ctx, width, height, stateRef.current ?? state);
    };
    const tick = (now: number) => {
      // The blurred mobile layer doesn't need to follow the display's refresh rate.
      // Keep the phase tied to elapsed time, not to the number of drawn frames.
      const interval = variant === 'liquid' && !wide.matches ? 1000 / (playing ? 30 : 15) : 0;
      if (interval === 0 || now >= nextPaintAt - 1) {
        const dt = lastPaint === null ? 0 : (now - lastPaint) / 1000;
        lastPaint = now;
        nextPaintAt = interval === 0 || now - nextPaintAt >= interval ? now + interval : nextPaintAt + interval;
        stateRef.current = stepWave(stateRef.current ?? state, targetRef.current, dt);
        paint(ctx, width, height, stateRef.current);
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (running || motion.matches || !live || document.visibilityState !== 'visible') return;
      running = true;
      lastPaint = null;
      nextPaintAt = 0;
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop());

    const onMotion = () => {
      if (motion.matches) { stop(); resize(); }
      else start();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener('visibilitychange', onVisibility);
    motion.addEventListener('change', onMotion);
    start();
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      motion.removeEventListener('change', onMotion);
    };
  }, [live, variant, palette, pageTone, mood, genre, playing]);

  return (
    <div aria-hidden className={cn(
      'pointer-events-none absolute',
      variant === 'waves' ? 'inset-0 overflow-hidden bg-zinc-950' : 'inset-x-0 -inset-y-24 [mask-image:radial-gradient(ellipse_at_center,black_52%,transparent_96%)]',
      className,
    )}>
      {variant === 'waves' ? (
        <div className={cn('absolute inset-0 transition-colors duration-1000', tint.className)} style={tint.style} />
      ) : null}
      <canvas ref={canvasRef} className={cn('absolute inset-0 h-full w-full', variant === 'liquid' && 'blur-[16px] sm:blur-[22px]')} />
    </div>
  );
}
