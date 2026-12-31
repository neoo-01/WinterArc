import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToKey,
  buildMonthConsistencyCalendar,
  buildPriorExerciseIndex,
  calculateConsistencyStats,
  calculateDayPace,
  calculateDietConsistencyStats,
  calculateNutritionFromPerGram,
  calculateSleepGuidance,
  calculateStageVolumeKg,
  calculateSuggestedTargets,
  calculateWorkoutSummary,
  cascadeBottleRename,
  cascadeExerciseRename,
  cascadeFoodRename,
  cloneWorkoutExercisesForCopy,
  cmToFtIn,
  computeSuggestedDropWeightKg,
  estimateOneRepMaxKg,
  formatCompactVolume,
  formatDurationSeconds,
  formatPerGramValue,
  formatSetSummary,
  formatSetWeight,
  ftInToCm,
  generateCsvExport,
  getCopyablePastWorkouts,
  getDaysInYear,
  getDetailedPRRecords,
  getDietDaySummary,
  getElapsedDaysInYear,
  getExerciseLogMode,
  getFoodPerGramRates,
  getLastTimeForExercise,
  getMonthDietSummary,
  getQuickWeightPresets,
  getWeekdayKey,
  getWeekDates,
  getWorkoutDisplayName,
  isGenericWorkoutLabel,
  resolveEffectiveStageWeightKg,
  isSetPR,
  isSetPRFromIndex,
  isTimedExercise,
  kgToLbs,
  lbsToKg,
  matchesExerciseSearch,
  parseGramsFromServing,
  reorderArray,
} from './calculations';
import type { FoodDayLog, SleepLog, WaterDayLog, WorkoutLog } from '../types';

test('unit conversions between kg, lbs, and ft/in stay accurate', () => {
  assert.equal(kgToLbs(52), 114.6);
  const roundTrip = lbsToKg(115);
  assert.ok(Math.abs(roundTrip - 52.16) < 0.05);
  const cm = ftInToCm(5, 8);
  assert.ok(Math.abs(cm - 172.7) < 0.2);
  assert.deepEqual(cmToFtIn(172.7), { ft: 5, inches: 8 });
});

test('Mifflin-St Jeor suggested targets match reference profile (18y, 5ft8, 52kg, 6d, muscle gain)', () => {
  const targets = calculateSuggestedTargets({
    heightCm: ftInToCm(5, 8),
    weightKg: 52,
    age: 18,
    sex: 'male',
    activityDays: 6,
    goal: 'muscle_gain',
  });
  // BMR = 520 + 1079.375 - 90 + 5 = 1514.375; * 1.55 = 2347.3; + 350 = 2697 -> 2700
  assert.equal(targets.calories, 2700);
  assert.equal(targets.protein, 104); // 52 * 2.0
  assert.equal(targets.waterMl, 3000);
});

test('pace calculation compares elapsed 7am-11pm window for today and final shortfall for past dates', () => {
  // Midday 3pm = 15*60 = 900 min -> (900 - 420) / 960 = 0.5 -> expected = 1500
  const todayBehind = calculateDayPace({
    actual: 1180,
    target: 3000,
    dateKey: '2026-11-17',
    todayKey: '2026-11-17',
    nowMinutesFromMidnight: 900,
    unitLabel: 'ml',
  });
  assert.equal(todayBehind.status, 'behind');
  assert.equal(todayBehind.text, '320 ml behind pace');

  const todayAhead = calculateDayPace({
    actual: 1750,
    target: 3000,
    dateKey: '2026-11-17',
    todayKey: '2026-11-17',
    nowMinutesFromMidnight: 900,
    unitLabel: 'ml',
  });
  assert.equal(todayAhead.status, 'ahead');
  assert.equal(todayAhead.text, '250 ml ahead');

  const pastShort = calculateDayPace({
    actual: 2200,
    target: 2700,
    dateKey: '2026-11-16',
    todayKey: '2026-11-17',
    unitLabel: 'kcal',
  });
  assert.equal(pastShort.status, 'behind');
  assert.equal(pastShort.text, '500 kcal short');
});

test('date keys, week strips, and weekday keys work correctly', () => {
  assert.equal(getWeekdayKey('2026-11-17'), 'tue');
  assert.equal(addDaysToKey('2026-11-17', -1), '2026-11-16');
  const week = getWeekDates('2026-11-17');
  assert.equal(week[0], '2026-11-16');
  assert.equal(week[6], '2026-11-22');
});

test('workout PR detection, last time lookup, and volume summary', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-14': {
      date: '2026-11-14',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Chest',
      totalSets: 2,
      totalVolumeKg: 600,
      updatedAt: '2026-11-14T20:00:00Z',
      exercises: [
        {
          exerciseId: 'flat_db_press',
          name: 'Flat Dumbbell Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [
            { id: 's1', weightType: 'weight', weightKg: 25, reps: 10 },
            { id: 's2', weightType: 'weight', weightKg: 30, reps: 10 },
          ],
        },
      ],
    },
  };

  const last = getLastTimeForExercise('flat_db_press', '2026-11-17', workouts);
  assert.deepEqual(last, { date: '2026-11-14', weightType: 'weight', weightKg: 30, reps: 10 });

  assert.equal(
    isSetPR({ id: 'x', weightType: 'weight', weightKg: 32.5, reps: 8 }, 'flat_db_press', '2026-11-17', workouts),
    true
  );
  assert.equal(
    isSetPR({ id: 'x', weightType: 'weight', weightKg: 30, reps: 11 }, 'flat_db_press', '2026-11-17', workouts),
    true
  );
  assert.equal(
    isSetPR({ id: 'x', weightType: 'weight', weightKg: 30, reps: 9 }, 'flat_db_press', '2026-11-17', workouts),
    false
  );

  const summary = calculateWorkoutSummary(workouts['2026-11-14'].exercises);
  assert.deepEqual(summary, { totalSets: 2, totalVolumeKg: 550 });
});

test('sleep guidance adds +0.5h for low 3-night avg and +0.5h for Legs day, capped at 9.5h', () => {
  const sleepByDate: Record<string, SleepLog> = {
    '2026-11-14': { date: '2026-11-14', uid: 'u1', hours: 6.5, updatedAt: 'x' },
    '2026-11-15': { date: '2026-11-15', uid: 'u1', hours: 6.5, updatedAt: 'x' },
    '2026-11-16': { date: '2026-11-16', uid: 'u1', hours: 6.5, updatedAt: 'x' },
  };
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-17': {
      date: '2026-11-17',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Legs, Core',
      totalSets: 3,
      totalVolumeKg: 1000,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'squats',
          name: 'Squats',
          category: 'Legs',
          type: 'Free weight',
          sets: [{ id: 's1', weightType: 'weight', weightKg: 60, reps: 8 }],
        },
      ],
    },
  };
  const g = calculateSleepGuidance('2026-11-17', sleepByDate, workouts);
  assert.equal(g.aimHours, 9.0);
  assert.equal(g.debt7d, 4.5);
  assert.equal(g.didLegsToday, true);
});



test('PRs and muscle volume strictly ignore in_progress / undone workouts', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-10': {
      date: '2026-11-10',
      uid: 'u1',
      status: 'in_progress',
      templateLabel: 'Chest',
      totalSets: 1,
      totalVolumeKg: 1000,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'bench_press',
          name: 'Bench Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [{ id: 's1', weightType: 'weight', weightKg: 100, reps: 10 }],
        },
      ],
    },
    '2026-11-12': {
      date: '2026-11-12',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Back',
      totalSets: 2,
      totalVolumeKg: 900,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'lat_pulldown',
          name: 'Lat Pulldown',
          category: 'Back',
          type: 'Cable',
          sets: [
            { id: 's2', weightType: 'weight', weightKg: 45, reps: 10 },
            { id: 's3', weightType: 'weight', weightKg: 45, reps: 10 },
          ],
        },
      ],
    },
  };

  // in_progress bench press must NOT appear in PR list or last time or PR comparison
  const prs = getDetailedPRRecords(workouts);
  assert.equal(prs.length, 1);
  assert.equal(prs[0].exerciseId, 'lat_pulldown');
  assert.equal(getLastTimeForExercise('bench_press', '2026-11-15', workouts), null);
  assert.equal(
    isSetPR({ id: 'x', weightType: 'weight', weightKg: 60, reps: 10 }, 'bench_press', '2026-11-15', workouts),
    false
  );
});

test('quick weight presets exceed 40kg and reorderArray preserves elements cleanly', () => {
  const kgPresets = getQuickWeightPresets('kg');
  assert.ok(Math.max(...kgPresets) >= 100);
  const reordered = reorderArray(['a', 'b', 'c', 'd'], 3, 1);
  assert.deepEqual(reordered, ['a', 'd', 'b', 'c']);
});

test('estimateOneRepMaxKg and getDetailedPRRecords track milestones and gains strictly from done workouts', () => {
  assert.equal(estimateOneRepMaxKg(0, 15), null);
  assert.equal(estimateOneRepMaxKg(100, 1), 100);
  assert.equal(estimateOneRepMaxKg(60, 10), 80);

  const workouts: Record<string, WorkoutLog> = {
    '2026-11-01': {
      date: '2026-11-01',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Legs',
      totalSets: 2,
      totalVolumeKg: 800,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'squats',
          name: 'Squats',
          category: 'Legs',
          type: 'Free weight',
          sets: [{ id: 'a1', weightType: 'weight', weightKg: 40, reps: 10 }],
        },
        {
          exerciseId: 'pushups',
          name: 'Pushups',
          category: 'Chest',
          type: 'Bodyweight',
          sets: [{ id: 'a2', weightType: 'bodyweight', weightKg: 0, reps: 15 }],
        },
      ],
    },
    '2026-11-05': {
      date: '2026-11-05',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Legs',
      totalSets: 1,
      totalVolumeKg: 480,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'squats',
          name: 'Squats',
          category: 'Legs',
          type: 'Free weight',
          sets: [{ id: 'b1', weightType: 'weight', weightKg: 60, reps: 8 }],
        },
      ],
    },
    '2026-11-08': {
      date: '2026-11-08',
      uid: 'u1',
      status: 'in_progress',
      templateLabel: 'Legs',
      totalSets: 1,
      totalVolumeKg: 1000,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'squats',
          name: 'Squats',
          category: 'Legs',
          type: 'Free weight',
          sets: [{ id: 'c1', weightType: 'weight', weightKg: 120, reps: 5 }],
        },
      ],
    },
  };

  const detailed = getDetailedPRRecords(workouts);
  assert.equal(detailed.length, 2);
  assert.equal(detailed[0].exerciseId, 'squats');
  assert.equal(detailed[0].weightKg, 60);
  assert.equal(detailed[0].reps, 8);
  assert.equal(detailed[0].prCount, 2);
  assert.equal(detailed[0].sessionsCount, 2);
  assert.equal(detailed[0].weightGainKg, 20);
  assert.equal(detailed[0].history.length, 2);
  assert.equal(detailed[0].est1RmKg, 76);

  assert.equal(detailed[1].exerciseId, 'pushups');
  assert.equal(detailed[1].est1RmKg, null);
  assert.equal(detailed[1].prCount, 1);
});

test('buildMonthConsistencyCalendar accurately places all days across 2026 and Jan–Dec 2027', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-16': {
      date: '2026-11-16',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Push',
      totalSets: 3,
      totalVolumeKg: 600,
      updatedAt: 'x',
      exercises: [],
    },
    '2027-01-01': {
      date: '2027-01-01',
      uid: 'u1',
      status: 'done',
      templateLabel: 'New Year Push',
      totalSets: 4,
      totalVolumeKg: 900,
      updatedAt: 'x',
      exercises: [],
    },
  };

  // Nov 2026: Nov 1 is Sunday (leadingBlanks=6), 30 days, Nov 16 is Mon (done), Nov 19 is Thu (today)
  const nov2026 = buildMonthConsistencyCalendar(2026, 10, '2026-11-19', workouts);
  assert.equal(nov2026.leadingBlanks, 6);
  assert.equal(nov2026.daysInMonth, 30);
  assert.equal(nov2026.doneCount, 1);
  assert.equal(nov2026.cells[0].weekdayShort, 'Sun');
  assert.equal(nov2026.cells[15].weekdayShort, 'Mon');
  assert.equal(nov2026.cells[15].status, 'done');
  assert.equal(nov2026.cells[18].weekdayShort, 'Thu');
  assert.equal(nov2026.cells[18].isToday, true);

  // Verify every single month Jan–Dec 2027 has exact day counts and exact day-1 weekdays
  const expected2027Days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const expected2027FirstWeekday = ['Fri', 'Mon', 'Mon', 'Thu', 'Sat', 'Tue', 'Thu', 'Sun', 'Wed', 'Fri', 'Mon', 'Wed'];
  for (let m = 0; m < 12; m++) {
    const cal = buildMonthConsistencyCalendar(2027, m, '2026-11-19', workouts);
    assert.equal(cal.daysInMonth, expected2027Days[m]);
    assert.equal(cal.cells.length, expected2027Days[m]);
    assert.equal(cal.cells[0].weekdayShort, expected2027FirstWeekday[m]);
  }

  // Logged workout in Jan 2027 automatically lights up green ('done')
  const jan2027 = buildMonthConsistencyCalendar(2027, 0, '2026-11-19', workouts);
  assert.equal(jan2027.leadingBlanks, 4); // Fri = index 4 (Mon=0..Fri=4)
  assert.equal(jan2027.cells[0].status, 'done');
  assert.equal(jan2027.cells[1].status, 'future');
  assert.equal(jan2027.doneCount, 1);
});

test('legacy machine sets and core reps-only sets format cleanly without re-logging', () => {
  // Legacy machine_only with 60 kg displays cleanly as "60 kg" (no "Machine +" prefix)
  assert.equal(formatSetWeight({ weightType: 'machine_only', weightKg: 60 }, 'kg'), '60 kg');
  assert.equal(
    formatSetSummary({ weightType: 'machine_only', weightKg: 60, reps: 10 }, 'kg', false),
    '60 kg × 10'
  );
  // Empty chest press / no plates (weight 0)
  assert.equal(formatSetWeight({ weightType: 'machine_only', weightKg: 0 }, 'kg'), 'No plates');
  assert.equal(formatSetWeight({ weightType: 'weight', weightKg: 0 }, 'kg'), 'No plates');
  assert.equal(
    formatSetSummary({ weightType: 'weight', weightKg: 0, reps: 12 }, 'kg', false),
    'No plates × 12'
  );
  // Core & bodyweight reps-only sets
  assert.equal(getExerciseLogMode({ category: 'Core', type: 'Free weight' }), 'reps');
  assert.equal(getExerciseLogMode({ category: 'Chest', type: 'Bodyweight' }), 'reps');
  assert.equal(getExerciseLogMode({ category: 'Chest', type: 'Machine' }), 'weighted');
  assert.equal(
    formatSetSummary({ weightType: 'bodyweight', weightKg: 0, reps: 20 }, 'kg', true),
    '20 reps'
  );
  assert.equal(
    formatSetSummary({ weightType: 'bodyweight', weightKg: 10, reps: 12 }, 'kg', true),
    'BW + 10 kg × 12'
  );
});

test('getDetailedPRRecords tracks Core best session total reps, sessionPoints, and cumulative PR timeline', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-10': {
      date: '2026-11-10',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Core',
      totalSets: 2,
      totalVolumeKg: 0,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'crunches',
          name: 'Crunches',
          category: 'Core',
          type: 'Bodyweight',
          sets: [
            { id: 'c1', weightType: 'bodyweight', weightKg: 0, reps: 15 },
            { id: 'c2', weightType: 'bodyweight', weightKg: 0, reps: 15 },
          ],
        },
      ],
    },
    '2026-11-14': {
      date: '2026-11-14',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Core',
      totalSets: 3,
      totalVolumeKg: 0,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'crunches',
          name: 'Crunches',
          category: 'Core',
          type: 'Bodyweight',
          sets: [
            { id: 'c3', weightType: 'bodyweight', weightKg: 0, reps: 25 },
            { id: 'c4', weightType: 'bodyweight', weightKg: 0, reps: 22 },
            { id: 'c5', weightType: 'bodyweight', weightKg: 0, reps: 20 },
          ],
        },
      ],
    },
  };

  const records = getDetailedPRRecords(workouts);
  assert.equal(records.length, 1);
  assert.equal(records[0].isRepsOnly, true);
  assert.equal(records[0].reps, 25);
  assert.equal(records[0].repsGain, 10);
  assert.equal(records[0].bestSessionTotalReps, 67);
  assert.equal(records[0].sessionPoints.length, 2);
});

test('Plank and hold exercises log in minutes and seconds, never reps', () => {
  assert.equal(isTimedExercise({ id: 'plank', name: 'Plank' }), true);
  assert.equal(isTimedExercise({ name: 'Side Plank' }), true);
  assert.equal(getExerciseLogMode({ id: 'plank', name: 'Plank', category: 'Core', type: 'Bodyweight' }), 'timed');
  assert.equal(getExerciseLogMode({ id: 'crunches', name: 'Crunches', category: 'Core', type: 'Bodyweight' }), 'reps');
  assert.equal(getExerciseLogMode({ id: 'cable_crunch', name: 'Cable Crunch', category: 'Core', type: 'Cable' }), 'weighted');

  assert.equal(formatDurationSeconds(45), '45s');
  assert.equal(formatDurationSeconds(60), '1m');
  assert.equal(formatDurationSeconds(95), '1m 35s');
  assert.equal(
    formatSetSummary({ weightType: 'bodyweight', weightKg: 0, reps: 90 }, 'kg', 'timed'),
    '1m 30s'
  );
  assert.equal(
    formatSetSummary({ weightType: 'bodyweight', weightKg: 10, reps: 60 }, 'kg', 'timed'),
    '1m · +10 kg'
  );
});

test('workout copy lists past workouts newest-first and clones sequence with fresh set IDs', () => {
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-16': {
      date: '2026-11-16',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Chest & Arms',
      totalSets: 2,
      totalVolumeKg: 400,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'incline_db_press',
          name: 'Incline Dumbbell Press',
          category: 'Chest',
          type: 'Free weight',
          notes: 'Old Monday note',
          sets: [{ id: 'orig_1', weightType: 'weight', weightKg: 20, reps: 10 }],
        },
        {
          exerciseId: 'tricep_pushdown',
          name: 'Tricep Pushdown',
          category: 'Triceps',
          type: 'Cable',
          sets: [{ id: 'orig_2', weightType: 'weight', weightKg: 20, reps: 10 }],
        },
      ],
    },
    '2026-11-17': {
      date: '2026-11-17',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Back',
      totalSets: 1,
      totalVolumeKg: 400,
      updatedAt: 'x',
      exercises: [
        {
          exerciseId: 'lat_pulldown',
          name: 'Lat Pulldown',
          category: 'Back',
          type: 'Cable',
          sets: [{ id: 'orig_3', weightType: 'weight', weightKg: 40, reps: 10 }],
        },
      ],
    },
  };

  const list = getCopyablePastWorkouts(workouts, '2026-11-19');
  assert.deepEqual(
    list.map((w) => w.date),
    ['2026-11-17', '2026-11-16']
  );

  const cloned = cloneWorkoutExercisesForCopy(workouts['2026-11-16'].exercises);
  assert.equal(cloned.length, 2);
  assert.deepEqual(
    cloned.map((e) => e.exerciseId),
    ['incline_db_press', 'tricep_pushdown']
  );
  assert.notEqual(cloned[0].sets[0].id, 'orig_1');
  assert.equal(cloned[0].sets[0].weightKg, 20);
  assert.equal(cloned[0].sets[0].reps, 10);
  assert.equal(cloned[0].notes, undefined);
});

test('parseGramsFromServing extracts gram weights cleanly', () => {
  assert.equal(parseGramsFromServing('100g'), 100);
  assert.equal(parseGramsFromServing('1 katori (150 g)'), 150);
  assert.equal(parseGramsFromServing('Enter on log'), null);
});

test('per-1-gram food helpers calculate exact calories and protein from grams and support legacy gram servings', () => {
  // User's exact example: ABC = 1 kcal/g, 0.1 g protein/g, ate 100g -> 100 kcal, 10 g protein
  const abcRates = getFoodPerGramRates({ servingSize: '1g', calories: 1, protein: 0.1 });
  assert.deepEqual(abcRates, { caloriesPerGram: 1, proteinPerGram: 0.1 });
  const abc100 = calculateNutritionFromPerGram({
    caloriesPerGram: abcRates!.caloriesPerGram,
    proteinPerGram: abcRates!.proteinPerGram,
    grams: 100,
  });
  assert.deepEqual(abc100, { calories: 100, protein: 10 });

  // Decimal per-1g food (cooked rice: 1.3 kcal/g, 0.027 g protein/g, ate 180g -> 234 kcal, 4.9 g)
  const rice = calculateNutritionFromPerGram({
    caloriesPerGram: 1.3,
    proteinPerGram: 0.027,
    grams: 180,
  });
  assert.deepEqual(rice, { calories: 234, protein: 4.9 });

  // Backward compatibility: existing 100g food derives per-1g rates automatically
  const legacy100 = getFoodPerGramRates({ servingSize: '100g', calories: 130, protein: 2.7 });
  assert.deepEqual(legacy100, { caloriesPerGram: 1.3, proteinPerGram: 0.027 });
  assert.equal(getFoodPerGramRates({ servingSize: 'Enter on log', calories: 0, protein: 0 }), null);
  assert.equal(formatPerGramValue(0.1), '0.1');
  assert.equal(formatPerGramValue(1.0), '1');
});

test('workout display names preserve custom titles and replace generic placeholders with muscle groups', () => {
  assert.equal(isGenericWorkoutLabel('Custom Workout'), true);
  assert.equal(isGenericWorkoutLabel('Custom session'), true);
  assert.equal(isGenericWorkoutLabel('Push Day'), false);

  assert.equal(
    getWorkoutDisplayName({
      templateLabel: 'Push & Arms',
      exercises: [{ category: 'Chest' }, { category: 'Triceps' }],
    }),
    'Push & Arms'
  );
  assert.equal(
    getWorkoutDisplayName({
      templateLabel: 'Custom Workout',
      exercises: [{ category: 'Chest' }, { category: 'Biceps' }],
    }),
    'Chest & Biceps'
  );
  assert.equal(
    getWorkoutDisplayName({
      templateLabel: '',
      exercises: [{ category: 'Back' }],
    }),
    'Back'
  );
});

test('matchesExerciseSearch handles plural/singular and multi-word queries cleanly', () => {
  assert.equal(
    matchesExerciseSearch({ name: 'Hammer Curl', category: 'Biceps', type: 'Free weight' }, 'hammer curls'),
    true
  );
  assert.equal(
    matchesExerciseSearch(
      {
        name: 'Seated Bicep Curl Machine',
        category: 'Biceps',
        type: 'Machine',
        machineName: 'Seated Forearm-Pad Arm Curl Machine (5/10/15 kg Stack)',
      },
      'bicep machine'
    ),
    true
  );
  assert.equal(
    matchesExerciseSearch(
      {
        name: 'Seated Bicep Curl Machine',
        category: 'Biceps',
        type: 'Machine',
        notes: 'Sit on the bench, rest forearms on the pad',
      },
      'forearm pad'
    ),
    true
  );
});

test('calculateConsistencyStats tracks current streak (bridging rest days), best streak, total, and this week', () => {
  const mk = (date: string, status: WorkoutLog['status']): WorkoutLog => ({
    date,
    uid: 'u1',
    status,
    templateLabel: status === 'rest' ? 'Rest' : 'Push',
    totalSets: status === 'done' ? 4 : 0,
    totalVolumeKg: status === 'done' ? 800 : 0,
    updatedAt: 'x',
    exercises: [],
  });

  // Historical best streak of 4 days (Nov 2..5), gap on Nov 6, then current week:
  // Mon Nov 16 (done), Tue Nov 17 (rest - keeps streak alive without incrementing), Wed Nov 18 (done), Thu Nov 19 (today, done)
  const workouts: Record<string, WorkoutLog> = {
    '2026-11-02': mk('2026-11-02', 'done'),
    '2026-11-03': mk('2026-11-03', 'done'),
    '2026-11-04': mk('2026-11-04', 'done'),
    '2026-11-05': mk('2026-11-05', 'done'),
    '2026-11-16': mk('2026-11-16', 'done'),
    '2026-11-17': mk('2026-11-17', 'rest'),
    '2026-11-18': mk('2026-11-18', 'done'),
    '2026-11-19': mk('2026-11-19', 'done'),
  };

  const stats = calculateConsistencyStats(workouts, '2026-11-19');
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.bestStreak, 4);
  assert.equal(stats.totalCompleted, 7);
  assert.equal(stats.thisWeekCompleted, 3);

  // If today (Nov 21) has a 1-day gap on Nov 20, currentStreak drops to 0 while bestStreak stays 4
  const broken = calculateConsistencyStats(workouts, '2026-11-21');
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.bestStreak, 4);
});

test('diet consistency stats and yearly month lines track target streaks, partial logs, and 12-month totals', () => {
  const mkFood = (date: string, cal: number, prot: number) => ({
    date,
    entries: [{ quantity: 1, caloriesPerServing: cal, proteinPerServing: prot }],
  });

  // Targets: 2700 kcal (85% = 2295), 100g protein (80% = 80g)
  const foodLogs = {
    '2026-11-16': mkFood('2026-11-16', 2500, 95), // hit
    '2026-11-17': mkFood('2026-11-17', 1600, 60), // partial
    '2026-11-18': mkFood('2026-11-18', 2700, 105), // hit
    '2026-11-19': mkFood('2026-11-19', 2600, 100), // hit (today)
  };

  assert.equal(getDietDaySummary(foodLogs['2026-11-16'], 2700, 100).status, 'hit');
  assert.equal(getDietDaySummary(foodLogs['2026-11-17'], 2700, 100).status, 'partial');
  assert.equal(getDietDaySummary(undefined, 2700, 100).status, 'none');

  const dietStats = calculateDietConsistencyStats(foodLogs, 2700, 100, '2026-11-19');
  assert.equal(dietStats.currentHitStreak, 2); // Nov 18 + Nov 19
  assert.equal(dietStats.bestHitStreak, 2);
  assert.equal(dietStats.currentLoggedStreak, 4); // Nov 16..19
  assert.equal(dietStats.totalHitDays, 3);
  assert.equal(dietStats.totalLoggedDays, 4);
  assert.equal(dietStats.thisWeekHit, 3);
  assert.equal(dietStats.thisWeekLogged, 4);

  const novDiet = getMonthDietSummary(2026, 10, foodLogs, 2700, 100);
  assert.equal(novDiet.hitDays, 3);
  assert.equal(novDiet.loggedDays, 4);
  assert.equal(novDiet.avgCalories, 2350);
  assert.equal(novDiet.avgProtein, 90);
});

test('cascadeFoodRename, cascadeBottleRename, and cascadeExerciseRename sync renamed items across all logged days', () => {
  assert.equal(isGenericWorkoutLabel('Rest'), true);
  assert.equal(isGenericWorkoutLabel('Skipped'), true);

  const foodLogs: Record<string, FoodDayLog> = {
    '2026-11-18': {
      date: '2026-11-18',
      uid: 'u1',
      updatedAt: 'old',
      entries: [
        {
          id: 'e1',
          foodId: 'food_oats',
          name: 'Oats Bowl',
          servingSize: '100g',
          quantity: 1,
          caloriesPerServing: 380,
          proteinPerServing: 14,
          meal: 'Breakfast',
          loggedAt: 'old',
        },
        {
          id: 'e2',
          foodId: 'food_rice',
          name: 'Rice',
          servingSize: '200g',
          quantity: 1,
          caloriesPerServing: 260,
          proteinPerServing: 5,
          meal: 'Lunch',
          loggedAt: 'old',
        },
      ],
    },
    '2026-11-19': {
      date: '2026-11-19',
      uid: 'u1',
      updatedAt: 'old',
      entries: [
        {
          id: 'e3',
          foodId: 'food_rice',
          name: 'Rice',
          servingSize: '150g',
          quantity: 1,
          caloriesPerServing: 195,
          proteinPerServing: 4,
          meal: 'Dinner',
          loggedAt: 'old',
        },
      ],
    },
  };

  const foodRes = cascadeFoodRename(foodLogs, 'food_oats', 'Protein Oats Bowl', 'new-ts');
  assert.deepEqual(foodRes.changedDates, ['2026-11-18']);
  assert.equal(foodRes.nextFoodLogs['2026-11-18'].entries[0].name, 'Protein Oats Bowl');
  assert.equal(foodRes.nextFoodLogs['2026-11-18'].entries[1].name, 'Rice');
  assert.equal(foodRes.nextFoodLogs['2026-11-18'].updatedAt, 'new-ts');
  assert.equal(foodRes.nextFoodLogs['2026-11-19'].updatedAt, 'old');

  const waterLogs: Record<string, WaterDayLog> = {
    '2026-11-19': {
      date: '2026-11-19',
      uid: 'u1',
      updatedAt: 'old',
      entries: [
        { id: 'w1', bottleName: 'Bottle', ml: 500, loggedAt: 'old' },
        { id: 'w2', bottleName: 'Glass', ml: 250, loggedAt: 'old' },
      ],
    },
  };
  const waterRes = cascadeBottleRename(waterLogs, 'Bottle', 'Gym Shaker', 'new-ts');
  assert.deepEqual(waterRes.changedDates, ['2026-11-19']);
  assert.equal(waterRes.nextWaterLogs['2026-11-19'].entries[0].bottleName, 'Gym Shaker');
  assert.equal(waterRes.nextWaterLogs['2026-11-19'].entries[1].bottleName, 'Glass');

  const workouts: Record<string, WorkoutLog> = {
    '2026-11-18': {
      date: '2026-11-18',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Arms',
      totalSets: 1,
      totalVolumeKg: 100,
      updatedAt: 'old',
      exercises: [
        {
          exerciseId: 'custom_curl',
          name: 'Old Curl',
          category: 'Biceps',
          type: 'Machine',
          sets: [{ id: 's1', weightType: 'weight', weightKg: 10, reps: 10 }],
        },
      ],
    },
  };
  const exRes = cascadeExerciseRename(
    workouts,
    'custom_curl',
    { name: 'Preacher Curl Machine', category: 'Biceps', type: 'Machine' },
    'new-ts'
  );
  assert.deepEqual(exRes.changedDates, ['2026-11-18']);
  assert.equal(exRes.nextWorkouts['2026-11-18'].exercises[0].name, 'Preacher Curl Machine');
});

test('computeSuggestedDropWeightKg steps down cleanly in kg and lbs with 0 floor', () => {
  assert.equal(computeSuggestedDropWeightKg(60, 'kg'), 47.5);
  assert.equal(computeSuggestedDropWeightKg(47.5, 'kg'), 37.5);
  assert.equal(computeSuggestedDropWeightKg(10, 'kg'), 7.5);
  assert.equal(computeSuggestedDropWeightKg(5, 'kg'), 2.5);
  assert.equal(computeSuggestedDropWeightKg(2.5, 'kg'), 0);
  assert.equal(computeSuggestedDropWeightKg(0, 'kg'), 0);

  // 100 lbs (~45.36 kg) drops ~20% to 80 lbs
  const dropFrom100Lbs = computeSuggestedDropWeightKg(lbsToKg(100), 'lbs');
  assert.equal(Math.round(kgToLbs(dropFrom100Lbs)), 80);
  assert.equal(computeSuggestedDropWeightKg(lbsToKg(5), 'lbs'), 0);
});

test('drop sets integrate cleanly across formatSetSummary, volume, copy clone, PR totalReps, and CSV export', () => {
  const dropExercise = {
    exerciseId: 'lat_pulldown',
    name: 'Lat Pulldown',
    category: 'Back' as const,
    type: 'Cable' as const,
    sets: [
      {
        id: 's1',
        weightType: 'weight' as const,
        weightKg: 60,
        reps: 10,
        drops: [
          { id: 'd1', weightType: 'weight' as const, weightKg: 45, reps: 8 },
          { id: 'd2', weightType: 'weight' as const, weightKg: 30, reps: 10 },
        ],
      },
      {
        id: 's2',
        weightType: 'weight' as const,
        weightKg: 50,
        reps: 12,
      },
    ],
  };

  assert.equal(
    formatSetSummary(dropExercise.sets[0], 'kg', 'weighted'),
    '60 kg × 10 → 45 kg × 8 → 30 kg × 10'
  );
  assert.equal(
    formatSetSummary(
      {
        weightType: 'bodyweight',
        weightKg: 0,
        reps: 60,
        drops: [{ id: 'dt1', weightType: 'bodyweight', weightKg: 0, reps: 30 }],
      },
      'kg',
      'timed'
    ),
    '1m → 30s'
  );

  // Volume = (60*10 + 45*8 + 30*10) + (50*12) = 1260 + 600 = 1860 kg; sets = 2 (drop set counts as 1 working set)
  const summary = calculateWorkoutSummary([dropExercise]);
  assert.equal(summary.totalSets, 2);
  assert.equal(summary.totalVolumeKg, 1860);

  // Clone preserves drops with fresh IDs
  const cloned = cloneWorkoutExercisesForCopy([dropExercise]);
  assert.equal(cloned[0].sets[0].drops?.length, 2);
  assert.notEqual(cloned[0].sets[0].id, dropExercise.sets[0].id);
  assert.notEqual(cloned[0].sets[0].drops?.[0].id, 'd1');
  assert.equal(cloned[0].sets[0].drops?.[0].weightKg, 45);
  assert.equal(cloned[0].sets[1].drops, undefined);

  // Detailed PR totalReps includes drop reps (10 + 8 + 10 + 12 = 40)
  const workoutsByDate: Record<string, WorkoutLog> = {
    '2026-11-20': {
      date: '2026-11-20',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Back',
      exercises: [dropExercise],
      totalSets: 2,
      totalVolumeKg: 1860,
      updatedAt: 'now',
    },
  };
  const prs = getDetailedPRRecords(workoutsByDate);
  assert.equal(prs[0].bestSessionTotalReps, 40);

  // CSV export includes workout_drop_set rows
  const csv = generateCsvExport({
    workouts: Object.values(workoutsByDate),
    foodLogs: [],
    waterLogs: [],
    sleep: [],
    weights: [],
  });
  assert.match(csv, /workout_drop_set,2026-11-20,Lat Pulldown,Back,weight \(drop 1\),45,8/);
  assert.match(csv, /workout_drop_set,2026-11-20,Lat Pulldown,Back,weight \(drop 2\),30,10/);
});

test('buildPriorExerciseIndex and isSetPRFromIndex match getLastTimeForExercise and isSetPR identically', () => {
  const workoutsByDate: Record<string, WorkoutLog> = {
    '2026-11-10': {
      date: '2026-11-10',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Push',
      totalSets: 2,
      totalVolumeKg: 1000,
      updatedAt: 't1',
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Bench Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [
            { id: 'a1', weightType: 'weight', weightKg: 60, reps: 10 },
            { id: 'a2', weightType: 'weight', weightKg: 70, reps: 6 },
          ],
        },
      ],
    },
    '2026-11-15': {
      date: '2026-11-15',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Push',
      totalSets: 1,
      totalVolumeKg: 520,
      updatedAt: 't2',
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Bench Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [{ id: 'b1', weightType: 'weight', weightKg: 65, reps: 8 }],
        },
      ],
    },
    '2026-11-18': {
      date: '2026-11-18',
      uid: 'u1',
      status: 'in_progress',
      templateLabel: 'Push',
      totalSets: 1,
      totalVolumeKg: 800,
      updatedAt: 't3',
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Bench Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [{ id: 'c1', weightType: 'weight', weightKg: 100, reps: 10 }],
        },
      ],
    },
  };

  const currentDate = '2026-11-20';
  const index = buildPriorExerciseIndex(workoutsByDate, currentDate);
  const benchStats = index.get('bench');

  // lastTime ignores in_progress 2026-11-18 and picks latest done 2026-11-15
  assert.deepEqual(
    benchStats?.lastTime,
    getLastTimeForExercise('bench', currentDate, workoutsByDate)
  );
  assert.equal(benchStats?.lastTime?.date, '2026-11-15');
  assert.equal(benchStats?.lastTime?.weightKg, 65);

  const candidateSets = [
    { id: 't1', weightType: 'weight' as const, weightKg: 72.5, reps: 5 }, // weight PR
    { id: 't2', weightType: 'weight' as const, weightKg: 70, reps: 7 }, // rep PR at max weight
    { id: 't3', weightType: 'weight' as const, weightKg: 65, reps: 9 }, // rep PR at 65
    { id: 't4', weightType: 'weight' as const, weightKg: 65, reps: 8 }, // tie -> not PR
    { id: 't5', weightType: 'weight' as const, weightKg: 62.5, reps: 9 }, // unseen lower weight -> not PR
    { id: 't6', weightType: 'weight' as const, weightKg: 60, reps: 11 }, // rep PR at 60
    { id: 't7', weightType: 'weight' as const, weightKg: 60, reps: 0 }, // 0 reps -> not PR
    { id: 't8', weightType: 'bodyweight' as const, weightKg: 0, reps: 15 }, // different weightType -> not PR
  ];

  for (const s of candidateSets) {
    assert.equal(
      isSetPRFromIndex(s, benchStats, 'in_progress'),
      isSetPR(s, 'bench', currentDate, workoutsByDate),
      `Mismatch for candidate set ${s.id}`
    );
  }

  // Rest/skipped status suppresses PR badge identically
  assert.equal(isSetPRFromIndex(candidateSets[0], benchStats, 'rest'), false);
  assert.equal(isSetPRFromIndex(candidateSets[0], benchStats, 'skipped'), false);
});

test('multi-session days isolate completed sessions from in_progress sessions across PRs, lastTime, and streaks', () => {
  const workoutsByDate: Record<string, WorkoutLog> = {
    '2026-11-16': {
      date: '2026-11-16',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Push + Evening Arms',
      totalSets: 2,
      totalVolumeKg: 1400,
      updatedAt: 't1',
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Bench Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [{ id: 's1', weightType: 'weight', weightKg: 60, reps: 8 }],
        },
        {
          exerciseId: 'bench',
          name: 'Bench Press',
          category: 'Chest',
          type: 'Free weight',
          sets: [{ id: 's2', weightType: 'weight', weightKg: 120, reps: 5 }],
        },
      ],
      sessions: [
        {
          id: 'sess_1',
          label: 'Morning Push',
          status: 'done',
          totalSets: 1,
          totalVolumeKg: 480,
          exercises: [
            {
              exerciseId: 'bench',
              name: 'Bench Press',
              category: 'Chest',
              type: 'Free weight',
              sets: [{ id: 's1', weightType: 'weight', weightKg: 60, reps: 8 }],
            },
          ],
        },
        {
          id: 'sess_2',
          label: 'Evening Draft',
          status: 'in_progress',
          totalSets: 1,
          totalVolumeKg: 600,
          exercises: [
            {
              exerciseId: 'bench',
              name: 'Bench Press',
              category: 'Chest',
              type: 'Free weight',
              sets: [{ id: 's2', weightType: 'weight', weightKg: 120, reps: 5 }],
            },
          ],
        },
      ],
    },
  };

  // Last time & prior index must see 60 kg (done session) and ignore 120 kg (in_progress session)
  const last = getLastTimeForExercise('bench', '2026-11-18', workoutsByDate);
  assert.equal(last?.weightKg, 60);
  const index = buildPriorExerciseIndex(workoutsByDate, '2026-11-18');
  assert.equal(index.get('bench')?.lastTime?.weightKg, 60);

  // 65 kg beats 60 kg (done) even though unfinished session had 120 kg
  const nextSet = { id: 'n1', weightType: 'weight' as const, weightKg: 65, reps: 8 };
  assert.equal(isSetPR(nextSet, 'bench', '2026-11-18', workoutsByDate), true);
  assert.equal(isSetPRFromIndex(nextSet, index.get('bench'), 'in_progress'), true);
});

test('timed exercises (Plank) judge live PRs by duration first instead of weight', () => {
  const workoutsByDate: Record<string, WorkoutLog> = {
    '2026-11-15': {
      date: '2026-11-15',
      uid: 'u1',
      status: 'done',
      templateLabel: 'Core',
      totalSets: 2,
      totalVolumeKg: 0,
      updatedAt: 't1',
      exercises: [
        {
          exerciseId: 'plank',
          name: 'Plank',
          category: 'Core',
          type: 'Bodyweight',
          sets: [
            { id: 'p1', weightType: 'bodyweight', weightKg: 0, reps: 90 },
            { id: 'p2', weightType: 'bodyweight', weightKg: 5, reps: 45 },
          ],
        },
      ],
    },
  };

  const index = buildPriorExerciseIndex(workoutsByDate, '2026-11-18');
  const plankStats = index.get('plank');
  // Last time picks 90s longest hold, not 45s weighted hold
  assert.equal(plankStats?.lastTime?.reps, 90);
  assert.equal(getLastTimeForExercise('plank', '2026-11-18', workoutsByDate)?.reps, 90);

  // Shorter weighted plank (10 kg x 30s) is NOT a PR over 90s hold
  const shortWeighted = { id: 't1', weightType: 'bodyweight' as const, weightKg: 10, reps: 30 };
  assert.equal(isSetPR(shortWeighted, 'plank', '2026-11-18', workoutsByDate, true), false);
  assert.equal(isSetPRFromIndex(shortWeighted, plankStats, 'in_progress', true), false);

  // Longer bodyweight plank (105s) IS a PR
  const longerHold = { id: 't2', weightType: 'bodyweight' as const, weightKg: 0, reps: 105 };
  assert.equal(isSetPR(longerHold, 'plank', '2026-11-18', workoutsByDate, true), true);
  assert.equal(isSetPRFromIndex(longerHold, plankStats, 'in_progress', true), true);

  // Equal duration (90s) with added weight (5 kg) IS a PR
  const heavierEqualHold = { id: 't3', weightType: 'bodyweight' as const, weightKg: 5, reps: 90 };
  assert.equal(isSetPR(heavierEqualHold, 'plank', '2026-11-18', workoutsByDate, true), true);
  assert.equal(isSetPRFromIndex(heavierEqualHold, plankStats, 'in_progress', true), true);
});

test('volume math excludes weighted timed holds, recovers plate loads, guards NaN/negatives, and preserves 2-decimal precision', () => {
  // Timed isometric hold (+10 kg x 60s plank + 5 kg x 30s drop) counts as 1 working set, 0 lifting volume.
  assert.equal(
    calculateStageVolumeKg({ weightKg: 10, reps: 60 }, 'timed'),
    0
  );
  assert.equal(
    resolveEffectiveStageWeightKg({ weightKg: 0, loadMode: 'plates', perSideKg: 15, barWeightKg: 20 }),
    50
  );
  // Explicit positive weightKg is trusted over plate metadata.
  assert.equal(
    resolveEffectiveStageWeightKg({ weightKg: 42.5, loadMode: 'plates', perSideKg: 15, barWeightKg: 20 }),
    42.5
  );
  // NaN and negative weights sanitize to 0.
  assert.equal(resolveEffectiveStageWeightKg({ weightKg: Number.NaN }), 0);
  assert.equal(resolveEffectiveStageWeightKg({ weightKg: -20 }), 0);

  const summary = calculateWorkoutSummary([
    {
      exerciseId: 'plank',
      name: 'Plank',
      category: 'Core',
      type: 'Bodyweight',
      sets: [
        {
          id: 'pl1',
          weightType: 'bodyweight',
          weightKg: 10,
          reps: 60,
          drops: [{ id: 'pl1d', weightType: 'bodyweight', weightKg: 5, reps: 30 }],
        },
      ],
    },
    {
      exerciseId: 'incline_machine',
      name: 'Incline Chest Press',
      category: 'Chest',
      type: 'Machine',
      weightInputMode: 'plates',
      sets: [
        // Missing weightKg with plates set recovers 10 * 2 + 0 = 20 kg * 10 = 200 kg.
        { id: 'im1', weightType: 'weight', weightKg: 0, loadMode: 'plates', perSideKg: 10, reps: 10 },
      ],
    },
    {
      exerciseId: 'micro_plate',
      name: 'Lateral Raise',
      category: 'Shoulders',
      type: 'Free weight',
      sets: [
        // 1.25 kg * 3 = 3.75 kg (must keep 2-decimal precision, not round to 3.8).
        { id: 'mp1', weightType: 'weight', weightKg: 1.25, reps: 3 },
        // Corrupt negative/NaN set contributes 0 volume and 0 sets.
        { id: 'mp2', weightType: 'weight', weightKg: Number.NaN, reps: 10 },
        { id: 'mp3', weightType: 'weight', weightKg: 20, reps: -5 },
      ],
    },
  ]);

  assert.equal(summary.totalSets, 4);
  assert.equal(summary.totalVolumeKg, 203.75);

  // CSV export uses recovered plate weight and ignores stale empty-workout stored totals.
  const csv = generateCsvExport({
    workouts: [
      {
        date: '2026-12-01',
        uid: 'u1',
        status: 'rest',
        templateLabel: 'Rest',
        exercises: [],
        totalSets: 9,
        totalVolumeKg: 9999,
        updatedAt: 'now',
      },
      {
        date: '2026-12-02',
        uid: 'u1',
        status: 'done',
        templateLabel: 'Push',
        exercises: [
          {
            exerciseId: 'incline_machine',
            name: 'Incline Chest Press',
            category: 'Chest',
            type: 'Machine',
            sets: [
              { id: 'im2', weightType: 'weight', weightKg: 0, loadMode: 'plates', perSideKg: 12.5, barWeightKg: 20, reps: 8 },
            ],
          },
        ],
        totalSets: 1,
        totalVolumeKg: 0,
        updatedAt: 'now',
      },
    ],
    foodLogs: [],
    waterLogs: [],
    sleep: [],
    weights: [],
  });
  assert.match(csv, /workout,2026-12-01,rest,Rest,,0,0,/);
  assert.match(csv, /workout_set,2026-12-02,Incline Chest Press,Chest,weight,45,8,/);
});

test('formatCompactVolume handles rounding boundaries, millions, and invalid values', () => {
  assert.equal(formatCompactVolume(0, 'kg'), '0 kg');
  assert.equal(formatCompactVolume(-500, 'kg'), '0 kg');
  assert.equal(formatCompactVolume(Number.NaN, 'kg'), '0 kg');
  assert.equal(formatCompactVolume(865, 'kg'), '865 kg');
  assert.equal(formatCompactVolume(999.9, 'kg'), '1.0k kg');
  assert.equal(formatCompactVolume(8480, 'kg'), '8.5k kg');
  assert.equal(formatCompactVolume(999_999, 'kg'), '1M kg');
  assert.equal(formatCompactVolume(1_250_000, 'kg'), '1.25M kg');
});

test('getDaysInYear and getElapsedDaysInYear handle leap years, YTD, and future years', () => {
  assert.equal(getDaysInYear(2024), 366);
  assert.equal(getDaysInYear(2026), 365);
  assert.equal(getDaysInYear(2000), 366);
  assert.equal(getDaysInYear(1900), 365);

  assert.equal(getElapsedDaysInYear(2026, '2026-01-10'), 10);
  // Across US DST spring-forward date (Mar 8) elapsed days remain exact via Date.UTC.
  assert.equal(getElapsedDaysInYear(2026, '2026-03-10'), 69);
  assert.equal(getElapsedDaysInYear(2024, '2026-03-10'), 366);
  assert.equal(getElapsedDaysInYear(2027, '2026-03-10'), 0);
});




