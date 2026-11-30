import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMagneticOffset,
  computeTiltTransform,
  createAmbientParticles,
  getCalibratedTiltMaxDeg,
  stepAmbientParticles,
} from './pointerMotion';

test('getCalibratedTiltMaxDeg scales smoothly down from compact to large modals', () => {
  const compact = getCalibratedTiltMaxDeg('compact');
  const medium = getCalibratedTiltMaxDeg('medium');
  const large = getCalibratedTiltMaxDeg('large');

  assert.ok(compact > medium, 'compact cards tilt more than medium modals');
  assert.ok(medium > large, 'medium modals tilt more than large scrollable modals');
  assert.ok(large >= 1 && large <= 2, 'large modals keep a gentle steady tilt');
});

test('computeTiltTransform maps normalized pointer coordinates and clamps extremes', () => {
  const center = computeTiltTransform(0, 0, 5);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.spotX, 50);
  assert.equal(center.spotY, 50);

  const topRight = computeTiltTransform(1, -1, 5);
  assert.equal(topRight.rotateX, 5);
  assert.equal(topRight.rotateY, 5);
  assert.equal(topRight.spotX, 100);
  assert.equal(topRight.spotY, 0);

  const bottomEdge = computeTiltTransform(0, 1, 4.4);
  assert.equal(bottomEdge.rotateX, -4.4);
  assert.equal(bottomEdge.spotY, 100);

  const clamped = computeTiltTransform(4.2, -9.5, 5);
  assert.equal(clamped.rotateX, 5);
  assert.equal(clamped.rotateY, 5);
});

test('computeMagneticOffset produces bounded symmetric offsets', () => {
  const zero = computeMagneticOffset(0, 0, 6);
  assert.deepEqual(zero, { x: 0, y: 0 });

  const pull = computeMagneticOffset(-0.5, 0.5, 6);
  assert.deepEqual(pull, { x: -3, y: 3 });

  const clamped = computeMagneticOffset(3, -3, 6);
  assert.deepEqual(clamped, { x: 6, y: -6 });
});

test('ambient winter snow particles drift gently downward, wrap cleanly, and part around pointer', () => {
  const particles = createAmbientParticles(28, 1200, 800);
  assert.equal(particles.length, 28);
  assert.ok(
    particles.every((p) => p.vy > 0),
    'all winter snow particles should have gentle downward drift'
  );

  // Place one crisp near particle close to the pointer
  particles[0].x = 420;
  particles[0].y = 300;
  particles[0].vx = 0;
  particles[0].vy = 10;
  particles[0].depth = 1;
  particles[0].swayAmp = 0;

  const beforeDist = Math.hypot(particles[0].x - 400, particles[0].y - 300);
  stepAmbientParticles(particles, 1200, 800, { x: 400, y: 300, active: true }, 0.04, 160);
  const afterDist = Math.hypot(particles[0].x - 400, particles[0].y - 300);

  assert.ok(afterDist > beforeDist, 'particle should gently part away from active pointer');
  assert.ok(particles[0].glow > 0, 'particle near pointer should gain proximity glow');

  for (const p of particles) {
    assert.ok(p.x >= -20 && p.x <= 1220);
    assert.ok(p.y >= -20 && p.y <= 820);
  }
});
