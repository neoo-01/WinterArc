import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { WorkoutLog } from '../types';
import {
  computeExerciseProgressionDelta,
  computeMuscleGroupVolume,
  computeStrengthStandards,
  computeWorkoutComparison,
  computeWrappedSummary,
  formatWrappedPeriodSubtitle,
} from './trainingInsights';
import {
  calculateWorkoutSummary,
  formatCardioPace,
  formatCardioSetSummary,
  getDetailedPRRecords,
  getExerciseLogMode,
} from './calculations';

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

  it('excludes weighted timed holds from muscle-group and Wrapped volume and matches calculateWorkoutSummary', () => {
    const mixed: Record<string, WorkoutLog> = {
      '2026-06-10': {
        date: '2026-06-10',
        uid: 'u1',
        status: 'done',
        templateLabel: 'Core & Press',
        totalSets: 99,
        totalVolumeKg: 99999,
        updatedAt: '2026-06-10T10:00:00Z',
        exercises: [
          {
            exerciseId: 'plank',
            name: 'Plank',
            category: 'Core',
            type: 'Bodyweight',
            sets: [
              {
                id: 'wp1',
                weightType: 'bodyweight',
                weightKg: 10,
                reps: 60,
                drops: [{ id: 'wp1d', weightType: 'bodyweight', weightKg: 5, reps: 30 }],
              },
            ],
          },
          {
            exerciseId: 'ohp',
            name: 'Overhead Press',
            category: 'Shoulders',
            type: 'Free weight',
            sets: [{ id: 'oh1', weightType: 'weight', weightKg: 1.25, reps: 3 }],
          },
          {
            exerciseId: 'bike',
            name: 'Stationary Bike',
            category: 'Cardio',
            type: 'Machine',
            sets: [{ id: 'bk1', weightType: 'bodyweight', weightKg: 0, reps: 0, durationMinutes: -15 }],
          },
        ],
      },
      '2026-06-11': {
        date: '2026-06-11',
        uid: 'u1',
        status: 'done',
        templateLabel: 'Mixed',
        totalSets: 0,
        totalVolumeKg: 0,
        updatedAt: '2026-06-11T10:00:00Z',
        exercises: [],
        sessions: [
          null as unknown as NonNullable<WorkoutLog['sessions']>[number],
          {
            id: 's1',
            label: 'Morning',
            status: 'done',
            totalSets: 0,
            totalVolumeKg: 0,
            exercises: [
              {
                exerciseId: 'curl',
                name: 'Dumbbell Curl',
                category: 'Biceps',
                type: 'Free weight',
                sets: [{ id: 'cu1', weightType: 'weight', weightKg: 10, reps: 10 }],
              },
            ],
          },
        ],
      },
    };

    const report = computeMuscleGroupVolume(mixed, '2026-06-10', 'this_week');
    const core = report.groups.find((g) => g.category === 'Core')!;
    const shoulders = report.groups.find((g) => g.category === 'Shoulders')!;
    const biceps = report.groups.find((g) => g.category === 'Biceps')!;
    assert.equal(core.sets, 1);
    assert.equal(core.volumeKg, 0);
    assert.equal(shoulders.volumeKg, 3.8);
    assert.equal(biceps.volumeKg, 100);
    assert.equal(report.cardio.durationMinutes, 0);

    const wrapped = computeWrappedSummary(mixed, 'month', 2026, 5, 'kg');
    const expectedDay1 = calculateWorkoutSummary(mixed['2026-06-10'].exercises);
    const expectedDay2 = calculateWorkoutSummary(mixed['2026-06-11'].sessions![1].exercises);
    assert.equal(wrapped.sessionsCount, 2);
    assert.equal(wrapped.totalSets, expectedDay1.totalSets + expectedDay2.totalSets);
    assert.equal(wrapped.totalVolumeKg, 103.75);
    assert.equal(wrapped.cardioMinutes, 0);
  });

  it('formats Wrapped subtitles accurately for YTD, leap years, past years, and single-set months', () => {
    assert.equal(
      formatWrappedPeriodSubtitle(
        { scope: 'year', periodKey: '2026', workoutsCount: 10, totalSets: 40 },
        2026,
        '2026-01-10'
      ),
      '100% of days so far'
    );
    assert.equal(
      formatWrappedPeriodSubtitle(
        { scope: 'year', periodKey: '2024', workoutsCount: 183, totalSets: 900 },
        2024,
        '2026-12-30'
      ),
      '50% of the year active'
    );
    assert.equal(
      formatWrappedPeriodSubtitle(
        { scope: 'year', periodKey: '2027', workoutsCount: 0, totalSets: 0 },
        2027,
        '2026-12-30'
      ),
      '0% of the year active'
    );
    assert.equal(
      formatWrappedPeriodSubtitle(
        { scope: 'month', periodKey: '2026-12', workoutsCount: 1, totalSets: 1 },
        2026,
        '2026-12-30'
      ),
      '1 working set'
    );
  });

  it('computes per-muscle Start -> Best strength growth and deduplicated topPRs in Wrapped', () => {
    const workouts: Record<string, WorkoutLog> = {
      '2026-01-10': {
        uid: 'test-user',
        updatedAt: '2026-01-10T12:00:00Z',
        date: '2026-01-10',
        status: 'done',
        templateLabel: 'Push',
        totalSets: 0,
        totalVolumeKg: 0,
        exercises: [
          {
            exerciseId: 'bench',
            name: 'Bench Press',
            category: 'Chest',
            type: 'Free weight',
            sets: [{ id: 'b1', weightType: 'weight', weightKg: 0, reps: 10 }],
          },
          {
            exerciseId: 'curl',
            name: 'Bicep Curl',
            category: 'Biceps',
            type: 'Free weight',
            sets: [{ id: 'c1', weightType: 'weight', weightKg: 10, reps: 10 }],
          },
        ],
      },
      '2026-06-15': {
        uid: 'test-user',
        updatedAt: '2026-06-15T12:00:00Z',
        date: '2026-06-15',
        status: 'done',
        templateLabel: 'Push',
        totalSets: 0,
        totalVolumeKg: 0,
        exercises: [
          {
            exerciseId: 'bench',
            name: 'Bench Press',
            category: 'Chest',
            type: 'Free weight',
            sets: [{ id: 'b2', weightType: 'weight', weightKg: 20, reps: 10 }],
          },
          {
            exerciseId: 'curl',
            name: 'Bicep Curl',
            category: 'Biceps',
            type: 'Free weight',
            sets: [{ id: 'c2', weightType: 'weight', weightKg: 10, reps: 10 }],
          },
        ],
      },
      '2026-12-20': {
        uid: 'test-user',
        updatedAt: '2026-12-20T12:00:00Z',
        date: '2026-12-20',
        status: 'done',
        templateLabel: 'Push',
        totalSets: 0,
        totalVolumeKg: 0,
        exercises: [
          {
            exerciseId: 'bench',
            name: 'Bench Press',
            category: 'Chest',
            type: 'Free weight',
            sets: [{ id: 'b3', weightType: 'weight', weightKg: 30, reps: 8 }],
          },
        ],
      },
    };

    const wrapped = computeWrappedSummary(workouts, 'year', 2026, 11, 'kg');
    // Bench grew 0 kg -> 30 kg (+30 kg); flat Bicep Curl is omitted.
    assert.equal(wrapped.muscleGrowth.length, 1);
    assert.equal(wrapped.muscleGrowth[0].category, 'Chest');
    assert.equal(wrapped.muscleGrowth[0].startLabel, '0 kg');
    assert.equal(wrapped.muscleGrowth[0].bestLabel, '30 kg');
    assert.equal(wrapped.muscleGrowth[0].deltaLabel, '+30 kg');
    // Bench broke PR twice in 2026, but topPRs deduplicates to 1 latest breakthrough entry.
    assert.equal(wrapped.prsBroken, 2);
    assert.equal(wrapped.topPRs.length, 1);
    assert.equal(wrapped.topPRs[0].exerciseName, 'Bench Press');
    assert.equal(wrapped.topPRs[0].date, '2026-12-20');
  });
});

