import type { Drawing } from './drawing';

// День защиты детей
export function kids(drawing: Drawing) {
  const { tau, sin, PI, W, Y, P, ice, palette, at, path, dot, mod, wave, word, grass, balloon, frame } =
    drawing;
  const { t } = frame;
  word(palette, 10);
  for (let i = 0; i < 14; i++) {
    const q = mod(t / 6 + i * 0.381);
    at(52 + ((i * 123) % 710) + 25 * wave(i), 290 - q * 365, 0, sin(q * PI), () => {
      const r = 12 + (i % 4) * 7;
      const p = new Path2D();
      p.arc(0, 0, r, 0, tau);
      path(p, i % 2 ? ice : P, 3);
      dot(-r * 0.4, -r * 0.5, 4, W);
    });
  }
  const x = 615 + 120 * wave(0),
    y = 21 + 41 * wave(1);
  path('M802 296Q839 65 ' + x + ' ' + y, W, 3);
  at(x, y, 0.37 * wave(1), 1, () => {
    for (let j = 0; j < 4; j++) at(0, 0, (j * PI) / 2, 1, () => path('M0 0V-62L62 0Z', palette[j]));
    for (let j = 0; j < 4; j++)
      at(10 * wave(j), 73 + j * 16, 0, 1, () => path('M-14 -7L14 7V-7L-14 7', palette[j]));
  });
  balloon(48, 126, P, 1);
  balloon(109, 70, Y, 0);
  grass();
}

// День русского языка
export function russian(drawing: Drawing) {
  const { c, sin, cos, PI, W, Y, R, B, ice, orange, at, path, ease, wave, box, word, books, book, frame } =
    drawing;
  const { t } = frame;
  word(['#687488'], 0);
  book(76, 296, 0.99, R);
  books(734, 296, 2);
  box(696, 168, 78, 65, B, 13);
  box(708, 153, 54, 20, ice, 8);
  at(724, 174, 0.47 + 0.17 * wave(0), 1, () => {
    path('M0 0Q-67 -105 14 -211Q54 -97 0 0', W);
    path('M0 5L8 -169', ice, 5);
  });
  c.save();
  c.beginPath();
  c.rect(158, 82, 480 * ease((3 - 3 * cos((t * PI) / 3)) / 2), 197);
  c.clip();
  word([W], 0);
  c.restore();
  const u = ease((3 - 3 * cos((t * PI) / 3)) / 2);
  at(198 + 407 * u, 194 + 23 * sin(u * 30), 0.7, 0.92, () => {
    path('M0 0Q-36 -67 0 -177Q52 -110 0 0', Y);
    path('M0 0V-121', orange, 5);
  });
}

// День России
export function russia(drawing: Drawing) {
  const { tau, sin, W, ice, path, dust, logo, frame } = drawing;
  const { t } = frame;
  dust(ice);
  for (let i = 0; i < 3; i++) {
    const p = new Path2D();
    function point(x: number, k: number): [number, number] {
      const u = (x - 400) / 390,
        h = 1 - u * u,
        dy = 243 * u ** 6;
      return [x - k * u * 19, 54 + dy + 24 * h * sin(8 * u - (t * tau) / 3) + k * 18 * h];
    }
    for (let x = 10; x <= 790; x++) p.lineTo(...point(x, i - 1.5));
    for (let x = 790; x >= 10; x--) p.lineTo(...point(x, i - 0.49));
    path(p, [W, '#387dfc', '#f3454c'][i]);
  }
  logo(() => [W]);
}

// День молодёжи
export function youth(drawing: Drawing) {
  const { c, cos, PI, W, Y, B, ice, at, path, dot, star, dots, sides, word, frame } = drawing;
  const { t } = frame;
  sides((d) => {
    c.scale(-d, 1);
    path('M-130 0Q-39 0 52 -88H59V0Z', '#3971b7');
    path('M-130 -4Q-39 -4 52 -92H59', ice, 7);
    dots(41, -24, 5, ice);
  }, 342);
  word([W], 0);
  const u = 0.5 - 0.5 * cos((t * PI) / 3),
    v = 2 * u - 1;
  const x = 400 + 442 * v,
    q = Math.abs(x - 400),
    r = (472 - q) / 182;
  const y = q < 290 ? 9 + 160 * (q / 290) ** 2 : 257 - 88 * r * r;
  at(x, y, Math.atan(Math.sign(v) * (q < 290 ? (320 * q) / 84100 : (176 * r) / 182)), 0.9, () => {
    for (const i of [-1, 1]) {
      dot(i * 41, 13, 11, W);
      dot(i * 41, 13, 5, B);
    }
    path('M-78 -12Q-72 0 -55 0H55Q72 0 78 -12', Y, 12);
  });
  for (const i of [-1, 1]) star(400 + 155 * i, 36, 13 * (1 - v * v), Y);
}

// День семьи, любви и верности
export function family(drawing: Drawing) {
  const { sin, PI, W, R, G, mint, at, path, mod, wave, flower, oval, word, leaf, heart, grass, frame } =
    drawing;
  const { t } = frame;
  grass();
  for (const j of [-1, 1])
    for (let i = -1; i < 2; i++)
      at(400 + 333 * j + i * 55, 296, i * 0.14 + 0.08 * wave(i + j), 1, () => {
        path(i ? 'M0 0V-95' : 'M0 0V-131', G, 6);
        leaf(0, -28, 0.62, 0.98, mint);
        flower(0, i ? -95 : -131, 1.16, W, i + j);
      });
  heart(400, 41, 0.93 + 0.08 * wave(0), R);
  word();
  for (let i = 0; i < 7; i++) {
    const k = mod(i / 7 + t / 6);
    at(135 + k * 535, 66 - 47 * sin(k * PI) + 15 * wave(i), k * PI * 4, sin(PI * k), () =>
      oval(0, 0, 7, 17, W),
    );
  }
}

// День дружбы
export function friendship(drawing: Drawing) {
  const {
    c,
    sin,
    cos,
    PI,
    W,
    Y,
    B,
    G,
    P,
    ice,
    orange,
    navy,
    at,
    path,
    dot,
    mod,
    wave,
    oval,
    sides,
    word,
    heart,
    frame,
  } = drawing;
  const { t } = frame;
  sides((d) => {
    const col = d < 0 ? ice : '#ffb078';
    c.scale(-d, 1);
    path('M-71 0Q-98 -38 -122 -48Q-76 -55 -62 -22M-72 0Q-51 -50 -22 -41Q-53 -15 -53 0', G);
    for (const x of [-16, 18]) path('M' + x + ' -35v31h16', Y, 7);
    at(0, -25, 0, 1, () => {
      path('M-36 -66L-123 -89Q-103 -34 -41 -28Z', d < 0 ? B : orange);
      oval(0, -54, 64, 61, col);
      oval(17, -40, 41, 39, W);
      at(16, -94, 0.09 * wave(d), 1, () => {
        dot(0, 0, 54, col);
        path('M45 -7L78 3L45 14Z', Y);
        if (cos((2 * t * PI) / 3 + d) > 0.975) path('M10 -3H24', navy, 4);
        else {
          dot(18, -3, 7, navy);
          dot(20, -5, 2, W);
        }
        oval(-4, 12, 10, 5, P);
      });
      at(-20, -65, 0.13 * wave(2 * d), 1, () => {
        path('M5 0Q-36 -22 -68 23Q-27 62 5 22Q13 10 5 0', d < 0 ? B : orange);
        path('M-45 18Q-31 30 -16 18', '#ffffff88', 4);
      });
    });
  }, 338);
  word([W], 0);
  for (let i = 0; i < 2; i++) {
    const u = mod(t / 3 + i * 0.5),
      x = 126 + 548 * u;
    at(x, 31 + 98 * (2 * u - 1) ** 2, -0.12, sin(PI * u), () => {
      dot(-6, 0, 9, i ? Y : ice);
      path('M2 0V-34L19 -24', i ? Y : ice, 5);
    });
  }
  heart(400, 70, 0.56 + 0.07 * wave(0), P);
}

// День Государственного флага России
export function flag(drawing: Drawing) {
  const { c, tau, sin, PI, W, Y, R, B, ice, path, dot, wave, dust, box, sides, word, frame } = drawing;
  const { t } = frame;
  sides((d) => {
    box(-8, -296, 16, 296, ice, 6);
    dot(0, -298, 14, Y);
    box(-26, -30, 52, 30, ice, 6);
    c.scale(-d, 1);
    c.translate(5, -280 + 110 * (1 + wave(-PI / 2)) * 0.5);
    for (let i = 0; i < 3; i++) {
      const p = new Path2D();
      const f = (x: number) => (x / 9) * sin(x * 0.04 - (t * tau) / 3);
      for (let x = 0; x < 175; x++) p.lineTo(x, i * 30 + f(x));
      for (let x = 174; x >= 0; x--) p.lineTo(x, i * 30 + 31 + f(x));
      path(p, [W, B, R][i]);
    }
  });
  word();
  dust(ice);
}

// Лето
export function summertime(drawing: Drawing) {
  const { tau, sin, W, G, at, path, dot, wave, flower, sides, word, sun, grass, bee, frame } = drawing;
  const { t } = frame;
  sun(143, 6, 1.02);
  grass();
  sides((d) => {
    for (let i = -1; i < 2; i++)
      at(i * 56, 0, 0.16 * i + 0.055 * wave(i + d), 1, () => {
        path('M0 0V-80', G, 6);
        flower(0, -80, 0.88, W, i);
      });
  });
  for (let i = 1; i < 26; i++)
    dot(430 + 266 * wave(-i * 0.037), 46 + 44 * sin((t * tau) / 3 - i * 0.074), 3 - i * 0.09, W);
  bee(430 + 266 * wave(0), 46 + 44 * sin((t * tau) / 3));
  word();
}

// Всемирный день эмодзи
export function emojiDay(drawing: Drawing) {
  const { tau, cos, W, Y, mod, dust, logo, sides, face, frame } = drawing;
  const { t } = frame;
  logo((i) => [i === 3 ? 'transparent' : W]);
  const u = mod((t * 5) / 6);
  face(550, 180, 1 - 0.24 * Math.max(0, cos(u * tau)) ** 8, Math.floor((t * 5) / 6) % 5);
  sides((d) => {
    for (let i = 0; i < 2; i++) face(i * 38 * d, -38 - 74 * i, 0.83, (i + (d < 0 ? 1 : 3)) % 5);
  });
  dust(Y);
}

// Всемирный день океанов
export function ocean(drawing: Drawing) {
  const { c, tau, sin, PI, W, B, ice, navy, at, path, dot, ease, mod, word, frame } = drawing;
  const { t } = frame;
  word([W, ice]);
  const u = mod(t / 6 + 0.25),
    v = 2 * u - 1;
  const jump = ease(7 * u) * ease(7 * (1 - u));
  at(400 + 400 * v, 36 + 222 * v ** 4, 0.58 * v ** 3, 0.88 * jump, () => {
    c.scale(-1, 1);
    path(
      'M-98 7C-104 -88 23 -81 55 -17Q84 32 116 -21Q86 -25 86 -59Q113 -56 123 -37Q140 -65 165 -56Q161 -20 132 -17Q93 72 -21 54Q-93 49 -98 7',
      B,
    );
    path('M-97 8Q-29 38 51 30Q-66 91 -97 8', ice);
    dot(-59, -11, 6, navy);
    dot(-60, -13, 2, W);
    path('M0 7Q33 16 37 54Q1 45 0 7', '#3567c1');
    for (let i = -1; i < 2; i++) {
      const u = mod(t / 2 + i * 0.14);
      dot(-45 + 36 * u * i, -54 - 36 * sin(PI * u), 6 * sin(PI * u), ice);
    }
  });
  for (let j = 0; j < 2; j++) {
    const p = new Path2D();
    p.moveTo(-42, 296);
    for (let x = -42; x <= 842; x += 2) {
      const k = Math.min(1, (x + 42) / 85, (842 - x) / 85);
      p.lineTo(x, 296 - k * (22 - 11 * j + 7 * sin(x / 29 + (t * tau) / 3 + j * 2)));
    }
    path(p, j ? B : ice);
  }
}

// Международный день Луны
export function lunar(drawing: Drawing) {
  const { c, sin, cos, PI, W, ice, at, path, dot, dots, dust, logo, sides, frame } = drawing;
  const { t } = frame;
  dust(ice);
  logo((i) => [i === 3 ? 'transparent' : W]);
  function sphere(x: number, y: number, a: number, s: number) {
    at(x, y, 0, s, () => {
      dot(0, 0, 45, '#495372');
      const p = new Path2D();
      for (let j = -45; j <= 45; j++) p.lineTo(Math.sqrt(2025 - j * j) * (sin(a) >= 0 ? 1 : -1), j);
      for (let j = 45; j >= -45; j--) p.lineTo(Math.sqrt(2025 - j * j) * cos(a) * (sin(a) >= 0 ? 1 : -1), j);
      path(p, W);
      c.clip(p);
      dot(15, -21, 9, '#dad8d1');
      dot(-12, 12, 13, '#dad8d1');
    });
  }
  sphere(550, 179, (t * PI) / 3 + PI, 1);
  sides((d) => {
    path('M-121 0Q-42 -92 121 0Z', '#839ecb');
    dots(0, -14, 8, ice);
    sphere(0, -137, (t * PI) / 3 + d, 1.32);
  });
}

// Международный день кошек
export function kitten(drawing: Drawing) {
  const { W, P, ice, at, path, dot, wave, box, oval, word, catHead } = drawing;
  word();
  at(68, 296, 0, 1, () => {
    oval(0, -54, 55, 57, ice);
    catHead(0, -125, 0.13 * wave(0), ice, false);
    oval(-24, -10, 22, 10, W);
    at(39, -57, 0.44 * wave(0), 1, () => box(-9, -13, 75, 26, ice, 13));
  });
  const x = 703 + 68 * wave(0);
  path('M128 251Q195 291 273 268T416 271T' + x + ' 270', P, 5);
  at(x, 240, x / 55, 1, () => {
    dot(0, 0, 56, P);
    for (let i = -1; i <= 1; i++)
      at(0, 0, i * 1.04, 1, () => path('M-44 -31Q-10 -2 -43 32M-32 -43Q23 0 -22 47', '#d44c86', 5));
  });
}

// День шоколада
export function choco(drawing: Drawing) {
  const { sin, PI, W, Y, R, B, path, star, box, word, duo, frame } = drawing;
  const { t } = frame;
  duo((d) => {
    box(-73, -195, 146, 195, '#6d3629', 9);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) {
        box(-67 + j * 46, -188 + i * 45, 41, 40, '#a05a39', 6);
        box(-61 + j * 46, -182 + i * 45, 29, 26, '#bd7650', 4);
      }
    path('M-73 -188Q-55 -207 0 -198Q66 -202 73 -188V-175H-73Z', '#59281e');
    for (let j = 0; j < 4; j++) {
      const z = 0.5 + 0.5 * sin((t * PI) / 3 + j * 2 + d);
      box(-73 + j * 40, -183, 26, 33 + z ** 2 * 44, '#59281e', 13);
    }
    path('M-73 0V-85L73 -104V0Z', d < 0 ? R : B);
    path('M-73 -84L73 -104L-73 -111Z', W);
    star(0, -44, 24, Y, 5);
  });
  word([W], 0);
}

// День рождения Telegram
export function telegram(drawing: Drawing) {
  const { sin, cos, PI, W, ice, at, path, dot, word, frame } = drawing;
  const { t } = frame;
  const a = (t * PI) / 3;
  function plane() {
    at(400 + 311 * cos(a), 141 + 110 * sin(a), Math.atan2(110 * cos(a), -311 * sin(a)), 0.66, () => {
      path('M-77 -50L83 0L-58 50L-34 5Z', ice);
      path('M-77 -50L83 0L-34 5Z', W);
      path('M-34 5L83 0L-58 50Z', '#369ee6');
    });
  }
  for (let i = 1; i <= 38; i++)
    dot(400 + 311 * cos(a - 0.048 * i), 141 + 110 * sin(a - 0.048 * i), 3.6 - i * 0.09, ice);
  if (sin(a) < 0) plane();
  word(['#37adf0'], 0);
  if (sin(a) >= 0) plane();
}

// День рождения Linux
export function penguin(drawing: Drawing) {
  const { c, tau, sin, cos, PI, W, Y, R, mint, at, path, dot, ease, wave, box, oval, word, arc, frame } =
    drawing;
  const { t } = frame;
  word([W], 0);
  const ink = '#151923',
    edge = '#657083',
    gold = '#ffb72d';
  at(61, 296, 0, 1, () => {
    for (const d of [-1, 1]) oval(36 * d, -13, 30, 13, gold);
    at(0, -19, 0.035 * wave(0), 1, () => {
      for (const d of [-1, 1])
        at(d * 51, -93, d < 0 ? 0.48 : -1.1 - 0.41 * sin((2 * t * PI) / 3), 1, () => {
          oval(0, 34, 19, 52, edge);
          oval(0, 34, 16, 49, ink);
        });
      oval(0, -70, 75, 83, edge);
      oval(0, -70, 72, 81, ink);
      oval(3, -55, 54, 62, W);
      at(0, -148, 0.06 * wave(1), 1, () => {
        arc(0, 0, 75, PI, 2 * PI, mint, 10);
        dot(0, 0, 66, ink);
        for (const d of [-1, 1]) {
          oval(22 * d + 4, 7, 31, 39, W);
          box(d * 72 - 11, -17, 22, 51, mint, 10);
          const blink = 1 - ease((cos((t * PI * 2) / 3) - 0.96) / 0.04);
          oval(22 * d + 9, 5, 6, 1.4 + 8 * blink, ink);
        }
        path('M-10 20Q5 8 25 19L7 33Z', gold);
      });
    });
  });
  at(738, 296, 0, 1, () => {
    box(-111, -161, 222, 149, '#8993a2', 13);
    box(-103, -153, 206, 132, '#202733', 8);
    box(-124, -16, 248, 16, '#c9d1da', 8);
    box(-24, -16, 48, 7, '#8993a2', 3);
    for (let j = 0; j < 3; j++) dot(-84 + j * 18, -136, 5, [R, Y, mint][j]);
    const q = t % 6,
      n = Math.min(5, Math.floor(q * 3));
    c.font = 'bold 34px Menlo,monospace';
    c.textAlign = 'left';
    c.fillStyle = mint;
    c.fillText('$', -87, -89);
    c.fillStyle = W;
    c.fillText('uname'.slice(0, n), -47, -89);
    if (q < 2) box(-46 + 20.5 * n, -112, 4, 29, mint);
    else {
      c.fillStyle = gold;
      c.fillText('Linux', -87, -44);
      if (cos(t * tau) > 0.02) box(24, -48, 18, 4, mint);
    }
  });
}
