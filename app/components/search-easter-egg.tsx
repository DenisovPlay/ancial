'use client';

import { useEffect, useRef, useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import AppImage from './app-image';
import { useAuth } from '../context/AuthContext';
import { detectSearchEasterEgg, type SearchEasterEggKind } from '../lib/search-easter-egg';
import { useAppearanceMotion } from '../lib/use-appearance';

const CANVAS_DURATION_MS = 4400;
const ZIPPY_DURATION_MS = 3400;

function runCanvasEffect(canvas: HTMLCanvasElement, kind: Exclude<SearchEasterEggKind, 'zippy'>, onDone: () => void) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    onDone();
    return () => {};
  }

  let width = window.innerWidth;
  let height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  // Частицы под каждый эффект
  const flakes = kind === 'snow'
    ? Array.from({ length: 72 }, () => ({
        x: Math.random() * width,
        y: -Math.random() * height * 0.6,
        r: 1.8 + Math.random() * 3.2,
        vy: 55 + Math.random() * 85,
        vx: -18 + Math.random() * 36,
        phase: Math.random() * Math.PI * 2,
      }))
    : [];

  const colors = ['#a855f7', '#38bdf8', '#facc15', '#fb7185', '#34d399', '#f97316'];
  const bursts = kind === 'fireworks'
    ? Array.from({ length: 6 }, (_, idx) => {
        const cx = width * (0.18 + (idx % 3) * 0.32 + (Math.random() - 0.5) * 0.08);
        const cy = height * (0.16 + Math.floor(idx / 3) * 0.24 + (Math.random() - 0.5) * 0.06);
        const delay = idx * 420;
        const color = colors[idx % colors.length];
        const sparks = Array.from({ length: 28 }, (_, s) => {
          const angle = (s / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
          const speed = 75 + Math.random() * 145;
          return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 1.8 + Math.random() * 2.2 };
        });
        return { cx, cy, delay, color, sparks };
      })
    : [];

  const stars = kind === 'space'
    ? Array.from({ length: 90 }, () => ({
        angle: Math.random() * Math.PI * 2,
        dist: 12 + Math.random() * Math.max(width, height) * 0.55,
        speed: 140 + Math.random() * 260,
        size: 1 + Math.random() * 2.1,
        hue: Math.random() > 0.7 ? '#c084fc' : Math.random() > 0.5 ? '#93c5fd' : '#ffffff',
      }))
    : [];

  const meteors = kind === 'space'
    ? Array.from({ length: 4 }, (_, idx) => ({
        delay: 300 + idx * 750,
        startX: width * (0.2 + Math.random() * 0.7),
        startY: height * (0.06 + Math.random() * 0.25),
        vx: -540 - Math.random() * 260,
        vy: 260 + Math.random() * 140,
      }))
    : [];

  let raf = 0;
  let start = 0;
  let prev = 0;

  const tick = (now: number) => {
    if (!start) {
      start = now;
      prev = now;
    }
    const elapsed = now - start;
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;

    if (elapsed >= CANVAS_DURATION_MS) {
      ctx.clearRect(0, 0, width, height);
      onDone();
      return;
    }

    const fadeIn = Math.min(1, elapsed / 320);
    const fadeOut = elapsed > CANVAS_DURATION_MS - 900 ? Math.max(0, (CANVAS_DURATION_MS - elapsed) / 900) : 1;
    const alpha = fadeIn * fadeOut;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (kind === 'snow') {
      ctx.fillStyle = '#ffffff';
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(elapsed / 700 + f.phase) * 24) * dt;
        if (f.y > height + 10) f.y = -10;
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'fireworks') {
      for (const burst of bursts) {
        const local = elapsed - burst.delay;
        if (local < 0 || local > 1550) continue;
        const p = local / 1550;
        const t = local / 1000;
        const sparkAlpha = Math.max(0, 1 - p * p) * alpha;
        ctx.globalAlpha = sparkAlpha;
        ctx.fillStyle = burst.color;
        for (const s of burst.sparks) {
          const x = burst.cx + s.vx * t * (1 - p * 0.35);
          const y = burst.cy + s.vy * t * (1 - p * 0.35) + 95 * t * t;
          ctx.beginPath();
          ctx.arc(x, y, s.size * (1 - p * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (kind === 'space') {
      const cx = width / 2;
      const cy = height / 2;
      const maxR = Math.hypot(cx, cy) + 40;
      for (const s of stars) {
        s.dist += s.speed * dt;
        if (s.dist > maxR) s.dist = 14 + Math.random() * 40;
        const x = cx + Math.cos(s.angle) * s.dist;
        const y = cy + Math.sin(s.angle) * s.dist;
        const tail = Math.min(22, s.dist * 0.055);
        const px = cx + Math.cos(s.angle) * Math.max(0, s.dist - tail);
        const py = cy + Math.sin(s.angle) * Math.max(0, s.dist - tail);
        ctx.strokeStyle = s.hue;
        ctx.lineWidth = s.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      for (const mItem of meteors) {
        const local = elapsed - mItem.delay;
        if (local < 0 || local > 650) continue;
        const t = local / 1000;
        const x = mItem.startX + mItem.vx * t;
        const y = mItem.startY + mItem.vy * t;
        const grad = ctx.createLinearGradient(x, y, x - mItem.vx * 0.14, y - mItem.vy * 0.14);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - mItem.vx * 0.14, y - mItem.vy * 0.14);
        ctx.stroke();
      }
    }

    ctx.restore();
    raf = requestAnimationFrame(tick);
  };

  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
  };
}

/**
 * Короткий декоративный эффект по поисковым запросам «снег», «салют», «космос», «Зиппи».
 * Монтируйте с `key={query}` — срабатывает один раз и автоматически убирается.
 */
export default function SearchEasterEgg({ query }: { query: string }) {
  const { lang } = useAuth();
  const { decorative } = useAppearanceMotion();
  const kind = detectSearchEasterEgg(query);
  const [active, setActive] = useState(Boolean(kind));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!kind || !decorative || !active) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }
    if (kind === 'zippy') {
      const timer = window.setTimeout(() => setActive(false), ZIPPY_DURATION_MS);
      return () => window.clearTimeout(timer);
    }
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    return runCanvasEffect(canvas, kind, () => setActive(false));
  }, [active, decorative, kind]);

  if (!kind || !decorative) return null;

  if (kind === 'zippy') {
    return (
      <AnimatePresence>
        {active ? (
          <m.div
            initial={{ opacity: 0, y: 80, rotate: 8 }}
            animate={{ opacity: 1, y: 0, rotate: [8, -4, 3, 0] }}
            exit={{ opacity: 0, y: 90, rotate: 10 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            aria-hidden="true"
            className="pointer-events-none fixed bottom-20 right-3 z-[60] flex flex-col items-end gap-3 lg:bottom-6 lg:right-6"
          >
            <div className="glass-tooltip rounded-full border border-zinc-600/30 px-4 py-2 text-sm font-medium text-white shadow-xl">
              {lang?.search_easter_zippy || 'Привет! Это я, Зиппи'}
            </div>
            <AppImage
              src="/img/zippy/zippy-noposts.webp"
              alt=""
              width={128}
              height={128}
              skeleton={false}
              unoptimized
              draggable={false}
              className="h-28 w-28 object-contain drop-shadow-2xl lg:h-32 lg:w-32"
            />
          </m.div>
        ) : null}
      </AnimatePresence>
    );
  }

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] h-full w-full"
    />
  );
}
