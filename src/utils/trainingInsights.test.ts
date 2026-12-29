import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { WorkoutLog } from '../types';
import {
  computeExerciseProgressionDelta,
  computeMuscleGroupVolume,
  computeStrengthStandards,
  computeWorkoutComparison,
  computeWrappedSummary,
} from './trainingInsights';
import { formatCardioPace, formatCardioSetSummary, getDetailedPRRecords, getExerciseLogMode } from './calculations';

function makeWorkout(
  date: string,
  templateLabel: string,
  exercises: WorkoutLog['exercises'],
  status: WorkoutLog['status'] = 'done'
): WorkoutLog {
  return {
    date,
    uid: 'u1',
    status,
    templateLabel,
    exercises,
    totalSets: 0,
    totalVolumeKg: 0,
    updatedAt: `${date}T10:00:00Z`,
  };
}

describe('cardio helpers', () => {
  it('detects cardio log mode and computes pace cleanly', () => {
    assert.equal(getExerciseLogMode({ category: 'Cardio', name: 'Treadmill Run' }), 'cardio');
    assert.equal(formatCardioPace(30, 5, 'kg'), '6:00 /km');
    assert.equal(formatCardioPace(0, 5, 'kg'), null);
    assert.equal(
      formatCardioSetSummary({ durationMinutes: 30, distanceKm: 5, incline: 2, calories: 320, reps: 0 }, 'kg'),
      '30 min · 5 km · 6:00 /km · 2% incl · 320 kcal'
    );
  });
});

describe('trainingInsights', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-12-21': makeWorkout('2026-12-21', 'Push', [
      {
        exerciseId: 'bb_bench',
        name: 'Barbell Bench Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [
          { id: 's1', weightType: 'weight', weightKg: 80, reps: 8 },
          { id: 's2', weightType: 'weight', weightKg: 80, reps: 7 },
        ],
      },
      {
        exerciseId: 'treadmill',
        name: 'Treadmill Run',
        category: 'Cardio',
        type: 'Machine',
        sets: [{ id: 'c1', weightType: 'bodyweight', weightKg: 0, reps: 0, durationMinutes: 25, distanceKm: 4 }],
      },
    ]),
    '2026-12-28': makeWorkout('2026-12-28', 'Push', [
      {
        exerciseId: 'bb_bench',
        name: 'Barbell Bench Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [
          { id: 's3', weightType: 'weight', weightKg: 82.5, reps: 8 },
          { id: 's4', weightType: 'weight', weightKg: 82.5, reps: 8 },
          { id: 's5', weightType: 'weight', weightKg: 80, reps: 8 },
        ],
      },
    ]),
    '2026-12-29': makeWorkout('2026-12-29', 'Pull', [
      {
        exerciseId: 'pullup',
        name: 'Pull Up',
        category: 'Back',
        type: 'Bodyweight',
        sets: [{ id: 'p1', weightType: 'bodyweight', weightKg: 0, reps: 10 }],
      },
    ]),
  };

  it('computes weekly muscle-group volume separately from cardio', () => {
    const report = computeMuscleGroupVolume(workouts, '2026-12-29', 'this_week');
    const chest = report.groups.find((g) => g.category === 'Chest')!;
    const back = report.groups.find((g) => g.category === 'Back')!;
    assert.equal(chest.sets, 3);
    assert.equal(back.sets, 1);
    assert.equal(report.totalLiftingSets, 4);

    const lastWeek = computeMuscleGroupVolume(workouts, '2026-12-29', 'last_week');
    assert.equal(lastWeek.cardio.sessions, 1);
    assert.equal(lastWeek.cardio.durationMinutes, 25);
    assert.equal(lastWeek.cardio.distanceKm, 4);
  });

  it('computes exercise inline progression delta and workout comparison', () => {
    const delta = computeExerciseProgressionDelta(
      workouts['2026-12-28'].exercises[0],
      { date: '2026-12-21', weightType: 'weight', weightKg: 80, reps: 8 },
      'kg'
    );
    assert.deepEqual(delta, { direction: 'up', label: '+2.5 kg' });

    const comp = computeWorkoutComparison({
      currentDateKey: '2026-12-28',
      currentTitle: 'Push',
      currentExercises: workouts['2026-12-28'].exercises,
      workoutsByDate: workouts,
      unit: 'kg',
    });
    assert.ok(comp);
    assert.equal(comp.previousDate, '2026-12-21');
    assert.equal(comp.setsDelta, 0);
    assert.ok(comp.volumeDeltaKg > 0);
    assert.equal(comp.progressedCount, 1);
  });

  it('computes wrapped summary and strength standards', () => {
    const wrapped = computeWrappedSummary(workouts, 'month', 2026, 11, 'kg');
    assert.equal(wrapped.workoutsCount, 3);
    assert.equal(wrapped.topMuscleGroup, 'Chest');
    assert.equal(wrapped.cardioMinutes, 25);
    assert.equal(wrapped.prsBroken, 1);
    assert.equal(wrapped.monthlyCounts.length, 12);
    assert.equal(wrapped.monthlyCounts[11], 3);
    assert.equal(wrapped.topMuscles[0]?.category, 'Chest');
    assert.equal(wrapped.topMuscles[1]?.category, 'Back');

    const records = getDetailedPRRecords(workouts);
    const standards = computeStrengthStandards(records, 80, 'male');
    assert.equal(standards.length, 1);
    assert.equal(standards[0].key, 'bench');
    assert.ok(standards[0].ratio > 1.2);
  });
});
