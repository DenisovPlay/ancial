export interface ChatReadingAnchor {
  row: HTMLElement;
  top: number;
  scrollTop: number;
  width: number;
  height: number;
}

const BOTTOM_TOLERANCE = 1;

/** Сохраняет верхнюю видимую строку, не вмешиваясь в естественное прилипание к низу. */
export function captureChatReadingAnchor(scroller: HTMLElement, rows: Iterable<HTMLElement>): ChatReadingAnchor | null {
  const { scrollTop, clientWidth: width, clientHeight: height } = scroller;
  if (scrollTop >= -BOTTOM_TOLERANCE || height === 0) return null;

  const viewportTop = scroller.getBoundingClientRect().top + scroller.clientTop;
  const viewportBottom = viewportTop + height;
  let row: HTMLElement | null = null;
  let top = Infinity;
  for (const candidate of rows) {
    if (!scroller.contains(candidate) || candidate.dataset.chatPlaceholder === 'true') continue;
    const rect = candidate.getBoundingClientRect();
    if (rect.bottom <= viewportTop || rect.top >= viewportBottom || rect.top >= top) continue;
    row = candidate;
    top = rect.top;
  }
  return row ? { row, top: top - viewportTop, scrollTop, width, height } : null;
}

/** Компенсирует только оставшийся сдвиг: ручной скролл и нативное якорение не переопределяем. */
export function restoreChatReadingAnchor(scroller: HTMLElement, anchor: ChatReadingAnchor | null) {
  if (
    !anchor || !scroller.contains(anchor.row) ||
    scroller.scrollTop >= -BOTTOM_TOLERANCE ||
    Math.abs(scroller.scrollTop - anchor.scrollTop) > 0.5 ||
    scroller.clientWidth !== anchor.width || scroller.clientHeight !== anchor.height
  ) return;

  const viewportTop = scroller.getBoundingClientRect().top + scroller.clientTop;
  const delta = anchor.row.getBoundingClientRect().top - viewportTop - anchor.top;
  if (Math.abs(delta) > 0.5) scroller.scrollTop += delta;
}
