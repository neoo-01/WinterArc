import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOTTLE_FLUID_BOTTOM_Y,
  BOTTLE_FLUID_TOP_Y,
  BOTTLE_INNER_PATH,
  BOTTLE_OUTER_PATH,
  computeBottleFluidY,
} from './waterVessel';

test('computeBottleFluidY sinks cleanly below the bottle floor when empty', () => {
  const y = computeBottleFluidY(0, 8);
  assert.ok(y > BOTTLE_FLUID_BOTTOM_Y + 8, `expected empty Y (${y}) below floor+amp`);
});

test('computeBottleFluidY rises monotonically from 0% to 100%', () => {
  const levels = [0, 0.1, 0.25, 0.5, 0.75, 0.95, 1];
  const ys = levels.map((r) => computeBottleFluidY(r, 6));
  for (let i = 1; i < ys.length; i++) {
    assert.ok(
      ys[i] < ys[i - 1],
      `expected Y at ${levels[i]} (${ys[i]}) < Y at ${levels[i - 1]} (${ys[i - 1]})`
    );
  }
  assert.equal(computeBottleFluidY(1, 6), BOTTLE_FLUID_TOP_Y);
});

test('computeBottleFluidY clamps out-of-range and non-finite inputs safely', () => {
  assert.equal(computeBottleFluidY(-0.5, 4), computeBottleFluidY(0, 4));
  assert.equal(computeBottleFluidY(2.2, 4), BOTTLE_FLUID_TOP_Y);
  assert.equal(computeBottleFluidY(Number.NaN, 4), computeBottleFluidY(0, 4));
});

test('bottle outer and inner paths are closed SVG contours', () => {
  assert.ok(BOTTLE_OUTER_PATH.startsWith('M ') && BOTTLE_OUTER_PATH.endsWith('Z'));
  assert.ok(BOTTLE_INNER_PATH.startsWith('M ') && BOTTLE_INNER_PATH.endsWith('Z'));
});
