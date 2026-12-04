import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkoutExercise, WorkoutSession } from '../types';
import {
  buildMultiSessionWorkoutSummary,
  buildWorkoutSummary,
  formatSetForSummary,
  formatSummaryDate,
  formatSummaryVolume,
  formatWorkoutSummaryText,
} from './workoutSummary';

const SAMPLE_EXERCISES: WorkoutExercise[] = [
  {
    exerciseId: 'incline_db_press',
    name: 'Incline Dumbbell Press',
    category: 'Chest',
    type: 'Free weight',
    sets: [
      { id: 's1', weightType: 'weight', weightKg: 25, reps: 10 },
      { id: 's2', weightType: 'weight', weightKg: 27.5, reps: 8 },
      { id: 's3', weightType: 'weight', weightKg: 27.5, reps: 8 },
    ],
    notes: 'Controlled eccentric, 1s pause at bottom',
  },
  {
    exerciseId: 'pull_ups',
    name: 'Pull-Ups',
    category: 'Back',
    type: 'Bodyweight',
    sets: [
      { id: 's4', weightType: 'bodyweight', weightKg: 0, reps: 12 },
      { id: 's5', weightType: 'bodyweight', weightKg: 10, reps: 8 },
    ],
  },
  {
    exerciseId: 'plank',
    name: 'Plank',
    category: 'Core',
    type: 'Bodyweight',
    sets: [
      { id: 's6', weightType: 'bodyweight', weightKg: 0, reps: 90 },
      { id: 's7', weightType: 'weight', weightKg: 10, reps: 60 },
    ],
  },
];

test('formatSummaryDate formats YYYY-MM-DD deterministically', () => {
  assert.equal(formatSummaryDate('2026-11-30'), 'Mon, Nov 30, 2026');
  assert.equal(formatSummaryDate('2026-01-01'), 'Thu, Jan 1, 2026');
});

test('formatSummaryVolume formats kg and lbs with thousands separators', () => {
  assert.equal(formatSummaryVolume(4820, 'kg'), '4,820 kg');
  assert.equal(formatSummaryVolume(100, 'lbs'), '220.5 lbs');
});

test('formatSetForSummary handles weighted, no-plates, bodyweight, weighted BW, and timed sets', () => {
  assert.equal(
    formatSetForSummary({ weightType: 'weight', weightKg: 60, reps: 10 }, 1, 'kg', 'weighted')
      .formatted,
    '60 kg × 10 reps'
  );
  assert.equal(
    formatSetForSummary({ weightType: 'machine_only', weightKg: 0, reps: 15 }, 2, 'kg', 'weighted')
      .formatted,
    'No plates × 15 reps'
  );
  assert.equal(
    formatSetForSummary({ weightType: 'bodyweight', weightKg: 0, reps: 1 }, 1, 'kg', 'reps')
      .formatted,
    'Bodyweight × 1 rep'
  );
  assert.equal(
    formatSetForSummary({ weightType: 'bodyweight', weightKg: 10, reps: 8 }, 2, 'kg', 'reps')
      .formatted,
    'BW + 10 kg × 8 reps'
  );
  assert.equal(
    formatSetForSummary({ weightType: 'bodyweight', weightKg: 0, reps: 90 }, 1, 'kg', 'timed')
      .formatted,
    '1m 30s'
  );
  assert.equal(
    formatSetForSummary({ weightType: 'weight', weightKg: 10, reps: 60 }, 2, 'kg', 'timed')
      .formatted,
    '1m (+10 kg)'
  );
});

test('buildWorkoutSummary preserves exact exercise and set order', () => {
  const reversed = [...SAMPLE_EXERCISES].reverse();
  const summary = buildWorkoutSummary({
    dateKey: '2026-11-30',
    title: 'Upper Body',
    status: 'done',
    exercises: reversed,
    unit: 'kg',
  });

  const exList = summary.sessions[0].exercises;
  assert.deepEqual(
    exList.map((e) => `${e.order}. ${e.name}`),
    ['1. Plank', '2. Pull-Ups', '3. Incline Dumbbell Press']
  );
  assert.equal(summary.exerciseCount, 3);
  assert.equal(summary.totalSets, 7);
});

test('formatWorkoutSummaryText outputs clean ordered plain text ready for AI paste', () => {
  const summary = buildWorkoutSummary({
    dateKey: '2026-11-30',
    title: 'Upper Body',
    status: 'done',
    exercises: SAMPLE_EXERCISES,
    unit: 'kg',
  });
  const text = formatWorkoutSummaryText(summary);

  assert.match(text, /^Workout Summary: Upper Body\nDate: Mon, Nov 30, 2026\nStatus: Completed/);
  assert.match(text, /1\. Incline Dumbbell Press \(Chest · Free weight\)/);
  assert.match(text, /   - Set 1: 25 kg × 10 reps/);
  assert.match(text, /   - Set 2: 27\.5 kg × 8 reps/);
  assert.match(text, /   Notes: Controlled eccentric, 1s pause at bottom/);
  assert.match(text, /2\. Pull-Ups \(Back · Bodyweight\)/);
  assert.match(text, /   - Set 1: Bodyweight × 12 reps/);
  assert.match(text, /   - Set 2: BW \+ 10 kg × 8 reps/);
  assert.match(text, /3\. Plank \(Core · Bodyweight\)/);
  assert.match(text, /   - Set 1: 1m 30s/);
  assert.match(text, /   - Set 2: 1m \(\+10 kg\)/);

  // Confirm exact order in output string
  const idx1 = text.indexOf('1. Incline Dumbbell Press');
  const idx2 = text.indexOf('2. Pull-Ups');
  const idx3 = text.indexOf('3. Plank');
  assert.ok(idx1 > 0 && idx1 < idx2 && idx2 < idx3);
});

test('formatWorkoutSummaryText converts weights cleanly when unit is lbs', () => {
  const summary = buildWorkoutSummary({
    dateKey: '2026-11-30',
    title: 'Bench Day',
    status: 'in_progress',
    exercises: [
      {
        exerciseId: 'bench',
        name: 'Barbell Bench Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [{ id: 's1', weightType: 'weight', weightKg: 100, reps: 5 }],
      },
    ],
    unit: 'lbs',
  });
  const text = formatWorkoutSummaryText(summary);
  assert.match(text, /Status: In progress/);
  assert.match(text, /Set 1: 220\.5 lbs × 5 reps/);
  assert.match(text, /Total volume: 1,102\.3 lbs/);
});

test('buildWorkoutSummary handles exercise with no logged sets cleanly', () => {
  const summary = buildWorkoutSummary({
    dateKey: '2026-11-30',
    title: 'Quick Test',
    status: 'in_progress',
    exercises: [
      {
        exerciseId: 'curl',
        name: 'Bicep Curl',
        category: 'Biceps',
        type: 'Free weight',
        sets: [],
      },
    ],
    unit: 'kg',
  });
  const text = formatWorkoutSummaryText(summary);
  assert.match(text, /1\. Bicep Curl \(Biceps · Free weight\)\n   - No sets logged/);
});

test('buildMultiSessionWorkoutSummary groups sessions in exact order', () => {
  const sessions: WorkoutSession[] = [
    {
      id: 'sess_1',
      label: 'Morning Push',
      status: 'done',
      exercises: [SAMPLE_EXERCISES[0]],
      totalSets: 3,
      totalVolumeKg: 690,
    },
    {
      id: 'sess_2',
      label: 'Evening Core',
      status: 'done',
      exercises: [SAMPLE_EXERCISES[2]],
      totalSets: 2,
      totalVolumeKg: 600,
    },
  ];
  const summary = buildMultiSessionWorkoutSummary({
    dateKey: '2026-11-30',
    sessions,
    unit: 'kg',
  });
  const text = formatWorkoutSummaryText(summary);
  assert.equal(summary.isMultiSession, true);
  assert.equal(summary.exerciseCount, 2);
  assert.equal(summary.totalSets, 5);
  assert.match(text, /Session 1: Morning Push \(Completed\)/);
  assert.match(text, /Session 2: Evening Core \(Completed\)/);
  assert.ok(text.indexOf('Session 1:') < text.indexOf('Session 2:'));
});

test('formatSetForSummary and formatWorkoutSummaryText format drop sets cleanly with combined volume', () => {
  const dropLine = formatSetForSummary(
    {
      weightType: 'weight',
      weightKg: 60,
      reps: 10,
      drops: [
        { id: 'd1', weightType: 'weight', weightKg: 47.5, reps: 8 },
        { id: 'd2', weightType: 'weight', weightKg: 35, reps: 10 },
      ],
    },
    3,
    'kg',
    'weighted'
  );
  assert.equal(dropLine.isDropSet, true);
  assert.equal(dropLine.dropCount, 2);
  assert.equal(dropLine.isEmpty, false);
  assert.equal(dropLine.formatted, '60 kg × 10 reps → 47.5 kg × 8 reps → 35 kg × 10 reps');

  const summary = buildWorkoutSummary({
    dateKey: '2026-11-30',
    title: 'Back Drop Set',
    status: 'done',
    unit: 'kg',
    exercises: [
      {
        exerciseId: 'lat_pulldown',
        name: 'Lat Pulldown',
        category: 'Back',
        type: 'Cable',
        sets: [
          { id: 's1', weightType: 'weight', weightKg: 60, reps: 10 },
          {
            id: 's2',
            weightType: 'weight',
            weightKg: 60,
            reps: 10,
            drops: [{ id: 'd1', weightType: 'weight', weightKg: 45, reps: 8 }],
          },
        ],
      },
    ],
  });

  // Total sets = 2, volume = 600 + 600 + 360 = 1560 kg
  assert.equal(summary.totalSets, 2);
  assert.equal(summary.totalVolumeKg, 1560);
  const text = formatWorkoutSummaryText(summary);
  assert.match(text, /   - Set 1: 60 kg × 10 reps/);
  assert.match(text, /   - Set 2 \(Drop set\): 60 kg × 10 reps → 45 kg × 8 reps/);
  assert.match(text, /Total volume: 1,560 kg/);
});

