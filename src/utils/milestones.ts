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

export type TrophyTier = 'gold' | 'silver' | 'bronze';
export type MilestoneSortMode = 'recent' | 'gain' | 'count';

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
  latestBreakthrough: MilestoneBreakthrough | null;
  mostImproved: DetailedPRRecord | null;
  mostConquered: DetailedPRRecord | null;
  crownTrophies: Array<{
    role: string;
    record: DetailedPRRecord;
    tier: TrophyTier;
    headlineValue: string;
    journeyText: string;
  }>;
}

export function getTrophyTier(record: Pick<DetailedPRRecord, 'prCount'>): TrophyTier {
  if (record.prCount >= 3) return 'gold';
  if (record.prCount >= 2) return 'silver';
  return 'bronze';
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

  // Curate up to 3 distinct Crown Trophies for the Top Shelf
  const crownTrophies: TrophyWallSummary['crownTrophies'] = [];
  const usedIds = new Set<string>();

  const pushCrown = (role: string, rec: DetailedPRRecord | null) => {
    if (!rec || usedIds.has(rec.exerciseId)) return;
    usedIds.add(rec.exerciseId);
    const headlineValue = formatMilestoneMark(rec, rec.isTimed, rec.isRepsOnly, unit);
    const startValue = formatMilestoneMark(
      { weightKg: rec.firstWeightKg, weightType: rec.history[0]?.weightType ?? rec.weightType, reps: rec.firstReps },
      rec.isTimed,
      rec.isRepsOnly,
      unit
    );
    const gainText = formatTotalGainLabel(rec, unit);
    const journeyText =
      rec.prCount > 1
        ? `From ${startValue} · ${gainText}`
        : `First benchmark set`;

    crownTrophies.push({
      role,
      record: rec,
      tier: getTrophyTier(rec),
      headlineValue,
      journeyText,
    });
  };

  if (latestBreakthrough) {
    const latestRec = records.find((r) => r.exerciseId === latestBreakthrough.exerciseId) ?? null;
    pushCrown(latestBreakthrough.isImprovement ? 'Latest PR broken' : 'Latest benchmark', latestRec);
  }
  pushCrown('Biggest climb', mostImproved);
  pushCrown('Most conquered', mostConquered);

  // Fill up to 3 crown slots if distinct records remain
  for (const r of records) {
    if (crownTrophies.length >= 3) break;
    pushCrown('Top record', r);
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
  sortBy: MilestoneSortMode
): DetailedPRRecord[] {
  const filtered =
    category === 'All' ? records : records.filter((r) => r.category === category);

  const copy = [...filtered];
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
  // Default: 'recent'
  return copy.sort(
    (a, b) => b.date.localeCompare(a.date) || b.prCount - a.prCount || a.name.localeCompare(b.name)
  );
}
