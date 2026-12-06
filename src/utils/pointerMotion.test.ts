import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEdgeSafeTiltScale,
  computeMagneticOffset,
  computeTiltTransform,
  computeWinterWind,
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

test('computeEdgeSafeTiltScale keeps receding edges anchored without excessive zoom', () => {
  assert.equal(computeEdgeSafeTiltScale(448, 765, 0, 0, 1600), 1);

  const mediumBottomScale = computeEdgeSafeTiltScale(448, 765, -2.2, 0, 1600);
  const rad = (2.2 * Math.PI) / 180;
  const projectedHalfHeight =
    (765 * 0.5) * Math.cos(rad) * (1600 / (1600 + 765 * 0.5 * Math.sin(rad))) * mediumBottomScale;
  assert.ok(
    Math.abs(projectedHalfHeight - 765 * 0.5) < 0.25,
    'bottom edge should stay within 0.25px of wrapper bottom'
  );
  assert.ok(mediumBottomScale > 1 && mediumBottomScale <= 1.022);
});

test('computeMagneticOffset produces bounded symmetric offsets', () => {
  const zero = computeMagneticOffset(0, 0, 6);
  assert.deepEqual(zero, { x: 0, y: 0 });

  const pull = computeMagneticOffset(-0.5, 0.5, 6);
  assert.deepEqual(pull, { x: -3, y: 3 });

  const clamped = computeMagneticOffset(3, -3, 6);
  assert.deepEqual(clamped, { x: 6, y: -6 });
});

test('winter snowfall seeds varied snowflake layers, drifts on wind, tumbles, and swirls with cursor wake', () => {
  const particles = createAmbientParticles(64, 1200, 800);
  assert.equal(particles.length, 64);
  assert.ok(
    particles.every((p) => p.vy > 0),
    'all winter snowflakes should drift downward'
  );

  const kinds = new Set(particles.map((p) => p.kind));
  assert.ok(kinds.has('far'), 'should include distant pinpoint snow specks');
  assert.ok(kinds.has('flakeA'), 'should include soft organic mid-ground snowflakes (A)');
  assert.ok(kinds.has('flakeB'), 'should include soft organic mid-ground snowflakes (B)');
  assert.ok(kinds.has('dust'), 'should include fine diamond dust ice motes');
  assert.ok(kinds.has('bokeh'), 'should include foreground out-of-focus snow puffs');

  const windA = computeWinterWind(0);
  const windB = computeWinterWind(4.5);
  assert.notEqual(windA, windB, 'global winter breeze should swell and subside organically over time');

  // Place one crisp crystal near the active pointer with a rightward swipe wake
  particles[0].x = 420;
  particles[0].y = 300;
  particles[0].vx = 0;
  particles[0].vy = 14;
  particles[0].depth = 0.9;
  particles[0].swayAmp = 0;
  particles[0].windFactor = 1;
  particles[0].spinSpeed = 0.5;
  const initialRotation = particles[0].rotation;

  const beforeDist = Math.hypot(particles[0].x - 400, particles[0].y - 300);
  stepAmbientParticles(
    particles,
    1200,
    800,
    { x: 400, y: 300, active: true },
    0.04,
    175,
    1.2,
    { vx: 280, vy: -40 }
  );
  const afterDist = Math.hypot(particles[0].x - 400, particles[0].y - 300);

  assert.ok(afterDist > beforeDist, 'snowflake should part away from active pointer');
  assert.ok(particles[0].glow > 0, 'snowflake near pointer should gain crystalline illumination');
  assert.ok(particles[0].wakeVx > 0, 'sweeping cursor should impart horizontal air wake');
  assert.notEqual(particles[0].rotation, initialRotation, 'snowflake should tumble/rotate in flight');

  for (const p of particles) {
    assert.ok(p.x >= -28 && p.x <= 1228);
    assert.ok(p.y >= -28 && p.y <= 828);
  }
});
