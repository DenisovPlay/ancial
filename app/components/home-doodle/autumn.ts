import type { Drawing } from './drawing';

// День знаний
export function school(drawing: Drawing) {
  const { c, tau, sin, PI, W, Y, R, ice, orange, at, path, dot, wave, box, word, books, pencils, frame } =
    drawing;
  const { t } = frame;
  pencils();
  books(724, 296, 3);
  at(721, 116, 0.31 * sin(t * tau), 1, () => {
    dot(0, 43, 14, orange);
    dot(0, -62, 16, Y);
    path('M-63 40Q-43 25 -41 -11C-40 -71 40 -71 41 -11Q43 25 63 40Z', Y);
    box(-62, 30, 124, 13, orange, 6);
    path('M-40 -92L40 -43L44 -90L-40 -45Z', R);
  });
  at(400 + 340 * wave(-PI / 2), 23 + 40 * wave(1), 0.16 * wave(0), 1, () => {
    c.scale(Math.tanh(6 * wave(0)), 1);
    path('M-65 -30L87 -11L-32 34L-21 4Z', W);
    path('M-21 4L87 -11L-32 34Z', ice);
  });
  word();
}

// День программиста
let pixels: [number, number, number][] | undefined;
export function codeDay(drawing: Drawing) {
  const { c, letters, sin, PI, W, B, G, ice, mint, navy, ease, wave, box, label, sides, word, frame } =
    drawing;
  const { t } = frame;
  sides((d) => {
    box(-94, -155, 188, 128, ice, 16);
    box(-83, -144, 166, 105, navy, 8);
    box(-18, -30, 36, 30, ice);
    box(-65, -8, 130, 8, ice);
    label(d < 0 ? '</>' : '{ }', 0, -76, 57, mint);
  });
  const k = (1 + wave(-PI / 2)) / 2;
  for (let i = 0; i < 20; i++) label((i + Math.floor(t * 4)) % 2, 160 + i * 25, 30 + 24 * wave(i), 22, G);
  if (!pixels) {
    const tmp = document.createElement('canvas');
    tmp.width = 404;
    tmp.height = 122;
    const ctx = tmp.getContext('2d');
    if (!ctx) return;
    for (const p of letters) ctx.fill(p);
    const data = ctx.getImageData(0, 0, 404, 122).data;
    pixels = [];
    for (let x = 0; x < 400; x += 9)
      for (let y = 0; y < 120; y += 9) {
        let filled = 0;
        for (let u = x; u < x + 9; u++)
          for (let v = y; v < y + 9; v++) filled += data[(v * 404 + u) * 4 + 3] || 0;
        if (filled > 6500) pixels.push([x, y, ((x * 13 + y * 71) % 103) / 103]);
      }
  }
  const mix = ease(k * 3);
  c.save();
  c.globalAlpha = 1 - mix;
  word([mint, W], 0);
  c.restore();
  for (const [x, y, h] of pixels) {
    const f = ease((k - 0.3 - h * 0.43) * 4);
    c.save();
    c.globalAlpha = mix * (1 - 0.81 * f);
    box(
      198 + x + f * 95 * sin(18 * h),
      134 + y - f * (85 + 85 * h),
      8,
      8,
      h > 0.72 ? B : x % 200 < 100 ? mint : W,
    );
    c.restore();
  }
}

// Международный день музыки
export function music(drawing: Drawing) {
  const { sin, PI, W, B, P, ice, purple, navy, palette, at, path, dot, logo, box, sides, flight, frame } =
    drawing;
  const { t } = frame;
  sides(() => {
    box(-71, -181, 142, 181, purple, 17);
    for (const i of [-130, -51]) {
      dot(0, i, 38, navy);
      dot(0, i, 26 + 5 * sin(t * 4 * PI), B);
      dot(0, i, 12, W);
    }
  });
  flight((i) => {
    dot(0, 0, 10, palette[i % 6]);
    path('M8 0V-42L29 -30', palette[i % 6], 6);
  }, 9);
  logo((i) => [i === 3 ? 'transparent' : W, 4 * sin(4 * t * PI + i)]);
  at(550, 179, t * PI, 1, () => {
    dot(0, 0, 57, purple);
    dot(0, 0, 52, navy);
    for (let i = 0; i < 4; i++) {
      const p = new Path2D();
      p.arc(0, 0, 28 + i * 6, 0.31, 1.72);
      path(p, ice, 2);
    }
    dot(0, 0, 20, P);
    dot(0, 0, 6, W);
  });
}

// День учителя
export function teacher(drawing: Drawing) {
  const { options, W, Y, R, G, brown, at, dot, star, wave, box, label, word, leaf, books } = drawing;
  books(710, 296, 4);
  at(725, 139, 0.09 * wave(1), 1, () => {
    dot(-12, 0, 30, R);
    dot(12, 0, 30, R);
    leaf(0, -24, 0.81, 0.55, G);
  });
  box(20, 150, 12, 146, brown);
  box(125, 150, 12, 146, brown);
  box(-43, 68, 232, 165, '#c99356', 10);
  box(-32, 79, 210, 143, '#216356', 7);
  at(73, 153, -0.09, 1, () => label(options.alphabet[0] + ' + ' + options.alphabet[1], 0, 0, 49, W));
  box(48 + 47 * wave(1), 169, 42, 10, W, 4);
  word();
  for (let i = 0; i < 6; i++) star(180 + i * 94, 23 + 29 * wave(i), 16, Y, 5);
}

// Хеллоуин
export function halloween(drawing: Drawing) {
  const { c, tau, cos, W, Y, G, orange, purple, navy, at, path, star, wave, box, oval, sides, word, frame } =
    drawing;
  const { t } = frame;
  sides((d) => {
    box(-8, -126, 17, 59, G, 7);
    for (let i = -1; i <= 1; i++) oval(i * 42, -57, 43, 57, i ? orange : '#ffaf34');
    path(
      'M-55 -79L-13 -63H-51ZM55 -79L13 -63H51ZM-46 -44L-22 -36L-11 -44L0 -29L16 -42L23 -32L46 -44Q0 6 -46 -44',
      wave(d) > 0.55 ? Y : navy,
    );
  });
  for (let i = 0; i < 4; i++)
    at([62, 226, 576, 742][i] + 31 * wave(i), 18 + 39 * wave(2 * i), 0, 1, () => {
      c.scale(1, 0.78 + 0.39 * cos(t * tau * 2 + i));
      path(
        'M0 0Q-21 -40 -57 -22Q-28 -18 -41 8Q-19 1 -21 21L0 9L21 21Q19 1 41 8Q28 -18 57 -22Q20 -40 0 0',
        purple,
      );
    });
  at(400, 20 + 5 * wave(0), -0.27, 1, () => {
    path('M13 -54A55 55 0 1 0 51 22A46 46 0 0 1 13 -54', Y);
    star(27, -21, 11, W);
    star(54, -48, 6, Y);
  });

  word([orange, purple, W, orange]);
}

// День народного единства
export function unity(drawing: Drawing) {
  const { cos, W, Y, R, B, ice, at, path, star, wave, box, sides, word } = drawing;
  sides((d) => {
    for (let i = -1; i < 2; i++)
      at(67 * i, 0, 0, 1, () => {
        const h = 144 + 37 * cos(i + d) + 36 * (1 - i * i);
        box(-32, -h, 64, h, [ice, B, ice][i + 1]);
        path('M-34 ' + -h + 'L0 ' + (-h - 68) + 'L34 ' + -h + 'Z', R);
        for (let j = 0; j < 3; j++)
          for (let k = 0; k < 2; k++)
            box(-20 + 27 * k, -38 - 40 * j, 13, 22, wave(i + j + d + k) > 0.05 ? Y : W, 5);
        if (!i) star(0, -h - 69, 17, Y, 5);
      });
  });
  for (let j = 0; j < 3; j++)
    at(400 + 181 * wave(j), 31 + j * 25 + 9 * wave(2 * j), 0, 1, () =>
      path('M-34 -16Q0 -13 0 0Q5 -19 36 -18', W, 5),
    );
  word();
}

// День матери
export function mum(drawing: Drawing) {
  const { W, R, G, P, ice, at, path, wave, flower, sides, word, leaf, heart, flight } = drawing;
  sides((d) => {
    for (let i = -1; i <= 1; i++)
      at(0, -16, 0.39 * i + 0.04 * wave(i + d), 1, () => {
        path('M0 0V-163', G, 6);
        leaf(0, -61, 0.62, 0.78, G);
        flower(0, -170, i ? 1.06 : 1.36, [P, R, W][i + 1], i + d);
      });
    path('M-85 -110L-24 0H24L85 -110L0 -72Z', ice);
    path('M-33 -61L33 -26V-61L-33 -26Z', P);
  });
  heart(400, 32, 1.15 + 0.12 * wave(0), P);
  flight((i) => heart(0, 0, 0.24, i % 2 ? R : P), 8);
  word([W, P]);
}

// День рождения Яндекса
export function yandex(drawing: Drawing) {
  const { W, brandBirthday } = drawing;
  brandBirthday(['#ff3333', W, W, W]);
}

// День рождения Google
export function google(drawing: Drawing) {
  const { brandBirthday } = drawing;
  brandBirthday(['#4285f4', '#ea4335', '#fbbc05', '#34a853']);
}

// Осень
export function autumn(drawing: Drawing) {
  const { sin, PI, W, Y, R, orange, at, path, dot, mod, wave, box, sides, word, leaf, ground, frame } =
    drawing;
  const { t } = frame;
  for (let i = 0; i < 28; i++) {
    const k = mod(i * 0.618 + t / 3);
    path('M' + (((i * 89) % 900) - 55) + ' ' + (k * 335 - 66) + 'l-4 16', '#80b5cc', 2);
  }
  for (let i = 0; i < 14; i++) {
    const k = mod(i * 0.732 + t / 6);
    leaf(
      -32 + ((i * 197) % 860) + 57 * wave(i),
      k * 356 - 45,
      7 * k + i,
      0.64 * sin(k * PI),
      [R, Y, orange][i % 3],
    );
  }
  sides((d) => {
    for (let i = 0; i < 2; i++)
      at(i ? 48 : -32, 0, 0, i ? 0.72 : 1, () => {
        box(-21, -101, 42, 108, W, 20);
        path('M-66 -77Q-59 -159 0 -159Q62 -152 66 -77Z', d > 0 ? orange : R);
        dot(0, -136, 10, W);
        dot(-30, -109, 7, W);
        dot(27, -102, 8, W);
      });
  });
  ground(orange);
  word([Y, W, orange, W]);
}

// День рождения смайлика
export function smiley(drawing: Drawing) {
  const { c, W, Y, at, dot, star, ease, wave, logo, box, sides, arc, face, frame } = drawing;
  const { t } = frame;
  const k = ease((t - 0.25) / 0.88) - ease((t - 3.8) / 1.1);
  sides((d) => face(0, -53, 1.18, d < 0 ? 3 : 1));
  c.save();
  c.globalAlpha = 1 - k;
  logo(() => [W, 0, 0.15 * k, 1 - 0.56 * k]);
  c.restore();
  at(400, 186, 0.12 * wave(0), k, () => {
    dot(-81, -30, 15, Y);
    dot(-81, 30, 15, Y);
    box(-37, -10, 71, 20, Y, 10);
    arc(8, 0, 90, -0.96, 0.96, Y, 19);
  });
  for (let i = 0; i < 5; i++) star(180 + i * 110, 37 + 22 * wave(i), 10, Y);
}

// Всемирный день телевидения
export function tvDay(drawing: Drawing) {
  const { c, sin, cos, PI, W, Y, R, B, G, P, ice, navy, brown, path, dot, mod, box, sides, word, frame } =
    drawing;
  const { t } = frame;
  sides((d) => {
    box(-67, -24, 22, 24, brown);
    box(45, -24, 22, 24, brown);
    path('M-45 -233L0 -174L48 -244', ice, 6);
    box(-106, -177, 212, 161, '#bb6a40', 19);
    box(-94, -163, 159, 134, navy, 17);
    c.save();
    const a = new Path2D();
    a.roundRect(-86, -155, 143, 118, 12);
    c.clip(a);
    for (let i = 0; i < 6; i++) box(-86 + i * 24, -155, 24, 118, [Y, ice, G, P, R, B][i]);
    box(-86, -155 + 118 * mod(t / 2 + d * 0.2), 143, 11, '#ffffff77');
    c.restore();
    dot(85, -126, 13, Y);
    dot(85, -87, 13, W);
    for (let i = 0; i < 3; i++) box(74, -63 + i * 7, 22, 3, navy);
  });
  word([W], 0);
  const u = mod(t / 3);
  for (let i = 0; i < 27; i++) {
    const q = i / 26;
    dot(128 + 547 * q, 52 + 11 * q - 55 * sin(q * PI), 2.2, '#7094b8');
  }
  for (let i = 0; i < 10; i++) {
    const q = (u - i * 0.019) / 0.81;
    if (q >= 0 && q <= 1) dot(128 + 547 * q, 52 + 11 * q - 55 * sin(q * PI), 9 - i * 0.8, Y);
  }
  dot(128, 52, 8 + 7 * Math.pow(cos(PI * u), 24), Y);
  dot(675, 63, 8 + 7 * Math.exp(-(((u - 0.82) / 0.09) ** 2)), Y);
}

// Всемирный день животных
export function animals(drawing: Drawing) {
  const { sin, cos, PI, W, Y, mod, word, grass, paw, frame } = drawing;
  const { t } = frame;
  word();
  grass();
  for (let i = 0; i < 11; i++) {
    const k = mod(t / 6 - i / 13);
    paw(
      7 + i * 78,
      190 - 156 * sin((i * PI) / 10) + (i % 2) * 34,
      1.57 - 0.92 * cos((i * PI) / 10),
      Math.min(1, sin(k * PI) * 2.8),
      i % 2 ? Y : W,
    );
  }
}

// Всемирный день почты
export function mailDay(drawing: Drawing) {
  const { c, sin, PI, W, R, B, ice, navy, at, path, dot, ease, box, word, duo, envelope, frame } = drawing;
  const { t } = frame;
  word([W], 0);
  const u = 1 - Math.abs(1 - t / 3),
    k = ease((u - 0.18) / 0.64);
  const x = 65 + 670 * k,
    y = 204 - 172 * ease(Math.min(u, 1 - u) / 0.41);
  duo((d) => {
    box(-11, -94, 22, 94, ice);
    box(-73, -169, 146, 110, B, 17);
    box(-57, -147, 114, 13, navy, 6);
    at(-63, -150, -1.35 * (d < 0 ? ease((u - 0.2) / 0.16) : 1 - ease((u - 0.64) / 0.16)), 1, () => {
      path('M0 0V-64', W, 6);
      path('M-3 -67H-39V-44H-3Z', R);
      dot(0, 0, 7, W);
    });
    box(-30, -106, 60, 10, W, 4);
  });
  c.save();
  c.beginPath();
  c.rect(-140, -104, 1080, 260);
  c.clip();
  envelope(x, y, 0.91, 0.19 * sin(2 * PI * u) * sin(PI * k));
  c.restore();
}

// Международный день анимации
export function ink(drawing: Drawing) {
  const { c, sin, PI, W, Y, P, ice, navy, at, path, star, wave, box, word, duo, frame } = drawing;
  const { t } = frame;
  const k = (1 + wave(-PI / 2)) / 2,
    x = 184 + 431 * k;
  word(['#697180'], 0);
  c.save();
  c.beginPath();
  c.rect(170, 110, x - 170, 160);
  c.clip();
  word([W], 0);
  c.restore();
  at(x, 174 + 23 * sin(31 * k), 0.54, 1, () => {
    box(-16, -207, 32, 171, Y);
    box(-16, -222, 32, 26, P, 6);
    box(-16, -199, 32, 12, ice);
    path('M-16 -36L0 0L16 -36Z', W);
    path('M-6 -14H6L0 0Z', navy);
  });
  duo(() => {
    for (let i = 0; i < 3; i++) box(-66 + i * 6, -118 - i * 9, 142, 118, '#8099c2', 8);
    box(-46, -128, 122, 98, W, 4);
    star(14, -79, 34, Y, 5, (t * PI) / 3);
  });
}

// День отца
export function father(drawing: Drawing) {
  const { c, W, Y, R, B, navy, at, path, dot, wave, oval, word, heart } = drawing;
  function bird(x: number, s: number, d: number) {
    at(x, 296, 0, s, () => {
      c.scale(d, 1);
      oval(-34, -10, 30, 10, Y);
      oval(34, -10, 30, 10, Y);
      oval(0, -93, 76, 87, '#517295');
      oval(0, -82, 56, 73, W);
      for (const j of [-1, 1])
        at(j * 57, -129, j * (0.31 + 0.27 * wave(d)), 1, () => oval(0, 41, 17, 53, '#365371'));
      at(0, -169, 0.08 * wave(d), 1, () => {
        dot(0, 0, 68, '#517295');
        for (const j of [-1, 1]) {
          oval(j * 22, -1, 30, 40, W);
          dot(7 + j * 21, -6, 7, navy);
        }
        path('M-14 7H27L7 26Z', Y);
      });
      path('M-32 -132L32 -103V-132L-32 -103Z', d > 0 ? R : B);
      dot(0, -117, 9, d > 0 ? '#b3303a' : navy);
    });
  }
  bird(62, 1, 1);
  bird(736, 0.74, -1);
  heart(400, 38, 0.91 + 0.07 * wave(1), R);
  word([W], 0);
}

// День рождения ВКонтакте
export function vkDay(drawing: Drawing) {
  const { brandBirthday } = drawing;
  brandBirthday(['#1683fd', '#1683fd', '#1683fd', '#1683fd']);
}
