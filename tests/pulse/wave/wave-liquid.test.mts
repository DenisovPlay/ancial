import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveAmp, initialWaveState, paletteFromPageRgb, waveTarget, type Rgb } from '../../../app/pulse/wave/wave-motion.ts';
import { liquidOutline } from '../../../app/pulse/wave/wave-liquid.ts';

test('aggressive tracks give Wave sharper corners without relying on audio input', () => {
  const calm = initialWaveState(waveTarget({ playing: true, mood: 'calm' }));
  const aggressive = initialWaveState(waveTarget({ playing: true, mood: 'aggressive' }));
  const softShape = liquidOutline(0, effectiveAmp(calm));
  const sharpShape = liquidOutline(0, effectiveAmp(aggressive));
  assert.ok(sharpShape.corner < softShape.corner * 0.45);
  assert.notDeepEqual(liquidOutline(1, effectiveAmp(aggressive)).points, sharpShape.points);
  assert.equal(sharpShape.points.length, softShape.points.length);
});


test('liquid gradients use two shades of the page color, including burgundy idle', () => {
  const tones: Rgb[] = [[141, 30, 75], [23, 140, 113], [35, 60, 161]];
  for (const tone of tones) {
    const [shadow, light] = paletteFromPageRgb(tone);
    const dominant = tone.indexOf(Math.max(...tone));
    assert.equal(shadow.indexOf(Math.max(...shadow)), dominant);
    assert.equal(light.indexOf(Math.max(...light)), dominant);
    assert.ok(light.every((component, idx) => component > shadow[idx]));
  }
});
