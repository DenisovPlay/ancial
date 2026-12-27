import { createDrawing, type Scene } from './drawing';
import type { Doodle } from './calendar';

const bundles = {
  winter: () => import('./winter'),
  spring: () => import('./spring'),
  summer: () => import('./summer'),
  autumn: () => import('./autumn'),
};

// The same local SVG is already used by the shared search logo. Keep its
// four paths out of JS chunks and only parse them once, even after Back.
let glyphs: Promise<Path2D[]> | undefined;
function loadLetters() {
  glyphs ??= fetch('/img/zypo/letter.svg', { cache: 'force-cache' })
    .then(async (response) => {
      if (!response.ok) throw new Error('Zypo SVG: ' + response.status);
      const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
      const paths = Array.from(svg.querySelectorAll('path[d]'));
      if (paths.length !== 4) throw new Error('Expected four letters in Zypo SVG');
      return paths.map((node) => new Path2D(node.getAttribute('d')!));
    })
    .catch((error: unknown) => {
      glyphs = undefined;
      throw error;
    });
  return glyphs;
}

export function playDoodle(
  canvas: HTMLCanvasElement,
  { id, bundle, days }: Doodle,
  lang: Record<string, string>,
  snow: boolean,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false,
    disposed = false,
    hover = false;
  let raf = 0,
    last = 0,
    elapsed = 0;
  const still = ['fools', 'smiley', 'codeDay'].includes(id) ? 0 : 2.2;
  let render: ((time: number) => void) | undefined;
  function pause() {
    cancelAnimationFrame(raf);
    raf = last = 0;
  }
  function fallback(error: unknown) {
    pause();
    render = undefined;
    delete canvas.dataset.ready;
    console.error('Home doodle', error);
  }
  function paint() {
    if (!render) return;
    try {
      render(reduced.matches ? still : elapsed / 1000);
      if (!canvas.dataset.ready) canvas.dataset.ready = 'true';
    } catch (error) {
      fallback(error);
    }
  }
  function tick(now: number) {
    raf = 0;
    if (!last) last = now;
    const delta = now - last;
    // Limit Canvas work on high refresh rate displays.
    if (delta >= 32) {
      elapsed = (elapsed + Math.min(delta, 100)) % 6000;
      last = now;
      paint();
    }
    if (render) raf = requestAnimationFrame(tick);
  }

  function sync() {
    pause();
    if (disposed || !visible || document.hidden) return;
    if (!render) return;
    paint();
    if (!reduced.matches) raf = requestAnimationFrame(tick);
  }

  async function load() {
    try {
      const [group, letters] = await Promise.all([bundles[bundle](), loadLetters()]);
      if (disposed) return;
      const scene = (group as Partial<Record<Doodle['id'], Scene>>)[id];
      if (!scene) throw new Error('Missing doodle: ' + id);
      const plural = new Intl.PluralRules(lang.langname).select(days);
      const drawing = createDrawing(ctx!, letters, {
        snow,
        days,
        dayLabel: lang['doodle_day_' + plural] ?? lang.days,
        alphabet: lang.doodle_alphabet,
      });
      elapsed = 0;
      canvas.style.pointerEvents = id === 'fools' ? 'auto' : 'none';
      render = (time) => {
        const { c, frame } = drawing;
        frame.t = time;
        frame.hover += 0.24 * (Number(hover) - frame.hover);
        c.setTransform(canvas.width / 1080, 0, 0, canvas.height / 400, 0, 0);
        c.clearRect(0, 0, 1080, 400);
        c.translate(140, 104);
        c.lineCap = c.lineJoin = 'round';
        scene(drawing);
      };
      sync();
    } catch (error) {
      if (!disposed) fallback(error);
    }
  }

  const show = () => {
    hover = true;
  };
  const hide = () => {
    hover = false;
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  void load();
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('focus', sync);
  window.addEventListener('pageshow', sync);
  reduced.addEventListener('change', sync);
  canvas.addEventListener('pointerenter', show);
  canvas.addEventListener('pointerdown', show);
  canvas.addEventListener('pointerleave', hide);
  canvas.addEventListener('pointercancel', hide);
  canvas.addEventListener('pointerup', hide);
  return () => {
    disposed = true;
    pause();
    canvas.style.pointerEvents = 'none';
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    window.removeEventListener('focus', sync);
    window.removeEventListener('pageshow', sync);
    reduced.removeEventListener('change', sync);
    canvas.removeEventListener('pointerenter', show);
    canvas.removeEventListener('pointerdown', show);
    canvas.removeEventListener('pointerleave', hide);
    canvas.removeEventListener('pointercancel', hide);
    canvas.removeEventListener('pointerup', hide);
  };
}
