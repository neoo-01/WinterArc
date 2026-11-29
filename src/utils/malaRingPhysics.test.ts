import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORB_CENTER,
  ORB_RING_CIRCUMFERENCE,
  ORB_RING_RADIUS,
  computeMalaRingGeometry,
  createInitialMalaRingState,
  isMalaPearlLit,
  isMalaRingAtRest,
  stepMalaRingSpring,
} from './malaRingPhysics';

test('mala ring spring rises smoothly from 0 to target mala without jumping in 1 step', () => {
  let state = createInitialMalaRingState(0);
  const target = 6 / 16;
  const samples: number[] = [];

  for (let i = 0; i < 90; i++) {
    state = stepMalaRingSpring(state, target, 1 / 60);
    samples.push(state.pos);
  }

  // First few frames must show smooth gradual progression, not an instant jump
  assert.ok(samples[0] > 0 && samples[0] < target * 0.25);
  assert.ok(samples[10] > samples[0] && samples[10] < target);
  // Final state must settle cleanly at the exact target with 0 velocity
  assert.equal(state.pos, target);
  assert.equal(state.vel, 0);
  assert.equal(isMalaRingAtRest(state, target), true);
});

test('single mala tap (6/16 -> 7/16) and undo/reset (6/16 -> 0) glide smoothly and stay bounded', () => {
  let state = createInitialMalaRingState(6 / 16);
  const nextTarget = 7 / 16;
  let sawIntermediate = false;

  for (let i = 0; i < 90; i++) {
    state = stepMalaRingSpring(state, nextTarget, 1 / 60);
    if (state.pos > 6 / 16 + 0.005 && state.pos < nextTarget - 0.005) {
      sawIntermediate = true;
    }
    assert.ok(state.pos >= 0 && state.pos <= 1);
  }
  assert.equal(sawIntermediate, true);
  assert.equal(state.pos, nextTarget);

  // Now reset smoothly back to 0 without ever going negative
  for (let i = 0; i < 120; i++) {
    state = stepMalaRingSpring(state, 0, 1 / 60);
    assert.ok(state.pos >= 0, `ratio dipped negative: ${state.pos}`);
  }
  assert.equal(state.pos, 0);
  assert.equal(state.vel, 0);
});

test('synchronized geometry keeps leading star aligned on the ring and fades cleanly at 0 and 1', () => {
  const empty = computeMalaRingGeometry(0);
  assert.equal(empty.arcOpacity, 0);
  assert.equal(empty.sparkOpacity, 0);
  assert.equal(empty.strokeDashoffset, ORB_RING_CIRCUMFERENCE);

  const quarter = computeMalaRingGeometry(0.25);
  assert.equal(quarter.arcOpacity, 1);
  assert.equal(quarter.sparkOpacity, 1);
  assert.ok(Math.abs(quarter.strokeDashoffset - ORB_RING_CIRCUMFERENCE * 0.75) < 0.001);
  // At 25% clockwise from 12 o'clock (-90deg), tip is at 3 o'clock: (160 + 128, 160)
  assert.ok(Math.abs(quarter.leadingX - (ORB_CENTER + ORB_RING_RADIUS)) < 0.001);
  assert.ok(Math.abs(quarter.leadingY - ORB_CENTER) < 0.001);

  const full = computeMalaRingGeometry(1);
  assert.equal(full.arcOpacity, 1);
  assert.equal(full.sparkOpacity, 0);
  assert.equal(full.strokeDashoffset, 0);
});

test('milestone pearls illuminate progressively as the sweeping ratio reaches each bead', () => {
  assert.equal(isMalaPearlLit(0, 16, 0), false);
  assert.equal(isMalaPearlLit(0, 16, 1 / 16), true);
  assert.equal(isMalaPearlLit(1, 16, 1 / 16), false);
  assert.equal(isMalaPearlLit(5, 16, 6 / 16), true);
  assert.equal(isMalaPearlLit(6, 16, 6 / 16), false);
});
