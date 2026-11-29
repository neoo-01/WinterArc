import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeMagneticOffset,
  computeTiltTransform,
  createAmbientParticles,
  stepAmbientParticles,
} from './pointerMotion';

test('computeTiltTransform bounds angles cleanly and maps spotlight to 0..100%', () => {
  const center = computeTiltTransform(0, 0, 5.5);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.spotX, 50);
  assert.equal(center.spotY, 50);

  const extreme = computeTiltTransform(4, -3, 5.5);
  assert.equal(extreme.rotateX, 5.5);
  assert.equal(extreme.rotateY, 5.5);
  assert.equal(extreme.spotX, 100);
  assert.equal(extreme.spotY, 0);
});

test('computeMagneticOffset clamps pointer pull within configured pixel budget', () => {
  const pull = computeMagneticOffset(0.5, -1, 6);
  assert.equal(pull.x, 3);
  assert.equal(pull.y, -6);

  const clamped = computeMagneticOffset(5, -5, 6);
  assert.equal(clamped.x, 6);
  assert.equal(clamped.y, -6);
});

test('ambient particles react to nearby pointer with repulsion and glow while staying bounded', () => {
  const particles = createAmbientParticles(24, 1200, 800);
  assert.equal(particles.length, 24);

  // Place first particle right next to the active pointer
  particles[0].x = 500;
  particles[0].y = 400;
  particles[0].glow = 0;

  const initialDist = Math.hypot(particles[0].x - 480, particles[0].y - 400);
  for (let i = 0; i < 6; i += 1) {
    stepAmbientParticles(particles, 1200, 800, { x: 480, y: 400, active: true }, 0.016, 160);
  }
  const afterDist = Math.hypot(particles[0].x - 480, particles[0].y - 400);

  assert.ok(afterDist > initialDist, 'particle near pointer should gently move outward');
  assert.ok(particles[0].glow > 0.25, 'particle near pointer should illuminate');
  for (const p of particles) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(p.x >= -16 && p.x <= 1216);
    assert.ok(p.y >= -16 && p.y <= 816);
  }
});
