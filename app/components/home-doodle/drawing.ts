// Logical coordinates are shared by all scenes. The wordmark starts at (198,134).
const tau = 2 * Math.PI,
  { sin, cos, PI } = Math,
  W = '#fffaf1',
  Y = '#ffcc59',
  R = '#ff5355',
  B = '#508cff',
  G = '#50cfa0',
  P = '#ff89b4',
  ice = '#a5e0ff';
const mint = '#87e5bb',
  orange = '#ff903c',
  purple = '#a594ff',
  navy = '#22365a',
  brown = '#8c5034',
  palette = [R, Y, G, B, P, purple];
export interface DrawingOptions {
  snow: boolean;
  days: number;
  dayLabel: string;
  alphabet: string;
}
export type Drawing = ReturnType<typeof createDrawing>;
export type Scene = (drawing: Drawing) => void;
export function createDrawing(c: CanvasRenderingContext2D, letters: Path2D[], options: DrawingOptions) {
  const frame = { t: 0, hover: 0 };
  // Cache only a bounded set: some paths and letter colours change continuously.
  const shapes = new Map<string, Path2D>();
  function shape(d: string) {
    let p = shapes.get(d);
    if (!p) {
      p = new Path2D(d);
      if (shapes.size < 128) shapes.set(d, p);
    }
    return p;
  }
  const glyphs = letters.map(() => document.createElement('canvas'));
  const fills: string[] = [];
  function letter(i: number, color: string) {
    if (color === 'transparent') return;
    const glyph = glyphs[i],
      offset = i * 100 - 4;
    if (fills[i] !== color) {
      glyph.width = 112;
      glyph.height = 122;
      const ctx = glyph.getContext('2d');
      if (!ctx) return;
      ctx.translate(-offset, 0);
      ctx.fillStyle = color;
      ctx.fill(letters[i]);
      fills[i] = color;
    }
    c.drawImage(glyph, offset, 0);
  }
  function at(x: number, y: number, r: number, s: number, f: () => void) {
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(s, s);
    f();
    c.restore();
  }
  function path(d: string | Path2D, col: string, w = 0) {
    const p = typeof d == 'string' ? shape(d) : d;
    if (w) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke(p);
    } else {
      c.fillStyle = col;
      c.fill(p);
    }
  }
  function dot(x: number, y: number, r: number, col: string) {
    if (r <= 0) return;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = col;
    c.fill();
  }
  function star(x: number, y: number, r: number, col: string, n = 4, a = 0) {
    at(x, y, a, r, () => {
      const p = new Path2D();
      for (let i = 0; i < 2 * n; i++) {
        const b = (i * PI) / n,
          k = i % 2 ? (n == 4 ? 0.29 : 0.48) : 1;
        p.lineTo(k * sin(b), -k * cos(b));
      }
      p.closePath();
      path(p, col);
    });
  }
  function ease(x: number) {
    x = Math.max(0, Math.min(x, 1));
    return x * x * (3 - 2 * x);
  }
  function mod(x: number) {
    return ((x % 1) + 1) % 1;
  }
  function wave(x: number) {
    return sin((frame.t * tau) / 6 + x);
  }
  function dots(x: number, y: number, n: number, col: string, s = 7) {
    for (let j = -2; j <= 2; j++)
      for (let i = -n; i <= n; i++)
        dot(
          x + i * s + ((j % 2) * s) / 2,
          y + j * s,
          Math.max(0, 2.9 - 0.76 * Math.abs(j) - 1.4 * Math.abs(i / n)),
          col,
        );
  }
  function dust(col: string) {
    for (let i = 0; i < 26; i++) {
      const x = 74 + i * 26 + (i % 3) * 7,
        y = 42 + ((i * 83) % 211);
      if (x > 185 && x < 614 && y > 118) continue;
      star(x, y, (i % 3 ? 4 : 9) * (1 + 0.5 * wave(i * 4)), col);
    }
  }
  function snow() {
    if (!options.snow) return;
    for (let i = 0; i < 85; i++) {
      const q = mod(i * 0.618 + frame.t / 6),
        x = 72 + ((i * 73) % 650) + 13 * wave(i);
      dot(x, 275 * q, (1 + (i % 3)) * sin(PI * q), i % 3 ? W : ice);
    }
  }
  function logo(fn: (index: number) => [string, number?, number?, number?]) {
    letters.forEach((_, i) => {
      const x = [50, 150, 251, 351][i];
      const [col, y = 0, r = 0, s = 1] = fn(i);
      at(198 + x, 182 + y, r, s, () => {
        c.translate(-x, -48);
        letter(i, col);
      });
    });
  }
  function fire(x: number, y: number, col: string, start: number) {
    const u = mod((frame.t - start) / 3),
      v = 1 - (1 - u) ** 4;
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14,
        r = (i % 2 ? 54 : 83) * v;
      for (let j = 0; j < 5; j++) {
        const l = r * (1 - j * 0.07);
        dot(
          x + cos(a) * l,
          y + sin(a) * l + u * u * 40,
          (4 - j * 0.7) * sin(PI * Math.sqrt(u)),
          i % 3 ? col : W,
        );
      }
    }
  }
  function church(x: number, y: number, s: number) {
    at(x, y, 0, s, () => {
      path('M-32 0V-64H32V0Z', ice);
      path('M-32 -64C-61 -99 -9 -101 0 -134C9 -101 61 -99 32 -64Z', Y);
      path('M0 -123V-159M-10 -149H10', Y, 4);
      path('M-19 -66Q-34 -83 -5 -111Q-19 -81 -9 -66', W);
      for (let j = -1; j < 2; j++) at(j * 20, -42, 0, 1, () => path('M-5 18V0Q0 -12 5 0V18', B));
      dots(0, -7, 5, W);
    });
  }
  function jet(x: number, y: number, a: number, s: number) {
    at(x, y, a, s, () => {
      path(
        'M55 0Q50 -6 22 -6L-12 -34H-22L-9 -7L-32 -6L-43 -16H-49L-45 0L-49 16H-43L-32 6L-9 7L-22 34H-12L22 6Q50 6 55 0',
        W,
      );
      path('M10 0H31', B, 6);
      star(-3, 0, 8, R, 5, PI / 2);
    });
  }
  function flower(x: number, y: number, s: number, col: string, k: number) {
    at(x, y, wave(k) * 0.18, s * (0.85 + 0.15 * wave(k)), () => {
      for (let i = 0; i < 8; i++)
        at(0, 0, (i * PI) / 4, 1, () => {
          dot(0, -24, 13, col);
          dot(0, -29, 2, W);
        });
      dot(0, 0, 13, Y);
      dot(-4, -3, 3, W);
    });
  }
  function gifts() {
    for (const j of [-1, 1])
      at(400 + j * 314, 296, 0, 1, () => {
        for (let i = 0; i < 2; i++)
          at((i ? 52 : -23) * j, 0, 0, i ? 0.68 : 1, () => {
            const col = i ? G : R;
            path('M-42 0V-71H42V0Z', col);
            path('M-47 -68H47V-51H-47Z', i ? ice : P);
            path('M-7 0V-71H7V0Z', Y);
            path('M0 -71C-62 -125 -42 -58 0 -71C62 -125 42 -58 0 -71', Y, 7);
          });
      });
  }
  function drifts() {
    for (const j of [-1, 1])
      at(400 + 340 * j, 296, 0, 1, () => {
        path('M-145 0Q-124 -29 -82 -19Q-41 -45 0 -17Q43 -28 70 -14Q110 -36 139 0Z', W);
        dots(-37, -8, 8, ice);
      });
  }
  function pine(x: number, s: number) {
    at(x, 296, 0, s, () => {
      path('M-10 0V-61H10V0Z', '#ac7252');
      for (let i = 0; i < 3; i++)
        at(0, -19 - i * 44, 0, 1 - 0.16 * i, () => {
          path('M-76 0Q-38 -34 0 -104Q36 -38 76 0Q0 16 -76 0', i % 2 ? '#1d956f' : '#35b890');
          path('M-76 0Q-63 -9 -51 -26Q-36 -12 -16 -21Q7 -11 31 -22Q47 -16 53 -25L76 0Q0 19 -76 0', W);
          dot(21, -32, 6, R);
          dot(-17, -36, 6, Y);
        });
      star(0, -179, 22, Y, 5, 0.09 * wave(x));
    });
  }
  function box(x: number, y: number, w: number, h: number, color: string, r = 0) {
    const p = new Path2D();
    p.roundRect(x, y, w, h, r);
    path(p, color);
  }
  function oval(x: number, y: number, rx: number, ry: number, col: string) {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, 0, 0, tau);
    path(p, col);
  }
  function label(str: string | number, x: number, y: number, size: number, col: string) {
    c.fillStyle = col;
    c.textAlign = 'center';
    c.font = 'bold ' + size + 'px Arial';
    c.fillText(String(str), x, y);
  }
  function sides(fn: (side: number) => void, x = 320) {
    for (const d of [-1, 1]) at(400 + d * x, 296, 0, 1, () => fn(d));
  }
  function word(cols = [W], lift = 3) {
    logo((i) => [cols[i % cols.length], lift * wave(i * 1.6)]);
  }
  function leaf(x: number, y: number, a: number, s: number, col: string) {
    at(x, y, a, s, () => {
      path('M0 0Q-38 -36 0 -70Q38 -33 0 0', col);
      path('M0 -5V-43', '#ffffff66', 3);
    });
  }
  function heart(x: number, y: number, s: number, col: string, a = 0) {
    at(x, y, a, s, () => {
      path('M0 35C-93 -16 -31 -66 0 -27C32 -66 93 -16 0 35', col);
      path('M-32 -13Q-32 -27 -20 -27', '#ffffff99', 5);
    });
  }
  function flight(fn: (i: number, q: number) => void, n = 12) {
    for (let i = 0; i < n; i++) {
      const q = mod(i * 0.618 + frame.t / 6);
      at(-10 + ((i * 199) % 820) + 23 * wave(i), 300 - 375 * q, 0.32 * wave(i), sin(q * PI), () => fn(i, q));
    }
  }
  function ground(col = G) {
    sides(() => {
      path('M-141 0Q-108 -22 -66 -19Q-20 -40 30 -21Q91 -30 132 0Z', col);
      dots(-18, -11, 9, '#ffffff85');
    });
  }
  function sun(x: number, y: number, s: number) {
    at(x, y, (frame.t * PI) / 6, s, () => {
      for (let i = 0; i < 12; i++) at(0, 0, (i * PI) / 6, 1, () => path('M0 -51V-69', Y, 8));
      dot(0, 0, 40, Y);
      dot(-9, -9, 21, '#ffdf80');
    });
  }
  function grass() {
    sides(() => {
      for (let i = -4; i <= 4; i++)
        at(i * 23, 0, 0.34 * sin(i) + 0.17 * wave(i), 0.55 + 0.3 * cos(i * 5), () =>
          path('M0 0Q-30 -40 -14 -73Q-13 -31 9 0', i % 2 ? G : mint),
        );
    });
    ground();
  }
  function winterWord() {
    word([ice, W], 0);
    for (const x of [249, 451, 550])
      at(x, 148, 0, 1, () => {
        path('M-39 5Q-30 -19 -14 -13Q5 -28 19 -13Q34 -15 38 4Q21 0 13 8Q7 18 1 6Q-10 0 -39 5', W);
      });
  }
  function books(x: number, y: number, n: number, s = 1) {
    at(x, y, 0, s, () => {
      for (let i = 0; i < n; i++) {
        const z = -32 * (i + 1),
          a = -69 + 10 * sin(i * 7);
        box(a, z, 142, 32, [P, B, G, Y, R][i % 5], 9);
        box(a + 12, z + 6, 131, 20, W, 4);
        box(a + 30, z + 7, 72, 4, '#dacdb2', 2);
        if (i % 2 === 0) box(a + 96, z + 12, 13, 28, R);
      }
    });
  }
  function balloon(x: number, y: number, col: string, k: number) {
    const dx = 20 * wave(k),
      dy = y + 12 * wave(k + 1);
    path('M' + x + ' 296Q' + (x - 29) + ' 191 ' + (x + dx) + ' ' + dy, ice, 3);
    at(x + dx, dy, 0.1 * wave(k), 1, () => {
      path('M0 34L-9 52H9Z', col);
      oval(0, 0, 38, 46, col);
      oval(-17, -18, 7, 13, '#ffffff99');
    });
  }
  function book(x: number, y: number, s: number, color: string) {
    at(x, y, 0, s, () => {
      box(-103, -117, 206, 117, color, 8);
      box(-13, -111, 26, 111, color, 8);
      for (const d of [-1, 1])
        at(0, 0, 0, 1, () => {
          c.scale(d, 1);
          path('M0 -11Q38 -21 96 -11V-113Q42 -125 0 -105Z', '#dccdb8');
          path('M0 -17Q38 -29 92 -16V-120Q48 -133 0 -112Z', '#eee5d4');
          path('M0 -21Q39 -42 87 -27V-128Q40 -142 0 -117Z', W);
          for (let i = 0; i < 5; i++)
            at(0, -101 + i * 14, 0, 1, () =>
              path(i === 4 ? 'M13 0Q34 -9 55 -8' : 'M13 0Q40 -12 73 -7', i ? '#abc0ce' : color, i ? 3 : 5),
            );
        });
      path('M0 -116V-21', '#dcd0be', 3);
      at(52, -33, 0.033 * wave(1), 1, () => path('M-9 0H9V33L0 26L-9 33Z', color === R ? B : R));
    });
  }
  function pencils() {
    for (let i = -1; i < 2; i++)
      at(65 + i * 37, 296, 0.17 * i, 1, () => {
        box(-17, -171, 34, 174, palette[i + 1]);
        box(-12, -170, 7, 170, '#ffffff88');
        path('M-17 -171L0 -221L17 -171Z', '#f2c894');
        path('M-6 -204L0 -221L6 -204Z', navy);
      });
  }
  function brandBirthday(colors: string[]) {
    logo((i) => [colors[i], -9 * Math.pow(Math.max(0, cos((frame.t * PI) / 3 - i * 0.43)), 10)]);
  }
  function bee(x: number, y: number) {
    at(x, y, 0.14 * wave(1), 1, () => {
      for (const j of [-1, 1]) oval(j * 13, -21, 12, 18 + 8 * cos(frame.t * tau * 5), ice);
      oval(0, 0, 34, 21, Y);
      box(-13, -20, 9, 40, navy, 5);
      box(3, -20, 9, 40, navy, 5);
      dot(22, -5, 4, navy);
    });
  }
  function arc(x: number, y: number, r: number, a: number, b: number, col: string, w: number) {
    const p = new Path2D();
    p.arc(x, y, r, a, b);
    path(p, col, w);
  }
  function duo(fn: (side: number) => void, dist = 335) {
    sides((d) => {
      c.scale(-d, 1);
      fn(d);
    }, dist);
  }
  function signal(x: number, y: number, a: number, k: number, col: string) {
    at(x, y, a, 1, () => {
      for (let i = 0; i < 3; i++) {
        const z = mod(frame.t / 3 + k + i / 3);
        c.globalAlpha = sin(z * PI);
        arc(0, 0, 14 + 84 * z, -0.65, 0.65, col, 7);
      }
    });
  }
  function face(x: number, y: number, s: number, mode: number) {
    at(x, y, 0.08 * wave(mode), s, () => {
      dot(0, 0, 45, Y);
      for (const d of [-1, 1]) {
        if (mode === 1) heart(d * 17, -9, 0.29, R);
        else if (mode === 2 || (mode === 3 && d === 1)) arc(d * 17, -5, 8, 3.55, 5.88, navy, 5);
        else dot(17 * d, -9, 5, navy);
      }
      if (mode === 4) oval(0, 18, 8, 11, navy);
      else arc(0, 3, 21, 0.41, 2.72, navy, 5);
    });
  }
  function catHead(x: number, y: number, a: number, col: string, asleep: boolean) {
    at(x, y, a, 1, () => {
      path('M-51 -13L-50 -67L-14 -36H14L50 -67L51 -13Z', col);
      oval(0, 0, 55, 43, col);
      for (const d of [-1, 1]) {
        if (asleep || wave(0) > 0.97) arc(d * 23, -4, 10, 0.4, 2.74, navy, 4);
        else dot(d * 22, -5, 5, navy);
        for (let j = 0; j < 2; j++)
          path('M' + d * 33 + ' ' + (12 + j * 7) + 'l' + d * 33 + ' ' + (j * 13 - 6), W, 3);
      }
      path('M-7 7H7L0 14Z', navy);
      path('M-13 17Q-5 24 0 14Q5 24 13 17', navy, 3);
    });
  }
  function paw(x: number, y: number, a: number, s: number, col: string) {
    at(x, y, a, s, () => {
      oval(0, 5, 21, 16, col);
      for (let i = 0; i < 4; i++) oval(i * 14 - 21, -13 - 8 * sin((i * PI) / 3), 5.8, 9, col);
    });
  }
  function envelope(x: number, y: number, s: number, r: number) {
    at(x, y, r, s, () => {
      box(-55, -37, 110, 74, W, 7);
      path('M-54 33L-5 -6L54 33', ice, 5);
      path('M-55 -30L0 12L55 -30', B, 5);
      heart(0, 8, 0.28, R);
    });
  }
  return {
    c,
    letters,
    letter,
    options,
    frame,
    tau,
    sin,
    cos,
    PI,
    W,
    Y,
    R,
    B,
    G,
    P,
    ice,
    mint,
    orange,
    purple,
    navy,
    brown,
    palette,
    at,
    path,
    dot,
    star,
    ease,
    mod,
    wave,
    dots,
    dust,
    snow,
    logo,
    fire,
    church,
    jet,
    flower,
    gifts,
    drifts,
    pine,
    box,
    oval,
    label,
    sides,
    word,
    leaf,
    heart,
    flight,
    ground,
    sun,
    grass,
    winterWord,
    books,
    balloon,
    book,
    pencils,
    brandBirthday,
    bee,
    arc,
    duo,
    signal,
    face,
    catHead,
    paw,
    envelope,
  };
}
