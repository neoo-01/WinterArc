import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGymStreakStats } from './streakStats';
import type { WorkoutLog } from '../types';

function mk(date: string, status: WorkoutLog['status']): WorkoutLog {
  return {
    date,
    uid: 'u1',
    status,
    templateLabel: status === 'rest' ? 'Rest' : 'Push',
    totalSets: status === 'done' ? 4 : 0,
    totalVolumeKg: status === 'done' ? 800 : 0,
    updatedAt: '2026-12-19T00:00:00Z',
    exercises: [],
  };
}

test('grace buffer holds streak for 2 unlogged days, breaks on day 3, and restores on retroactive rest', () => {
  const base: Record<string, WorkoutLog> = {
    '2026-12-17': mk('2026-12-17', 'done'),
    '2026-12-18': mk('2026-12-18', 'done'),
    '2026-12-19': mk('2026-12-19', 'done'),
  };

  // Next day (Dec 20): normal open day, no grace warning yet
  const on20 = calculateGymStreakStats(base, '2026-12-20');
  assert.equal(on20.dailyStreak, 3);
  assert.equal(on20.inGrace, false);

  // Dec 21: Dec 20 is unlogged -> inside grace buffer
  const on21 = calculateGymStreakStats(base, '2026-12-21');
  assert.equal(on21.dailyStreak, 3);
  assert.equal(on21.inGrace, true);
  assert.deepEqual(on21.graceMissingDates, ['2026-12-20']);

  // Dec 22: Dec 20 & 21 unlogged -> still inside 2-day grace buffer
  const on22 = calculateGymStreakStats(base, '2026-12-22');
  assert.equal(on22.dailyStreak, 3);
  assert.equal(on22.inGrace, true);
  assert.deepEqual(on22.graceMissingDates, ['2026-12-20', '2026-12-21']);

  // Dec 23: 3 past days unlogged -> streak breaks and reports recoverable dates
  const on23 = calculateGymStreakStats(base, '2026-12-23');
  assert.equal(on23.dailyStreak, 0);
  assert.deepEqual(on23.brokenByDates, ['2026-12-20', '2026-12-21', '2026-12-22']);

  // Retroactively marking missed days as Rest restores the streak back to 3!
  const restored = calculateGymStreakStats(
    {
      ...base,
      '2026-12-20': mk('2026-12-20', 'rest'),
      '2026-12-21': mk('2026-12-21', 'rest'),
      '2026-12-22': mk('2026-12-22', 'rest'),
    },
    '2026-12-23'
  );
  assert.equal(restored.dailyStreak, 3);
  assert.equal(restored.inGrace, false);
});

test('weekly streak counts consecutive Mon-Sun weeks with at least 5 workout days', () => {
  const workouts: Record<string, WorkoutLog> = {
    // Week 1: Mon Dec 7 .. Fri Dec 11 (5 days -> qualifies!)
    '2026-12-07': mk('2026-12-07', 'done'),
    '2026-12-08': mk('2026-12-08', 'done'),
    '2026-12-09': mk('2026-12-09', 'done'),
    '2026-12-10': mk('2026-12-10', 'done'),
    '2026-12-11': mk('2026-12-11', 'done'),
    // Week 2: Mon Dec 14 .. Fri Dec 18 (5 days -> qualifies!)
    '2026-12-14': mk('2026-12-14', 'done'),
    '2026-12-15': mk('2026-12-15', 'done'),
    '2026-12-16': mk('2026-12-16', 'done'),
    '2026-12-17': mk('2026-12-17', 'done'),
    '2026-12-18': mk('2026-12-18', 'done'),
  };

  const satStats = calculateGymStreakStats(workouts, '2026-12-19');
  assert.equal(satStats.thisWeekWorkoutDays, 5);
  assert.equal(satStats.thisWeekQualified, true);
  assert.equal(satStats.weeklyStreak, 2);
  assert.equal(satStats.bestWeeklyStreak, 2);
  assert.equal(satStats.recentWeeks.length, 6);
  assert.equal(satStats.recentWeeks[0].label, 'This week');
  assert.equal(satStats.recentWeeks[0].isCurrent, true);
  assert.equal(satStats.recentWeeks[0].workoutDays, 5);
  assert.equal(satStats.recentWeeks[0].qualified, true);
  assert.equal(satStats.recentWeeks[1].mondayKey, '2026-12-07');
  assert.equal(satStats.recentWeeks[1].label, 'Dec 7 – Dec 13');
  assert.equal(satStats.recentWeeks[1].workoutDays, 5);
  assert.equal(satStats.recentWeeks[1].qualified, true);
  assert.equal(satStats.recentWeeks[2].workoutDays, 0);
  assert.equal(satStats.recentWeeks[2].qualified, false);

  // Removing 1 day from Week 2 means Week 2 no longer qualifies yet, while Week 1 still holds weeklyStreak = 1
  delete workouts['2026-12-18'];
  const partialStats = calculateGymStreakStats(workouts, '2026-12-19');
  assert.equal(partialStats.thisWeekWorkoutDays, 4);
  assert.equal(partialStats.thisWeekQualified, false);
  assert.equal(partialStats.weeklyStreak, 1);
  assert.equal(partialStats.bestWeeklyStreak, 1);
  assert.equal(partialStats.recentWeeks[0].workoutDays, 4);
  assert.equal(partialStats.recentWeeks[0].qualified, false);
});
