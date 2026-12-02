import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTouchHintWaypoints,
  buildTrailSvgPath,
  canLaunchMobileTouchHint,
  sampleTouchHintFrame,
  sampleTouchHintTrail,
  shouldShowMobileTouchHint,
} from './touchHintPath';
import type { RectLike } from './touchPointer';

const makeRect = (left: number, top: number, width = 160, height = 76): RectLike => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
  height,
});

test('shouldShowMobileTouchHint enables on mobile coarse pointer and suppresses on desktop mice & reduced motion', () => {
  assert.equal(
    shouldShowMobileTouchHint({
      isCoarsePointer: true,
      hasTouchPoints: true,
      viewportWidth: 390,
      prefersReducedMotion: false,
      alreadyShownInSession: false,
    }),
    true
  );

  assert.equal(
    shouldShowMobileTouchHint({
      isCoarsePointer: true,
      hasTouchPoints: true,
      viewportWidth: 390,
      prefersReducedMotion: false,
      alreadyShownInSession: true,
    }),
    false
  );

  assert.equal(
    shouldShowMobileTouchHint({
      isCoarsePointer: false,
      hasTouchPoints: true,
      viewportWidth: 1440,
      prefersReducedMotion: false,
      alreadyShownInSession: false,
    }),
    false
  );

  assert.equal(
    shouldShowMobileTouchHint({
      isCoarsePointer: true,
      hasTouchPoints: true,
      viewportWidth: 390,
      prefersReducedMotion: true,
      alreadyShownInSession: false,
      forcePreview: true,
    }),
    false
  );

  assert.equal(
    shouldShowMobileTouchHint({
      isCoarsePointer: false,
      hasTouchPoints: false,
      viewportWidth: 390,
      prefersReducedMotion: false,
      alreadyShownInSession: true,
      forcePreview: true,
    }),
    true
  );
});

test('canLaunchMobileTouchHint strictly blocks launch while startup splash is still active', () => {
  const mobileEnv = {
    isCoarsePointer: true,
    hasTouchPoints: true,
    viewportWidth: 390,
    prefersReducedMotion: false,
    alreadyShownInSession: false,
  };
  assert.equal(canLaunchMobileTouchHint(false, mobileEnv), false);
  assert.equal(canLaunchMobileTouchHint(true, mobileEnv), true);
  assert.equal(canLaunchMobileTouchHint(false, { ...mobileEnv, forcePreview: true }), false);
});

test('buildTouchHintWaypoints orders tiles clockwise across the 2x2 grid', () => {
  const pts = buildTouchHintWaypoints({
    workouts: makeRect(20, 260),
    hydration: makeRect(200, 260),
    nutrition: makeRect(20, 350),
    naamJap: makeRect(200, 350),
  });

  assert.equal(pts.length, 4);
  assert.ok(pts[0].x < pts[1].x, 'moves left to right on top row');
  assert.ok(pts[1].y < pts[2].y, 'drops smoothly from top-right to bottom-right');
  assert.ok(pts[2].x > pts[3].x, 'glides right to left on bottom row');
});

test('sampleTouchHintFrame and sampleTouchHintTrail produce smooth enter, live wake trail, and clean exit', () => {
  const pts = buildTouchHintWaypoints({
    workouts: makeRect(20, 260),
    hydration: makeRect(200, 260),
    nutrition: makeRect(20, 350),
    naamJap: makeRect(200, 350),
  });

  const start = sampleTouchHintFrame(pts, 0);
  const mid = sampleTouchHintFrame(pts, 0.5);
  const end = sampleTouchHintFrame(pts, 1);

  assert.equal(start.opacity, 0);
  assert.equal(start.pointerActive, false);
  assert.ok(start.scale > 1.05, 'starts slightly lifted before touch-down');

  assert.equal(mid.opacity, 1);
  assert.equal(mid.pointerActive, true);
  assert.equal(mid.scale, 1);
  assert.ok(mid.x >= 20 && mid.x <= 360, 'stays within tile grid bounds horizontally');
  assert.ok(mid.y >= 260 && mid.y <= 430, 'stays within tile grid bounds vertically');

  const trail = sampleTouchHintTrail(pts, 0.5, 10);
  assert.equal(trail.length, 10);
  const svgPath = buildTrailSvgPath(trail);
  assert.ok(svgPath.startsWith('M '), 'generates valid SVG path string');
  assert.equal(sampleTouchHintTrail(pts, 0).length, 0);

  assert.equal(end.opacity, 0);
  assert.equal(end.pointerActive, false);
  assert.ok(end.scale > 1.03, 'lifts cleanly at exit');
});

test('sampleCenteredGlideMotion produces continuous periodic harmonic glide with velocity-coupled tilt', async () => {
  const { CENTERED_GLIDE_PERIOD_MS, sampleCenteredGlideMotion } = await import('./touchHintPath');

  const f0 = sampleCenteredGlideMotion(0);
  const fQuarter = sampleCenteredGlideMotion(CENTERED_GLIDE_PERIOD_MS * 0.25);
  const fHalf = sampleCenteredGlideMotion(CENTERED_GLIDE_PERIOD_MS * 0.5);
  const fThreeQuarter = sampleCenteredGlideMotion(CENTERED_GLIDE_PERIOD_MS * 0.75);
  const fFull = sampleCenteredGlideMotion(CENTERED_GLIDE_PERIOD_MS);

  // Seamless periodic loop
  assert.equal(f0.x, fFull.x);
  assert.equal(f0.y, fFull.y);
  assert.equal(f0.tiltDeg, fFull.tiltDeg);

  // Symmetric horizontal extremes with zero velocity tilt at turnarounds
  assert.equal(fQuarter.x, 48);
  assert.equal(fThreeQuarter.x, -48);
  assert.equal(fQuarter.tiltDeg, 0);
  assert.equal(fThreeQuarter.tiltDeg, 0);

  // Maximum rightward tilt at center going right (t=0), opposite tilt going left (t=0.5)
  assert.equal(f0.x, 0);
  assert.ok(f0.tiltDeg > 9, 'leans right while sweeping rightward through center');
  assert.ok(fHalf.tiltDeg < -9, 'leans left while sweeping leftward through center');

  // Track glow stays centered 1:1 with orb position (32 + x)
  assert.equal(f0.trackGlowX, 32);
  assert.equal(fQuarter.trackGlowX, 80);
  assert.equal(fThreeQuarter.trackGlowX, -16);
  assert.ok(f0.trackGlowOpacity > fQuarter.trackGlowOpacity, 'glow brightens at peak center glide speed');
});

