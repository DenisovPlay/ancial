import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildStyledQrGeometry,
  formatQrHandle,
  generateStyledQr,
  isCenterLogoCell,
  isFinderCell,
} from '../../app/lib/styled-qr.ts';

test('formatQrHandle normalizes leading @ and uppercases login', () => {
  assert.equal(formatQrHandle('denisovplau'), '@DENISOVPLAU');
  assert.equal(formatQrHandle('@@Andrey_01'), '@ANDREY_01');
  assert.equal(formatQrHandle('   '), '');
});

test('isFinderCell identifies all three 7x7 finder regions exclusively', () => {
  const count = 29;
  let finderCount = 0;
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (isFinderCell(r, c, count)) finderCount += 1;
    }
  }
  assert.equal(finderCount, 3 * 49);
  assert.equal(isFinderCell(0, 0, count), true);
  assert.equal(isFinderCell(6, 6, count), true);
  assert.equal(isFinderCell(7, 7, count), false);
  assert.equal(isFinderCell(0, count - 1, count), true);
  assert.equal(isFinderCell(count - 1, 0, count), true);
  assert.equal(isFinderCell(count - 1, count - 1, count), false);
});

test('center logo cutout stays safely inside data area without touching finder or format info', () => {
  for (const count of [21, 25, 29, 33, 37, 41]) {
    let cleared = 0;
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (!isCenterLogoCell(r, c, count)) continue;
        cleared += 1;
        assert.equal(isFinderCell(r, c, count), false, `cutout touched finder at ${count}: (${r},${c})`);
        assert.ok(r >= 9 && r <= count - 10, `cutout row ${r} too close to border for ${count}`);
        assert.ok(c >= 9 && c <= count - 10, `cutout col ${c} too close to border for ${count}`);
      }
    }
    if (count >= 25) {
      assert.ok(cleared > 0, `expected non-empty center cutout for count=${count}`);
      // Никогда не забираем больше 10% всех модулей, чтобы ECC H (30%) оставался с огромным запасом.
      assert.ok(cleared / (count * count) < 0.1, `cutout too large (${cleared}/${count * count})`);
    }
  }
});

test('generateStyledQr builds valid SVG paths with ECC H and proportional center logo', async () => {
  for (const login of ['a', 'andrey', 'denisovplau', 'very_long_username_2026']) {
    const qr = await generateStyledQr(`https://zypo.cc/@${login}`);
    assert.ok(qr.count >= 29, `expected count >= 29 for ${login}, got ${qr.count}`);
    assert.ok(qr.finderPath.length > 0);
    assert.ok(qr.dataPath.length > 0);
    assert.equal(qr.finderPath.includes('NaN'), false);
    assert.equal(qr.dataPath.includes('NaN'), false);
    assert.ok(qr.logoModules > 4 && qr.logoPercent > 15 && qr.logoPercent < 25);
    assert.ok(qr.clearedCells >= 40 && qr.clearedCells <= 85);
  }
});

test('buildStyledQrGeometry supports centerLogo=false without clearing center cells', () => {
  const qr = buildStyledQrGeometry(29, () => true, { centerLogo: false });
  assert.equal(qr.clearedCells, 0);
  assert.equal(qr.logoModules, 0);
  assert.equal(qr.logoPercent, 0);
  assert.ok(qr.dataPath.length > 0);
});
