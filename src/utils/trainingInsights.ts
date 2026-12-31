/**
 * @file src/utils/trainingInsights.ts
 * Analytics engine computing muscle-group volume (with documented WEEKLY_SET_TARGETS), today-vs-last-time deltas, strength standards, and Month/Year Wrapped summaries (including monthlyCounts & topMuscles).
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts, src/utils/milestones.ts
 * - Imported by: src/components/MilestonesInsightsSection.tsx, src/components/PinnedFocusLiftsCard.tsx, src/components/WorkoutExerciseCard.tsx, src/components/WorkoutSummaryModal.tsx, src/components/WrappedModal.tsx, src/utils/shareCard.ts
 * - Tests: src/utils/trainingInsights.test.ts
 * - Note: Feeds MilestonesInsightsSection, WrappedModal, DashboardTab, WorkoutExerciseCard, and PinnedFocusLiftsCard.
 */
import type {
  ExerciseCategory,
  Sex,
  Unit,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';
import {
  addDaysToKey,
  calculateStageVolumeKg,
  calculateWorkoutSummary,
  displayWeightNumber,
  estimateOneRepMaxKg,
  formatDurationSeconds,
  formatWeight,
  getCompletedWorkoutExercises,
  getDaysInYear,
  getDetailedPRRecords,
  getElapsedDaysInYear,
  getExerciseLogMode,
  getTopSet,
  getWeekDates,
  getWorkoutDisplayName,
  hasCompletedWorkout,
  isTimedExercise,
  parseLocalDateKey,
  resolveEffectiveStageWeightKg,
  toLocalDateKey,
  type DetailedPRRecord,
  type TopSetRecord,
} from './calculations';
import { buildBreakthroughFeed } from './milestones';

export const LIFTING_CATEGORIES: ExerciseCategory[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Legs',
  'Biceps',
  'Triceps',
  'Forearms',
  'Core',
];

// (Removed unused ALL_CATEGORIES export along with computeMuscleRecovery.)

export type VolumePeriod = 'this_week' | 'last_week' | 'avg_4w';

export interface MuscleVolumeExercise {
  exerciseId: string;
  name: string;
  sets: number;
  volumeKg: number;
}

export interface MuscleVolumeEntry {
  category: ExerciseCategory;
  sets: number;
  volumeKg: number;
  targetMin: number;
  targetMax: number;
  status: 'low' | 'optimal' | 'high' | 'none';
  exercises: MuscleVolumeExercise[];
}

export interface WeeklyMuscleVolumeReport {
  period: VolumePeriod;
  label: string;
  rangeLabel: string;
  totalLiftingSets: number;
  groups: MuscleVolumeEntry[];
  cardio: {
    sessions: number;
    sets: number;
    durationMinutes: number;
    distanceKm: number;
    calories: number;
  };
}

/**
 * Weekly working-set target ranges [minSets, maxSets] per muscle group.
 * Based on common hypertrophy volume landmarks (minimum effective to high weekly volume):
 * - Larger compound groups (Chest, Back, Legs): 10–20 sets/week
 * - Shoulders: 8–18 sets/week
 * - Smaller/supporting groups (Biceps, Triceps, Core): 6–16 sets/week
 * - Forearms: 4–12 sets/week
 * - Cardio is tracked separately in sessions/minutes/distance/calories rather than lifting sets.
 * Linked to: computeMuscleGroupVolume() below and rendered by MilestonesInsightsSection.tsx.
 */
const WEEKLY_SET_TARGETS: Record<ExerciseCategory, [number, number]> = {
  Chest: [10, 20],
  Back: [10, 20],
  Shoulders: [8, 18],
  Legs: [10, 20],
  Biceps: [6, 16],
  Triceps: [6, 16],
  Forearms: [4, 12],
  Core: [6, 16],
  Cardio: [2, 5],
};

/**
 * Determines whether a single logged set counts as real work (so empty template rows are ignored).
 * For cardio, any positive duration, distance, calories, or reps counts.
 * For lifting, any positive rep count or drop-set rep count counts as 1 working set.
 */
function isSetLogged(set: WorkoutSet, isCardio: boolean): boolean {
  if (isCardio) {
    return (
      (Number(set.durationMinutes) || 0) > 0 ||
      (Number(set.distanceKm) || 0) > 0 ||
      (Number(set.calories) || 0) > 0 ||
      (Number(set.reps) || 0) > 0
    );
  }
  if ((Number(set.reps) || 0) > 0) return true;
  if (Array.isArray(set.drops)) {
    return set.drops.some((d) => (Number(d.reps) || 0) > 0);
  }
  return false;
}

function getAllLoggedExercises(w: WorkoutLog | undefined): WorkoutExercise[] {
  if (!w || w.status === 'rest' || w.status === 'skipped') return [];
  if (Array.isArray(w.sessions) && w.sessions.length > 0) {
    return w.sessions.flatMap((s) => (s && Array.isArray(s.exercises) ? s.exercises : []));
  }
  return Array.isArray(w.exercises) ? w.exercises : [];
}

function formatShortMonthDay(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Aggregates logged sets and lifting tonnage (weight × reps, including drop sets) per muscle
 * group over one of three windows:
 * - 'this_week': Monday–Sunday week containing referenceDateKey (divisor = 1)
 * - 'last_week': The immediately preceding Monday–Sunday week (divisor = 1)
 * - 'avg_4w': Sum across the last 4 Monday–Sunday weeks divided by 4 (divisor = 4)
 *
 * Important rules:
 * 1. Only primary exercise.category is credited (no fractional secondary-muscle guesswork).
 * 2. Rest and skipped days are ignored. For active days, completed sessions use
 *    getCompletedWorkoutExercises() while in-progress days still include logged exercises.
 * 3. Status compares averaged sets to WEEKLY_SET_TARGETS: 0 => 'none', < min => 'low',
 *    min..max => 'optimal', > max => 'high'.
 * 4. Cardio is accumulated in its own report.cardio bucket so it never inflates lifting sets
 *    or tonnage.
 * Linked to: MilestonesInsightsSection.tsx (Muscle-group volume section) and trainingInsights.test.ts.
 */
export function computeMuscleGroupVolume(
  workoutsByDate: Record<string, WorkoutLog>,
  referenceDateKey: string,
  period: VolumePeriod
): WeeklyMuscleVolumeReport {
  const thisWeek = getWeekDates(referenceDateKey);
  let targetDates: string[] = thisWeek;
  let divisor = 1;
  let label = 'This week';

  if (period === 'last_week') {
    targetDates = getWeekDates(addDaysToKey(referenceDateKey, -7));
    label = 'Last week';
  } else if (period === 'avg_4w') {
    const allDates: string[] = [];
    for (let w = 0; w < 4; w++) {
      allDates.push(...getWeekDates(addDaysToKey(referenceDateKey, -7 * w)));
    }
    targetDates = allDates;
    divisor = 4;
    label = '4-week avg';
  }

  const start = targetDates[0] ?? referenceDateKey;
  const end = targetDates[targetDates.length - 1] ?? referenceDateKey;
  const rangeLabel = `${formatShortMonthDay(start)} – ${formatShortMonthDay(end)}`;

  const groupBuckets = new Map<
    ExerciseCategory,
    { sets: number; volumeKg: number; exMap: Map<string, MuscleVolumeExercise> }
  >();
  for (const cat of LIFTING_CATEGORIES) {
    groupBuckets.set(cat, { sets: 0, volumeKg: 0, exMap: new Map() });
  }

  let cardioSessions = 0;
  let cardioSets = 0;
  let cardioMinutes = 0;
  let cardioDistanceKm = 0;
  let cardioCalories = 0;

  for (const d of targetDates) {
    const w = workoutsByDate[d];
    if (!w || w.status === 'rest' || w.status === 'skipped') continue;
    const exercises = hasCompletedWorkout(w) ? getCompletedWorkoutExercises(w) : getAllLoggedExercises(w);
    let sawCardioThisDay = false;

    for (const ex of exercises) {
      const cat = ex.category as ExerciseCategory;
      const logMode = getExerciseLogMode(ex);
      const isCardio = logMode === 'cardio';
      if (isCardio) {
        let exLogged = false;
        for (const s of ex.sets || []) {
          if (!isSetLogged(s, true)) continue;
          exLogged = true;
          cardioSets += 1;
          cardioMinutes += Math.max(0, Number(s.durationMinutes) || 0);
          cardioDistanceKm += Math.max(0, Number(s.distanceKm) || 0);
          cardioCalories += Math.max(0, Number(s.calories) || 0);
        }
        if (exLogged) sawCardioThisDay = true;
        continue;
      }

      const bucket = groupBuckets.get(cat);
      if (!bucket) continue;
      let exSets = 0;
      let exVol = 0;
      for (const s of ex.sets || []) {
        if (!isSetLogged(s, false)) continue;
        exSets += 1;
        // Uses calculateStageVolumeKg so timed holds (where reps = seconds) add 0 lifting volume
        // and plate-loaded stages with missing weightKg recover perSideKg * 2 + barWeightKg.
        exVol += calculateStageVolumeKg(s, logMode);
        if (Array.isArray(s.drops)) {
          for (const drop of s.drops) {
            exVol += calculateStageVolumeKg(drop, logMode);
          }
        }
      }
      if (exSets === 0) continue;
      bucket.sets += exSets;
      bucket.volumeKg += exVol;
      const existing = bucket.exMap.get(ex.exerciseId);
      if (existing) {
        existing.sets += exSets;
        existing.volumeKg += exVol;
      } else {
        bucket.exMap.set(ex.exerciseId, {
          exerciseId: ex.exerciseId,
          name: ex.name,
          sets: exSets,
          volumeKg: exVol,
        });
      }
    }

    if (sawCardioThisDay) cardioSessions += 1;
  }

  const groups: MuscleVolumeEntry[] = LIFTING_CATEGORIES.map((cat) => {
    const b = groupBuckets.get(cat)!;
    const avgSets = Math.round((b.sets / divisor) * 10) / 10;
    const avgVol = Math.round((b.volumeKg / divisor) * 10) / 10;
    const [targetMin, targetMax] = WEEKLY_SET_TARGETS[cat];
    const status: MuscleVolumeEntry['status'] =
      avgSets <= 0 ? 'none' : avgSets < targetMin ? 'low' : avgSets > targetMax ? 'high' : 'optimal';
    const exercises = Array.from(b.exMap.values())
      .map((item) => ({
        ...item,
        sets: Math.round((item.sets / divisor) * 10) / 10,
        volumeKg: Math.round((item.volumeKg / divisor) * 10) / 10,
      }))
      .sort((a, b2) => b2.sets - a.sets || a.name.localeCompare(b2.name));

    return {
      category: cat,
      sets: avgSets,
      volumeKg: avgVol,
      targetMin,
      targetMax,
      status,
      exercises,
    };
  });

  const totalLiftingSets = Math.round(groups.reduce((s, g) => s + g.sets, 0) * 10) / 10;

  return {
    period,
    label,
    rangeLabel,
    totalLiftingSets,
    groups,
    cardio: {
      sessions: Math.round((cardioSessions / divisor) * 10) / 10,
      sets: Math.round((cardioSets / divisor) * 10) / 10,
      durationMinutes: Math.round((cardioMinutes / divisor) * 10) / 10,
      distanceKm: Math.round((cardioDistanceKm / divisor) * 100) / 100,
      calories: Math.round(cardioCalories / divisor),
    },
  };
}

// (Removed computeMuscleRecovery & computeSplitConsistency — their Consistency tab sections were intentionally removed.)

export interface ExerciseDeltaBadge {
  direction: 'up' | 'down' | 'same';
  label: string;
}

export function computeExerciseProgressionDelta(
  ex: WorkoutExercise,
  lastTime: TopSetRecord | null,
  unit: Unit
): ExerciseDeltaBadge | null {
  if (!lastTime) return null;
  const logMode = getExerciseLogMode(ex);
  if (logMode === 'cardio') return null;

  const validSets = (ex.sets || []).filter((s) => s.reps > 0);
  if (validSets.length === 0) return null;

  const timed = logMode === 'timed' || isTimedExercise(ex);
  let curTop: Pick<WorkoutSet, 'weightKg' | 'reps' | 'weightType'> | null = null;
  if (timed) {
    curTop = validSets.reduce((best, s) =>
      s.reps > best.reps || (s.reps === best.reps && s.weightKg > best.weightKg) ? s : best
    );
  } else {
    curTop = getTopSet(validSets);
  }
  if (!curTop) return null;

  if (timed) {
    const diffSec = Math.round(curTop.reps - lastTime.reps);
    if (diffSec > 0) return { direction: 'up', label: `+${formatDurationSeconds(diffSec)}` };
    if (diffSec < 0) return { direction: 'down', label: `-${formatDurationSeconds(Math.abs(diffSec))}` };
    const diffKg = Math.round((curTop.weightKg - lastTime.weightKg) * 10) / 10;
    if (diffKg > 0) return { direction: 'up', label: `+${displayWeightNumber(diffKg, unit)} ${unit}` };
    if (diffKg < 0) return { direction: 'down', label: `-${displayWeightNumber(Math.abs(diffKg), unit)} ${unit}` };
    return { direction: 'same', label: '= Matched' };
  }

  const diffKg = Math.round((curTop.weightKg - lastTime.weightKg) * 10) / 10;
  const diffReps = Math.round(curTop.reps - lastTime.reps);

  if (logMode === 'reps' || (curTop.weightKg <= 0 && lastTime.weightKg <= 0)) {
    if (diffReps > 0) return { direction: 'up', label: `+${diffReps} ${diffReps === 1 ? 'rep' : 'reps'}` };
    if (diffReps < 0) return { direction: 'down', label: `${diffReps} ${diffReps === -1 ? 'rep' : 'reps'}` };
    return { direction: 'same', label: '= Matched' };
  }

  if (diffKg > 0) return { direction: 'up', label: `+${displayWeightNumber(diffKg, unit)} ${unit}` };
  if (diffKg < 0) return { direction: 'down', label: `-${displayWeightNumber(Math.abs(diffKg), unit)} ${unit}` };
  if (diffReps > 0) return { direction: 'up', label: `+${diffReps} ${diffReps === 1 ? 'rep' : 'reps'}` };
  if (diffReps < 0) return { direction: 'down', label: `${diffReps} ${diffReps === -1 ? 'rep' : 'reps'}` };
  return { direction: 'same', label: '= Matched' };
}

export interface WorkoutComparisonLift {
  exerciseId: string;
  name: string;
  direction: 'up' | 'down' | 'same' | 'new';
  todayLabel: string;
  prevLabel: string | null;
  deltaLabel: string;
}

export interface WorkoutComparisonReport {
  previousDate: string;
  previousTitle: string;
  setsDelta: number;
  volumeDeltaKg: number;
  volumePctDelta: number | null;
  progressedCount: number;
  matchedCount: number;
  droppedCount: number;
  lifts: WorkoutComparisonLift[];
}

function normalizeLabel(label: string): string {
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function computeWorkoutComparison(params: {
  currentDateKey: string;
  currentTitle: string;
  currentExercises: WorkoutExercise[];
  workoutsByDate: Record<string, WorkoutLog>;
  unit: Unit;
}): WorkoutComparisonReport | null {
  const { currentDateKey, currentTitle, currentExercises, workoutsByDate, unit } = params;
  const targetLabel = normalizeLabel(currentTitle);
  const currentCats = new Set(currentExercises.map((e) => e.category));

  const candidates = Object.values(workoutsByDate)
    .filter((w) => w && w.date < currentDateKey && hasCompletedWorkout(w))
    .sort((a, b) => b.date.localeCompare(a.date));

  let matched: WorkoutLog | null = null;
  if (targetLabel && targetLabel !== 'workout') {
    matched =
      candidates.find((w) => normalizeLabel(getWorkoutDisplayName(w)) === targetLabel) ?? null;
  }
  if (!matched && currentCats.size > 0) {
    matched =
      candidates.find((w) => {
        const prevEx = getCompletedWorkoutExercises(w);
        const overlap = prevEx.filter((e) => currentCats.has(e.category)).length;
        return overlap >= Math.max(1, Math.ceil(prevEx.length / 2));
      }) ?? null;
  }
  if (!matched) return null;

  const prevExercises = getCompletedWorkoutExercises(matched);
  const curSummary = calculateWorkoutSummary(currentExercises);
  const prevSummary = calculateWorkoutSummary(prevExercises);
  const setsDelta = curSummary.totalSets - prevSummary.totalSets;
  // Keep 2-decimal precision for volume delta to stay aligned with calculateWorkoutSummary.
  const volumeDeltaKg = Math.round((curSummary.totalVolumeKg - prevSummary.totalVolumeKg) * 100) / 100;
  const volumePctDelta =
    prevSummary.totalVolumeKg > 0
      ? Math.round(((curSummary.totalVolumeKg - prevSummary.totalVolumeKg) / prevSummary.totalVolumeKg) * 100)
      : null;

  const prevByEx = new Map<string, WorkoutExercise>();
  for (const pe of prevExercises) {
    if (!prevByEx.has(pe.exerciseId)) prevByEx.set(pe.exerciseId, pe);
  }

  let progressedCount = 0;
  let matchedCount = 0;
  let droppedCount = 0;
  const lifts: WorkoutComparisonLift[] = [];

  for (const ex of currentExercises) {
    const mode = getExerciseLogMode(ex);
    if (mode === 'cardio') continue;
    const curValid = (ex.sets || []).filter((s) => s.reps > 0);
    if (curValid.length === 0) continue;
    const timed = mode === 'timed' || isTimedExercise(ex);
    const curTop = timed
      ? curValid.reduce((b, s) => (s.reps > b.reps ? s : b))
      : getTopSet(curValid);
    if (!curTop) continue;

    const todayLabel = timed
      ? formatDurationSeconds(curTop.reps)
      : curTop.weightKg > 0
      ? `${formatWeight(curTop.weightKg, unit)} × ${curTop.reps}`
      : `${curTop.reps} reps`;

    const prevEx = prevByEx.get(ex.exerciseId);
    const prevValid = prevEx ? (prevEx.sets || []).filter((s) => s.reps > 0) : [];
    const prevTop =
      prevValid.length > 0
        ? timed
          ? prevValid.reduce((b, s) => (s.reps > b.reps ? s : b))
          : getTopSet(prevValid)
        : null;

    if (!prevTop) {
      lifts.push({
        exerciseId: ex.exerciseId,
        name: ex.name,
        direction: 'new',
        todayLabel,
        prevLabel: null,
        deltaLabel: 'New',
      });
      continue;
    }

    const prevLabel = timed
      ? formatDurationSeconds(prevTop.reps)
      : prevTop.weightKg > 0
      ? `${formatWeight(prevTop.weightKg, unit)} × ${prevTop.reps}`
      : `${prevTop.reps} reps`;

    const badge = computeExerciseProgressionDelta(
      ex,
      {
        date: matched.date,
        weightType: prevTop.weightType,
        weightKg: prevTop.weightKg,
        reps: prevTop.reps,
      },
      unit
    );
    const direction = badge?.direction ?? 'same';
    if (direction === 'up') progressedCount += 1;
    else if (direction === 'down') droppedCount += 1;
    else matchedCount += 1;

    lifts.push({
      exerciseId: ex.exerciseId,
      name: ex.name,
      direction,
      todayLabel,
      prevLabel,
      deltaLabel: badge?.label ?? '= Matched',
    });
  }

  return {
    previousDate: matched.date,
    previousTitle: getWorkoutDisplayName(matched),
    setsDelta,
    volumeDeltaKg,
    volumePctDelta,
    progressedCount,
    matchedCount,
    droppedCount,
    lifts,
  };
}

/** Tracks a single PR breakthrough inside Wrapped (best/latest unique lifts). */
export interface WrappedPRHighlight {
  exerciseId: string;
  exerciseName: string;
  category: string;
  valueLabel: string;
  deltaLabel: string;
  date: string;
}

/** Tracks how a muscle group's standout exercise grew from the period's first logged session to its best set. */
export interface WrappedMuscleGrowthItem {
  category: string;
  exerciseId: string;
  exerciseName: string;
  startDate: string;
  /** Short month name of the earliest logged session (e.g. "Aug"), clarifying that it reflects logged history. */
  startMonthLabel: string;
  bestDate: string;
  startLabel: string;
  bestLabel: string;
  deltaLabel: string;
  startWeightKg: number;
  bestWeightKg: number;
  weightGainKg: number;
  repsGain: number;
  isTimed: boolean;
  isRepsOnly: boolean;
  sessionsCount: number;
}

export interface WrappedSummary {
  scope: 'month' | 'year';
  periodKey: string;
  title: string;
  workoutsCount: number;
  sessionsCount: number;
  totalSets: number;
  totalVolumeKg: number;
  cardioMinutes: number;
  longestStreak: number;
  prsBroken: number;
  topMuscleGroup: string | null;
  topMuscleSets: number;
  topMuscles: Array<{ category: string; sets: number }>;
  monthlyCounts: number[];
  biggestPR: { exerciseName: string; valueLabel: string; deltaLabel: string; date: string } | null;
  /** Up to 5 unique improved lifts/PRs hit during the period (newest breakthrough per exercise). */
  topPRs: WrappedPRHighlight[];
  /** Per-muscle start-to-best strength growth highlights, ordered by largest weight/rep gain. */
  muscleGrowth: WrappedMuscleGrowthItem[];
}

export function computeWrappedSummary(
  workoutsByDate: Record<string, WorkoutLog>,
  scope: 'month' | 'year',
  year: number,
  monthIndex: number,
  unit: Unit
): WrappedSummary {
  const monthPadded = String(monthIndex + 1).padStart(2, '0');
  const periodPrefix = scope === 'month' ? `${year}-${monthPadded}-` : `${year}-`;
  const monthName = new Date(year, monthIndex, 1, 12, 0, 0, 0).toLocaleDateString(undefined, {
    month: 'long',
  });
  const title = scope === 'month' ? `${monthName} ${year}` : `${year} Wrapped`;

  const yearPrefix = `${year}-`;
  const monthlyCounts = Array.from({ length: 12 }, () => 0);
  for (const d of Object.keys(workoutsByDate)) {
    if (!d.startsWith(yearPrefix) || !hasCompletedWorkout(workoutsByDate[d])) continue;
    const m = Number(d.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthlyCounts[m] += 1;
  }

  const datesInPeriod = Object.keys(workoutsByDate)
    .filter((d) => d.startsWith(periodPrefix) && hasCompletedWorkout(workoutsByDate[d]))
    .sort();

  let sessionsCount = 0;
  let totalSets = 0;
  let totalVolumeKg = 0;
  let cardioMinutes = 0;
  const muscleSets = new Map<string, number>();

  for (const d of datesInPeriod) {
    const w = workoutsByDate[d];
    if (Array.isArray(w.sessions) && w.sessions.length > 0) {
      // Guard against null/sparse session entries inside legacy or partial multi-session docs.
      sessionsCount += w.sessions.filter((s) => Boolean(s) && s.status === 'done').length;
    } else {
      sessionsCount += 1;
    }
    const exercises = getCompletedWorkoutExercises(w);
    const summary = calculateWorkoutSummary(exercises);
    totalSets += summary.totalSets;
    totalVolumeKg += summary.totalVolumeKg;

    for (const ex of exercises) {
      if (getExerciseLogMode(ex) === 'cardio') {
        for (const s of ex.sets || []) {
          cardioMinutes += Math.max(0, Number(s.durationMinutes) || 0);
        }
        continue;
      }
      const setsLogged = (ex.sets || []).filter((s) => isSetLogged(s, false)).length;
      if (setsLogged > 0) {
        muscleSets.set(ex.category, (muscleSets.get(ex.category) ?? 0) + setsLogged);
      }
    }
  }

  // Longest streak within the period (rest days bridge without breaking)
  let longestStreak = 0;
  if (datesInPeriod.length > 0) {
    let run = 0;
    let cursor = datesInPeriod[0];
    const last = datesInPeriod[datesInPeriod.length - 1];
    let guard = 0;
    while (cursor <= last && guard < 400) {
      const entry = workoutsByDate[cursor];
      if (hasCompletedWorkout(entry)) {
        run += 1;
        if (run > longestStreak) longestStreak = run;
      } else if (entry?.status !== 'rest') {
        run = 0;
      }
      cursor = addDaysToKey(cursor, 1);
      guard += 1;
    }
  }

  const topMuscles = Array.from(muscleSets.entries())
    .map(([category, sets]) => ({ category, sets }))
    .sort((a, b) => b.sets - a.sets || a.category.localeCompare(b.category))
    .slice(0, 3);
  const topMuscleGroup = topMuscles[0]?.category ?? null;
  const topMuscleSets = topMuscles[0]?.sets ?? 0;

  const records = getDetailedPRRecords(workoutsByDate);
  const breakthroughs = buildBreakthroughFeed(records, unit).filter(
    (b) => b.isImprovement && b.date.startsWith(periodPrefix)
  );
  const topPR = breakthroughs[0] ?? null;

  // Deduplicate breakthroughs by exerciseId so "Best PRs" highlights up to 5 distinct lifts
  // instead of repeating the same exercise multiple times.
  const seenPrIds = new Set<string>();
  const topPRs: WrappedPRHighlight[] = [];
  for (const b of breakthroughs) {
    if (seenPrIds.has(b.exerciseId)) continue;
    seenPrIds.add(b.exerciseId);
    topPRs.push({
      exerciseId: b.exerciseId,
      exerciseName: b.exerciseName,
      category: b.category,
      valueLabel: b.valueLabel,
      deltaLabel: b.deltaLabel,
      date: b.date,
    });
    if (topPRs.length >= 5) break;
  }

  // Track each non-cardio exercise's first logged top set vs peak/best top set inside this period
  // so Wrapped can show "Started at X → Reached Y" growth per muscle group.
  const exercisePeriodProgress = new Map<
    string,
    {
      exerciseId: string;
      exerciseName: string;
      category: string;
      isTimed: boolean;
      isRepsOnly: boolean;
      sessionsCount: number;
      startDate: string;
      startWeightKg: number;
      startReps: number;
      bestDate: string;
      bestWeightKg: number;
      bestReps: number;
    }
  >();

  for (const d of datesInPeriod) {
    const exercises = getCompletedWorkoutExercises(workoutsByDate[d]);
    const dayBestByEx = new Map<
      string,
      {
        exerciseName: string;
        category: string;
        isTimed: boolean;
        isRepsOnly: boolean;
        weightKg: number;
        reps: number;
      }
    >();

    for (const ex of exercises) {
      const logMode = getExerciseLogMode(ex);
      if (logMode === 'cardio') continue;
      const timed = logMode === 'timed' || isTimedExercise(ex);
      const validSets = (ex.sets || []).filter((s) => Number.isFinite(s.reps) && s.reps > 0);
      if (validSets.length === 0) continue;

      let topWeightKg = 0;
      let topReps = 0;
      for (const s of validSets) {
        const wKg = resolveEffectiveStageWeightKg(s);
        const r = Number(s.reps);
        if (topReps === 0) {
          topWeightKg = wKg;
          topReps = r;
        } else if (timed) {
          if (r > topReps || (r === topReps && wKg > topWeightKg)) {
            topWeightKg = wKg;
            topReps = r;
          }
        } else if (wKg > topWeightKg || (wKg === topWeightKg && r > topReps)) {
          topWeightKg = wKg;
          topReps = r;
        }
      }

      const prevDay = dayBestByEx.get(ex.exerciseId);
      const isBetterInDay =
        !prevDay ||
        (timed
          ? topReps > prevDay.reps || (topReps === prevDay.reps && topWeightKg > prevDay.weightKg)
          : topWeightKg > prevDay.weightKg ||
            (topWeightKg === prevDay.weightKg && topReps > prevDay.reps));
      if (isBetterInDay) {
        dayBestByEx.set(ex.exerciseId, {
          exerciseName: ex.name,
          category: ex.category,
          isTimed: timed,
          isRepsOnly: logMode === 'reps',
          weightKg: Math.round(topWeightKg * 100) / 100,
          reps: topReps,
        });
      }
    }

    for (const [exerciseId, dayTop] of dayBestByEx.entries()) {
      const existing = exercisePeriodProgress.get(exerciseId);
      if (!existing) {
        exercisePeriodProgress.set(exerciseId, {
          exerciseId,
          exerciseName: dayTop.exerciseName,
          category: dayTop.category,
          isTimed: dayTop.isTimed,
          isRepsOnly: dayTop.isRepsOnly,
          sessionsCount: 1,
          startDate: d,
          startWeightKg: dayTop.weightKg,
          startReps: dayTop.reps,
          bestDate: d,
          bestWeightKg: dayTop.weightKg,
          bestReps: dayTop.reps,
        });
      } else {
        existing.sessionsCount += 1;
        existing.exerciseName = dayTop.exerciseName;
        existing.category = dayTop.category;
        // Prefer later date on ties so the "end/peak" mark reflects the newest achievement.
        const isBetterOverall = existing.isTimed
          ? dayTop.reps > existing.bestReps ||
            (dayTop.reps === existing.bestReps && dayTop.weightKg >= existing.bestWeightKg)
          : dayTop.weightKg > existing.bestWeightKg ||
            (dayTop.weightKg === existing.bestWeightKg && dayTop.reps >= existing.bestReps);
        if (isBetterOverall) {
          existing.bestDate = d;
          existing.bestWeightKg = dayTop.weightKg;
          existing.bestReps = dayTop.reps;
        }
      }
    }
  }

  // Pick the strongest improved exercise per muscle category (requires >= 2 days & real gain).
  const bestGrowthByMuscle = new Map<string, WrappedMuscleGrowthItem>();
  for (const item of exercisePeriodProgress.values()) {
    if (item.sessionsCount < 2) continue;
    const weightGainKg = Math.round((item.bestWeightKg - item.startWeightKg) * 100) / 100;
    const repsGain = item.bestReps - item.startReps;
    const improved = item.isTimed
      ? repsGain > 0 || (repsGain === 0 && weightGainKg > 0)
      : weightGainKg > 0 || (weightGainKg === 0 && repsGain > 0);
    if (!improved) continue;

    const pureReps = item.isRepsOnly || (!item.isTimed && item.startWeightKg <= 0 && item.bestWeightKg <= 0);
    const startLabel = item.isTimed
      ? formatDurationSeconds(item.startReps)
      : pureReps
      ? `${item.startReps} ${item.startReps === 1 ? 'rep' : 'reps'}`
      : formatWeight(item.startWeightKg, unit);
    const bestLabel = item.isTimed
      ? formatDurationSeconds(item.bestReps)
      : pureReps
      ? `${item.bestReps} ${item.bestReps === 1 ? 'rep' : 'reps'}`
      : formatWeight(item.bestWeightKg, unit);
    const deltaLabel = item.isTimed
      ? repsGain > 0
        ? `+${formatDurationSeconds(repsGain)}`
        : `+${displayWeightNumber(weightGainKg, unit)} ${unit}`
      : !pureReps && weightGainKg > 0
      ? `+${displayWeightNumber(weightGainKg, unit)} ${unit}`
      : `+${repsGain} ${repsGain === 1 ? 'rep' : 'reps'}`;

    const startMonthLabel = parseLocalDateKey(item.startDate).toLocaleDateString(undefined, {
      month: 'short',
    });

    const candidate: WrappedMuscleGrowthItem = {
      category: item.category,
      exerciseId: item.exerciseId,
      exerciseName: item.exerciseName,
      startDate: item.startDate,
      startMonthLabel,
      bestDate: item.bestDate,
      startLabel,
      bestLabel,
      deltaLabel,
      startWeightKg: item.startWeightKg,
      bestWeightKg: item.bestWeightKg,
      weightGainKg: Math.max(0, weightGainKg),
      repsGain,
      isTimed: item.isTimed,
      isRepsOnly: pureReps,
      sessionsCount: item.sessionsCount,
    };

    const currentBest = bestGrowthByMuscle.get(item.category);
    if (!currentBest) {
      bestGrowthByMuscle.set(item.category, candidate);
    } else {
      const candidateBeats =
        candidate.weightGainKg > currentBest.weightGainKg ||
        (candidate.weightGainKg === currentBest.weightGainKg &&
          (candidate.repsGain > currentBest.repsGain ||
            (candidate.repsGain === currentBest.repsGain &&
              candidate.sessionsCount > currentBest.sessionsCount)));
      if (candidateBeats) {
        bestGrowthByMuscle.set(item.category, candidate);
      }
    }
  }

  const muscleGrowth = Array.from(bestGrowthByMuscle.values())
    .sort(
      (a, b) =>
        b.weightGainKg - a.weightGainKg ||
        b.repsGain - a.repsGain ||
        a.category.localeCompare(b.category)
    )
    .slice(0, 6);

  return {
    scope,
    periodKey: scope === 'month' ? `${year}-${monthPadded}` : String(year),
    title,
    workoutsCount: datesInPeriod.length,
    sessionsCount,
    totalSets,
    // Keep 2-decimal precision so Wrapped totals match calculateWorkoutSummary exactly.
    totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
    cardioMinutes: Math.round(cardioMinutes),
    longestStreak,
    prsBroken: breakthroughs.length,
    topMuscleGroup,
    topMuscleSets,
    topMuscles,
    monthlyCounts,
    biggestPR: topPR
      ? {
          exerciseName: topPR.exerciseName,
          valueLabel: topPR.valueLabel,
          deltaLabel: topPR.deltaLabel,
          date: topPR.date,
        }
      : null,
    topPRs,
    muscleGrowth,
  };
}

/**
 * Formats the secondary hero subtitle shared by WrappedModal and ShareCard.
 * - On Year scope: uses Gregorian leap-year length (365/366) for past years and elapsed days
 *   so far for the current year, preventing misleading percentages like "3% of the year active"
 *   in early January or dividing leap years by 365.
 * - On Month scope: renders working-set count with proper singular/plural grammar.
 * Linked to: src/components/WrappedModal.tsx and src/utils/shareCard.ts.
 */
export function formatWrappedPeriodSubtitle(
  wrapped: Pick<WrappedSummary, 'scope' | 'periodKey' | 'workoutsCount' | 'totalSets'>,
  yearOverride?: number,
  todayKey: string = toLocalDateKey()
): string {
  if (wrapped.scope === 'month') {
    const sets = Math.max(0, Math.round(wrapped.totalSets));
    return `${sets} working ${sets === 1 ? 'set' : 'sets'}`;
  }
  const parsedYear = Number(wrapped.periodKey.slice(0, 4));
  const year = Number.isFinite(yearOverride) ? Number(yearOverride) : parsedYear;
  const daysInYear = getDaysInYear(year);
  const elapsed = getElapsedDaysInYear(year, todayKey);
  if (elapsed <= 0) {
    return `0% of the year active`;
  }
  const pct = Math.min(100, Math.round((Math.max(0, wrapped.workoutsCount) / elapsed) * 100));
  return elapsed < daysInYear ? `${pct}% of days so far` : `${pct}% of the year active`;
}

// (Removed buildPRTimelineByMonth — PR timeline section was removed from MilestonesInsightsSection.)

export type StrengthTier = 'Beginner' | 'Novice' | 'Intermediate' | 'Advanced' | 'Elite';

export interface StrengthStandardResult {
  key: 'bench' | 'squat' | 'deadlift' | 'ohp';
  label: string;
  exerciseName: string;
  bestEst1RmKg: number;
  ratio: number;
  tier: StrengthTier;
  nextTier: StrengthTier | null;
  progressPct: number;
  thresholds: number[]; // [Novice, Intermediate, Advanced, Elite] ratios
  date: string;
}

const STANDARD_DEFS: Array<{
  key: StrengthStandardResult['key'];
  label: string;
  pattern: RegExp;
  exclude?: RegExp;
  maleRatios: [number, number, number, number];
  femaleRatios: [number, number, number, number];
}> = [
  {
    key: 'bench',
    label: 'Bench Press',
    pattern: /\b(barbell\s+)?(flat\s+)?bench\s*press(?:es)?\b/i,
    exclude: /\b(incline|decline|dumbbell|db|machine|cable|smith)\b/i,
    maleRatios: [0.75, 1.0, 1.35, 1.75],
    femaleRatios: [0.45, 0.65, 0.9, 1.2],
  },
  {
    key: 'squat',
    label: 'Back Squat',
    pattern: /\b(barbell\s+)?(back\s+)?squats?\b/i,
    exclude: /\b(bulgarian|split|goblet|hack|front|smith|leg press|dumbbell)\b/i,
    maleRatios: [1.0, 1.35, 1.75, 2.25],
    femaleRatios: [0.7, 0.95, 1.25, 1.65],
  },
  {
    key: 'deadlift',
    label: 'Deadlift',
    pattern: /\b(barbell\s+)?(conventional\s+|sumo\s+)?deadlifts?\b/i,
    exclude: /\b(romanian|rdl|stiff|dumbbell|db|cable)\b/i,
    maleRatios: [1.25, 1.6, 2.1, 2.6],
    femaleRatios: [0.85, 1.15, 1.5, 1.9],
  },
  {
    key: 'ohp',
    label: 'Overhead Press',
    pattern: /\b(overhead|military|barbell\s+shoulder)\s*press(?:es)?\b|\bohp\b/i,
    exclude: /\b(dumbbell|db|machine|cable|seated smith)\b/i,
    maleRatios: [0.5, 0.68, 0.9, 1.15],
    femaleRatios: [0.3, 0.42, 0.6, 0.8],
  },
];

export function computeStrengthStandards(
  records: DetailedPRRecord[],
  bodyWeightKg: number,
  sex: Sex = 'male'
): StrengthStandardResult[] {
  const bw = Number.isFinite(bodyWeightKg) && bodyWeightKg >= 25 ? bodyWeightKg : 75;
  const results: StrengthStandardResult[] = [];

  for (const def of STANDARD_DEFS) {
    const candidates = records
      .filter((r) => !r.isTimed && !r.isRepsOnly && r.weightKg > 0)
      .filter((r) => def.pattern.test(r.name) && !(def.exclude && def.exclude.test(r.name)))
      .map((r) => ({
        record: r,
        est: r.est1RmKg ?? estimateOneRepMaxKg(r.weightKg, r.reps) ?? r.weightKg,
      }))
      .sort((a, b) => b.est - a.est);

    if (candidates.length === 0) continue;
    const best = candidates[0];
    const ratio = Math.round((best.est / bw) * 100) / 100;
    const th = sex === 'female' ? def.femaleRatios : def.maleRatios;

    let tier: StrengthTier = 'Beginner';
    let nextTier: StrengthTier | null = 'Novice';
    let progressPct = 0;

    if (ratio >= th[3]) {
      tier = 'Elite';
      nextTier = null;
      progressPct = 100;
    } else if (ratio >= th[2]) {
      tier = 'Advanced';
      nextTier = 'Elite';
      progressPct = Math.round(((ratio - th[2]) / (th[3] - th[2])) * 100);
    } else if (ratio >= th[1]) {
      tier = 'Intermediate';
      nextTier = 'Advanced';
      progressPct = Math.round(((ratio - th[1]) / (th[2] - th[1])) * 100);
    } else if (ratio >= th[0]) {
      tier = 'Novice';
      nextTier = 'Intermediate';
      progressPct = Math.round(((ratio - th[0]) / (th[1] - th[0])) * 100);
    } else {
      tier = 'Beginner';
      nextTier = 'Novice';
      progressPct = Math.round((ratio / th[0]) * 100);
    }

    results.push({
      key: def.key,
      label: def.label,
      exerciseName: best.record.name,
      bestEst1RmKg: Math.round(best.est * 10) / 10,
      ratio,
      tier,
      nextTier,
      progressPct: Math.min(100, Math.max(4, progressPct)),
      thresholds: th,
      date: best.record.date,
    });
  }

  return results;
}

// (Removed searchWorkoutHistory — Workout history section was removed from MilestonesInsightsSection.)

const PINNED_LIFTS_KEY_PREFIX = 'winterarc_pinned_focus_lifts_v1_';
export const MAX_PINNED_FOCUS_LIFTS = 4;

export function readPinnedFocusLifts(uid: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${PINNED_LIFTS_KEY_PREFIX}${uid || 'guest'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.length > 0)
      .slice(0, MAX_PINNED_FOCUS_LIFTS);
  } catch {
    return [];
  }
}

export function writePinnedFocusLifts(uid: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = Array.from(new Set(ids.filter(Boolean))).slice(0, MAX_PINNED_FOCUS_LIFTS);
    window.localStorage.setItem(`${PINNED_LIFTS_KEY_PREFIX}${uid || 'guest'}`, JSON.stringify(clean));
  } catch {
    // Ignore storage errors
  }
}
