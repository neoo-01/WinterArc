import test from 'node:test';
import assert from 'node:assert/strict';
import type { DayKey, DayTemplate, ExerciseItem, WorkoutLog } from '../types';
import {
  INCLINE_CHEST_PRESS_ID,
  INCLINE_CHEST_PRESS_NAME,
  LEGACY_CHEST_PRESS_ID,
  buildInclineChestPressExercise,
  findDuplicateCustomInclineExercise,
  migrateTemplatesChestPressToIncline,
  migrateWorkoutsChestPressToIncline,
  needsChestPressToInclineMigration,
} from './exerciseMigration';
import { buildTrophyWallData } from './milestones';

const BASE_EXERCISES: ExerciseItem[] = [
  {
    id: LEGACY_CHEST_PRESS_ID,
    uid: 'u1',
    name: 'Chest Press Machine',
    category: 'Chest',
    type: 'Machine',
    isCustom: false,
    hidden: false,
  },
  {
    id: 'flat_db_press',
    uid: 'u1',
    name: 'Flat Dumbbell Press',
    category: 'Chest',
    type: 'Free weight',
    isCustom: false,
    hidden: false,
  },
];

test('needsChestPressToInclineMigration detects missing incline_chest_press and becomes false after creation', () => {
  assert.equal(needsChestPressToInclineMigration([]), false);
  assert.equal(needsChestPressToInclineMigration(BASE_EXERCISES), true);
  assert.equal(
    needsChestPressToInclineMigration([
      ...BASE_EXERCISES,
      buildInclineChestPressExercise('u1'),
    ]),
    false
  );
});

test('migrates Chest Press Machine workouts (single & multi-session) to Incline Chest Press preserving exact values and PRs', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-04-01': {
      date: '2026-04-01',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Chest Day',
      totalSets: 3,
      totalVolumeKg: 740,
      updatedAt: '2026-04-01T10:00:00.000Z',
      exercises: [
        {
          exerciseId: LEGACY_CHEST_PRESS_ID,
          name: 'Chest Press Machine',
          category: 'Chest',
          type: 'Machine',
          notes: 'Seat 3',
          sets: [
            { id: 's1', weightType: 'weight', weightKg: 20, reps: 12 },
            { id: 's2', weightType: 'weight', weightKg: 30, reps: 10 },
            { id: 's3', weightType: 'weight', weightKg: 40, reps: 5 },
          ],
        },
      ],
    },
    '2026-04-05': {
      date: '2026-04-05',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Push + Evening',
      totalSets: 2,
      totalVolumeKg: 500,
      updatedAt: '2026-04-05T18:00:00.000Z',
      exercises: [
        {
          exerciseId: LEGACY_CHEST_PRESS_ID,
          name: 'Chest Press Machine',
          category: 'Chest',
          type: 'Machine',
          sets: [{ id: 's4', weightType: 'weight', weightKg: 50, reps: 10 }],
        },
      ],
      sessions: [
        {
          id: 'sess_1',
          label: 'Morning',
          status: 'done',
          totalSets: 1,
          totalVolumeKg: 500,
          exercises: [
            {
              exerciseId: LEGACY_CHEST_PRESS_ID,
              name: 'Chest Press Machine',
              category: 'Chest',
              type: 'Machine',
              sets: [{ id: 's4', weightType: 'weight', weightKg: 50, reps: 10 }],
            },
          ],
        },
      ],
    },
  };

  const res = migrateWorkoutsChestPressToIncline(workouts);
  assert.deepEqual(res.changedDates.sort(), ['2026-04-01', '2026-04-05']);

  const first = res.workouts['2026-04-01'].exercises[0];
  assert.equal(first.exerciseId, INCLINE_CHEST_PRESS_ID);
  assert.equal(first.name, INCLINE_CHEST_PRESS_NAME);
  assert.equal(first.notes, 'Seat 3');
  assert.deepEqual(
    first.sets.map((s) => [s.weightKg, s.reps]),
    [
      [20, 12],
      [30, 10],
      [40, 5],
    ]
  );

  // Multi-session inner exercises migrated too
  assert.equal(res.workouts['2026-04-05'].sessions?.[0].exercises[0].exerciseId, INCLINE_CHEST_PRESS_ID);

  // Idempotent on second pass
  const secondPass = migrateWorkoutsChestPressToIncline(res.workouts);
  assert.deepEqual(secondPass.changedDates, []);

  // Milestones & PRs move completely to Incline Chest Press, leaving Chest Press Machine with 0 sets
  const milestones = buildTrophyWallData(res.workouts, 'kg');
  const inclineCard = milestones.records.find((e) => e.exerciseId === INCLINE_CHEST_PRESS_ID);
  const flatCard = milestones.records.find((e) => e.exerciseId === LEGACY_CHEST_PRESS_ID);

  assert.ok(inclineCard, 'Incline Chest Press should have milestone PR record');
  assert.equal(inclineCard.name, INCLINE_CHEST_PRESS_NAME);
  assert.equal(inclineCard.weightKg, 50);
  assert.equal(inclineCard.reps, 10);
  assert.equal(inclineCard.sessionsCount, 2);
  assert.equal(flatCard, undefined, 'Chest Press Machine should have 0 logged sets');
});

test('migrates Monday template chest_press_machine to incline_chest_press without duplicates', () => {
  const templates: Record<DayKey, DayTemplate> = {
    mon: {
      id: 'mon',
      uid: 'u1',
      label: 'Chest',
      isRest: false,
      exerciseIds: ['incline_db_press', LEGACY_CHEST_PRESS_ID, 'pec_dec'],
    },
    tue: { id: 'tue', uid: 'u1', label: 'Back', isRest: false, exerciseIds: ['lat_pulldown'] },
    wed: { id: 'wed', uid: 'u1', label: 'Legs', isRest: false, exerciseIds: ['squats'] },
    thu: { id: 'thu', uid: 'u1', label: 'Chest', isRest: false, exerciseIds: ['flat_db_press'] },
    fri: { id: 'fri', uid: 'u1', label: 'Back', isRest: false, exerciseIds: ['pullups'] },
    sat: { id: 'sat', uid: 'u1', label: 'Legs', isRest: false, exerciseIds: ['leg_press'] },
    sun: { id: 'sun', uid: 'u1', label: 'Rest', isRest: true, exerciseIds: [] },
  };

  const res = migrateTemplatesChestPressToIncline(templates);
  assert.deepEqual(res.changedDayKeys, ['mon']);
  assert.deepEqual(res.templates.mon.exerciseIds, [
    'incline_db_press',
    INCLINE_CHEST_PRESS_ID,
    'pec_dec',
  ]);
});

test('consolidates duplicate custom Incline Chest Press exercise when present', () => {
  const customIncline: ExerciseItem = {
    id: 'custom_incline_1',
    uid: 'u1',
    name: 'Incline Chest Press',
    category: 'Chest',
    type: 'Machine',
    imageUrl: 'https://example.com/incline.png',
    notes: 'My gym machine',
    isCustom: true,
    hidden: false,
  };
  const found = findDuplicateCustomInclineExercise([...BASE_EXERCISES, customIncline]);
  assert.equal(found?.id, 'custom_incline_1');

  const built = buildInclineChestPressExercise('u1', found);
  assert.equal(built.id, INCLINE_CHEST_PRESS_ID);
  assert.equal(built.imageUrl, 'https://example.com/incline.png');
  assert.equal(built.notes, 'My gym machine');
});
