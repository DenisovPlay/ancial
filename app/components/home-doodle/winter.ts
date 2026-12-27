import type { Drawing } from './drawing';

// Личный дудл в день рождения пользователя (показывается только имениннику)
export function userBirthday(drawing: Drawing) {
  const { c, tau, sin, cos, PI, W, Y, R, B, G, P, ice, at, path, dot, oval, mod, wave, logo, fire, gifts, frame } =
    drawing;
  const { t } = frame;
  gifts();
  fire(124, 118, P, 0.15);
  fire(676, 128, Y, 0.95);
  // Плывущие воздушные шарики по бокам логотипа
  const balloons: Array<[number, number, string, number]> = [
    [98, 174, P, 0],
    [152, 134, ice, 1.1],
    [648, 138, Y, 2.2],
    [704, 176, R, 3.1],
  ];
  for (const [bx, by, col, phase] of balloons) {
    const sway = 8 * sin((t * tau) / 3 + phase);
    const lift = -12 * sin((t * tau) / 3 + phase * 0.7);
    at(bx + sway, by + lift, 0.08 * sin((t * tau) / 3 + phase), 1, () => {
      path('M0 24Q-6 52 2 84', 'rgba(255,255,255,0.45)', 2.5);
      oval(0, 0, 24, 29, col);
      dot(-7, -10, 4.5, 'rgba(255,255,255,0.55)');
      path('M-4 27L0 33L4 27Z', col);
    });
  }
  // Разноцветное конфетти
  for (let i = 0; i < 48; i++) {
    const q = mod(i * 0.618 + t / 3);
    at(95 + ((i * 83) % 610) + 18 * wave(i), q * 276, i + t * PI * 2, sin(q * PI), () =>
      path('M0 -5V5', [P, Y, B, G, R][i % 5], 5),
    );
  }
  // Маленький праздничный колпак над первой буквой Z
  const jump = (i: number) => -12 * Math.pow(Math.max(0, cos(((t - i * 0.2) * tau) / 3)), 6);
  at(250, 126 + jump(0), -0.18 + 0.06 * wave(0), 1, () => {
    path('M-22 18L0 -34L22 18Z', P);
    path('M-14 0L14 0', Y, 5);
    dot(0, -36, 7, Y);
  });
  c.save();
  logo((i) => [W, jump(i)]);
  c.restore();
}

// Новый год и день рождения Zypo (Ancial)
export function birthday(drawing: Drawing) {
  const { c, tau, sin, cos, PI, W, Y, R, B, G, P, ice, at, path, dot, mod, wave, logo, fire, gifts, frame } =
    drawing;
  const { t } = frame;
  gifts();
  fire(112, 126, Y, 0);
  fire(687, 144, ice, 0.65);
  fire(510, 87, P, 1.45);
  for (let i = 0; i < 56; i++) {
    const q = mod(i * 0.618 + t / 3);
    at(85 + ((i * 89) % 640) + 22 * wave(i), q * 278, i + t * PI * 2, sin(q * PI), () =>
      path('M0 -5V5', [Y, B, R, G, P][i % 5], 5),
    );
  }
  const colors = [R, Y, G, B];
  function jump(i: number) {
    return -14 * Math.pow(Math.max(0, cos(((t - i * 0.22) * tau) / 3)), 8);
  }
  for (let i = 0; i < 4; i++)
    at([249, 318, 448, 551][i], 148 + jump(i), 0, 1, () => {
      path('M-8 0V-38Q0 -42 8 -38V0Z', colors[i]);
      for (let j = 0; j < 3; j++) {
        path('M-7 0L7 -7', W, 4);
        c.translate(0, -12);
      }
      at(0, -7, 0.16 * wave(i + (t * tau * 2) / 3), 1 + 0.12 * sin(t * tau * 3 + i), () => {
        path('M0 0Q-20 -5 1 -31Q20 -3 0 0', Y);
        dot(0, -8, 5, W);
      });
    });
  logo((i) => [W, jump(i)]);
}

// Православное Рождество
export function orthodox(drawing: Drawing) {
  const { PI, W, Y, dot, star, ease, wave, dust, snow, logo, church, drifts, frame } = drawing;
  const { t } = frame;
  snow();
  dust(Y);
  church(106, 296, 1.23);
  church(22, 296, 0.79);
  church(694, 296, 1.23);
  church(778, 296, 0.79);
  drifts();
  const x = 400 + 272 * wave(-1.6),
    y = 51 + 39 * (1 - wave(-0.03));
  for (let j = 1; j < 25; j++)
    dot(400 + 272 * wave(-1.6 - j * 0.021), 51 + 39 * (1 - wave(-0.03 - j * 0.021)), 3 - j * 0.11, Y);
  star(x, y, 33 + 5 * wave(1), Y, 8, (t * PI) / 6);
  star(x, y, 19, W);
  logo((i) => [
    `rgb(${165 + 90 * ease(1 - Math.abs(x - 248 - i * 101) / 130)},${224 + 31 * ease(1 - Math.abs(x - 248 - i * 101) / 130)},255)`,
    -5 * wave(i),
  ]);
}

// Старый Новый год
export function tangerines(drawing: Drawing) {
  const { G, mint, orange, at, dot, wave, dots, snow, drifts, oval, sides, leaf, winterWord } = drawing;
  snow();
  sides((d) => {
    for (let i = 0; i < 3; i++)
      at(i === 2 ? 0 : i * 79 - 39, i === 2 ? -107 : -41, 0.1 * wave(i + d), 1, () => {
        dot(0, 0, 44, orange);
        oval(-9, -7, 30, 31, '#ffab36');
        dots(8, 15, 4, '#e06929');
        leaf(0, -36, 1.2 * d, 0.81, G);
        leaf(0, -36, -0.87 * d, 0.53, mint);
      });
  });
  winterWord();
  drifts();
}

// День студента
export function student(drawing: Drawing) {
  const { W, Y, B, ice, at, path, dot, wave, dust, box, sides, word, books } = drawing;
  dust(Y);
  sides((d) => books(0, 0, d < 0 ? 4 : 3));
  word();
  at(248, 144 + 3 * wave(0), -0.045, 0.91, () => {
    path('M-46 -38H46V1Q0 -9 -46 1Z', B);
    path('M-94 -50L0 -85L94 -50L0 -16Z', ice);
    path('M0 -50L-78 -39V0', Y, 5);
    dot(0, -50, 7, Y);
    at(-78, 0, 0.24 * wave(0), 1, () => {
      dot(0, 0, 7, Y);
      path('M0 2L-10 30H10Z', Y);
    });
  });
  for (let i = 0; i < 3; i++)
    at(545 + 88 * i, 35 + 30 * wave(i), 0.36 * wave(i), 1, () => {
      box(-28, -37, 56, 74, W, 4);
      for (let j = 0; j < 4; j++) box(-19, j * 12 - 20, 32, 4, B);
    });
}

// День влюблённых
export function love(drawing: Drawing) {
  const { PI, W, Y, R, P, at, path, ease, wave, sides, word, heart, flight, frame } = drawing;
  const { t } = frame;
  flight((i) => heart(0, 0, 0.2 + (i % 3) * 0.14, i % 2 ? R : P));
  sides((d) => {
    path('M0 0Q-50 -75 0 -148', P, 4);
    heart(0, -159 + 8 * wave(d), 1.58, d < 0 ? R : P, 0.16 * wave(d));
  });
  word([W, P, W, R]);
  const u = t / 6;
  at(-76 + 1010 * u, 228 - 86 * u, -0.085, ease(u * 9) * ease((1 - u) * 9), () => {
    path('M-64 0H68', Y, 7);
    path('M-37 0L-68 -23H-94L-68 0L-94 23H-68Z', P);
    heart(64, 0, 0.55, R, -PI / 2);
  });
}

// День защитника Отечества
export function feb(drawing: Drawing) {
  const { W, Y, R, B, ice, at, path, dot, star, ease, mod, dust, logo, jet, frame } = drawing;
  const { t } = frame;
  dust(ice);
  const u = mod(t / 3),
    x = -180 + 1410 * u;
  for (let i = -1; i <= 1; i++) {
    const a = x - Math.abs(i) * 68;
    const f = (z: number) => 40 + ((z - 400) / 30) ** 2 + i * 32;
    for (let j = 0; j < 55; j++) {
      const z = a - 38 - j * 5;
      dot(z, f(z), (5 - j * 0.085) * Math.min(1, z / 70, (800 - z) / 70), [W, B, R][i + 1]);
    }
    jet(a, f(a), Math.atan((a - 400) / 450), 0.76 * Math.min(ease(a / 80), ease((800 - a) / 80)));
  }
  for (const j of [-1, 1])
    at(400 + j * 312, 296, 0, 1, () => {
      path('M-62 0V-15H-43V-26H43V-15H62V0Z', ice);
      path('M-4 -25L-66 -126L-38 -138L0 -50L38 -138L66 -126L4 -25Z', R);
      star(0, -63, 49, Y, 5);
      star(0, -63, 34, R, 5);
      star(0, -63, 18, Y, 5);
    });
  logo((i) => [W, -12 * Math.exp(-(((x - 250 - 100 * i) / 80) ** 2))]);
}

// Масленица
export function pancakes(drawing: Drawing) {
  const { sin, PI, W, Y, orange, at, dot, mod, wave, dots, box, oval, word, sun, frame } = drawing;
  const { t } = frame;
  sun(400, 22, 1.18);
  for (let i = 0; i < 7; i++) {
    const y = 279 - i * 15 - (i === 6 ? 92 * Math.pow((1 - wave(1)) / 2, 3) : 0);
    oval(69, y, 98, 17, orange);
    oval(69, y - 8, 98, 15, Y);
    if (i === 6) box(47, y - 22, 43, 20, W, 5);
  }
  at(733, 296, 0, 1, () => {
    for (const j of [-1, 1]) oval(70 * j, -134, 32, 36, orange);
    box(-48, -25, 96, 25, orange, 7);
    oval(0, -108, 80, 88, Y);
    box(-79, -191, 158, 16, orange, 7);
    box(-29, -244, 58, 55, Y);
    box(-43, -246, 86, 12, orange);
    dots(0, -98, 8, orange);
    for (let i = 0; i < 5; i++) {
      const u = mod(i / 5 + t / 3);
      dot(20 * wave(i), -249 - u * 112, 19 * sin(PI * u), '#ffffff80');
    }
  });
  word();
}

// День Конституции России
export function constitution(drawing: Drawing) {
  const { sin, PI, W, Y, R, B, orange, at, path, star, box, word, book, frame } = drawing;
  const { t } = frame;
  for (let i = 0; i < 3; i++) {
    const p = new Path2D();
    for (let x = 69; x <= 737; x++) {
      const u = (x - 403) / 334;
      p.lineTo(x - 18 * (i - 1) * u, 23 + i * 18 + 16 * sin(x / 64 + (t * PI) / 3) + 199 * u ** 8);
    }
    path(p, [W, B, R][i], 21);
  }

  book(73, 296, 1.05, R);
  at(737, 296, 0, 1, () => {
    box(-71, -183, 142, 183, '#c83742', 9);
    box(-61, -182, 5, 181, orange);
    star(0, -111, 33, Y, 5);
    for (let i = 0; i < 3; i++) box(-33, -63 + i * 12, 66, 5, Y, 2);
  });
  word();
}

// Католическое Рождество
export function christmas(drawing: Drawing) {
  const { c, tau, sin, W, Y, R, G, ice, at, path, dot, star, wave, snow, logo, drifts, pine, frame } =
    drawing;
  const { t } = frame;
  snow();
  for (const x of [-24, 824]) {
    path('M' + x + ' 296V-32', '#7095b0', 8);
    at(x, 296, 0, 1, () => {
      path('M-15 0V-22H15V0', ice);
      dot(0, -327, 11, Y);
      star(0, -327, 23, W);
    });
  }
  function cord(x: number) {
    const q = (x - 400) / 424;
    return -26 + (1 - q * q) * (68 + 4 * wave(0));
  }
  const p = new Path2D();
  for (let x = -24; x <= 824; x++) p.lineTo(x, cord(x));
  path(p, '#4a967b', 5);
  for (let i = 0; i <= 16; i++) {
    const x = 16 + 48 * i;
    at(x, cord(x), 0.15 * wave(i * 0.32), 1, () => {
      path('M0 0V11', G, 5);
      c.globalAlpha = 0.72 + 0.28 * sin(i * 1.7 + (t * tau) / 3);
      dot(0, 17, 10, [R, Y, G, ice][i % 4]);
      dot(-3, 14, 3, W);
    });
  }
  pine(95, 1.08);
  pine(705, 1.08);
  drifts();
  logo(() => [W]);
}

// До Нового года
export function countdown(drawing: Drawing) {
  const { c, options, W, Y, R, G, at, path, dot, star, wave, snow, logo, drifts, pine } = drawing;
  snow();
  pine(86, 1.15);
  pine(714, 1.15);
  drifts();
  logo(() => [W]);
  const { days, dayLabel } = options;
  for (const j of [-1, 1])
    at(400, 13, 0, 1, () => {
      c.scale(j, 1);
      path('M63 36Q131 55 201 -4', '#219978', 6);
      for (let i = 0; i < 6; i++)
        at(85 + i * 19, 39 - i * i * 1.52, -i * 0.14 + 0.04 * wave(i), 1, () => {
          path('M0 0Q-20 -12 -12 -39Q6 -24 0 0', i % 2 ? G : '#239b73');
          path('M0 0Q24 0 27 26Q7 24 0 0', i % 2 ? '#239b73' : G);
        });
      dot(111, 40, 10, R);
      dot(128, 33, 8, R);
      dot(115, 24, 7, '#ff8683');
      star(162, -39, 15 + 4 * wave(j), Y);
      star(225, 22, 8 + 2 * wave(j), W);
    });
  at(400, -59, 0.038 * wave(0), 1, () => {
    function page(y: number, col: string) {
      const p = new Path2D();
      p.roundRect(-86, y, 172, 146, 20);
      path(p, col);
    }
    page(9, '#a6bfd3');
    page(4, '#d2e6e8');
    page(0, W);
    path('M-86 32V20Q-86 0 -66 0H66Q86 0 86 20V32Z', R);
    for (const x of [-47, 47]) {
      dot(x, 14, 8, '#a72835');
      path('M' + x + ' 12v-24', W, 9);
    }
    c.fillStyle = '#20202b';
    c.textAlign = 'center';
    c.font = '900 82px Arial';
    c.fillText(String(days), 0, 105, 146);
    c.font = 'bold 36px Arial';
    c.fillText(dayLabel, 0, 137);
  });
}

// Зима
export function winter(drawing: Drawing) {
  const { W, R, B, orange, navy, at, path, dot, wave, snow, drifts, pine, box, winterWord } = drawing;
  snow();
  winterWord();
  pine(83, 1);
  drifts();
  at(719, 296, 0, 1, () => {
    dot(0, -63, 67, W);
    dot(0, -153, 46, W);
    dot(-16, -159, 5, navy);
    dot(16, -159, 5, navy);
    path('M0 -151L-46 -144L0 -140Z', orange);
    box(-45, -126, 90, 19, R, 9);
    box(14, -122, 21, 61, R, 9);
    at(0, -190, 0.12 * wave(0), 1, () => {
      box(-52, -7, 104, 14, B, 6);
      box(-35, -54, 70, 53, B, 5);
    });
    for (let i = 0; i < 3; i++) dot(0, -89 + i * 26, 6, navy);
  });
}

// Всемирный день радио
export function radioDay(drawing: Drawing) {
  const { sin, PI, W, Y, ice, mint, navy, path, dot, wave, dots, box, word, duo, signal, frame } = drawing;
  const { t } = frame;
  duo((d) => {
    path('M-51 -98L35 -237', ice, 6);
    dot(35, -237, 9, Y);
    box(-96, -135, 192, 135, d < 0 ? '#d86244' : '#38a793', 20);
    box(-79, -119, 156, 31, navy, 6);
    for (let i = 0; i < 12; i++) box(i * 12 - 69, -113, 3, i % 3 ? 8 : 15, W);
    box(66 * wave(d), -116, 5, 25, Y);
    dot(-38, -45, 36, navy);
    dots(-38, -45, 4, ice);
    dot(40, -47, 26, W);
    dot(40 + 13 * wave(d), -57, 6, navy);
    signal(35, -237, 0.1, 0, ice);
  });
  word([W], 4);
  for (let i = 0; i < 31; i++) {
    const h = 7 + 31 * Math.abs(sin(i * 0.4 + t * PI)) * sin((i * PI) / 30);
    box(217 + 12 * i, 47 - h, 6, 2 * h, i % 2 ? ice : mint, 3);
  }
}

// Международный день гор
export function peaks(drawing: Drawing) {
  const { PI, W, ice, path, wave, word, sun, duo } = drawing;
  const u = 0.5 + 0.5 * wave(-PI / 2);
  sun(400, 70 - 89 * u, 0.87);
  duo(() => {
    path('M-175 0L-51 -269L83 0Z', '#406bb1');
    path('M-51 -269L-46 0H83Z', '#274571');
    path('M-51 -269L-102 -158L-61 -180L-37 -149L-25 -183L1 -165Z', W);
    path('M-69 0L48 -150L151 0Z', ice);
    path('M48 -150L5 -95L34 -106L47 -84L70 -102L85 -96Z', W);
  });
  word();
}

// Международный день объятий
export function hugs(drawing: Drawing) {
  const { c, letters, letter, PI, W, R, P, at, path, dot, wave, box, heart, duo } = drawing;
  const k = 0.5 + 0.5 * wave(-PI / 2);
  letters.forEach((_, i) => {
    const x = [50, 150, 251, 351][i],
      d = i < 2 ? 1 : -1;
    at(198 + x + (i - 1.5) * 40 * (1 - k), 182, 0.08 * k * d, 1, () => {
      c.translate(-x, -48);
      letter(i, [P, W, W, P][i]);
    });
  });
  duo(() => {
    const x = 49 + 70 * k;
    path('M-59 0Q-107 -102 ' + x + ' -111', '#e185a7', 31);
    dot(x, -111, 22, W);
    box(x - 16, -143, 16, 30, W, 8);
  });
  heart(400, 46, 0.6 + 0.54 * k, R);
}

// День российской науки
export function science(drawing: Drawing) {
  const { tau, sin, cos, PI, W, Y, R, G, ice, purple, at, path, dot, mod, wave, box, word, duo, frame } =
    drawing;
  const { t } = frame;
  duo((d) => {
    path('M-25 -192V-136L-88 -27Q-99 0 -70 0H70Q99 0 88 -27L25 -136V-192Z', ice);
    path(
      'M-43 -89Q0 ' + (-89 + 32 * wave(d)) + ' 43 -89L81 -24Q87 -9 66 -9H-66Q-87 -9 -81 -24Z',
      d < 0 ? purple : G,
    );
    box(-40, -204, 80, 19, W, 9);
    for (let i = 0; i < 7; i++) {
      const u = mod(i * 0.72 + t / 3);
      dot(20 * wave(i), -35 - u * 265, (6 + i) * sin(PI * u), W);
    }
  });
  at(400, 24, 0, 1, () => {
    dot(0, 0, 13, Y);
    for (let i = 0; i < 3; i++)
      at(0, 0, (i * PI) / 3, 1, () => {
        const p = new Path2D();
        p.ellipse(0, 0, 82, 31, 0, 0, tau);
        path(p, ice, 3);
        dot(82 * wave(i), 31 * cos((t * PI) / 3 + i), 8, R);
      });
  });
  word();
}

// День добровольца
export function volunteer(drawing: Drawing) {
  const { R, B, G, P, at, path, wave, box, word, heart, flight, duo } = drawing;
  duo((d) => {
    box(-61, -74, 80, 74, d < 0 ? G : B, 7);
    at(0, -85, -0.05 * wave(0), 1, () => {
      path(
        'M-63 13L-89 -58V-129Q-75 -151 -63 -120L-52 -71L-12 -56L-29 -91Q-30 -119 -8 -106L32 -48Q50 -22 12 13Z',
        '#fbc596',
      );
      heart(-12, -157 + 13 * wave(d), 0.94, R);
    });
  });
  flight((i) => heart(0, 0, 0.26, i % 2 ? R : P), 6);
  word();
}

// Канун Нового года
export function midnight(drawing: Drawing) {
  const { PI, W, Y, ice, navy, at, path, dot, star, snow, fire, drifts, pine, label, word, frame } = drawing;
  const { t } = frame;
  snow();
  fire(124, 70, Y, 0);
  fire(676, 70, ice, 1.5);
  pine(55, 0.83);
  pine(745, 0.83);
  drifts();
  at(400, 16, 0, 1, () => {
    dot(0, 0, 92, Y);
    dot(0, 0, 82, navy);
    for (let j = 0; j < 12; j++) at(0, 0, (j * PI) / 6, 1, () => path('M0 -66V-75', W, 5));
    path('M0 0V-43', W, 8);
    at(0, 0, (t * PI) / 3, 1, () => path('M0 0V-58', Y, 4));
    dot(0, 0, 7, Y);
    if (t % 6 < 5) label(5 - Math.floor(t % 6), 0, 51, 36, W);
    else star(0, 38, 19, Y, 5);
  });
  word();
}

// День рождения YouTube
export function ytDay(drawing: Drawing) {
  const { W, at, path, dot, wave, logo } = drawing;
  logo((i) => [i === 3 ? 'transparent' : W]);
  at(552, 179, 0, 1, () => {
    dot(0, 0, 42, '#ff0033');
    at(0, 0, 0, 1 + 0.09 * wave(0), () => path('M-10 -18L19 0L-10 18Z', '#fff'));
  });
}

// День рождения Википедии
export function wiki(drawing: Drawing) {
  const { c, tau, sin, cos, PI, W, ice, navy, at, path, dot, mod, box, word, book, arc, frame } = drawing;
  const { t } = frame;
  word([W], 0);
  book(735, 296, 1, '#798aa3');
  at(66, 296, 0, 1, () => {
    box(-5, -45, 10, 45, ice);
    box(-55, -11, 110, 11, ice, 6);
    arc(0, -137, 100, 0.28, PI - 0.28, ice, 6);
    at(0, -137, -0.23, 1, () => {
      dot(0, 0, 87, '#eceae4');
      const circle = new Path2D();
      circle.arc(0, 0, 87, 0, tau);
      c.clip(circle);
      for (let i = 0; i < 4; i++) {
        const x = 90 * sin((i * PI) / 2 + (t * PI) / 3);
        path('M0 -87Q' + x * 2 + ' 0 0 87', '#afb8c5', 3);
      }
      for (const y of [-46, 0, 46]) path('M-90 ' + y + 'q90 18 180 0', '#afb8c5', 3);
      dot(0, 0, 46, W);
      c.fillStyle = navy;
      c.textAlign = 'center';
      c.font = 'bold 69px Georgia,serif';
      c.fillText('W', 0, 24);
    });
  });
  for (let i = 0; i < 5; i++) {
    const u = mod(t / 6 + i / 5);
    at(90 + 645 * u, 68 - 60 * sin(u * PI), -0.14 * cos(PI * u), sin(PI * u), () => {
      c.fillStyle = ice;
      c.textAlign = 'center';
      c.font = 'bold 66px Georgia,serif';
      c.fillText(['Я', 'Ω', 'A', 'ß', 'Ж'][i], 0, 0);
    });
  }
}
