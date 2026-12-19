import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkoutExercise } from '../types';
import {
  adjustPerSidePlate,
  computeSuggestedDropPerSideKg,
  computeTotalKgFromPerSide,
  convertExerciseWeightInputMode,
  decomposePlatesPerSide,
  derivePerSideKgFromTotal,
  formatPlateEquation,
  getExerciseWeightInputMode,
  isBarbellEligibleExercise,
  setExerciseBarWeightKg,
} from './weightLoading';

test('computes per-side plates x2 accurately (10 kg per side = 20 kg total)', () => {
  assert.equal(computeTotalKgFromPerSide(10), 20);
  assert.equal(computeTotalKgFromPerSide(12.5), 25);
  assert.equal(computeTotalKgFromPerSide(10, 20), 40);
  assert.equal(derivePerSideKgFromTotal(20), 10);
  assert.equal(derivePerSideKgFromTotal(40, 20), 10);
  assert.equal(derivePerSideKgFromTotal(15, 20), 0);
});

test('adjustPerSidePlate adds and removes plates cleanly in kg and lbs', () => {
  const added10 = adjustPerSidePlate(0, 10, 'kg', 0);
  assert.equal(added10.perSideKg, 10);
  assert.equal(added10.weightKg, 20);

  const added5More = adjustPerSidePlate(added10.perSideKg, 5, 'kg', 0);
  assert.equal(added5More.perSideKg, 15);
  assert.equal(added5More.weightKg, 30);

  const clampedZero = adjustPerSidePlate(2.5, -10, 'kg', 0);
  assert.equal(clampedZero.perSideKg, 0);
  assert.equal(clampedZero.weightKg, 0);

  const withBar = adjustPerSidePlate(10, 5, 'kg', 20);
  assert.equal(withBar.perSideKg, 15);
  assert.equal(withBar.weightKg, 50);
});

test('decomposes per-side load into standard plates and formats clear equations', () => {
  assert.deepEqual(decomposePlatesPerSide(10, 'kg'), [10]);
  assert.deepEqual(decomposePlatesPerSide(17.5, 'kg'), [15, 2.5]);
  assert.deepEqual(decomposePlatesPerSide(32.5, 'kg'), [20, 10, 2.5]);
  assert.deepEqual(decomposePlatesPerSide(55, 'lbs'), [45, 10]);

  assert.equal(
    formatPlateEquation({ weightKg: 20, perSideKg: 10 }, 'kg'),
    '10 × 2 = 20 kg'
  );
  assert.equal(
    formatPlateEquation({ weightKg: 40, perSideKg: 10, barWeightKg: 20 }, 'kg'),
    '10 × 2 + 20 bar = 40 kg'
  );
});

test('barbell eligibility distinguishes plate-loaded machines from barbells', () => {
  assert.equal(
    isBarbellEligibleExercise({ id: 'incline_chest_press', name: 'Incline Chest Press', type: 'Machine' }),
    false
  );
  assert.equal(
    isBarbellEligibleExercise({ id: 'leg_press', name: 'Leg Press', type: 'Machine' }),
    false
  );
  assert.equal(
    isBarbellEligibleExercise({ id: 'barbell_bench_press', name: 'Barbell Bench Press', type: 'Free weight' }),
    true
  );
  assert.equal(
    isBarbellEligibleExercise({ id: 'squats', name: 'Squats', type: 'Free weight' }),
    true
  );
});

test('converting between Total and Plates x2 preserves total weightKg with zero loss', () => {
  const baseEx: WorkoutExercise = {
    exerciseId: 'incline_chest_press',
    name: 'Incline Chest Press',
    category: 'Chest',
    type: 'Machine',
    sets: [
      {
        id: 's1',
        weightType: 'weight',
        weightKg: 20,
        reps: 10,
        drops: [{ id: 'd1', weightType: 'weight', weightKg: 15, reps: 8 }],
      },
      { id: 's2', weightType: 'weight', weightKg: 30, reps: 8 },
    ],
  };

  assert.equal(getExerciseWeightInputMode(baseEx), 'total');

  const inPlates = convertExerciseWeightInputMode(baseEx, 'plates');
  assert.equal(getExerciseWeightInputMode(inPlates), 'plates');
  assert.equal(inPlates.sets[0].weightKg, 20);
  assert.equal(inPlates.sets[0].perSideKg, 10);
  assert.equal(inPlates.sets[0].drops?.[0].weightKg, 15);
  assert.equal(inPlates.sets[0].drops?.[0].perSideKg, 7.5);
  assert.equal(inPlates.sets[1].weightKg, 30);
  assert.equal(inPlates.sets[1].perSideKg, 15);

  const backToTotal = convertExerciseWeightInputMode(inPlates, 'total');
  assert.equal(getExerciseWeightInputMode(backToTotal), 'total');
  assert.equal(backToTotal.sets[0].weightKg, 20);
  assert.equal(backToTotal.sets[0].perSideKg, undefined);
  assert.equal(backToTotal.sets[1].weightKg, 30);
});

test('setExerciseBarWeightKg updates totals while preserving perSideKg', () => {
  const ex: WorkoutExercise = {
    exerciseId: 'barbell_bench_press',
    name: 'Barbell Bench Press',
    category: 'Chest',
    type: 'Free weight',
    weightInputMode: 'plates',
    sets: [{ id: 's1', weightType: 'weight', weightKg: 20, perSideKg: 10, loadMode: 'plates', reps: 10 }],
  };

  const withBar = setExerciseBarWeightKg(ex, 20);
  assert.equal(withBar.sets[0].perSideKg, 10);
  assert.equal(withBar.sets[0].barWeightKg, 20);
  assert.equal(withBar.sets[0].weightKg, 40);

  const withoutBar = setExerciseBarWeightKg(withBar, 0);
  assert.equal(withoutBar.sets[0].perSideKg, 10);
  assert.equal(withoutBar.sets[0].barWeightKg, undefined);
  assert.equal(withoutBar.sets[0].weightKg, 20);
});

test('computeSuggestedDropPerSideKg produces clean gym plate drops', () => {
  assert.equal(computeSuggestedDropPerSideKg(20, 'kg'), 15);
  assert.equal(computeSuggestedDropPerSideKg(10, 'kg'), 7.5);
  assert.equal(computeSuggestedDropPerSideKg(5, 'kg'), 3.75);
  assert.equal(computeSuggestedDropPerSideKg(0, 'kg'), 0);
});
