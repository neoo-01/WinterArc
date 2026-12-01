import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTouchHintWaypoints,
  sampleTouchHintFrame,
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
  // Mobile phone first visit -> show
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

  // Mobile phone already seen in session -> do not replay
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

  // Desktop laptop with touch screen + fine mouse at 1440px -> never show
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

  // Reduced motion -> never show even with forcePreview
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

  // Explicit preview flag on non-reduced-motion -> show for testing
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

test('buildTouchHintWaypoints orders tiles clockwise across the 2x2 grid', () => {
  const pts = buildTouchHintWaypoints({
    workouts: makeRect(20, 260),
    hydration: makeRect(200, 260),
    nutrition: makeRect(20, 350),
    naamJap: makeRect(200, 350),
  });

  assert.equal(pts.length, 4);
  // Workouts (top-left) -> Hydration (top-right) -> Naam Jap (bottom-right) -> Nutrition (bottom-left)
  assert.ok(pts[0].x < pts[1].x, 'moves left to right on top row');
  assert.ok(pts[1].y < pts[2].y, 'drops smoothly from top-right to bottom-right');
  assert.ok(pts[2].x > pts[3].x, 'glides right to left on bottom row');
});

test('sampleTouchHintFrame produces smooth enter, active glide, and clean exit release', () => {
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

  assert.equal(end.opacity, 0);
  assert.equal(end.pointerActive, false);
  assert.ok(end.scale > 1.04, 'lifts cleanly at exit');
});
