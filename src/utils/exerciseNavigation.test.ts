import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  RAPID_JUMP_CHAIN_WINDOW_MS,
  findNextExerciseTarget,
  resolveNextExerciseJump,
  computeExerciseScrollTop,
} from './exerciseNavigation.ts';

test('findNextExerciseTarget returns null when no exercise cards exist', () => {
  assert.equal(findNextExerciseTarget([]), null);
});

test('findNextExerciseTarget targets index 0 without wrapping when only one card exists', () => {
  assert.deepEqual(findNextExerciseTarget([120]), {
    targetIndex: 0,
    total: 1,
    wrapped: false,
  });
});

test('findNextExerciseTarget jumps to first exercise when user is at top of workout page', () => {
  const tops = [310, 680, 1050, 1420];
  assert.deepEqual(findNextExerciseTarget(tops), {
    targetIndex: 0,
    total: 4,
    wrapped: false,
  });
});

test('findNextExerciseTarget advances cleanly from Exercise 1 -> 2 -> 3 -> 4 even with slight scroll jitter', () => {
  // Currently aligned on Exercise 1 (slightly below headerOffset 76 + within 28px tolerance)
  assert.deepEqual(findNextExerciseTarget([92, 460, 840, 1210]), {
    targetIndex: 1,
    total: 4,
    wrapped: false,
  });

  // Currently aligned on Exercise 2
  assert.deepEqual(findNextExerciseTarget([-290, 76, 455, 830]), {
    targetIndex: 2,
    total: 4,
    wrapped: false,
  });

  // Currently aligned on Exercise 3
  assert.deepEqual(findNextExerciseTarget([-660, -295, 74, 450]), {
    targetIndex: 3,
    total: 4,
    wrapped: false,
  });
});

test('findNextExerciseTarget wraps back to first exercise when at or past the last exercise', () => {
  // Aligned on last exercise
  assert.deepEqual(findNextExerciseTarget([-1040, -670, -300, 76]), {
    targetIndex: 0,
    total: 4,
    wrapped: true,
  });

  // Scrolled completely past last exercise
  assert.deepEqual(findNextExerciseTarget([-1400, -1030, -660, -280]), {
    targetIndex: 0,
    total: 4,
    wrapped: true,
  });
});

test('computeExerciseScrollTop aligns card below sticky header and clamps at zero', () => {
  assert.equal(
    computeExerciseScrollTop(200, 480, DEFAULT_EXERCISE_SCROLL_OFFSET_PX),
    604
  );
  // Clamps to 0 if card is near the very top of the document
  assert.equal(computeExerciseScrollTop(0, 40, DEFAULT_EXERCISE_SCROLL_OFFSET_PX), 0);
  // Handles negative card viewport tops when wrapping back up to Exercise 1
  assert.equal(computeExerciseScrollTop(1200, -900, 76), 224);
});

test('resolveNextExerciseJump chains rapid taps deterministically and wraps back to 0', () => {
  const midScrollTops = [250, 620, 990];
  // Within chain window after jumping to index 0 -> advances directly to index 1
  assert.deepEqual(
    resolveNextExerciseJump(midScrollTops, { index: 0, timestamp: 1000 }, 1300),
    { targetIndex: 1, total: 3, wrapped: false }
  );
  // Rapid tap from last card wraps cleanly to index 0
  assert.deepEqual(
    resolveNextExerciseJump(midScrollTops, { index: 2, timestamp: 1000 }, 1250),
    { targetIndex: 0, total: 3, wrapped: true }
  );
  // After chain window expires, falls back to real viewport positions
  assert.deepEqual(
    resolveNextExerciseJump(
      midScrollTops,
      { index: 1, timestamp: 1000 },
      1000 + RAPID_JUMP_CHAIN_WINDOW_MS + 100
    ),
    { targetIndex: 0, total: 3, wrapped: false }
  );
});
