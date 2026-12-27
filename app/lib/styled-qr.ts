/**
 * Стилизованный QR-код в духе Telegram: плавные скруглённые «глаза» (finder patterns),
 * «жидкие» соединённые модули со скруглёнными внешними углами и внутренними галтелями,
 * и аккуратное окно по центру для логотипа Zypo (с запасом коррекции ошибок ECC H — 30%).
 */

export type StyledQrGeometry = {
  /** Размер сетки QR-кода в модулях (например, 29 или 33). */
  count: number;
  /** SVG path трёх угловых меток (finder patterns) с fillRule="evenodd". */
  finderPath: string;
  /** SVG path всех модулей данных с плавными углами и внутренними скруглениями. */
  dataPath: string;
  /** Размер логотипа по центру в единицах сетки (модулях). */
  logoModules: number;
  /** Размер логотипа в процентах от стороны QR-кода (для наложения поверх SVG). */
  logoPercent: number;
  /** Сколько модулей сетки вырезано под логотип по центру (для контроля запаса ECC). */
  clearedCells: number;
};

export type StyledQrOptions = {
  /** Вырезать ли окно по центру под логотип (по умолчанию true). */
  centerLogo?: boolean;
};

const OUTER_RADIUS = 0.48;
const INNER_FILLET = 0.28;
const SEAM_EPS = 0.015;

function fmt(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/** Принадлежит ли ячейка одному из трёх 7×7 угловых квадратов (finder patterns). */
export function isFinderCell(row: number, col: number, count: number): boolean {
  if (row < 7 && col < 7) return true;
  if (row < 7 && col >= count - 7) return true;
  if (row >= count - 7 && col < 7) return true;
  return false;
}

/**
 * Размер окна в модулях под логотип Zypo по центру.
 * Сетка QR всегда нечётная (21, 25, 29, 33, 37...), поэтому нечётное окно ложится идеально симметрично
 * вокруг центральной ячейки, оставляя равномерный белый «воздух» вокруг иконки и никогда не задевая
 * угловые метки и строки формата (индексы 0..8 и count-8..count-1).
 */
function getCenterCutoutSpec(count: number): { halfSpan: number; skipCorners: number; logoModules: number } {
  if (count < 25) {
    return { halfSpan: 2, skipCorners: 0, logoModules: 3.5 };
  }
  if (count <= 29) {
    return { halfSpan: 3, skipCorners: 1, logoModules: 5.3 };
  }
  if (count <= 33) {
    return { halfSpan: 4, skipCorners: 1, logoModules: 6.8 };
  }
  return { halfSpan: 4, skipCorners: 1, logoModules: 7.2 };
}

/** Попадает ли ячейка в центральное окно (скруглённый квадрат) под логотип приложения. */
export function isCenterLogoCell(row: number, col: number, count: number): boolean {
  const mid = (count - 1) / 2;
  const { halfSpan, skipCorners } = getCenterCutoutSpec(count);
  // Не позволяем окну дотянуться до служебных зон (finder + format info в 0..8 и count-8..count-1).
  const safeHalf = Math.min(halfSpan, Math.floor(mid) - 9);
  if (safeHalf < 2) return false;
  const dr = Math.abs(row - mid);
  const dc = Math.abs(col - mid);
  if (dr > safeHalf || dc > safeHalf) return false;
  if (skipCorners > 0 && dr + dc > safeHalf * 2 - skipCorners) return false;
  return true;
}

/** Замкнутый прямоугольник со скруглёнными углами (для SVG и Path2D). */
function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  const x0 = fmt(x);
  const y0 = fmt(y);
  const x1 = fmt(x + w);
  const y1 = fmt(y + h);
  if (cr === 0) {
    return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
  }
  const rs = fmt(cr);
  return [
    `M${fmt(x + cr)} ${y0}`,
    `H${fmt(x + w - cr)}`,
    `A${rs} ${rs} 0 0 1 ${x1} ${fmt(y + cr)}`,
    `V${fmt(y + h - cr)}`,
    `A${rs} ${rs} 0 0 1 ${fmt(x + w - cr)} ${y1}`,
    `H${fmt(x + cr)}`,
    `A${rs} ${rs} 0 0 1 ${x0} ${fmt(y + h - cr)}`,
    `V${fmt(y + cr)}`,
    `A${rs} ${rs} 0 0 1 ${fmt(x + cr)} ${y0}`,
    'Z',
  ].join('');
}

/** Одна ячейка с индивидуальным скруглением каждого из четырёх углов. */
function customRoundedCellPath(
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number,
): string {
  const x1 = x + w;
  const y1 = y + h;
  const parts: string[] = [`M${fmt(x + tl)} ${fmt(y)}`];

  parts.push(`H${fmt(x1 - tr)}`);
  if (tr > 0) parts.push(`A${fmt(tr)} ${fmt(tr)} 0 0 1 ${fmt(x1)} ${fmt(y + tr)}`);

  parts.push(`V${fmt(y1 - br)}`);
  if (br > 0) parts.push(`A${fmt(br)} ${fmt(br)} 0 0 1 ${fmt(x1 - br)} ${fmt(y1)}`);

  parts.push(`H${fmt(x + bl)}`);
  if (bl > 0) parts.push(`A${fmt(bl)} ${fmt(bl)} 0 0 1 ${fmt(x)} ${fmt(y1 - bl)}`);

  parts.push(`V${fmt(y + tl)}`);
  if (tl > 0) parts.push(`A${fmt(tl)} ${fmt(tl)} 0 0 1 ${fmt(x + tl)} ${fmt(y)}`);

  parts.push('Z');
  return parts.join('');
}

/** Три угловых «глаза» QR-кода: плавная рамка 7×7 (evenodd) + скруглённое ядро 3×3. */
function buildFinderPath(count: number): string {
  const origins: Array<[number, number]> = [
    [0, 0],
    [count - 7, 0],
    [0, count - 7],
  ];
  const parts: string[] = [];
  for (const [ox, oy] of origins) {
    // Внешнее кольцо 7×7 (толщина ровно 1 модуль, вырез 5×5 через fill-rule="evenodd").
    parts.push(roundedRectPath(ox, oy, 7, 7, 2.1));
    parts.push(roundedRectPath(ox + 1, oy + 1, 5, 5, 1.15));
    // Внутренний скруглённый квадрат 3×3.
    parts.push(roundedRectPath(ox + 2, oy + 2, 3, 3, 0.9));
  }
  return parts.join('');
}

/**
 * Вогнутая внутренняя галтель на углу светлой ячейки, зажатой между двумя соседними
 * тёмными модулями (L-стык): придаёт «жидкую» склейку модулей как в Telegram.
 */
function buildInnerFilletPath(
  cornerX: number,
  cornerY: number,
  dirX: 1 | -1,
  dirY: 1 | -1,
): string {
  const f = INNER_FILLET;
  const e = SEAM_EPS;
  const sx = cornerX - dirX * e;
  const sy = cornerY - dirY * e;
  const ax = cornerX + dirX * f;
  const ay = cornerY;
  const bx = cornerX;
  const by = cornerY + dirY * f;
  // Направление дуги выбирается так, чтобы вырез изгибался внутрь тёмного угла.
  const sweep = dirX * dirY > 0 ? 0 : 1;
  return [
    `M${fmt(sx)} ${fmt(sy)}`,
    `L${fmt(ax)} ${fmt(sy)}`,
    `L${fmt(ax)} ${fmt(ay)}`,
    `A${fmt(f)} ${fmt(f)} 0 0 ${sweep} ${fmt(bx)} ${fmt(by)}`,
    `L${fmt(sx)} ${fmt(by)}`,
    'Z',
  ].join('');
}

/**
 * Строит векторную геометрию стилизованного QR-кода по булевой матрице `isDark(row, col)`.
 * Чистая функция без DOM/Canvas — удобно тестировать и использовать и в SVG, и в Canvas.
 */
export function buildStyledQrGeometry(
  count: number,
  isDark: (row: number, col: number) => boolean,
  options: StyledQrOptions = {},
): StyledQrGeometry {
  const withCenterLogo = options.centerLogo !== false;
  const dataGrid: boolean[][] = Array.from({ length: count }, () => Array<boolean>(count).fill(false));
  const reserved: boolean[][] = Array.from({ length: count }, () => Array<boolean>(count).fill(false));
  let clearedCells = 0;

  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (isFinderCell(r, c, count)) {
        reserved[r][c] = true;
        continue;
      }
      if (withCenterLogo && isCenterLogoCell(r, c, count)) {
        reserved[r][c] = true;
        clearedCells += 1;
        continue;
      }
      dataGrid[r][c] = isDark(r, c);
    }
  }

  const isData = (r: number, c: number): boolean => (
    r >= 0 && r < count && c >= 0 && c < count && dataGrid[r][c]
  );

  const dataParts: string[] = [];

  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (dataGrid[r][c]) {
        const top = isData(r - 1, c);
        const right = isData(r, c + 1);
        const bottom = isData(r + 1, c);
        const left = isData(r, c - 1);

        // Лёгкий перехлёст на соединённых сторонах убирает волосяные антиалиас-швы на любом DPI.
        const x0 = left ? c - SEAM_EPS : c;
        const x1 = right ? c + 1 + SEAM_EPS : c + 1;
        const y0 = top ? r - SEAM_EPS : r;
        const y1 = bottom ? r + 1 + SEAM_EPS : r + 1;

        dataParts.push(customRoundedCellPath(
          x0,
          y0,
          x1 - x0,
          y1 - y0,
          !top && !left ? OUTER_RADIUS : 0,
          !top && !right ? OUTER_RADIUS : 0,
          !bottom && !right ? OUTER_RADIUS : 0,
          !bottom && !left ? OUTER_RADIUS : 0,
        ));
      } else if (!reserved[r][c]) {
        const top = isData(r - 1, c);
        const right = isData(r, c + 1);
        const bottom = isData(r + 1, c);
        const left = isData(r, c - 1);

        if (top && left && isData(r - 1, c - 1)) {
          dataParts.push(buildInnerFilletPath(c, r, 1, 1));
        }
        if (top && right && isData(r - 1, c + 1)) {
          dataParts.push(buildInnerFilletPath(c + 1, r, -1, 1));
        }
        if (bottom && right && isData(r + 1, c + 1)) {
          dataParts.push(buildInnerFilletPath(c + 1, r + 1, -1, -1));
        }
        if (bottom && left && isData(r + 1, c - 1)) {
          dataParts.push(buildInnerFilletPath(c, r + 1, 1, -1));
        }
      }
    }
  }

  const spec = getCenterCutoutSpec(count);
  const logoModules = withCenterLogo && clearedCells > 0 ? spec.logoModules : 0;

  return {
    count,
    finderPath: buildFinderPath(count),
    dataPath: dataParts.join(''),
    logoModules,
    logoPercent: logoModules > 0 ? (logoModules / count) * 100 : 0,
    clearedCells,
  };
}

/** Асинхронно генерирует стилизованную геометрию QR-кода (ECC H) через динамический импорт. */
export async function generateStyledQr(value: string, options?: StyledQrOptions): Promise<StyledQrGeometry> {
  const { default: qrcode } = await import('qrcode-generator');
  const code = qrcode(0, 'H');
  code.addData(value);
  code.make();
  return buildStyledQrGeometry(code.getModuleCount(), (r, c) => code.isDark(r, c), options);
}

/** Форматирует логин для подписи на визитке (например, `@DENISOVPLAU`). */
export function formatQrHandle(login: string): string {
  const clean = login.trim().replace(/^@+/, '');
  return clean ? `@${clean.toUpperCase()}` : '';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const cr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.lineTo(x + w - cr, y);
  ctx.arcTo(x + w, y, x + w, y + cr, cr);
  ctx.lineTo(x + w, y + h - cr);
  ctx.arcTo(x + w, y + h, x + w - cr, y + h, cr);
  ctx.lineTo(x + cr, y + h);
  ctx.arcTo(x, y + h, x, y + h - cr, cr);
  ctx.lineTo(x, y + cr);
  ctx.arcTo(x, y, x + cr, y, cr);
  ctx.closePath();
}

/**
 * Рендерит готовую визитку профиля в чёткий PNG Blob (для «Поделиться» и скачивания):
 * тёмный фон, белая карточка со скруглёнными углами, стилизованный QR с логотипом Zypo и @LOGIN.
 */
export async function renderProfileQrCardPng(
  qr: StyledQrGeometry,
  login: string,
  logoSrc = '/img/zypo/logo-rounded.webp',
): Promise<Blob> {
  const handle = formatQrHandle(login);
  const width = 1080;
  const height = handle ? 1200 : 1080;
  const outerPad = 72;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = width - outerPad * 2;
  const cardH = height - outerPad * 2;
  const cardRadius = 96;
  const qrPad = 92;
  const qrSize = cardW - qrPad * 2;
  const qrX = cardX + qrPad;
  const qrY = cardY + qrPad;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');

  // Тёмная подложка в стиле Zypo, чтобы белая скруглённая визитка красиво читалась на любом фоне.
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#18181b');
  bg.addColorStop(1, '#09090b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Белая карточка визитки.
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 16;
  traceRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Векторный стилизованный QR-код.
  const scale = qrSize / qr.count;
  ctx.save();
  ctx.translate(qrX, qrY);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#000000';
  ctx.fill(new Path2D(qr.finderPath), 'evenodd');
  ctx.fill(new Path2D(qr.dataPath));
  ctx.restore();

  // Логотип Zypo по центру QR-кода.
  if (qr.logoModules > 0) {
    try {
      const logoImg = await loadImage(logoSrc);
      const logoPx = qr.logoModules * scale;
      const logoX = qrX + (qrSize - logoPx) / 2;
      const logoY = qrY + (qrSize - logoPx) / 2;
      ctx.save();
      traceRoundedRect(ctx, logoX, logoY, logoPx, logoPx, logoPx * 0.225);
      ctx.clip();
      ctx.drawImage(logoImg, logoX, logoY, logoPx, logoPx);
      ctx.restore();
    } catch (error) {
      console.error('Failed to draw logo on QR card', error);
    }
  }

  // Жирный @LOGIN внизу карточки.
  if (handle) {
    const maxTextWidth = cardW - qrPad * 1.4;
    let fontSize = 68;
    const fontFamily = '"SF Pro Rounded", "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    while (fontSize > 28) {
      ctx.font = `800 ${fontSize}px ${fontFamily}`;
      if (ctx.measureText(handle).width <= maxTextWidth) break;
      fontSize -= 2;
    }
    const labelCenterY = qrY + qrSize + (cardY + cardH - (qrY + qrSize)) / 2;
    ctx.fillText(handle, width / 2, labelCenterY, maxTextWidth);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode QR card PNG'));
    }, 'image/png');
  });
}
