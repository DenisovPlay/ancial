import assert from 'node:assert/strict';
import test from 'node:test';
import { captureChatReadingAnchor, restoreChatReadingAnchor } from '../../../app/messages/lib/chat-scroll-anchor.ts';

/** Модель геометрии column-reverse: отрицательный scrollTop сдвигает содержимое вниз. */
function fixture() {
  const scroller = {
    scrollTop: -220,
    clientTop: 1,
    clientWidth: 420,
    clientHeight: 300,
    getBoundingClientRect: () => ({ top: 50 }),
    contains: (row: unknown) => row === first || row === second || row === placeholder || row === outside,
  };
  const makeRow = (position: number, height: number, isPlaceholder = false) => ({
    position,
    dataset: { chatPlaceholder: isPlaceholder ? 'true' : undefined },
    getBoundingClientRect() {
      const top = this.position - scroller.scrollTop;
      return { top, bottom: top + height };
    },
  });
  const first = makeRow(-178, 55);
  const second = makeRow(-115, 40);
  const placeholder = makeRow(-230, 160, true);
  const outside = makeRow(-280, 50);
  const node = scroller as unknown as HTMLElement;
  const rows = [second, placeholder, outside, first] as unknown as HTMLElement[];
  return { scroller, first, outside, node, rows };
}

test('late growth below the reader keeps the top visible real message in place', () => {
  const { scroller, first, node, rows } = fixture();
  const anchor = captureChatReadingAnchor(node, rows);
  assert.equal(anchor?.row, first);
  const before = first.getBoundingClientRect().top;
  first.position -= 144;
  restoreChatReadingAnchor(node, anchor);
  assert.equal(scroller.scrollTop, -364);
  assert.equal(first.getBoundingClientRect().top, before);
});

test('layout shrink above the reader without anchor displacement does not scroll', () => {
  const { scroller, outside, node, rows } = fixture();
  const anchor = captureChatReadingAnchor(node, rows);
  outside.position -= 75;
  restoreChatReadingAnchor(node, anchor);
  assert.equal(scroller.scrollTop, -220);
});

test('native adjustment and user/navigation scrolls are not applied twice or overridden', () => {
  for (const distance of [-144, 80]) {
    const { scroller, first, node, rows } = fixture();
    const anchor = captureChatReadingAnchor(node, rows);
    first.position -= 144;
    scroller.scrollTop += distance;
    restoreChatReadingAnchor(node, anchor);
    assert.equal(scroller.scrollTop, -220 + distance);
  }
});

test('the latest tail and a resized viewport keep native scrolling', () => {
  const { scroller, first, node, rows } = fixture();
  const anchor = captureChatReadingAnchor(node, rows);
  first.position -= 144;
  scroller.clientHeight -= 40;
  restoreChatReadingAnchor(node, anchor);
  assert.equal(scroller.scrollTop, -220);
  scroller.scrollTop = 0;
  assert.equal(captureChatReadingAnchor(node, rows), null);
  restoreChatReadingAnchor(node, anchor);
  assert.equal(scroller.scrollTop, 0);
});
