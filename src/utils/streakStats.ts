import type { WorkoutLog } from '../types';
import { addDaysToKey, getWeekDates, hasCompletedWorkout, toLocalDateKey } from './calculations';

export const DEFAULT_WEEKLY_TARGET_DAYS = 5;
export const DEFAULT_STREAK_GRACE_DAYS = 2;

export interface WeeklyStreakEntry {
  mondayKey: string;
  label: string;
  workoutDays: number;
  targetDays: number;
  qualified: boolean;
  isCurrent: boolean;
}

export interface GymStreakStats {
  /** Active workout-day streak (bridges logged rest days and up to graceDays recent unlogged days). */
  dailyStreak: number;
  /** Best historical workout-day streak (bridges logged rest days). */
  bestDailyStreak: number;
  /** Consecutive Mon-Sun weeks with at least weeklyTargetDays distinct completed workout days. */
  weeklyStreak: number;
  /** All-time best weekly streak. */
  bestWeeklyStreak: number;
  /** Distinct days with at least one completed workout in the current Mon-Sun week. */
  thisWeekWorkoutDays: number;
  /** Target workout days per week for a week to count. */
  weeklyTargetDays: number;
  /** Days remaining in the current Mon-Sun week (including today). */
  daysRemainingInWeek: number;
  /** True when this week's 5-day goal is already locked in. */
  thisWeekQualified: boolean;
  /** True when the streak is currently being held alive by the grace buffer due to recent unlogged days. */
  inGrace: boolean;
  /** How many more unlogged days remain before the grace buffer expires (0 when not in grace or expired). */
  graceDaysLeft: number;
  /** Recent unlogged past dates currently covered by the grace buffer (oldest -> newest). */
  graceMissingDates: string[];
  /** Recent unlogged past dates that most recently broke the streak (empty if streak is alive). */
  brokenByDates: string[];
  /** Total distinct days with completed workouts. */
  totalWorkoutDays: number;
  /** Most recent 6 Mon-Sun weeks (newest first) with workout day counts against the weekly goal. */
  recentWeeks: WeeklyStreakEntry[];
}

function getMondayKey(dateKey: string): string {
  return getWeekDates(dateKey)[0];
}

function countDistinctWorkoutDaysInWeek(
  workoutsByDate: Record<string, WorkoutLog>,
  mondayKey: string
): number {
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDaysToKey(mondayKey, i);
    if (hasCompletedWorkout(workoutsByDate[d])) {
      count += 1;
    }
  }
  return count;
}

export function calculateGymStreakStats(
  workoutsByDate: Record<string, WorkoutLog>,
  todayKey: string = toLocalDateKey(),
  options?: {
    weeklyTargetDays?: number;
    graceDays?: number;
  }
): GymStreakStats {
  const weeklyTargetDays = Math.max(1, Math.min(7, options?.weeklyTargetDays ?? DEFAULT_WEEKLY_TARGET_DAYS));
  const graceDays = Math.max(0, Math.min(7, options?.graceDays ?? DEFAULT_STREAK_GRACE_DAYS));

  const allDoneDates = Object.values(workoutsByDate)
    .filter((w) => w && hasCompletedWorkout(w) && w.date <= todayKey)
    .map((w) => w.date)
    .sort();
  const totalWorkoutDays = allDoneDates.length;

  // Weekly stats (current Mon-Sun week)
  const currentWeekDates = getWeekDates(todayKey);
  const currentMonday = currentWeekDates[0];
  const thisWeekWorkoutDays = countDistinctWorkoutDaysInWeek(workoutsByDate, currentMonday);
  const thisWeekQualified = thisWeekWorkoutDays >= weeklyTargetDays;
  const todayIdxInWeek = Math.max(0, currentWeekDates.indexOf(todayKey));
  const daysRemainingInWeek = 7 - todayIdxInWeek;

  // Daily streak with rest-day bridging + grace buffer on recent unlogged past days
  let dailyStreak = 0;
  let inGrace = false;
  let graceDaysLeft = 0;
  const graceMissingDates: string[] = [];
  const brokenByDates: string[] = [];

  const todayEntry = workoutsByDate[todayKey];
  const todayDone = hasCompletedWorkout(todayEntry);
  const todayRest = todayEntry?.status === 'rest';

  if (todayDone) {
    dailyStreak += 1;
  }

  let cursor = addDaysToKey(todayKey, -1);
  let consecutiveUnloggedBeforeFirstDone = 0;
  let seenAnyDoneInRun = todayDone;
  const pendingGraceDates: string[] = [];

  for (let i = 0; i < 450; i++) {
    const entry = workoutsByDate[cursor];
    if (hasCompletedWorkout(entry)) {
      dailyStreak += 1;
      seenAnyDoneInRun = true;
      cursor = addDaysToKey(cursor, -1);
      continue;
    }
    if (entry?.status === 'rest') {
      cursor = addDaysToKey(cursor, -1);
      continue;
    }
    // Unlogged or skipped day
    if (!seenAnyDoneInRun) {
      // Only allow grace buffer for *unlogged* days (explicitly skipped days still break cleanly)
      const isExplicitSkip = entry?.status === 'skipped';
      if (!isExplicitSkip && consecutiveUnloggedBeforeFirstDone < graceDays) {
        consecutiveUnloggedBeforeFirstDone += 1;
        pendingGraceDates.push(cursor);
        cursor = addDaysToKey(cursor, -1);
        continue;
      }
      if (!isExplicitSkip && allDoneDates.length > 0) {
        // Record the recent unlogged dates that caused the break so the user can retroactively mark them as Rest
        let probe = cursor;
        const missed = [...pendingGraceDates];
        for (let k = 0; k < 5; k++) {
          const pEntry = workoutsByDate[probe];
          if (hasCompletedWorkout(pEntry)) {
            brokenByDates.push(...missed.reverse());
            break;
          }
          if (pEntry?.status === 'rest') {
            probe = addDaysToKey(probe, -1);
            continue;
          }
          missed.push(probe);
          probe = addDaysToKey(probe, -1);
        }
      }
      break;
    }
    // Once we've already matched done days in this streak, any older unlogged gap ends the streak
    break;
  }

  if (dailyStreak > 0 && pendingGraceDates.length > 0 && !todayDone && !todayRest) {
    inGrace = true;
    graceMissingDates.push(...pendingGraceDates.reverse());
    graceDaysLeft = Math.max(0, graceDays - graceMissingDates.length + 1);
  } else if (dailyStreak > 0 && pendingGraceDates.length > 0 && todayRest) {
    // Today is rest while previous unlogged day is inside the grace window
    inGrace = true;
    graceMissingDates.push(...pendingGraceDates.reverse());
    graceDaysLeft = Math.max(0, graceDays - graceMissingDates.length + 1);
  }

  // Best historical daily streak (bridges logged rest days)
  let bestDailyStreak = dailyStreak;
  if (allDoneDates.length > 0) {
    let run = 0;
    let cur = allDoneDates[0];
    const last = allDoneDates[allDoneDates.length - 1];
    let guard = 0;
    while (cur <= last && guard < 2000) {
      const entry = workoutsByDate[cur];
      if (hasCompletedWorkout(entry)) {
        run += 1;
        if (run > bestDailyStreak) bestDailyStreak = run;
      } else if (entry?.status !== 'rest') {
        run = 0;
      }
      cur = addDaysToKey(cur, 1);
      guard += 1;
    }
  }

  // Weekly streak (Mon-Sun weeks with >= weeklyTargetDays completed workout days)
  let weeklyStreak = 0;
  let weekCursor = thisWeekQualified ? currentMonday : addDaysToKey(currentMonday, -7);
  for (let i = 0; i < 200; i++) {
    const daysDone = countDistinctWorkoutDaysInWeek(workoutsByDate, weekCursor);
    if (daysDone >= weeklyTargetDays) {
      weeklyStreak += 1;
      weekCursor = addDaysToKey(weekCursor, -7);
    } else {
      break;
    }
  }

  // Best historical weekly streak
  let bestWeeklyStreak = weeklyStreak;
  if (allDoneDates.length > 0) {
    const firstMonday = getMondayKey(allDoneDates[0]);
    const lastMonday = currentMonday;
    let wCur = firstMonday;
    let wRun = 0;
    let guard = 0;
    while (wCur <= lastMonday && guard < 500) {
      const daysDone = countDistinctWorkoutDaysInWeek(workoutsByDate, wCur);
      if (daysDone >= weeklyTargetDays) {
        wRun += 1;
        if (wRun > bestWeeklyStreak) bestWeeklyStreak = wRun;
      } else {
        wRun = 0;
      }
      wCur = addDaysToKey(wCur, 7);
      guard += 1;
    }
  }

  // Recent 6 Mon-Sun weeks list (newest first) for week-wise history
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const formatShortDate = (key: string) => {
    const [, m, d] = key.split('-').map(Number);
    return `${MONTH_SHORT[(m || 1) - 1]} ${d}`;
  };
  const recentWeeks: WeeklyStreakEntry[] = [];
  for (let i = 0; i < 6; i++) {
    const mondayKey = addDaysToKey(currentMonday, -7 * i);
    const sundayKey = addDaysToKey(mondayKey, 6);
    const workoutDays = countDistinctWorkoutDaysInWeek(workoutsByDate, mondayKey);
    recentWeeks.push({
      mondayKey,
      label: i === 0 ? 'This week' : `${formatShortDate(mondayKey)} – ${formatShortDate(sundayKey)}`,
      workoutDays,
      targetDays: weeklyTargetDays,
      qualified: workoutDays >= weeklyTargetDays,
      isCurrent: i === 0,
    });
  }

  return {
    dailyStreak,
    bestDailyStreak,
    weeklyStreak,
    bestWeeklyStreak,
    thisWeekWorkoutDays,
    weeklyTargetDays,
    daysRemainingInWeek,
    thisWeekQualified,
    inGrace,
    graceDaysLeft,
    graceMissingDates,
    brokenByDates,
    totalWorkoutDays,
    recentWeeks,
  };
}
