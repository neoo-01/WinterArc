import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkoutExercisesFromParsedPlan,
  parseWorkoutPlanText,
} from './planParser';
import type { ExerciseItem } from '../types';

const SAMPLE_LIBRARY: ExerciseItem[] = [
  {
    id: 'incline_chest_press',
    uid: 'u1',
    name: 'Incline Chest Press',
    category: 'Chest',
    type: 'Machine',
    isCustom: false,
    hidden: false,
  },
  {
    id: 'lat_pulldown',
    uid: 'u1',
    name: 'Lat Pulldown',
    category: 'Back',
    type: 'Cable',
    isCustom: false,
    hidden: false,
  },
  {
    id: 'lateral_raise',
    uid: 'u1',
    name: 'Lateral Raise',
    category: 'Shoulders',
    type: 'Free weight',
    isCustom: false,
    hidden: false,
  },
];

test('parseWorkoutPlanText parses plate-loaded sets, comma-separated sets, and notes', () => {
  const input = [
    '### Push / Upper Plan',
    '1. **Incline Chest Press**: 3x8-10 @ 15kg/side — pause at bottom',
    '- Lat Pulldown: 12x50, 10x55, 8x60',
    'Aim for clean full stretch on last set',
    'Lateral Raise: 3x15 @ 7.5kg',
  ].join('\n');

  const parsed = parseWorkoutPlanText(input, SAMPLE_LIBRARY, 'kg');
  assert.equal(parsed.length, 3);

  assert.equal(parsed[0].matchedExerciseId, 'incline_chest_press');
  assert.equal(parsed[0].weightInputMode, 'plates');
  assert.equal(parsed[0].sets.length, 3);
  assert.equal(parsed[0].sets[0].perSideKg, 15);
  assert.equal(parsed[0].sets[0].weightKg, 30);
  assert.equal(parsed[0].sets[0].reps, 8);
  assert.ok(parsed[0].targetNote?.includes('pause at bottom'));

  assert.equal(parsed[1].matchedExerciseId, 'lat_pulldown');
  assert.equal(parsed[1].sets.length, 3);
  assert.deepEqual(
    parsed[1].sets.map((s) => ({ w: s.weightKg, r: s.reps })),
    [
      { w: 50, r: 12 },
      { w: 55, r: 10 },
      { w: 60, r: 8 },
    ]
  );
  assert.ok(parsed[1].targetNote?.includes('Aim for clean full stretch'));

  assert.equal(parsed[2].matchedExerciseId, 'lateral_raise');
  assert.equal(parsed[2].sets.length, 3);
  assert.equal(parsed[2].sets[0].weightKg, 7.5);
  assert.equal(parsed[2].sets[0].reps, 15);
});

test('buildWorkoutExercisesFromParsedPlan builds valid WorkoutExercise entries', () => {
  const parsed = parseWorkoutPlanText('Incline Chest Press: 2x10 @ 12.5kg/side', SAMPLE_LIBRARY, 'kg');
  const exercises = buildWorkoutExercisesFromParsedPlan(parsed, SAMPLE_LIBRARY);
  assert.equal(exercises.length, 1);
  assert.equal(exercises[0].exerciseId, 'incline_chest_press');
  assert.equal(exercises[0].weightInputMode, 'plates');
  assert.equal(exercises[0].sets.length, 2);
  assert.equal(exercises[0].sets[0].weightKg, 25);
  assert.equal(exercises[0].sets[0].perSideKg, 12.5);
  assert.ok(exercises[0].targetNote?.includes('12.5kg/side'));
});
