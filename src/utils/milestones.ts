/**
 * @file src/utils/milestones.ts
 * Pure PR breakthrough ranking, standout lift scoring, trophy tier mapping, and sparkline point builders.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts, src/utils/search.ts
 * - Imported by: src/components/MilestonesTab.tsx, src/components/PinnedFocusLiftsCard.tsx, src/utils/trainingInsights.ts
 * - Tests: src/utils/exerciseMigration.test.ts, src/utils/milestones.test.ts, src/utils/trainingInsights.test.ts
 * - Note: Feeds MilestonesTab, MilestonesInsightsSection, and PinnedFocusLiftsCard.
 * - CLEANUP (internal-only export; keep code, optional un-export): getNormalizedGainScore
 */
import type { ExerciseCategory, Unit, WorkoutLog } from '../types';
import {
  displayWeightNumber,
  formatDurationSeconds,
  formatSetSummary,
  formatWeight,
  getDetailedPRRecords,
  type DetailedPRRecord,
  type PRMilestone,
} from './calculations';
import { searchExercises } from './search';

export type TrophyTier = 'gold' | 'silver' | 'bronze';
export type MilestoneSortMode = 'recent' | 'gain' | 'count' | 'heaviest';

export interface MilestoneBreakthrough {
  id: string;
  exerciseId: string;
  exerciseName: string;
  category: ExerciseCategory;
  date: string;
  stepNumber: number;
  isImprovement: boolean;
  isTimed: boolean;
  isRepsOnly: boolean;
  valueLabel: string;
  previousLabel: string | null;
  deltaLabel: string;
  tier: TrophyTier;
}

export interface TrophyWallSummary {
  totalLiftsTracked: number;
  totalPRsBroken: number;
  totalMilestonesLogged: number;
  totalSessionsTracked: number;
  tierCounts: Record<TrophyTier, number>;
  heaviestLift: DetailedPRRecord | null;
  latestBreakthrough: MilestoneBreakthrough | null;
  mostImproved: DetailedPRRecord | null;
  mostConquered: DetailedPRRecord | null;
  crownTrophies: Array<{
    role: string;
    record: DetailedPRRecord;
    tier: TrophyTier;
    headlineValue: string;
    startValue: string;
    deltaLabel: string;
    journeyText: string;
  }>;
}

export interface SparklinePoint {
  date: string;
  rawValue: number;
  normX: number;
  normY: number;
  isPR: boolean;
  label: string;
}

export function getTrophyTier(record: Pick<DetailedPRRecord, 'prCount'>): TrophyTier {
  if (record.prCount >= 3) return 'gold';
  if (record.prCount >= 2) return 'silver';
  return 'bronze';
}

/**
 * Consistent human-readable count of personal records beaten for a lift.
 * Distinguishes the initial benchmark (prCount === 1) from actual PR breakthroughs.
 */
export function formatPRCountLabel(prCount: number): string {
  const broken = Math.max(0, prCount - 1);
  if (broken === 0) return 'Benchmark';
  return `${broken} ${broken === 1 ? 'PR broken' : 'PRs broken'}`;
}

export function formatMilestoneMark(
  mark: Pick<PRMilestone, 'weightKg' | 'weightType' | 'reps'>,
  isTimed: boolean,
  isRepsOnly: boolean,
  unit: Unit
): string {
  const mode = isTimed ? 'timed' : isRepsOnly ? 'reps' : 'weighted';
  return formatSetSummary(mark, unit, mode);
}

export function formatStepDelta(
  prev: Pick<PRMilestone, 'weightKg' | 'reps'> | null,
  curr: Pick<PRMilestone, 'weightKg' | 'reps'>,
  isTimed: boolean,
  isRepsOnly: boolean,
  unit: Unit
): string {
  if (!prev) return 'Starting mark';

  if (isTimed) {
    const diffSec = Math.round(curr.reps - prev.reps);
    if (diffSec > 0) return `+${formatDurationSeconds(diffSec)}`;
    const diffW = Math.round((curr.weightKg - prev.weightKg) * 10) / 10;
    if (diffW > 0) return `+${formatWeight(diffW, unit)}`;
    return 'New best';
  }

  const diffKg = Math.round((curr.weightKg - prev.weightKg) * 10) / 10;
  const diffReps = curr.reps - prev.reps;

  if (!isRepsOnly && diffKg > 0) {
    const shownWeight = displayWeightNumber(diffKg, unit);
    return `+${shownWeight} ${unit}`;
  }
  if (diffReps > 0) {
    return `+${diffReps} ${diffReps === 1 ? 'rep' : 'reps'}`;
  }
  return 'New best';
}

export function formatTotalGainLabel(record: DetailedPRRecord, unit: Unit): string {
  if (record.prCount <= 1) return 'First mark';
  return formatStepDelta(
    { weightKg: record.firstWeightKg, reps: record.firstReps },
    { weightKg: record.weightKg, reps: record.reps },
    record.isTimed,
    record.isRepsOnly,
    unit
  );
}

export function getNormalizedGainScore(record: DetailedPRRecord): number {
  if (record.prCount <= 1) return 0;
  if (record.isTimed) {
    return Math.max(0, record.repsGain) * 0.4 + Math.max(0, record.weightGainKg) * 2;
  }
  if (record.isRepsOnly || record.weightGainKg <= 0) {
    return Math.max(0, record.repsGain) * 1.2;
  }
  return record.weightGainKg * 2 + Math.max(0, record.repsGain) * 0.35;
}

/**
 * Builds normalized coordinates (0..1) from real logged session points for inline SVG sparklines.
 */
export function buildSparklineSeries(record: DetailedPRRecord, unit: Unit): SparklinePoint[] {
  const pts = record.sessionPoints || [];
  if (pts.length === 0) return [];

  const values = pts.map((p) => {
    if (record.isTimed) return p.reps;
    if (record.isRepsOnly) return p.reps;
    return p.est1RmKg ?? p.weightKg;
  });

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;

  return pts.map((p, idx) => {
    const rawValue = values[idx];
    const normX = pts.length === 1 ? 0.5 : idx / (pts.length - 1);
    const normY = span > 0 ? (rawValue - minVal) / span : 0.6;
    return {
      date: p.date,
      rawValue,
      normX,
      normY,
      isPR: p.isPR,
      label: formatMilestoneMark(p, record.isTimed, record.isRepsOnly, unit),
    };
  });
}

export function buildBreakthroughFeed(
  records: DetailedPRRecord[],
  unit: Unit
): MilestoneBreakthrough[] {
  const items: MilestoneBreakthrough[] = [];

  for (const r of records) {
    const tier = getTrophyTier(r);
    for (let i = 0; i < r.history.length; i++) {
      const curr = r.history[i];
      const prev = i > 0 ? r.history[i - 1] : null;
      items.push({
        id: `${r.exerciseId}_${curr.date}_${i}`,
        exerciseId: r.exerciseId,
        exerciseName: r.name,
        category: r.category as ExerciseCategory,
        date: curr.date,
        stepNumber: i + 1,
        isImprovement: i > 0,
        isTimed: r.isTimed,
        isRepsOnly: r.isRepsOnly,
        valueLabel: formatMilestoneMark(curr, r.isTimed, r.isRepsOnly, unit),
        previousLabel: prev ? formatMilestoneMark(prev, r.isTimed, r.isRepsOnly, unit) : null,
        deltaLabel: formatStepDelta(prev, curr, r.isTimed, r.isRepsOnly, unit),
        tier,
      });
    }
  }

  return items.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Number(b.isImprovement) - Number(a.isImprovement) ||
      b.stepNumber - a.stepNumber ||
      a.exerciseName.localeCompare(b.exerciseName)
  );
}

export function buildTrophyWallData(
  workoutsByDate: Record<string, WorkoutLog>,
  unit: Unit
): {
  records: DetailedPRRecord[];
  breakthroughs: MilestoneBreakthrough[];
  summary: TrophyWallSummary;
  availableCategories: ExerciseCategory[];
} {
  const records = getDetailedPRRecords(workoutsByDate);
  const breakthroughs = buildBreakthroughFeed(records, unit);

  const totalPRsBroken = records.reduce((sum, r) => sum + Math.max(0, r.prCount - 1), 0);
  const totalMilestonesLogged = breakthroughs.length;
  const totalSessionsTracked = records.reduce((sum, r) => sum + r.sessionsCount, 0);

  const tierCounts: Record<TrophyTier, number> = { gold: 0, silver: 0, bronze: 0 };
  for (const r of records) {
    tierCounts[getTrophyTier(r)] += 1;
  }

  const weightedRecords = records.filter((r) => !r.isTimed && !r.isRepsOnly && r.weightKg > 0);
  const heaviestLift =
    [...weightedRecords].sort(
      (a, b) =>
        b.weightKg - a.weightKg ||
        (b.est1RmKg ?? 0) - (a.est1RmKg ?? 0) ||
        b.reps - a.reps ||
        b.date.localeCompare(a.date)
    )[0] ?? null;

  const actualImprovements = breakthroughs.filter((b) => b.isImprovement);
  const latestBreakthrough = actualImprovements[0] ?? breakthroughs[0] ?? null;

  const sortedByGain = [...records].sort(
    (a, b) =>
      getNormalizedGainScore(b) - getNormalizedGainScore(a) ||
      b.prCount - a.prCount ||
      b.date.localeCompare(a.date)
  );
  const mostImproved =
    sortedByGain.find((r) => getNormalizedGainScore(r) > 0) ?? sortedByGain[0] ?? null;

  const sortedByCount = [...records].sort(
    (a, b) => b.prCount - a.prCount || b.sessionsCount - a.sessionsCount || b.date.localeCompare(a.date)
  );
  const mostConquered = sortedByCount[0] ?? null;

  // Curate up to 3 distinct Standout Lifts with honest, non-duplicate role labels
  const crownTrophies: TrophyWallSummary['crownTrophies'] = [];
  const usedIds = new Set<string>();

  const pushCrown = (role: string, rec: DetailedPRRecord | null) => {
    if (!rec || usedIds.has(rec.exerciseId)) return;
    usedIds.add(rec.exerciseId);
    const headlineValue = formatMilestoneMark(rec, rec.isTimed, rec.isRepsOnly, unit);
    const startValue = formatMilestoneMark(
      {
        weightKg: rec.firstWeightKg,
        weightType: rec.history[0]?.weightType ?? rec.weightType,
        reps: rec.firstReps,
      },
      rec.isTimed,
      rec.isRepsOnly,
      unit
    );
    const gainText = formatTotalGainLabel(rec, unit);
    const journeyText =
      rec.prCount > 1
        ? `From ${startValue} · ${gainText}`
        : rec.sessionsCount > 1
        ? `${rec.sessionsCount} sessions logged`
        : 'First benchmark set';

    crownTrophies.push({
      role,
      record: rec,
      tier: getTrophyTier(rec),
      headlineValue,
      startValue,
      deltaLabel: gainText,
      journeyText,
    });
  };

  // 1. Latest PR broken (or latest benchmark if none beaten yet)
  if (latestBreakthrough) {
    const latestRec = records.find((r) => r.exerciseId === latestBreakthrough.exerciseId) ?? null;
    pushCrown(latestBreakthrough.isImprovement ? 'Latest PR' : 'Latest benchmark', latestRec);
  }

  // 2. Biggest climb — pick the highest-gaining lift not already showcased
  const nextBiggestClimber =
    sortedByGain.find((r) => !usedIds.has(r.exerciseId) && getNormalizedGainScore(r) > 0) ?? null;
  if (nextBiggestClimber) {
    pushCrown('Biggest climb', nextBiggestClimber);
  }

  // 3. Most PRs beaten (only if genuinely broken at least once), else Most logged
  const nextMostConquered =
    sortedByCount.find((r) => !usedIds.has(r.exerciseId) && r.prCount >= 2) ?? null;
  if (nextMostConquered) {
    pushCrown('Most PRs beaten', nextMostConquered);
  } else {
    const nextMostLogged =
      [...records]
        .sort((a, b) => b.sessionsCount - a.sessionsCount || b.date.localeCompare(a.date))
        .find((r) => !usedIds.has(r.exerciseId) && r.sessionsCount >= 2) ?? null;
    if (nextMostLogged) {
      pushCrown('Most logged', nextMostLogged);
    }
  }

  // Fill remaining shelf slots (up to 3) with distinct top benchmarks
  for (const r of records) {
    if (crownTrophies.length >= 3) break;
    pushCrown(r.prCount > 1 ? 'Top record' : 'Benchmark', r);
  }

  const categoryOrder: ExerciseCategory[] = [
    'Chest',
    'Back',
    'Shoulders',
    'Legs',
    'Biceps',
    'Triceps',
    'Forearms',
    'Core',
    'Cardio',
  ];
  const presentSet = new Set(records.map((r) => r.category as ExerciseCategory));
  const availableCategories = categoryOrder.filter((c) => presentSet.has(c));

  return {
    records,
    breakthroughs,
    availableCategories,
    summary: {
      totalLiftsTracked: records.length,
      totalPRsBroken,
      totalMilestonesLogged,
      totalSessionsTracked,
      tierCounts,
      heaviestLift,
      latestBreakthrough,
      mostImproved,
      mostConquered,
      crownTrophies,
    },
  };
}

export function filterAndSortMilestones(
  records: DetailedPRRecord[],
  category: ExerciseCategory | 'All',
  sortBy: MilestoneSortMode,
  rawQuery = ''
): DetailedPRRecord[] {
  const byCategory =
    category === 'All' ? records : records.filter((r) => r.category === category);

  const trimmed = rawQuery.trim();
  // When searching, rank by search relevance first (so exact/top search match is always #1)
  if (trimmed) {
    return searchExercises(byCategory, trimmed);
  }

  const copy = [...byCategory];
  if (sortBy === 'gain') {
    return copy.sort(
      (a, b) =>
        getNormalizedGainScore(b) - getNormalizedGainScore(a) ||
        b.prCount - a.prCount ||
        b.date.localeCompare(a.date)
    );
  }
  if (sortBy === 'count') {
    return copy.sort(
      (a, b) =>
        b.prCount - a.prCount ||
        getNormalizedGainScore(b) - getNormalizedGainScore(a) ||
        b.date.localeCompare(a.date)
    );
  }
  if (sortBy === 'heaviest') {
    return copy.sort((a, b) => {
      const aStrength = a.isTimed ? 0 : (a.est1RmKg ?? a.weightKg);
      const bStrength = b.isTimed ? 0 : (b.est1RmKg ?? b.weightKg);
      return bStrength - aStrength || b.reps - a.reps || b.date.localeCompare(a.date);
    });
  }
  // Default: 'recent'
  return copy.sort(
    (a, b) => b.date.localeCompare(a.date) || b.prCount - a.prCount || a.name.localeCompare(b.name)
  );
}
