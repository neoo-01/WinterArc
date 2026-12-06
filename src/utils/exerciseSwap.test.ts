import test from 'node:test';
import assert from 'node:assert/strict';
import type { ExerciseItem } from '../types';
import type { PriorExerciseStats } from './calculations';
import { buildSwappedWorkoutExercise, swapExerciseAtIndex } from './exerciseSwap';

test('swapExerciseAtIndex replaces exercise at exact index immutably', () => {
  const original = ['bench', 'incline', 'fly'] as const;
  const result = swapExerciseAtIndex(original, 1, 'chest_press');

  assert.equal(result.swapped, true);
  assert.equal(result.previous, 'incline');
  assert.deepEqual(result.items, ['bench', 'chest_press', 'fly']);
  assert.deepEqual(original, ['bench', 'incline', 'fly']);
});

test('swapExerciseAtIndex handles first, last, and out-of-bounds indices safely', () => {
  const first = swapExerciseAtIndex(['a', 'b'], 0, 'x');
  assert.deepEqual(first, { items: ['x', 'b'], swapped: true, previous: 'a' });

  const last = swapExerciseAtIndex(['a', 'b'], 1, 'y');
  assert.deepEqual(last, { items: ['a', 'y'], swapped: true, previous: 'b' });

  const oobHigh = swapExerciseAtIndex(['a', 'b'], 2, 'z');
  assert.deepEqual(oobHigh, { items: ['a', 'b'], swapped: false, previous: null });

  const oobLow = swapExerciseAtIndex(['a', 'b'], -1, 'z');
  assert.deepEqual(oobLow, { items: ['a', 'b'], swapped: false, previous: null });
});

test('buildSwappedWorkoutExercise prefills starter set from prior history when available', () => {
  const replacement: Omit<ExerciseItem, 'uid'> = {
    id: 'db_bench',
    name: 'Dumbbell Bench Press',
    category: 'Chest',
    type: 'Free weight',
    imageUrl: 'https://example.com/db.png',
    isCustom: false,
    hidden: false,
  };
  const prior: PriorExerciseStats = {
    lastTime: {
      date: '2026-12-01',
      weightType: 'weight',
      weightKg: 22.5,
      reps: 12,
    },
    bestTimedReps: 0,
    maxWeightAtBestTimedReps: 0,
    byWeightType: {},
  };

  const built = buildSwappedWorkoutExercise(replacement, prior, 'set_fixed');
  assert.equal(built.exerciseId, 'db_bench');
  assert.equal(built.name, 'Dumbbell Bench Press');
  assert.equal(built.notes, undefined);
  assert.deepEqual(built.sets, [
    {
      id: 'set_fixed',
      weightType: 'weight',
      weightKg: 22.5,
      reps: 12,
    },
  ]);
});

test('buildSwappedWorkoutExercise produces clean defaults across weighted, bodyweight, and timed modes', () => {
  const weighted = buildSwappedWorkoutExercise(
    {
      id: 'lat_pulldown',
      name: 'Lat Pulldown',
      category: 'Back',
      type: 'Cable',
      imageUrl: '',
      isCustom: false,
      hidden: false,
    },
    undefined,
    's_w'
  );
  assert.deepEqual(weighted.sets, [{ id: 's_w', weightType: 'weight', weightKg: 10, reps: 10 }]);

  const repsOnly = buildSwappedWorkoutExercise(
    {
      id: 'pushups',
      name: 'Pushups',
      category: 'Chest',
      type: 'Bodyweight',
      imageUrl: '',
      isCustom: false,
      hidden: false,
    },
    undefined,
    's_r'
  );
  assert.deepEqual(repsOnly.sets, [{ id: 's_r', weightType: 'bodyweight', weightKg: 0, reps: 10 }]);

  const timed = buildSwappedWorkoutExercise(
    {
      id: 'plank',
      name: 'Plank',
      category: 'Core',
      type: 'Bodyweight',
      imageUrl: '',
      isCustom: false,
      hidden: false,
    },
    undefined,
    's_t'
  );
  assert.deepEqual(timed.sets, [{ id: 's_t', weightType: 'bodyweight', weightKg: 0, reps: 60 }]);
});
