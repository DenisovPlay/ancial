import type { Drawing } from './drawing';

// Первый день весны
export function thaw(drawing: Drawing) {
  const { sin, PI, W, G, ice, mint, at, path, dot, mod, wave, drifts, sides, word, leaf, sun, frame } =
    drawing;
  const { t } = frame;
  sun(558, 19, 1);
  word();
  sides((d) => {
    for (let j = -1; j < 2; j++)
      at(j * 59, 0, 0.16 * j, 1, () => {
        const h = 120 + 46 * wave(j + d) + 25 * (1 - j * j);
        path('M0 0Q-25 ' + (-h - 55) + ' 22 ' + -h, G, 6);
        leaf(0, -3, -0.52, 0.98, G);
        leaf(0, -12, 0.36, 1.2, mint);
        at(22, -h, -0.32, 1, () => {
          path('M0 0Q-27 9 -25 48L-10 39L0 55L11 39L26 48Q26 8 0 0', W);
          dot(0, 0, 8, G);
        });
      });
  });
  drifts();
  for (let i = 0; i < 15; i++) {
    const q = mod(i * 0.62 + t / 3);
    dot(70 + 47 * i, -15 + 260 * q, 4 * sin(PI * q), ice);
  }
}

// Международный женский день
export function spring(drawing: Drawing) {
  const { c, tau, sin, cos, PI, W, Y, R, G, P, at, path, dot, mod, wave, logo, flower, frame } = drawing;
  const { t } = frame;
  for (const j of [-1, 1])
    at(400 + j * 326, 296, 0, 1.18, () => {
      c.scale(j, 1);
      path('M0 6Q-42 -84 19 -139M-10 -25Q50 -66 66 -55M-17 -69Q-59 -138 -68 -151', G, 6);
      path(
        'M-6 -5Q54 3 65 -34Q10 -42 -6 -5M-17 -44Q-61 -52 -47 -84Q-11 -79 -17 -44M-5 -104Q53 -94 64 -132Q20 -141 -5 -104',
        G,
      );
      flower(17, -142, 1.3, P, j);
      flower(65, -67, 0.88, W, j + 2);
      flower(-64, -154, 0.79, '#ff7464', j + 1);
    });
  logo((i) => [[W, P, W, P][i], -7 * wave(i * 1.6), 0.04 * wave(i)]);
  for (let i = 0; i < 20; i++) {
    const q = mod(i * 0.71 + t / 6);
    at(160 + ((i * 97) % 478) + 40 * wave(i), q * 264, q * 9, sin(q * PI), () =>
      path('M0 0Q-16 -9 0 -18Q10 -7 0 0', P),
    );
  }
  at(400 + 136 * wave(-1), 75 + 26 * sin((t * tau) / 3), 0.25 * wave(2), 1, () => {
    for (const j of [-1, 1])
      at(0, 0, 0, 1, () => {
        c.scale(j * (0.64 + 0.35 * cos(t * tau * 3)), 1);
        path('M0 0C48 -59 53 -5 22 1C45 26 6 36 0 0', Y);
        dot(25, -12, 6, R);
      });
    path('M0 -7V14', W, 5);
  });
}

// День смеха
export function fools(drawing: Drawing) {
  const {
    c,
    letters,
    letter,
    frame,
    sin,
    PI,
    Y,
    R,
    orange,
    navy,
    palette,
    at,
    path,
    dot,
    star,
    ease,
    wave,
    oval,
    sides,
  } = drawing;
  const { t } = frame;
  sides((d) => {
    const h = 97 + 37 * wave(d);
    for (let i = 0; i < 8; i++) oval(0, (-h * i) / 8, 32, 9, i % 2 ? Y : orange);
    at(0, -h - 37, 0.18 * wave(d), 1, () => {
      dot(0, 0, 51, Y);
      dot(-18, -9, 6, navy);
      dot(18, -9, 6, navy);
      path('M-28 7Q0 49 28 7', navy, 6);
      dot(0, 2, 12, R);
    });
  });
  const k = ease((t - 0.6) / 0.8) - ease((t - 3.4) / 0.8);
  letters.forEach((_, i) => {
    const x = [50, 150, 251, 351][i],
      d = i % 2 ? -1 : 1;
    at(
      198 + x + 100 * k * d + (i - 1.5) * 29 * frame.hover,
      182 - d * 55 * sin(k * PI) + 25 * d * frame.hover,
      d * k * PI * 2 + 0.22 * d * frame.hover,
      1,
      () => {
        c.translate(-x, -48);
        letter(i, palette[i]);
      },
    );
  });
  for (let i = 0; i < 5; i++) star(217 + i * 91, 33 + 16 * wave(i), 14, palette[i], 5, (t * PI) / 3);
}

// День космонавтики
export function space(drawing: Drawing) {
  const { tau, sin, cos, PI, W, Y, R, B, ice, at, path, dot, star, wave, dots, dust, logo, frame } = drawing;
  const { t } = frame;
  dust(W);
  dots(130, 192, 9, B);
  dots(671, 119, 8, B);
  for (const j of [-1, 1])
    at(400 + 328 * j, 296, 0, 1, () => {
      path('M-70 0Q-38 -25 -10 -20Q21 -52 82 0Z', ice);
      dots(0, -9, 7, B);
    });
  at(80, 267, 0, 1, () => {
    path('M0 0V-80', W, 4);
    path('M2 -79Q31 -90 55 -77V-49Q30 -62 2 -51Z', R);
    star(22, -66, 10, Y, 5);
  });
  function orbit(a: number) {
    return [403 + 301 * cos(a), 157 + 85 * sin(a) - 44 * cos(a)];
  }
  const a = (t * tau) / 6 + PI;
  for (let j = 0; j < 125; j++) {
    const [x, y] = orbit(a - j * 0.0499);
    dot(x, y, 3.8 - 0.023 * j, ice);
  }
  star(654, 201, 23, Y);
  star(204, 69, 14, Y);
  function rocket() {
    const [x, y] = orbit(a);
    at(x, y, Math.atan2(85 * cos(a) + 44 * sin(a), -301 * sin(a)), 1, () => {
      path('M-28 0L-74 0', R, 10);
      path('M-30 0L-49 0', Y, 6);
      path('M-10 -12Q-28 -37 -50 -25L-32 0L-50 25Q-28 37 -10 12', R);
      path('M-34 -11Q11 -34 51 0Q11 34 -34 11Z', W);
      path('M26 -15Q43 -8 51 0Q43 8 26 15Z', R);
      dot(1, 0, 12, B);
      dot(4, -3, 4, ice);
    });
  }
  if (sin(a) < 0) rocket();
  logo((i) => [i == 3 ? Y : W, 6 * wave(i), 0.035 * wave(i)]);
  at(550, 181 + 6 * wave(3), -0.36, 1, () => path('M-40 -8C-109 -2 -32 23 48 10Q91 0 42 -8', ice, 6));
  if (sin(a) >= 0) rocket();
}

// Пасха
export function easter(drawing: Drawing) {
  const {
    c,
    sin,
    cos,
    W,
    Y,
    B,
    G,
    P,
    ice,
    orange,
    navy,
    palette,
    at,
    path,
    dot,
    wave,
    dots,
    box,
    oval,
    word,
  } = drawing;
  at(67, 296, 0, 1, () => {
    box(-70, -144, 140, 144, '#c77540', 16);
    path(
      'M-70 -110V-146C-70 -208 70 -208 70 -146V-118Q70 -98 56 -105Q44 -108 45 -124Q32 -134 27 -116Q24 -91 9 -99Q-1 -103 -2 -117Q-6 -127 -20 -121Q-44 -97 -47 -120Q-64 -94 -70 -110',
      W,
    );
    for (let i = 0; i < 8; i++)
      at(-51 + 15 * i, -143 - 21 * cos((i - 3.5) * 0.4) + 9 * sin(i * 5), i, 1, () =>
        box(-3, -7, 6, 14, palette[i % 6], 3),
      );
    at(0, -52, 0, 1, () => {
      path(
        'M-40 -19L-11 19M-40 19L-11 -19M6 19V-19H24C44 -19 44 0 24 0H6H26C47 0 47 19 26 19Z',
        '#ffdf92',
        8,
      );
    });
  });
  at(738, 296, 0, 1, () => {
    const h = 118 + 24 * wave(0);
    c.save();
    c.beginPath();
    c.rect(-72, -212, 144, 153);
    c.clip();
    box(-49, -h, 98, h, Y, 30);
    dot(0, -h, 52, Y);
    dot(-20, -h - 6, 6, navy);
    dot(20, -h - 6, 6, navy);
    at(0, -h, 0, 1, () => path('M-12 6H12L0 18Z', orange));
    c.restore();
    path('M-72 -88L-48 -61L-25 -87L0 -63L27 -90L51 -61L72 -86Q68 0 0 0Q-71 0 -72 -88', ice);
    dots(0, -33, 6, W);
  });
  for (let i = -1; i < 2; i++)
    at(400 + i * 110, 39 + 12 * wave(i), 0.19 * wave(i), 1, () => {
      oval(0, 0, 35, 48, [P, B, G][i + 1]);
      path('M-33 -10L-13 9L0 -11L17 9L33 -10', W, 6);
      dot(0, 20, 5, Y);
    });
  word();
}

// День Земли
export function earth(drawing: Drawing) {
  const {
    c,
    tau,
    W,
    B,
    G,
    ice,
    mint,
    brown,
    at,
    path,
    dot,
    wave,
    dots,
    logo,
    box,
    oval,
    sides,
    ground,
    frame,
  } = drawing;
  const { t } = frame;
  sides((d) => {
    for (let i = -1; i <= 1; i++)
      at(41 * i, 0, i * 0.31 + 0.08 * wave(d + i), 1, () => {
        box(-6, -120, 12, 130, brown);
        oval(0, -124, 40, 65, i ? G : mint);
        path('M0 -64V-157M0 -121L-22 -143M0 -93L19 -119', '#218e78', 5);
      });
  }, 355);
  ground();
  logo((i) => [i === 3 ? 'transparent' : W]);
  at(551, 179, 0, 0.71, () => {
    dot(0, 0, 60, B);
    const p = new Path2D();
    p.arc(0, 0, 60, 0, tau);
    c.clip(p);
    for (let i = -1; i < 2; i++)
      at(200 * i - (200 * t) / 6, 0, 0, 1, () => {
        path(
          'M-87 -30L-75 -55L-36 -48L-21 -31L-52 -5L-31 3L-8 12L-33 54L-49 21L-43 4L-66 -10Z M0 -47L45 -62L88 -26L62 4L44 -11L30 4L15 -13L-14 -16Z M-14 -9L24 -6L36 15L13 44L-4 26Z',
          mint,
        );
      });
    dots(0, 46, 9, ice);
  });
  for (let i = 0; i < 3; i++)
    at(219 + 179 * i + 48 * wave(i), 28 + 27 * wave(i + 1), 0, 0.66, () => {
      dot(0, 0, 33, W);
      box(-68, -7, 136, 34, W, 17);
    });
}

// Праздник Весны и Труда
export function may(drawing: Drawing) {
  const { W, Y, R, P, ice, at, path, dot, wave, flower, box, sides, word, balloon } = drawing;
  sides(() => {
    box(-4, -289, 8, 289, ice);
    dot(0, -289, 10, Y);
    box(-15, -17, 30, 17, ice);
  }, 305);
  for (const d of [-1, 1]) {
    const x = 400 + d * 340;
    balloon(x - 40, 96, R, d);
    balloon(x + 37, 44, Y, d + 1);
    balloon(x + 18, 147, P, d + 2);
    flower(x, 261, 0.98, W, d);
  }
  path('M95 10Q400 91 705 10', W, 4);
  for (let i = 0; i < 9; i++)
    at(154 + i * 61, 50 - (i - 4) ** 2 * 1.6, 0.15 * wave(i), 1, () =>
      path('M-23 0H23L0 47Z', i % 2 ? R : W),
    );
  word();
}

// День Победы
export function victory(drawing: Drawing) {
  const { W, Y, R, G, orange, at, path, dot, star, wave, flower, word, leaf } = drawing;
  for (let j = 0; j < 3; j++)
    at(256 + j * 140, 16 + 37 * wave(j), -0.14, 1, () => {
      path('M-52 14L-11 -2L-46 -48L0 -9L35 -35L14 0L56 -5L48 2L5 9Z', W);
    });
  at(76, 296, 0, 1, () => {
    path('M-109 0L-51 -28H52L111 0Z', Y);
    for (let i = 0; i < 3; i++)
      at(0, -22, 0.28 * wave(i * 3), 1 - i * 0.22, () =>
        path('M-21 1C-72 -51 -9 -75 1 -157Q28 -120 22 -79L43 -105Q66 -25 19 0Z', [R, orange, Y][i]),
      );
  });
  for (let i = -1; i <= 1; i++)
    at(727, 296, 0.33 * i + 0.03 * wave(i), 1, () => {
      path('M0 0V-143', G, 6);
      leaf(0, -33, 0.58, 0.94, G);
      flower(0, -152, 1.15, '#e9454c', i);
      dot(0, -152, 23, '#c92e3b');
      star(0, -152, 20, R, 10);
    });
  word([W], 0);
}

// Общероссийский день библиотек
export function library(drawing: Drawing) {
  const { options, B, ice, palette, wave, dust, label, word, books, book } = drawing;
  books(75, 296, 5, 1.25);
  book(726, 296, 1.1, B);
  dust(ice);
  word();
  for (let i = 0; i < 5; i++) label(options.alphabet[i], 202 + i * 98, 59 + 29 * wave(i), 48, palette[i]);
}

// Весна
export function springtime(drawing: Drawing) {
  const { c, sin, PI, W, P, mint, brown, at, path, mod, wave, flower, oval, word, leaf, grass, frame } =
    drawing;
  const { t } = frame;
  grass();
  word([mint, W]);
  for (const d of [-1, 1])
    at(400 + d * 388, 296, 0, 1, () => {
      c.scale(-d, 1);
      path('M0 0Q-23 -253 177 -284M22 -154Q-20 -202 -17 -271M76 -224Q148 -211 195 -248', brown, 13);
      for (let i = 0; i < 10; i++) {
        const x = i < 3 ? -21 + i * 7 : 32 + (i - 3) * 26,
          y = i < 3 ? -275 + i * 29 : -199 - 67 * Math.abs(sin(i * 4));
        flower(x, y, 0.79, P, i);
        leaf(x, y, 1.1, 0.55, mint);
      }
    });
  for (let i = 0; i < 25; i++) {
    const k = mod(i * 0.762 + t / 6);
    at(((i * 91) % 812) + 34 * wave(i), k * 334 - 47, k * 7, sin(PI * k), () => oval(0, 0, 5, 11, P));
  }
}

// День числа π
export function piDay(drawing: Drawing) {
  const { Y, ice, navy, at, path, wave, box, label, word, duo } = drawing;
  duo(() => {
    path('M-78 0L59 -145V0Z M-19 -24H37V-83Z', Y);
    for (let i = 0; i < 6; i++) box(-47 + i * 17, -17, 4, 14, navy);
  });
  word();
  at(400, 8, 0, 1, () => path('M-50 -16Q-42 -30 -29 -30H46M-20 -28L-28 51M20 -28V34Q20 55 40 48', Y, 13));
  ['3.14', 'r²', '2πr', '360°'].forEach((v, i) =>
    at([65, 237, 561, 735][i], 50 + 28 * wave(i), 0.13 * wave(i + 1), 1, () => label(v, 0, 0, 46, ice)),
  );
}

// День Рунета
export function runet(drawing: Drawing) {
  const { sin, PI, W, G, ice, mint, navy, at, path, dot, mod, wave, box, label, word, frame } = drawing;
  const { t } = frame;
  at(64, 296, 0, 1, () => {
    box(-96, -195, 192, 164, '#beb7a5', 10);
    box(-80, -180, 160, 114, navy, 9);
    label('.RU', -7, -109, 48, mint);
    box(47, -109, 19, 5, wave(0) > 0 ? mint : navy);
    dot(65, -48, 6, G);
    box(-101, -28, 202, 28, W, 5);
    box(0, -19, 75, 6, navy);
  });
  at(736, 296, 0, 1, () => {
    box(-88, -181, 176, 181, '#929eaa', 15);
    box(-88, -189, 176, 171, '#e4e7e3', 15);
    box(-73, -174, 146, 140, '#faf7eb', 12);
    const hit = Math.pow(Math.max(0, wave(0)), 12);
    at(0, -97 + hit * 5, 0, 1, () => {
      path('M43 -34V10H-44M-20 -14L-44 10L-20 34', navy, 12);
    });
  });
  word([W, ice], 0);
  for (let i = 0; i < 5; i++) {
    const q = mod(t / 3 - i * 0.086);
    at(64 + 672 * q, 93 - 77 * sin(q * PI), 0, sin(PI * q), () => {
      box(-7, -7, 14, 14, i % 2 ? ice : mint);
    });
  }
}

// День электросвязи и информационного общества
export function telecom(drawing: Drawing) {
  const { W, Y, B, ice, at, path, dot, wave, box, word, duo, signal } = drawing;
  duo(() => {
    path('M-41 0L0 -114L41 0Z', ice);
    at(0, -100, 0.17 * wave(0), 1, () => {
      path('M-87 -78Q-75 43 59 -4Z', B);
      path('M-26 -47L28 -112', W, 6);
      dot(28, -112, 10, Y);
      signal(28, -112, -0.48, 0, ice);
    });
  });
  at(400 + 137 * wave(0), 18 + 17 * wave(1), 0.18 * wave(0), 0.85, () => {
    box(-118, -7, 236, 14, W);
    for (const d of [-1, 1]) {
      box(74 * d - 43, -34, 86, 68, B, 4);
      for (let i = -1; i <= 1; i++) box(74 * d + i * 21, -33, 3, 66, ice);
    }
    box(-22, -46, 44, 92, W, 10);
    dot(0, 0, 9, Y);
  });
  word();
}

// День кошек в России
export function sleeping(drawing: Drawing) {
  const { sin, PI, W, Y, G, ice, orange, at, path, mod, wave, box, oval, label, word, leaf, catHead, frame } =
    drawing;
  const { t } = frame;
  word([W], 1);
  at(69, 296, 0, 1, () => {
    path('M-33 -32C-172 -6 -147 -128 -87 -113Q-49 -109 -73 ' + (-73 + 14 * wave(0)), orange, 23);
    oval(0, -44, 89, 44 + 4 * wave(0), orange);
    catHead(56, -48, 0.1, Y, true);
    oval(35, -9, 25, 9, W);
  });
  for (let i = 0; i < 3; i++) {
    const q = mod(t / 3 + i / 3);
    at(105 + 35 * wave(i), 156 - 192 * q, 0, sin(PI * q), () => label('z', 0, 0, 51, ice));
  }
  at(743, 296, 0, 1, () => {
    box(-48, -78, 96, 78, '#ee9064', 9);
    for (let i = -1; i < 2; i++) leaf(0, -76, i * 0.8 + 0.08 * wave(i), 1.22, G);
  });
}

// Всемирный день пчёл
export function honey(drawing: Drawing) {
  const { sin, PI, W, Y, orange, at, path, dot, wave, word, bee, duo, frame } = drawing;
  const { t } = frame;
  duo(() => {
    for (let i = 0; i < 6; i++) {
      const x = (i % 2) * 52 - 37,
        y = -30 - 43 * i;
      at(x, y, 0, 1, () => {
        path('M-17 -29H17L34 0L17 29H-17L-34 0Z', i % 2 ? Y : orange);
        dot(0, 0, 14, '#c47928');
      });
    }
  });
  for (let i = 0; i < 2; i++) bee(400 + 247 * wave(i * PI), 31 + 43 * sin((2 * t * PI) / 3 + i * PI));
  word([W, Y, W, Y]);
}

// Всемирный день поэзии
export function poetry(drawing: Drawing) {
  const { c, sin, PI, W, Y, G, ice, orange, at, path, ease, wave, word, books, book, frame } = drawing;
  const { t } = frame;
  book(66, 296, 1, G);
  books(723, 296, 3);
  word([W], 0);
  const time = t % 6;
  const point = (line: number, q: number): [number, number] => {
    const x = q * [282, 206, 250][line],
      a = x * 0.22;
    return [253 + x + 4 * sin(a), 12 + 36 * line - 7 * sin(a) - 3 * sin(a * 0.41)];
  };
  let tip = point(0, 0);
  c.save();
  c.globalAlpha = ease(time / 0.22) * (1 - ease((time - 5.52) / 0.48));
  for (let j = 0; j < 3; j++) {
    const phase = (time - j * 1.8) / 1.4;
    if (phase < 0) break;
    const u = ease(phase),
      p = new Path2D();
    for (let i = 0; i <= 240; i++) p.lineTo(...point(j, (i * u) / 240));
    path(p, ice, 4);
    tip = point(j, u);
    if (phase >= 1 && j < 2) {
      const v = ease((phase - 1) * 3.5),
        to = point(j + 1, 0);
      tip = [tip[0] * (1 - v) + to[0] * v, tip[1] + 36 * v - 18 * sin(PI * v)];
    }
  }
  at(...tip, 0.61 + 0.05 * wave(0), 0.79, () => {
    path('M0 0C-31 -45 -22 -90 7 -119Q31 -78 16 -47L7 -43L14 -40Q9 -15 0 0', Y);
    path('M0 0L3 -90', orange, 4);
  });
  c.restore();
}

// Всемирный день театра
export function theater(drawing: Drawing) {
  const { sin, PI, W, Y, purple, navy, at, path, star, wave, box, word, duo } = drawing;
  word([W], 0);
  duo((d) => {
    box(-61, -13, 122, 13, '#bb8239', 6);
    box(-5, -118, 10, 110, Y, 4);
    at(0, -152, 0.15 * d + 0.07 * wave(d), 1, () => {
      path('M-84 -79Q0 -53 84 -79C86 29 35 82 0 83C-35 82 -86 29 -84 -79', d < 0 ? Y : purple);
      for (const j of [-1, 1])
        at(j * 34, -19, d * j * 0.26, 1, () => {
          path('M-21 0Q0 -22 21 0Q0 18 -21 0', navy);
        });
      path(d < 0 ? 'M-38 14Q0 32 38 14Q0 86 -38 14' : 'M-34 43Q0 -15 34 43Q0 22 -34 43', navy);
      path('M-67 -59Q0 -42 67 -59', '#ffffff99', 5);
    });
  });
  for (let i = 0; i < 5; i++)
    star(185 + i * 108, 56 - 37 * sin((i * PI) / 4), 10 + 6 * wave(i), i % 2 ? W : Y, 4, 0.2 * wave(i));
}

// Международный день джаза
export function jazz(drawing: Drawing) {
  const { W, Y, ice, orange, navy, brown, at, path, dot, wave, box, oval, word } = drawing;
  at(55, 296, 0, 1, () => {
    box(-6, -241, 12, 241, brown);
    oval(0, -60, 60, 56, orange);
    oval(0, -123, 43, 44, orange);
    box(-10, -258, 20, 190, navy, 4);
    box(-22, -265, 44, 31, Y, 9);
    for (let i = -1; i < 2; i++) box(i * 6 - 1, -253, 2, 213, W);
    path('M-35 -105Q-48 -97 -28 -81M35 -105Q48 -97 28 -81', brown, 6);
  });
  at(736, 296, 0, 1, () => {
    path('M-44 -206Q-1 -244 20 -191L42 -66Q45 -21 -5 -21Q-48 -21 -55 -85', Y, 29);
    path('M-56 -61L-108 -133L-29 -148Z', Y);
    path('M-108 -133L-29 -148', orange, 11);
    for (let i = 0; i < 4; i++) dot(15 + 4 * i, -166 + i * 21, 8, W);
  });
  word([W, Y], 6);
  for (let i = 0; i < 6; i++)
    at(154 + i * 95, 52 + 34 * wave(i), 0.2 * wave(i), 1, () => {
      dot(0, 0, 11, i % 2 ? Y : ice);
      path('M9 0V-43L32 -31', i % 2 ? Y : ice, 7);
    });
}

// День славянской письменности и культуры
export function scriptDay(drawing: Drawing) {
  const { c, PI, W, Y, R, G, orange, brown, at, path, star, wave, box, word, leaf, duo, frame } = drawing;
  const { t } = frame;
  duo(() => {
    box(-66, -207, 132, 197, '#f9dc98');
    for (const y of [-202, -12]) box(-81, y - 12, 162, 24, orange, 12);
    path('M-50 -175H50M-50 -43H50', brown, 4);
  });
  c.font = 'bold 104px Georgia,serif';
  c.fillStyle = '#a63327';
  c.textAlign = 'center';
  c.fillText('А', 65, 220);
  c.fillText('Ѵ', 735, 220);
  word([W, Y, W, Y], 0);
  for (const j of [-1, 1])
    at(400, 65, 0, 1, () => {
      c.scale(j, 1);
      path('M0 0C88 -133 139 78 218 -29Q246 -86 185 -65Q161 -41 196 -30', Y, 6);
      leaf(94, -14, 0.39 + 0.13 * wave(0), 0.62, R);
      leaf(123, -6, 2.1, 0.54, G);
    });
  star(400, 63, 21, R, 8, (t * PI) / 12);
}

// Международный день счастья
export function happy(drawing: Drawing) {
  const { W, Y, G, mint, navy, path, dot, flower, word, leaf, sun, arc, duo, face } = drawing;
  sun(400, 25, 1.12);
  arc(400, 26, 21, 0.36, 2.8, navy, 4);
  for (const x of [386, 414]) dot(x, 15, 4, navy);
  word([Y, W, Y, W], 7);
  duo(() => {
    path('M0 0V-115', G, 7);
    leaf(0, -22, 0.81, 1, G);
    leaf(0, -5, -0.71, 1.2, mint);
    flower(0, -124, 2, W, 1);
    face(0, -124, 0.8, 2);
  });
}

// Международный день чая
export function tea(drawing: Drawing) {
  const { sin, PI, W, G, ice, brown, at, path, mod, wave, box, oval, word, leaf, arc, duo, frame } = drawing;
  const { t } = frame;
  duo((d) => {
    arc(-58, -62, 34, 1.35, 4.94, W, 12);
    path('M-72 -98H72Q67 -4 0 -4Q-67 -4 -72 -98', d < 0 ? ice : G);
    oval(0, -98, 72, 14, W);
    oval(0, -98, 63, 9, brown);
    box(-90, -11, 180, 11, W, 6);
    leaf(0, -35, 0.65, 0.62, W);
    for (let i = 0; i < 4; i++) {
      const u = mod(t / 6 + i / 4);
      at(23 * wave(i) + 180 * u * u, -114 - 199 * u, 0, sin(u * PI), () =>
        path('M0 0C-49 -25 36 -32 0 -62', '#deedffb0', 8),
      );
    }
  });
  word([W], 0);
}
