import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorkoutExercise, WorkoutLog } from '../types';
import {
  appendNewSession,
  buildWorkoutLogFromSessions,
  formatDaySessionsHeadline,
  getCompletedSessionCount,
  getDaySessions,
  getTotalSessionCount,
  MAX_SESSIONS_PER_DAY,
  removeSessionAtIndex,
  updateSessionAtIndex,
} from './workoutSessions';
import { calculateConsistencyStats, cascadeExerciseRename } from './calculations';

const benchEx: WorkoutExercise = {
  exerciseId: 'bench_press',
  name: 'Bench Press',
  category: 'Chest',
  type: 'Free weight',
  sets: [
    { id: 's1', weightType: 'weight', weightKg: 60, reps: 10 },
    { id: 's2', weightType: 'weight', weightKg: 70, reps: 8 },
  ],
};

const cardioEx: WorkoutExercise = {
  exerciseId: 'treadmill_run',
  name: 'Treadmill Run',
  category: 'Cardio',
  type: 'Machine',
  sets: [{ id: 'c1', weightType: 'bodyweight', weightKg: 0, reps: 1200 }],
};

test('getDaySessions is backward-compatible with legacy single-session, rest, skipped, and empty days', () => {
  assert.deepEqual(getDaySessions(undefined), []);

  const restDay: WorkoutLog = {
    date: '2026-11-20',
    uid: 'u1',
    status: 'rest',
    templateLabel: 'Rest',
    exercises: [],
    totalSets: 0,
    totalVolumeKg: 0,
    updatedAt: '2026-11-20T08:00:00Z',
  };
  assert.deepEqual(getDaySessions(restDay), []);
  assert.equal(getCompletedSessionCount(restDay), 0);

  const singleDay: WorkoutLog = {
    date: '2026-11-21',
    uid: 'u1',
    status: 'done',
    templateLabel: 'Chest Day',
    exercises: [benchEx],
    totalSets: 2,
    totalVolumeKg: 1160,
    updatedAt: '2026-11-21T08:00:00Z',
  };
  const extracted = getDaySessions(singleDay);
  assert.equal(extracted.length, 1);
  assert.equal(extracted[0].label, 'Chest Day');
  assert.equal(extracted[0].status, 'done');
  assert.equal(getCompletedSessionCount(singleDay), 1);
  assert.equal(getTotalSessionCount(singleDay), 1);
});

test('appendNewSession + buildWorkoutLogFromSessions aggregates 2 sessions and collapses cleanly back to 1', () => {
  const singleDay: WorkoutLog = {
    date: '2026-11-22',
    uid: 'u1',
    status: 'done',
    templateLabel: 'Morning Chest',
    exercises: [benchEx],
    totalSets: 2,
    totalVolumeKg: 1160,
    updatedAt: '2026-11-22T08:00:00Z',
  };

  const s1 = getDaySessions(singleDay);
  const { sessions: twoSessions, newIndex } = appendNewSession(s1, {
    label: 'Evening Cardio',
    exercises: [cardioEx],
    id: 'sess_2',
  });
  assert.equal(newIndex, 1);
  assert.equal(twoSessions.length, 2);

  // Session 1 done, Session 2 in_progress -> day stays 'done' (streak safe) with 1 completed session
  const builtPartial = buildWorkoutLogFromSessions('2026-11-22', twoSessions);
  assert.equal(builtPartial.status, 'done');
  assert.equal(builtPartial.exercises.length, 2);
  assert.equal(builtPartial.totalSets, 3);
  assert.equal(builtPartial.totalVolumeKg, 1160);
  assert.equal(builtPartial.sessions?.length, 2);
  assert.equal(
    getCompletedSessionCount({ ...builtPartial, uid: 'u1', updatedAt: '2026-11-22T18:00:00Z' }),
    1
  );

  // Mark Session 2 done -> 2 completed sessions
  const bothDone = updateSessionAtIndex(twoSessions, 1, (s) => ({ ...s, status: 'done' }));
  const builtBothDone = buildWorkoutLogFromSessions('2026-11-22', bothDone);
  const fullDoc: WorkoutLog = {
    ...builtBothDone,
    uid: 'u1',
    updatedAt: '2026-11-22T19:00:00Z',
  };
  assert.equal(getCompletedSessionCount(fullDoc), 2);
  assert.equal(getTotalSessionCount(fullDoc), 2);
  assert.equal(formatDaySessionsHeadline(fullDoc), 'Morning Chest · Evening Cardio');

  // Remove Session 2 -> collapses back to clean single-session doc with `sessions` omitted
  const { sessions: afterRemove, nextActiveIndex } = removeSessionAtIndex(bothDone, 1);
  assert.equal(nextActiveIndex, 0);
  const collapsed = buildWorkoutLogFromSessions('2026-11-22', afterRemove);
  assert.equal('sessions' in collapsed, false);
  assert.equal(collapsed.templateLabel, 'Morning Chest');
  assert.equal(collapsed.exercises.length, 1);
});

test('appendNewSession enforces MAX_SESSIONS_PER_DAY cap', () => {
  let list = getDaySessions({
    date: '2026-11-23',
    uid: 'u1',
    status: 'in_progress',
    templateLabel: 'Session 1',
    exercises: [],
    totalSets: 0,
    totalVolumeKg: 0,
    updatedAt: '2026-11-23T08:00:00Z',
  });
  for (let i = 0; i < 6; i++) {
    list = appendNewSession(list, { label: `Extra ${i}` }).sessions;
  }
  assert.equal(list.length, MAX_SESSIONS_PER_DAY);
});

test('cascadeExerciseRename updates renamed exercises inside both top-level exercises and nested sessions', () => {
  const twoSessions = appendNewSession(
    [
      {
        id: 's1',
        label: 'AM',
        status: 'done',
        exercises: [benchEx],
        totalSets: 2,
        totalVolumeKg: 1160,
      },
    ],
    { id: 's2', label: 'PM', exercises: [benchEx] }
  ).sessions;

  const built = buildWorkoutLogFromSessions('2026-11-24', twoSessions);
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-24': { ...built, uid: 'u1', updatedAt: '2026-11-24T12:00:00Z' },
  };

  const { nextWorkouts, changedDates } = cascadeExerciseRename(workouts, 'bench_press', {
    name: 'Barbell Flat Bench',
  });
  assert.deepEqual(changedDates, ['2026-11-24']);
  assert.equal(nextWorkouts['2026-11-24'].exercises[0].name, 'Barbell Flat Bench');
  assert.equal(nextWorkouts['2026-11-24'].sessions?.[0].exercises[0].name, 'Barbell Flat Bench');
  assert.equal(nextWorkouts['2026-11-24'].sessions?.[1].exercises[0].name, 'Barbell Flat Bench');
});

test('calculateConsistencyStats keeps day-based streaks while counting multiple sessions per day accurately', () => {
  const doubleDay = buildWorkoutLogFromSessions('2026-11-27', [
    {
      id: 's1',
      label: 'AM Push',
      status: 'done',
      exercises: [benchEx],
      totalSets: 2,
      totalVolumeKg: 1160,
    },
    {
      id: 's2',
      label: 'PM Cardio',
      status: 'done',
      exercises: [cardioEx],
      totalSets: 1,
      totalVolumeKg: 0,
    },
  ]);

  const workouts: Record<string, WorkoutLog> = {
    '2026-11-26': {
      date: '2026-11-26',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Legs',
      exercises: [],
      totalSets: 4,
      totalVolumeKg: 1000,
      updatedAt: '2026-11-26T10:00:00Z',
    },
    '2026-11-27': {
      ...doubleDay,
      uid: 'u1',
      updatedAt: '2026-11-27T18:00:00Z',
    },
  };

  const stats = calculateConsistencyStats(workouts, '2026-11-27');
  assert.equal(stats.currentStreak, 2); // 2 consecutive days
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.totalCompleted, 3); // 1 session on Nov 26 + 2 sessions on Nov 27
  assert.equal(stats.thisWeekCompleted, 3);
});
