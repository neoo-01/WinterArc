import test from 'node:test';
import assert from 'node:assert/strict';
import type { NaamJapDayLog } from '../types';
import {
  DEFAULT_MANTRA,
  addCompletedMalas,
  buildRecentNaamJapDays,
  computeDayProgress,
  computeNaamJapStats,
  createEmptyNaamJapDayLog,
  hasChosenMantra,
  normalizeMantra,
  removeOneMala,
  resetDayMalas,
  sanitizeMantraInput,
  validateOnboardingDraft,
} from './naamJap';

test('mantra defaults stay neutral until the user explicitly chooses their own Naam', () => {
  assert.equal(DEFAULT_MANTRA, 'Naam Jap');
  assert.equal(hasChosenMantra(undefined), false);
  assert.equal(hasChosenMantra('   '), false);
  assert.equal(normalizeMantra(undefined), 'Naam Jap');
  assert.equal(normalizeMantra('  '), 'Naam Jap');

  assert.equal(hasChosenMantra('  Waheguru  '), true);
  assert.equal(sanitizeMantraInput('  Waheguru  '), 'Waheguru');
  assert.equal(normalizeMantra('  Waheguru  '), 'Waheguru');
});

test('1-tap mala add, undo, and resetDayMalas maintain exact totals', () => {
  let log = createEmptyNaamJapDayLog('2026-11-26', 'u1');
  log = addCompletedMalas(log, 1, 'Ram Naam', '2026-11-26T07:00:00.000Z', 'm1');
  log = addCompletedMalas(log, 1, 'Ram Naam', '2026-11-26T07:05:00.000Z', 'm2');
  assert.equal(log.completedMalas, 2);
  assert.equal(log.totalBeads, 2 * 108);

  log = removeOneMala(log);
  assert.equal(log.completedMalas, 1);
  assert.equal(log.totalBeads, 108);
  assert.equal(log.entries.length, 1);

  log = addCompletedMalas(log, 3, 'Ram Naam', '2026-11-26T07:10:00.000Z', 'm3');
  assert.equal(log.completedMalas, 4);

  log = resetDayMalas(log);
  assert.equal(log.completedMalas, 0);
  assert.equal(log.currentBeads, 0);
  assert.equal(log.totalBeads, 0);
  assert.equal(log.entries.length, 0);
});

test('brahmaMuhurat status is preserved through addCompletedMalas, removeOneMala, and resetDayMalas', () => {
  let log: NaamJapDayLog = {
    ...createEmptyNaamJapDayLog('2026-11-26', 'u1'),
    brahmaMuhurat: 'yes',
  };
  log = addCompletedMalas(log, 1, 'Radha Naam', '2026-11-26T05:10:00.000Z', 'm1');
  assert.equal(log.brahmaMuhurat, 'yes');
  log = removeOneMala(log);
  assert.equal(log.brahmaMuhurat, 'yes');
  log = addCompletedMalas(log, 2, 'Radha Naam', '2026-11-26T05:20:00.000Z', 'm2');
  log = resetDayMalas(log);
  assert.equal(log.brahmaMuhurat, 'yes');
  assert.equal(log.completedMalas, 0);
});

test('computeDayProgress tracks 16-mala sankalp and extra malas beyond goal', () => {
  const half = computeDayProgress({ completedMalas: 8, currentBeads: 54 }, 16);
  assert.equal(half.remainingMalas, 8);
  assert.equal(half.extraMalas, 0);
  assert.equal(half.goalReached, false);
  assert.equal(half.totalBeads, 8 * 108 + 54);

  const over = computeDayProgress({ completedMalas: 19, currentBeads: 0 }, 16);
  assert.equal(over.remainingMalas, 0);
  assert.equal(over.extraMalas, 3);
  assert.equal(over.goalReached, true);
  assert.equal(over.progressPct, 100);
});

test('computeNaamJapStats and buildRecentNaamJapDays compute streak, goal days, and 14-day history', () => {
  const logs = {
    '2026-11-22': { ...createEmptyNaamJapDayLog('2026-11-22', 'u1'), completedMalas: 16, totalBeads: 1728 },
    '2026-11-24': { ...createEmptyNaamJapDayLog('2026-11-24', 'u1'), completedMalas: 8, totalBeads: 864 },
    '2026-11-25': { ...createEmptyNaamJapDayLog('2026-11-25', 'u1'), completedMalas: 16, totalBeads: 1728 },
    '2026-11-26': { ...createEmptyNaamJapDayLog('2026-11-26', 'u1'), completedMalas: 12, totalBeads: 1296 },
  };

  const stats = computeNaamJapStats(logs, 16, '2026-11-26');
  assert.equal(stats.currentStreak, 3);
  assert.equal(stats.bestStreak, 3);
  assert.equal(stats.goalDaysCount, 2);
  assert.equal(stats.activeDaysCount, 4);
  assert.equal(stats.lifetimeMalas, 52);
  assert.equal(stats.lifetimeBeads, 52 * 108);

  const recent = buildRecentNaamJapDays(logs, 16, '2026-11-26', 14);
  assert.equal(recent.length, 14);
  assert.equal(recent[recent.length - 1].isToday, true);
  assert.equal(recent[recent.length - 1].completedMalas, 12);
  assert.equal(recent[recent.length - 2].goalReached, true);
});

test('validateOnboardingDraft strictly rejects blank inputs instead of injecting hardcoded defaults', () => {
  const blank = validateOnboardingDraft({
    heightMode: 'ftin',
    feet: '',
    inches: '',
    heightCmInput: '',
    weightInput: '',
    weightUnit: 'kg',
    age: '',
    sex: null,
    activityDays: '',
    goal: null,
  });
  assert.equal(blank, null);

  const valid = validateOnboardingDraft({
    heightMode: 'ftin',
    feet: '5',
    inches: '10',
    heightCmInput: '',
    weightInput: '72',
    weightUnit: 'kg',
    age: '25',
    sex: 'male',
    activityDays: '4',
    goal: 'maintain',
  });
  assert.ok(valid);
  assert.equal(valid.weightKg, 72);
  assert.equal(valid.age, 25);
  assert.equal(valid.activityDays, 4);
  assert.ok(valid.heightCm > 177 && valid.heightCm < 179);
});
