'use client';

import { useEffect, useRef } from 'react';
import { useAppearanceMotion } from '../../lib/use-appearance';
import type { ChatCelebrationKind } from '../lib/celebration-effects';

export type ActiveChatCelebration = {
  id: number;
  kind: ChatCelebrationKind;
};

const DURATION_MS = 2900;

function drawHeart(ctx: CanvasRenderingContext2D, size: number) {
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size * 0.85, -size * 0.25, -size * 0.55, -size * 0.95, 0, -size * 0.38);
  ctx.bezierCurveTo(size * 0.55, -size * 0.95, size * 0.85, -size * 0.25, 0, size * 0.35);
  ctx.closePath();
  ctx.fill();
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.3;
    const angle = (i * Math.PI) / 4;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function runCelebration(
  canvas: HTMLCanvasElement,
  kind: ChatCelebrationKind,
  onDone: () => void,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    onDone();
    return () => {};
  }

  let width = 0;
  let height = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const balloonPalette = ['#a855f7', '#ec4899', '#38bdf8', '#facc15', '#34d399', '#fb7185'];
  const balloons = kind === 'balloons'
    ? Array.from({ length: 16 }, (_, i) => ({
        x: width * (0.08 + ((i + 0.5) / 16) * 0.84 + (Math.random() - 0.5) * 0.06),
        y: height + 30 + Math.random() * 140,
        r: 16 + Math.random() * 10,
        vy: 170 + Math.random() * 110,
        phase: Math.random() * Math.PI * 2,
        color: balloonPalette[i % balloonPalette.length],
      }))
    : [];

  const confettiPalette = ['#a855f7', '#38bdf8', '#facc15', '#fb7185', '#34d399', '#f97316'];
  const confetti = kind === 'confetti'
    ? Array.from({ length: 54 }, (_, i) => ({
        x: Math.random() * width,
        y: -20 - Math.random() * 120,
        w: 6 + Math.random() * 5,
        h: 10 + Math.random() * 6,
        vx: -45 + Math.random() * 90,
        vy: 145 + Math.random() * 140,
        rot: Math.random() * Math.PI * 2,
        vrot: -6 + Math.random() * 12,
        color: confettiPalette[i % confettiPalette.length],
      }))
    : [];

  const bursts = kind === 'fireworks'
    ? Array.from({ length: 4 }, (_, idx) => {
        const cx = width * (0.22 + (idx % 2) * 0.54 + (Math.random() - 0.5) * 0.12);
        const cy = height * (0.2 + Math.floor(idx / 2) * 0.22 + (Math.random() - 0.5) * 0.08);
        const delay = idx * 360;
        const color = confettiPalette[idx % confettiPalette.length];
        const sparks = Array.from({ length: 24 }, (_, s) => {
          const angle = (s / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
          const speed = 65 + Math.random() * 120;
          return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 1.8 + Math.random() * 2 };
        });
        return { cx, cy, delay, color, sparks };
      })
    : [];

  const heartPalette = ['#fb7185', '#f43f5e', '#ec4899', '#fda4af', '#c084fc'];
  const hearts = kind === 'hearts'
    ? Array.from({ length: 20 }, (_, i) => ({
        x: width * (0.1 + Math.random() * 0.8),
        y: height + 20 + Math.random() * 120,
        size: 12 + Math.random() * 12,
        vy: 145 + Math.random() * 105,
        phase: Math.random() * Math.PI * 2,
        color: heartPalette[i % heartPalette.length],
      }))
    : [];

  const petalPalette = ['#fbcfe8', '#f9a8d4', '#f472b6', '#fda4af', '#fde68a'];
  const petals = kind === 'petals'
    ? Array.from({ length: 28 }, (_, i) => ({
        x: Math.random() * width,
        y: -15 - Math.random() * 140,
        rx: 5 + Math.random() * 4,
        ry: 9 + Math.random() * 5,
        vx: -25 + Math.random() * 50,
        vy: 95 + Math.random() * 85,
        rot: Math.random() * Math.PI * 2,
        vrot: -3 + Math.random() * 6,
        phase: Math.random() * Math.PI * 2,
        color: petalPalette[i % petalPalette.length],
      }))
    : [];

  const sparklePalette = ['#fde047', '#facc15', '#fef08a', '#ffffff', '#e9d5ff'];
  const sparkles = kind === 'sparkles'
    ? Array.from({ length: 34 }, (_, i) => ({
        x: width * (0.08 + Math.random() * 0.84),
        y: height * (0.12 + Math.random() * 0.76),
        r: 4 + Math.random() * 7,
        vy: -18 - Math.random() * 28,
        phase: Math.random() * Math.PI * 2,
        color: sparklePalette[i % sparklePalette.length],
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

    if (elapsed >= DURATION_MS) {
      ctx.clearRect(0, 0, width, height);
      onDone();
      return;
    }

    const fadeIn = Math.min(1, elapsed / 240);
    const fadeOut = elapsed > DURATION_MS - 700 ? Math.max(0, (DURATION_MS - elapsed) / 700) : 1;
    const alpha = fadeIn * fadeOut;

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (kind === 'balloons') {
      for (const b of balloons) {
        b.y -= b.vy * dt;
        const x = b.x + Math.sin(elapsed / 420 + b.phase) * 14;
        ctx.save();
        ctx.translate(x, b.y);
        // Верёвочка
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, b.r * 1.18);
        ctx.quadraticCurveTo(Math.sin(elapsed / 300 + b.phase) * 6, b.r * 1.8, 0, b.r * 2.5);
        ctx.stroke();
        // Шарик
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, b.r * 0.86, b.r * 1.08, 0, 0, Math.PI * 2);
        ctx.fill();
        // Блик
        ctx.fillStyle = 'rgba(255,255,255,0.38)';
        ctx.beginPath();
        ctx.ellipse(-b.r * 0.28, -b.r * 0.35, b.r * 0.18, b.r * 0.32, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (kind === 'confetti') {
      for (const p of confetti) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    } else if (kind === 'fireworks') {
      for (const burst of bursts) {
        const local = elapsed - burst.delay;
        if (local < 0 || local > 1400) continue;
        const p = local / 1400;
        const t = local / 1000;
        ctx.globalAlpha = Math.max(0, 1 - p * p) * alpha;
        ctx.fillStyle = burst.color;
        for (const s of burst.sparks) {
          const x = burst.cx + s.vx * t * (1 - p * 0.35);
          const y = burst.cy + s.vy * t * (1 - p * 0.35) + 85 * t * t;
          ctx.beginPath();
          ctx.arc(x, y, s.size * (1 - p * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (kind === 'hearts') {
      for (const h of hearts) {
        h.y -= h.vy * dt;
        const x = h.x + Math.sin(elapsed / 380 + h.phase) * 16;
        ctx.save();
        ctx.translate(x, h.y);
        ctx.fillStyle = h.color;
        drawHeart(ctx, h.size);
        ctx.restore();
      }
    } else if (kind === 'petals') {
      for (const p of petals) {
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(elapsed / 450 + p.phase) * 32) * dt;
        p.rot += p.vrot * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (kind === 'sparkles') {
      for (const s of sparkles) {
        s.y += s.vy * dt;
        const pulse = 0.45 + 0.55 * Math.abs(Math.sin(elapsed / 260 + s.phase));
        ctx.save();
        ctx.globalAlpha = alpha * pulse;
        ctx.translate(s.x, s.y);
        ctx.fillStyle = s.color;
        drawFourPointStar(ctx, s.r * (0.7 + pulse * 0.4));
        ctx.restore();
      }
    }

    ctx.restore();
    raf = requestAnimationFrame(tick);
  };

  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
  };
}

export default function ChatCelebrationOverlay({
  effect,
  onDone,
}: {
  effect: ActiveChatCelebration | null;
  onDone: () => void;
}) {
  const { decorative } = useAppearanceMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!effect || !decorative) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onDoneRef.current();
      return undefined;
    }
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    return runCelebration(canvas, effect.kind, () => onDoneRef.current());
  }, [decorative, effect]);

  if (!effect || !decorative) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
    />
  );
}
