import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFluidBaseY,
  computeWaveDamping,
  createInitialFluidState,
  formatWaterReadout,
  stepFluidSpring,
  triggerFluidImpulse,
  type FluidSpringState,
} from './waterPhysics';

test('fluid spring smoothly rises from 0 to consumed level without overshooting wildly', () => {
  let state = createInitialFluidState(true);
  assert.equal(state.pos, 0);
  assert.ok(state.slosh > 0);

  let maxPos = 0;
  for (let i = 0; i < 120; i++) {
    state = stepFluidSpring(state, 0.5, 1 / 60);
    assert.ok(Number.isFinite(state.pos) && state.pos >= 0);
    if (state.pos > maxPos) maxPos = state.pos;
  }

  assert.ok(Math.abs(state.pos - 0.5) < 0.005, `expected ~0.5, got ${state.pos}`);
  assert.ok(maxPos < 0.54, `excessive overshoot: ${maxPos}`);
  assert.ok(state.slosh < 0.05, `slosh should settle, got ${state.slosh}`);
});

test('undoing water from 0.5 to 0 converges cleanly to 0 with zero negative values', () => {
  let state: FluidSpringState = { pos: 0.5, vel: 0, slosh: 0, swirlDir: 1 };
  state = triggerFluidImpulse(state, -0.5);
  assert.equal(state.swirlDir, -1);
  assert.ok(state.slosh > 0.5);

  for (let i = 0; i < 150; i++) {
    state = stepFluidSpring(state, 0, 1 / 60);
    assert.ok(state.pos >= 0, `pos went negative: ${state.pos}`);
  }

  assert.equal(state.pos, 0);
  assert.equal(state.vel, 0);
  assert.equal(state.slosh, 0);
});

test('rapid add then undo reversals remain bounded and converge accurately', () => {
  let state = createInitialFluidState(false);

  // Add 500ml (0 -> 0.167), run 10 frames
  state = triggerFluidImpulse(state, 0.167);
  for (let i = 0; i < 10; i++) {
    state = stepFluidSpring(state, 0.167, 1 / 60);
  }
  assert.ok(state.pos > 0.02);

  // Rapidly add again (0.167 -> 0.50), run 8 frames
  state = triggerFluidImpulse(state, 0.333);
  for (let i = 0; i < 8; i++) {
    state = stepFluidSpring(state, 0.5, 1 / 60);
  }

  // Rapidly undo twice back to 0.167
  state = triggerFluidImpulse(state, -0.333);
  assert.equal(state.swirlDir, -1);
  for (let i = 0; i < 140; i++) {
    state = stepFluidSpring(state, 0.167, 1 / 60);
    assert.ok(state.pos >= 0 && state.pos <= 1.015);
  }

  assert.ok(Math.abs(state.pos - 0.167) < 0.002, `expected ~0.167, got ${state.pos}`);
});

test('wave damping smoothly tapers to 0 at empty so undo never pops off abruptly', () => {
  assert.equal(computeWaveDamping(0), 0);
  assert.ok(computeWaveDamping(0.02) < computeWaveDamping(0.06));
  assert.ok(computeWaveDamping(0.06) < computeWaveDamping(0.15));
  assert.equal(computeWaveDamping(0.5), 1);
  assert.ok(computeWaveDamping(1) < 0.4);
});

test('fluid baseY sinks below vessel bottom when empty', () => {
  const size = 192;
  const maxAmp = 10;
  const emptyY = computeFluidBaseY(0, size, maxAmp);
  const halfY = computeFluidBaseY(0.5, size, maxAmp);
  assert.ok(emptyY > size + maxAmp);
  assert.equal(halfY, size / 2);
});

test('formatWaterReadout formats liters and remaining target accurately', () => {
  assert.deepEqual(formatWaterReadout(0, 3000), {
    litersLabel: '0.00 L',
    remainingLabel: '3000 ml remaining',
  });
  assert.deepEqual(formatWaterReadout(750, 3000), {
    litersLabel: '0.75 L',
    remainingLabel: '2250 ml remaining',
  });
  assert.deepEqual(formatWaterReadout(3250, 3000), {
    litersLabel: '3.25 L',
    remainingLabel: 'Target reached',
  });
});
