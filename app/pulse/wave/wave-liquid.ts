import { effectiveAmp, rgbCss, type WaveState } from './wave-motion.ts';

type Point = { x: number; y: number };
const mixPoint = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

const directions = Array.from({ length: 28 }, (_, i) => {
  const angle = i * Math.PI / 14;
  return { angle, x: Math.cos(angle), y: Math.sin(angle) };
});

/** High-energy tracks get narrow peaks rather than just a faster version of the same blob. */
export function liquidOutline(phase: number, amp: number, layer = 0): { points: Point[]; corner: number } {
  const edge = Math.max(0, Math.min(1, (amp - 0.53) / 0.31));
  const points = directions.map(({ angle, x, y }) => {
    const flow = (0.13 + amp * 0.17) * Math.sin(3 * angle + phase * (layer ? -0.75 : 0.7))
      + 0.13 * Math.cos(2 * angle - phase * 0.62 + 0.7 + layer);
    const crest = Math.pow(Math.max(0, Math.cos(7 * angle + phase * 1.4)), 4) * edge * 0.22;
    const radius = 0.76 + flow + crest;
    return { x: x * radius, y: y * radius };
  });
  return { points, corner: 0.49 - edge * 0.325 };
}

function trace(ctx: CanvasRenderingContext2D, points: Point[], corner: number) {
  const start = mixPoint(points[0], points[1], corner);
  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  for (let i = 1; i <= points.length; i++) {
    const p = points[i % points.length];
    const before = mixPoint(p, points[(i - 1) % points.length], corner);
    const after = mixPoint(p, points[(i + 1) % points.length], corner);
    ctx.lineTo(before.x, before.y);
    ctx.quadraticCurveTo(p.x, p.y, after.x, after.y);
  }
  ctx.closePath();
}

export function drawWaveLiquid(ctx: CanvasRenderingContext2D, width: number, height: number, state: WaveState, wide = false) {
  ctx.clearRect(0, 0, width, height);
  if (!width || !height) return;
  const amp = effectiveAmp(state);
  const phase = state.phase;
  const radius = Math.min(width * (wide ? 0.33 : 0.365), height * (wide ? 0.38 : 0.425));
  ctx.save();
  ctx.translate(width * (wide ? 0.45 : 0.5) + Math.sin(phase * 0.49) * radius * 0.08, height * 0.5 + Math.sin(phase * 0.37) * radius * 0.06);
  ctx.scale(radius * (wide ? 1.87 : 1.24), radius * (wide ? 0.726 : 1));
  const shape = liquidOutline(phase, amp);
  trace(ctx, shape.points, shape.corner);
  ctx.clip();

  // One soft color field inside one changing silhouette, without a second
  // cutout or border highlight. Moving centers blend rather than orbit.
  const wash = ctx.createLinearGradient(-0.88, -0.65, 0.85, 0.7);
  wash.addColorStop(0, rgbCss(state.from, 0.46));
  wash.addColorStop(0.52, rgbCss(state.from, 0.62));
  wash.addColorStop(1, rgbCss(state.to, 0.22));
  ctx.fillStyle = wash;
  ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
  const x = 0.22 * Math.sin(phase * 0.64);
  const y = 0.2 * Math.cos(phase * 0.49 + 0.8);
  const current = ctx.createRadialGradient(x, y, 0.04, x, y, 0.93);
  current.addColorStop(0, rgbCss(state.to, 0.76));
  current.addColorStop(0.5, rgbCss(state.to, 0.35));
  current.addColorStop(1, rgbCss(state.to, 0));
  ctx.fillStyle = current;
  ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
  ctx.restore();
}
