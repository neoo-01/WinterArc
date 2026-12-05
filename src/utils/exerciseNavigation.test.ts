import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  RAPID_JUMP_CHAIN_WINDOW_MS,
  RECENT_SELECTION_WINDOW_MS,
  findNextExerciseTarget,
  findPrevExerciseTarget,
  resolveNextExerciseJump,
  resolvePrevExerciseJump,
  findCurrentExerciseIndex,
  insertExerciseAfterIndex,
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
  assert.deepEqual(findNextExerciseTarget([92, 460, 840, 1210]), {
    targetIndex: 1,
    total: 4,
    wrapped: false,
  });
  assert.deepEqual(findNextExerciseTarget([-290, 76, 455, 830]), {
    targetIndex: 2,
    total: 4,
    wrapped: false,
  });
  assert.deepEqual(findNextExerciseTarget([-660, -295, 74, 450]), {
    targetIndex: 3,
    total: 4,
    wrapped: false,
  });
});

test('findNextExerciseTarget wraps back to first exercise when at or past the last exercise', () => {
  assert.deepEqual(findNextExerciseTarget([-1040, -670, -300, 76]), {
    targetIndex: 0,
    total: 4,
    wrapped: true,
  });
  assert.deepEqual(findNextExerciseTarget([-1400, -1030, -660, -280]), {
    targetIndex: 0,
    total: 4,
    wrapped: true,
  });
});

test('findPrevExerciseTarget steps backward cleanly and wraps from Exercise 1 to last exercise', () => {
  assert.equal(findPrevExerciseTarget([]), null);
  assert.deepEqual(findPrevExerciseTarget([100]), {
    targetIndex: 0,
    total: 1,
    wrapped: false,
  });

  // Aligned on Exercise 3 -> goes to Exercise 2
  assert.deepEqual(findPrevExerciseTarget([-660, -295, 76, 450]), {
    targetIndex: 1,
    total: 4,
    wrapped: false,
  });

  // Aligned on Exercise 2 -> goes to Exercise 1
  assert.deepEqual(findPrevExerciseTarget([-295, 74, 450, 830]), {
    targetIndex: 0,
    total: 4,
    wrapped: false,
  });

  // Aligned on Exercise 1 (within tolerance) -> wraps cleanly to last exercise (index 3)
  assert.deepEqual(findPrevExerciseTarget([65, 450, 830, 1210]), {
    targetIndex: 3,
    total: 4,
    wrapped: true,
  });

  // At top of page above Exercise 1 -> wraps cleanly to last exercise
  assert.deepEqual(findPrevExerciseTarget([310, 680, 1050, 1420]), {
    targetIndex: 3,
    total: 4,
    wrapped: true,
  });
});

test('resolveNextExerciseJump and resolvePrevExerciseJump chain rapid taps deterministically', () => {
  const midScrollTops = [250, 620, 990];
  assert.deepEqual(
    resolveNextExerciseJump(midScrollTops, { index: 0, timestamp: 1000 }, 1300),
    { targetIndex: 1, total: 3, wrapped: false }
  );
  assert.deepEqual(
    resolveNextExerciseJump(midScrollTops, { index: 2, timestamp: 1000 }, 1250),
    { targetIndex: 0, total: 3, wrapped: true }
  );
  assert.deepEqual(
    resolvePrevExerciseJump(midScrollTops, { index: 2, timestamp: 1000 }, 1250),
    { targetIndex: 1, total: 3, wrapped: false }
  );
  assert.deepEqual(
    resolvePrevExerciseJump(midScrollTops, { index: 0, timestamp: 1000 }, 1250),
    { targetIndex: 2, total: 3, wrapped: true }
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

test('findCurrentExerciseIndex detects active card from recent jump or viewport position', () => {
  assert.equal(findCurrentExerciseIndex([], null, 1000), null);
  assert.equal(findCurrentExerciseIndex([200], null, 1000), 0);

  // Recent jump selection takes priority within selection window
  assert.equal(
    findCurrentExerciseIndex([300, 700, 1100], { index: 1, timestamp: 1000 }, 1000 + 1200),
    1
  );

  // After window expires, detects card at/above anchor
  assert.equal(
    findCurrentExerciseIndex(
      [-310, 82, 460],
      { index: 0, timestamp: 1000 },
      1000 + RECENT_SELECTION_WINDOW_MS + 500
    ),
    1
  );

  // At top of page above Exercise 1 -> selects Exercise 1 (index 0)
  assert.equal(findCurrentExerciseIndex([280, 640, 1020], null, 2000), 0);
});

test('insertExerciseAfterIndex inserts immutably right after target index or appends cleanly', () => {
  const base = ['Squats', 'Leg Press', 'Lunges'];
  assert.deepEqual(insertExerciseAfterIndex(base, 'Romanian Deadlift', 0), {
    items: ['Squats', 'Romanian Deadlift', 'Leg Press', 'Lunges'],
    insertedIndex: 1,
  });
  assert.deepEqual(insertExerciseAfterIndex(base, 'Calf Raises', 2), {
    items: ['Squats', 'Leg Press', 'Lunges', 'Calf Raises'],
    insertedIndex: 3,
  });
  assert.deepEqual(insertExerciseAfterIndex(base, 'Hip Thrust', null), {
    items: ['Squats', 'Leg Press', 'Lunges', 'Hip Thrust'],
    insertedIndex: 3,
  });
  assert.deepEqual(insertExerciseAfterIndex([], 'Bench Press', 0), {
    items: ['Bench Press'],
    insertedIndex: 0,
  });
  // Original array never mutated
  assert.deepEqual(base, ['Squats', 'Leg Press', 'Lunges']);
});

test('computeExerciseScrollTop aligns card below sticky header and clamps at zero', () => {
  assert.equal(
    computeExerciseScrollTop(200, 480, DEFAULT_EXERCISE_SCROLL_OFFSET_PX),
    604
  );
  assert.equal(computeExerciseScrollTop(0, 40, DEFAULT_EXERCISE_SCROLL_OFFSET_PX), 0);
  assert.equal(computeExerciseScrollTop(1200, -900, 76), 224);
});
