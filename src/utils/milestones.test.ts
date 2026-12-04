import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkoutLog } from '../types';
import {
  buildTrophyWallData,
  filterAndSortMilestones,
  formatTotalGainLabel,
  getTrophyTier,
} from './milestones';

function makeWorkout(
  date: string,
  status: WorkoutLog['status'],
  exercises: WorkoutLog['exercises']
): WorkoutLog {
  return {
    date,
    uid: 'u1',
    status,
    templateLabel: 'Workout',
    exercises,
    totalSets: exercises.reduce((s, e) => s + e.sets.length, 0),
    totalVolumeKg: 0,
    updatedAt: `${date}T12:00:00.000Z`,
  };
}

test('buildTrophyWallData handles empty or in-progress-only logs gracefully', () => {
  const empty = buildTrophyWallData({}, 'kg');
  assert.equal(empty.records.length, 0);
  assert.equal(empty.summary.totalPRsBroken, 0);
  assert.equal(empty.summary.crownTrophies.length, 0);

  const inProgressOnly = buildTrophyWallData(
    {
      '2026-11-18': makeWorkout('2026-11-18', 'in_progress', [
        {
          exerciseId: 'flat_db_press',
          name: 'Flat Dumbbell Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [{ id: 's1', weightType: 'weight', weightKg: 20, reps: 10 }],
        },
      ]),
    },
    'kg'
  );
  assert.equal(inProgressOnly.records.length, 0);
});

test('tracks multi-step PR breakthroughs, Gold/Silver/Bronze tiers, and distinct crown trophies', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-01': makeWorkout('2026-11-01', 'done', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [{ id: '1', weightType: 'weight', weightKg: 15, reps: 10 }],
      },
      {
        exerciseId: 'plank',
        name: 'Plank',
        category: 'Core',
        type: 'Bodyweight',
        sets: [{ id: 'p1', weightType: 'bodyweight', weightKg: 0, reps: 45 }],
      },
    ]),
    '2026-11-05': makeWorkout('2026-11-05', 'done', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [{ id: '2', weightType: 'weight', weightKg: 17.5, reps: 10 }],
      },
      {
        exerciseId: 'pushups',
        name: 'Pushups',
        category: 'Chest',
        type: 'Bodyweight',
        sets: [{ id: 'pu1', weightType: 'bodyweight', weightKg: 0, reps: 15 }],
      },
    ]),
    '2026-11-10': makeWorkout('2026-11-10', 'done', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [{ id: '3', weightType: 'weight', weightKg: 20, reps: 8 }],
      },
      {
        exerciseId: 'plank',
        name: 'Plank',
        category: 'Core',
        type: 'Bodyweight',
        sets: [{ id: 'p2', weightType: 'bodyweight', weightKg: 0, reps: 75 }],
      },
    ]),
    '2026-11-15': makeWorkout('2026-11-15', 'done', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [{ id: '4', weightType: 'weight', weightKg: 22.5, reps: 8 }],
      },
    ]),
  };

  const wall = buildTrophyWallData(workouts, 'kg');

  assert.equal(wall.summary.totalLiftsTracked, 3);
  assert.equal(wall.summary.totalSessionsTracked, 7);
  assert.equal(wall.summary.heaviestLift?.exerciseId, 'flat_db_press');
  // Press broke PR 3 times (4 milestones), Plank broke PR 1 time (2 milestones), Pushups 0 improvements (1 milestone)
  assert.equal(wall.summary.totalPRsBroken, 4);
  assert.equal(wall.summary.crownTrophies.length, 3);
  assert.equal(wall.summary.latestBreakthrough?.exerciseId, 'flat_db_press');
  assert.equal(wall.summary.latestBreakthrough?.deltaLabel, '+2.5 kg');

  const press = wall.records.find((r) => r.exerciseId === 'flat_db_press')!;
  const plank = wall.records.find((r) => r.exerciseId === 'plank')!;
  const pushups = wall.records.find((r) => r.exerciseId === 'pushups')!;

  assert.equal(getTrophyTier(press), 'gold');
  assert.equal(getTrophyTier({ prCount: 3 }), 'gold');
  assert.equal(getTrophyTier(plank), 'silver');
  assert.equal(getTrophyTier(pushups), 'bronze');

  assert.equal(formatTotalGainLabel(press, 'kg'), '+7.5 kg');
  assert.equal(formatTotalGainLabel(plank, 'kg'), '+30s');
  assert.equal(formatTotalGainLabel(pushups, 'kg'), 'First mark');
  assert.deepEqual(wall.availableCategories, ['Chest', 'Core']);

  const coreOnly = filterAndSortMilestones(wall.records, 'Core', 'recent');
  assert.equal(coreOnly.length, 1);
  assert.equal(coreOnly[0].exerciseId, 'plank');

  const byGain = filterAndSortMilestones(wall.records, 'All', 'gain');
  assert.equal(byGain[0].exerciseId, 'flat_db_press');

  // Search filtering inside Milestones
  const searched = filterAndSortMilestones(wall.records, 'All', 'recent', 'db bench');
  assert.equal(searched.length, 1);
  assert.equal(searched[0].exerciseId, 'flat_db_press');

  // Heaviest sort places weighted press ahead of bodyweight/timed lifts
  const byHeaviest = filterAndSortMilestones(wall.records, 'All', 'heaviest');
  assert.equal(byHeaviest[0].exerciseId, 'flat_db_press');
});

test('multi-session days with one done session and one in-progress session still record completed PRs', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-20': {
      date: '2026-11-20',
      uid: 'u1',
      status: 'in_progress', // top-level status is in_progress because session 2 is unfinished
      templateLabel: 'Push · Evening',
      exercises: [],
      totalSets: 2,
      totalVolumeKg: 600,
      updatedAt: '2026-11-20T18:00:00.000Z',
      sessions: [
        {
          id: 's1',
          label: 'Morning Push',
          status: 'done',
          exercises: [
            {
              exerciseId: 'barbell_bench_press',
              name: 'Barbell Bench Press',
              category: 'Chest',
              type: 'Free weight',
              sets: [{ id: 'a', weightType: 'weight', weightKg: 80, reps: 6 }],
            },
          ],
          totalSets: 1,
          totalVolumeKg: 480,
        },
        {
          id: 's2',
          label: 'Evening Pull',
          status: 'in_progress',
          exercises: [
            {
              exerciseId: 'lat_pulldown',
              name: 'Lat Pulldown',
              category: 'Back',
              type: 'Cable',
              sets: [{ id: 'b', weightType: 'weight', weightKg: 65, reps: 10 }],
            },
          ],
          totalSets: 1,
          totalVolumeKg: 650,
        },
      ],
    },
  };

  const wall = buildTrophyWallData(workouts, 'kg');
  assert.equal(wall.records.length, 1);
  assert.equal(wall.records[0].exerciseId, 'barbell_bench_press');
  // Single-mark exercise should NEVER be falsely labeled "Most PRs beaten"
  assert.ok(wall.summary.crownTrophies.every((c) => c.role !== 'Most PRs beaten'));
});

test('timed exercises prioritize longer duration over shorter weighted holds', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-01': makeWorkout('2026-11-01', 'done', [
      {
        exerciseId: 'plank',
        name: 'Plank',
        category: 'Core',
        type: 'Bodyweight',
        sets: [{ id: 'p1', weightType: 'bodyweight', weightKg: 0, reps: 90 }],
      },
    ]),
    '2026-11-05': makeWorkout('2026-11-05', 'done', [
      {
        exerciseId: 'plank',
        name: 'Plank',
        category: 'Core',
        type: 'Bodyweight',
        sets: [{ id: 'p2', weightType: 'bodyweight', weightKg: 5, reps: 30 }],
      },
    ]),
    '2026-11-10': makeWorkout('2026-11-10', 'done', [
      {
        exerciseId: 'plank',
        name: 'Plank',
        category: 'Core',
        type: 'Bodyweight',
        sets: [{ id: 'p3', weightType: 'bodyweight', weightKg: 0, reps: 120 }],
      },
    ]),
  };

  const wall = buildTrophyWallData(workouts, 'kg');
  const plank = wall.records[0];
  assert.equal(plank.reps, 120);
  assert.equal(plank.prCount, 2); // 90s -> 120s; 30s weighted hold did not override 90s best
  assert.equal(plank.sessionPoints.length, 3);
});

