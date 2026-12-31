/**
 * @file src/utils/calculations.ts
 * Core math, date-key, unit conversion, TDEE/target suggestion, workout volume/PR, rename-cascade, and streak helper library.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/search.ts
 * - Imported by: src/AuthGateAndShell.tsx, src/components/AuthAndOnboarding.tsx, src/components/BodyTab.tsx, src/components/ConsistencyTab.tsx, src/components/DashboardTab.tsx, src/components/DateBar.tsx, src/components/FoodTab.tsx, src/components/MilestonesInsightsSection.tsx (+20 more)
 * - Tests: src/utils/calculations.test.ts, src/utils/exerciseSwap.test.ts, src/utils/trainingInsights.test.ts, src/utils/workoutSessions.test.ts
 * - Note: Highest fan-in utility (28 prod importers). Local YYYY-MM-DD date keys avoid UTC off-by-one bugs.
 * - Note: getLastTimeForExercise & isSetPR are kept intentionally as reference oracles for calculations.test.ts.
 * - Note: resolveEffectiveStageWeightKg / calculateStageVolumeKg / formatCompactVolume / getDaysInYear / getElapsedDaysInYear are the single source of truth for lifting volume and Wrapped period math across workout totals, analytics, UI, CSV export, and ShareCard.
 */
import type {
  DayKey,
  FoodDayLog,
  Goal,
  Sex,
  SleepLog,
  Unit,
  WaterDayLog,
  WeightInputMode,
  WeightLog,
  WeightType,
  WorkoutDrop,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';

export const MAX_DROPS_PER_SET = 5;

export const KG_TO_LBS = 2.2046226218;

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysToKey(dateKey: string, delta: number): string {
  const dt = parseLocalDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return toLocalDateKey(dt);
}

export function getWeekdayKey(dateKey: string): DayKey {
  const day = parseLocalDateKey(dateKey).getDay(); // 0=Sun..6=Sat
  const map: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[day];
}

export function getWeekDates(dateKey: string): string[] {
  const dt = parseLocalDateKey(dateKey);
  const day = dt.getDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(dt);
  mon.setDate(dt.getDate() + diffToMon);
  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(mon);
    cur.setDate(mon.getDate() + i);
    result.push(toLocalDateKey(cur));
  }
  return result;
}

export function formatDisplayDate(dateKey: string, todayKey: string = toLocalDateKey()): string {
  if (dateKey === todayKey) return 'Today';
  if (dateKey === addDaysToKey(todayKey, -1)) return 'Yesterday';
  if (dateKey === addDaysToKey(todayKey, 1)) return 'Tomorrow';
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function kgToLbs(kg: number): number {
  return Math.round(kg * KG_TO_LBS * 10) / 10;
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / KG_TO_LBS) * 100) / 100;
}

export function displayWeightNumber(kg: number, unit: Unit): number {
  if (unit === 'lbs') {
    return Math.round(kg * KG_TO_LBS * 10) / 10;
  }
  return Math.round(kg * 10) / 10;
}

export function formatWeight(kg: number, unit: Unit): string {
  return `${displayWeightNumber(kg, unit)} ${unit}`;
}

/**
 * Formats large lifting volume figures compactly for Wrapped cards, posters, and summary tiles.
 * - Guards non-finite and negative inputs cleanly to "0 <unit>".
 * - Checks rounded boundaries so 999.9 renders as "1.0k" (never "1,000") and 999,999 renders as "1M" (never "1000.0k").
 * Linked to: src/components/WrappedModal.tsx and src/utils/shareCard.ts.
 */
export function formatCompactVolume(volumeKg: number, unit: Unit): string {
  const safeKg = Number.isFinite(volumeKg) && volumeKg > 0 ? volumeKg : 0;
  const val = displayWeightNumber(safeKg, unit);
  if (Math.round(val) >= 1_000_000 || Number((val / 1000).toFixed(1)) >= 1000) {
    return `${(val / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M ${unit}`;
  }
  if (Math.round(val) >= 1000) {
    return `${(val / 1000).toFixed(1)}k ${unit}`;
  }
  return `${Math.round(val).toLocaleString()} ${unit}`;
}

/**
 * Formats lifting volume for Wrapped cards, story slides, and Wrapped share posters as the full
 * exact number using Indian digit grouping (e.g. 142300 -> "1,42,300 kg", 8480 -> "8,480 kg").
 * Never abbreviates to "k", "lakh", or "cr" per user request.
 * Linked to: src/utils/wrappedStory.ts, src/components/WrappedModal.tsx, src/components/WrappedStoryStage.tsx, and src/utils/shareCard.ts.
 */
export function formatWrappedVolume(volumeKg: number, unit: Unit): string {
  const safeKg = Number.isFinite(volumeKg) && volumeKg > 0 ? volumeKg : 0;
  const rounded = Math.round(displayWeightNumber(safeKg, unit));
  return `${rounded.toLocaleString('en-IN')} ${unit}`;
}

/**
 * Formats the exact integer volume using Indian digit grouping (e.g. 142300 -> "1,42,300 kg").
 * Retained as a semantic alias for formatWrappedVolume() so callers remain crystal clear.
 * Linked to: src/components/WrappedStoryStage.tsx and src/components/WrappedModal.tsx.
 */
export function formatExactVolume(volumeKg: number, unit: Unit): string {
  return formatWrappedVolume(volumeKg, unit);
}


/**
 * Returns 366 for Gregorian leap years and 365 otherwise.
 * Linked to: getElapsedDaysInYear() below and formatWrappedPeriodSubtitle() in src/utils/trainingInsights.ts.
 */
export function getDaysInYear(year: number): number {
  if (!Number.isFinite(year)) return 365;
  const y = Math.trunc(year);
  const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return isLeap ? 366 : 365;
}

/**
 * Returns how many calendar days have elapsed in `year` as of `todayKey` (1-indexed, inclusive of today).
 * Uses Date.UTC so DST transitions never shift the day count by 1.
 * Past years return the full year length (365/366); future years return 0.
 * Linked to: formatWrappedPeriodSubtitle() in src/utils/trainingInsights.ts.
 */
export function getElapsedDaysInYear(
  year: number,
  todayKey: string = toLocalDateKey()
): number {
  const daysInYear = getDaysInYear(year);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayKey)) return daysInYear;
  const todayYear = Number(todayKey.slice(0, 4));
  if (year < todayYear) return daysInYear;
  if (year > todayYear) return 0;
  const startUtc = Date.UTC(year, 0, 1);
  const m = Number(todayKey.slice(5, 7)) - 1;
  const d = Number(todayKey.slice(8, 10));
  const todayUtc = Date.UTC(year, m, d);
  const elapsed = Math.floor((todayUtc - startUtc) / 86_400_000) + 1;
  return Math.min(daysInYear, Math.max(1, elapsed));
}

export type ExerciseLogMode = 'timed' | 'reps' | 'weighted' | 'cardio';

export function isTimedExercise(ex: {
  id?: string;
  exerciseId?: string;
  name?: string;
}): boolean {
  const id = (ex.id || ex.exerciseId || '').toLowerCase();
  if (id === 'plank' || id.includes('plank') || id.includes('wall_sit') || id.includes('dead_hang')) {
    return true;
  }
  const name = ex.name || '';
  return /\b(plank|wall sit|dead hang|hollow hold|l-sit|isometric hold)\b/i.test(name);
}

export function getExerciseLogMode(ex: {
  id?: string;
  exerciseId?: string;
  name?: string;
  category?: string;
  type?: string;
}): ExerciseLogMode {
  if (ex.category === 'Cardio') return 'cardio';
  if (isTimedExercise(ex)) return 'timed';
  if (ex.type === 'Bodyweight') return 'reps';
  if (ex.category === 'Core' && ex.type !== 'Cable' && ex.type !== 'Machine') return 'reps';
  return 'weighted';
}

export function formatCardioPace(
  durationMinutes?: number,
  distanceKm?: number,
  unit: Unit = 'kg'
): string | null {
  const mins = Number(durationMinutes) || 0;
  const km = Number(distanceKm) || 0;
  if (mins <= 0 || km <= 0) return null;
  const dist = unit === 'lbs' ? km * 0.621371 : km;
  const paceMin = mins / dist;
  if (!Number.isFinite(paceMin) || paceMin <= 0 || paceMin > 99) return null;
  const whole = Math.floor(paceMin);
  const secs = Math.round((paceMin - whole) * 60);
  const adjMin = secs === 60 ? whole + 1 : whole;
  const adjSec = secs === 60 ? 0 : secs;
  return `${adjMin}:${String(adjSec).padStart(2, '0')} /${unit === 'lbs' ? 'mi' : 'km'}`;
}

export function formatCardioSetSummary(
  set: Pick<WorkoutSet, 'durationMinutes' | 'distanceKm' | 'incline' | 'calories' | 'reps'>,
  unit: Unit = 'kg'
): string {
  const parts: string[] = [];
  const mins = Number(set.durationMinutes) || 0;
  const km = Number(set.distanceKm) || 0;
  const incline = Number(set.incline) || 0;
  const cals = Number(set.calories) || 0;
  if (mins > 0) parts.push(`${Math.round(mins * 10) / 10} min`);
  if (km > 0) {
    const shownDist = unit === 'lbs' ? Math.round(km * 0.621371 * 100) / 100 : Math.round(km * 100) / 100;
    parts.push(`${shownDist} ${unit === 'lbs' ? 'mi' : 'km'}`);
  }
  const pace = formatCardioPace(mins, km, unit);
  if (pace) parts.push(pace);
  if (incline > 0) parts.push(`${Math.round(incline * 10) / 10}% incl`);
  if (cals > 0) parts.push(`${Math.round(cals)} kcal`);
  if (parts.length === 0 && set.reps > 0) {
    return `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`;
  }
  return parts.length > 0 ? parts.join(' · ') : 'Not logged';
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatSetWeight(
  set: Pick<WorkoutSet, 'weightType' | 'weightKg' | 'loadMode' | 'perSideKg' | 'barWeightKg'>,
  unit: Unit
): string {
  if (set.weightType === 'bodyweight') {
    return set.weightKg > 0 ? `BW + ${formatWeight(set.weightKg, unit)}` : 'Bodyweight';
  }
  if (set.weightKg <= 0) {
    return 'No plates';
  }
  if (set.loadMode === 'plates') {
    const perSide =
      typeof set.perSideKg === 'number' && Number.isFinite(set.perSideKg)
        ? set.perSideKg
        : Math.max(0, (set.weightKg - (set.barWeightKg || 0)) / 2);
    const sideNum = displayWeightNumber(perSide, unit);
    const hasBar = (set.barWeightKg || 0) > 0;
    return `${formatWeight(set.weightKg, unit)} (${sideNum}/side${hasBar ? ' + bar' : ''})`;
  }
  return formatWeight(set.weightKg, unit);
}

export function computeSuggestedDropWeightKg(prevWeightKg: number, unit: Unit): number {
  if (!Number.isFinite(prevWeightKg) || prevWeightKg <= 0) return 0;
  if (unit === 'lbs') {
    const prevLbs = displayWeightNumber(prevWeightKg, 'lbs');
    if (prevLbs <= 5) return 0;
    let droppedLbs = Math.floor((prevLbs * 0.8) / 5) * 5;
    if (droppedLbs >= prevLbs) {
      droppedLbs = Math.max(0, prevLbs - 5);
    }
    return lbsToKg(droppedLbs);
  }
  if (prevWeightKg <= 2.5) return 0;
  let droppedKg = Math.floor((prevWeightKg * 0.8) / 2.5) * 2.5;
  if (droppedKg >= prevWeightKg) {
    droppedKg = Math.max(0, prevWeightKg - 2.5);
  }
  return Math.round(droppedKg * 100) / 100;
}

function formatSingleStageSummary(
  stage: Pick<WorkoutDrop, 'weightType' | 'weightKg' | 'reps' | 'loadMode' | 'perSideKg' | 'barWeightKg'>,
  unit: Unit,
  mode: ExerciseLogMode
): string {
  if (mode === 'timed') {
    const dur = formatDurationSeconds(stage.reps);
    return stage.weightKg > 0 ? `${dur} · +${formatWeight(stage.weightKg, unit)}` : dur;
  }
  if (stage.weightKg <= 0 && (mode === 'reps' || stage.weightType === 'bodyweight')) {
    return `${stage.reps} ${stage.reps === 1 ? 'rep' : 'reps'}`;
  }
  return `${formatSetWeight(stage, unit)} × ${stage.reps}`;
}

export function formatSetSummary(
  set: Pick<
    WorkoutSet,
    | 'weightType'
    | 'weightKg'
    | 'reps'
    | 'drops'
    | 'loadMode'
    | 'perSideKg'
    | 'barWeightKg'
    | 'durationMinutes'
    | 'distanceKm'
    | 'incline'
    | 'calories'
  >,
  unit: Unit,
  modeOrRepsOnly: ExerciseLogMode | boolean = false
): string {
  const mode: ExerciseLogMode =
    typeof modeOrRepsOnly === 'boolean'
      ? modeOrRepsOnly
        ? 'reps'
        : 'weighted'
      : modeOrRepsOnly;

  if (mode === 'cardio') {
    return formatCardioSetSummary(set, unit);
  }

  const base = formatSingleStageSummary(set, unit, mode);
  if (!Array.isArray(set.drops) || set.drops.length === 0) {
    return base;
  }
  const dropParts = set.drops.map((d) => formatSingleStageSummary(d, unit, mode));
  return `${base} → ${dropParts.join(' → ')}`;
}

export function ftInToCm(ft: number, inches: number): number {
  return Math.round(((ft * 12 + inches) * 2.54) * 10) / 10;
}

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalInches = Math.round(cm / 2.54);
  return {
    ft: Math.floor(totalInches / 12),
    inches: totalInches % 12,
  };
}

export function getQuickWeightPresets(unit: Unit): number[] {
  return unit === 'kg'
    ? [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120]
    : [0, 10, 25, 35, 45, 65, 90, 115, 135, 180, 225, 275];
}

export function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function getActivityMultiplier(activityDays: number): number {
  if (activityDays <= 0) return 1.2;
  if (activityDays <= 2) return 1.35;
  if (activityDays <= 4) return 1.45;
  if (activityDays === 5) return 1.5;
  if (activityDays === 6) return 1.55;
  return 1.65;
}

export function calculateSuggestedTargets(params: {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: Sex;
  activityDays: number;
  goal: Goal;
}): { calories: number; protein: number; waterMl: number } {
  const { heightCm, weightKg, age, sex, activityDays, goal } = params;
  const s = sex === 'male' ? 5 : -161;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + s;
  const tdee = bmr * getActivityMultiplier(activityDays);
  const goalDelta = goal === 'muscle_gain' ? 350 : goal === 'fat_loss' ? -400 : 0;
  const calories = Math.max(1000, Math.round((tdee + goalDelta) / 10) * 10);
  const proteinPerKg = goal === 'muscle_gain' ? 2.0 : 1.8;
  const protein = Math.max(40, Math.round(weightKg * proteinPerKg));
  return {
    calories,
    protein,
    waterMl: 3000,
  };
}

export interface PaceResult {
  status: 'ahead' | 'behind' | 'neutral';
  text: string;
  diff: number;
  expected: number;
}

export function calculateDayPace(params: {
  actual: number;
  target: number;
  dateKey: string;
  todayKey: string;
  nowMinutesFromMidnight?: number;
  unitLabel: string;
}): PaceResult {
  const { actual, target, dateKey, todayKey, unitLabel } = params;
  if (dateKey > todayKey) {
    return {
      status: 'neutral',
      text: `${Math.round(target)} ${unitLabel} target`,
      diff: 0,
      expected: target,
    };
  }
  if (dateKey < todayKey) {
    const diff = Math.round(actual - target);
    if (diff >= 0) {
      return {
        status: 'ahead',
        text: diff === 0 ? 'Target met' : `${diff} ${unitLabel} above target`,
        diff,
        expected: target,
      };
    }
    return {
      status: 'behind',
      text: `${Math.abs(diff)} ${unitLabel} short`,
      diff,
      expected: target,
    };
  }

  // Today: day runs 7:00 AM (420 min) to 11:00 PM (1380 min), span = 960 min
  const now = new Date();
  const mins = params.nowMinutesFromMidnight ?? now.getHours() * 60 + now.getMinutes();
  const elapsed = Math.min(1, Math.max(0, (mins - 420) / 960));
  const expected = Math.round(target * elapsed);
  const diff = Math.round(actual - expected);

  if (diff >= 0) {
    return {
      status: 'ahead',
      text: diff === 0 ? 'On pace' : `${diff} ${unitLabel} ahead`,
      diff,
      expected,
    };
  }
  return {
    status: 'behind',
    text: `${Math.abs(diff)} ${unitLabel} behind pace`,
    diff,
    expected,
  };
}

/**
 * Resolves the effective lifting load (in kg) for a single set or drop-set stage.
 * - Sanitizes non-finite or negative `weightKg` to 0.
 * - If a plate-loaded stage has missing/zero `weightKg` while `perSideKg` or `barWeightKg` is positive,
 *   recovers the total load as `min(1000, round2(perSideKg * 2 + barWeightKg))` so plate logs never lose tonnage.
 * - Positive finite `weightKg` is trusted directly so explicit manual edits are never overridden.
 * Linked to: calculateStageVolumeKg(), calculateWorkoutSummary(), exportToCsv(), and computeMuscleGroupVolume().
 */
export function resolveEffectiveStageWeightKg(stage: {
  weightKg?: number;
  loadMode?: WeightInputMode;
  perSideKg?: number;
  barWeightKg?: number;
}): number {
  const rawWeight = Number(stage.weightKg);
  if (Number.isFinite(rawWeight) && rawWeight > 0) {
    return rawWeight;
  }
  if (stage.loadMode === 'plates') {
    const perSideRaw = Number(stage.perSideKg);
    const barRaw = Number(stage.barWeightKg);
    const perSide = Number.isFinite(perSideRaw) && perSideRaw > 0 ? perSideRaw : 0;
    const bar = Number.isFinite(barRaw) && barRaw > 0 ? barRaw : 0;
    if (perSide > 0 || bar > 0) {
      return Math.min(1000, Math.round((perSide * 2 + bar) * 100) / 100);
    }
  }
  return 0;
}

/**
 * Computes lifted volume (weight × reps, in kg) for a single set or drop-set stage.
 * Timed isometric holds (where `reps` stores seconds) and cardio always contribute 0 lifting volume,
 * preventing entries like a +10 kg × 60s plank from inflating volume by 600 kg.
 * Linked to: calculateWorkoutSummary() below and computeMuscleGroupVolume() in src/utils/trainingInsights.ts.
 */
export function calculateStageVolumeKg(
  stage: {
    weightKg?: number;
    reps?: number;
    loadMode?: WeightInputMode;
    perSideKg?: number;
    barWeightKg?: number;
  },
  logMode: ExerciseLogMode
): number {
  if (logMode === 'cardio' || logMode === 'timed') return 0;
  const rawReps = Number(stage.reps);
  const reps = Number.isFinite(rawReps) && rawReps > 0 ? rawReps : 0;
  if (reps <= 0) return 0;
  return resolveEffectiveStageWeightKg(stage) * reps;
}

/**
 * Computes total working sets and lifting volume (kg) for a list of workout exercises.
 * - Cardio and timed holds still count as 1 working set when logged, while contributing 0 lifting volume.
 * - Keeps 2-decimal precision (`Math.round(totalVolumeKg * 100) / 100`) so 1.25 kg plates never drift.
 * Linked to: workoutSessions.ts, workoutSummary.ts, trainingInsights.ts, GymDataContext.tsx, and UI tabs.
 */
export function calculateWorkoutSummary(exercises: WorkoutExercise[]): {
  totalSets: number;
  totalVolumeKg: number;
} {
  let totalSets = 0;
  let totalVolumeKg = 0;
  for (const ex of exercises) {
    const logMode = getExerciseLogMode(ex);
    const isCardio = logMode === 'cardio';
    for (const s of ex.sets || []) {
      const drops = Array.isArray(s.drops) ? s.drops : [];
      const cardioLogged =
        isCardio &&
        ((Number(s.durationMinutes) || 0) > 0 ||
          (Number(s.distanceKm) || 0) > 0 ||
          (Number(s.calories) || 0) > 0);
      const mainReps = Number(s.reps);
      const mainLogged = (Number.isFinite(mainReps) && mainReps > 0) || cardioLogged;
      let anyDropLogged = false;
      if (Number.isFinite(mainReps) && mainReps > 0) {
        totalVolumeKg += calculateStageVolumeKg(s, logMode);
      }
      for (const d of drops) {
        const dropReps = Number(d.reps);
        if (Number.isFinite(dropReps) && dropReps > 0) {
          anyDropLogged = true;
          totalVolumeKg += calculateStageVolumeKg(d, logMode);
        }
      }
      if (mainLogged || anyDropLogged) {
        totalSets += 1;
      }
    }
  }
  return {
    totalSets,
    totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
  };
}

export interface TopSetRecord {
  date: string;
  weightType: WeightType;
  weightKg: number;
  reps: number;
  loadMode?: WeightInputMode;
  perSideKg?: number;
  barWeightKg?: number;
}

export function hasCompletedWorkout(w: WorkoutLog | undefined): boolean {
  if (!w || w.status === 'rest' || w.status === 'skipped') return false;
  if (Array.isArray(w.sessions) && w.sessions.length > 0) {
    return w.sessions.some((s) => Boolean(s) && s.status === 'done');
  }
  return w.status === 'done';
}

export function getCompletedWorkoutExercises(w: WorkoutLog | undefined): WorkoutExercise[] {
  if (!w || w.status === 'rest' || w.status === 'skipped') return [];
  if (Array.isArray(w.sessions) && w.sessions.length > 0) {
    return w.sessions.flatMap((s) =>
      s && s.status === 'done' && Array.isArray(s.exercises) ? s.exercises : []
    );
  }
  return w.status === 'done' && Array.isArray(w.exercises) ? w.exercises : [];
}

export function getTopSet(
  sets: WorkoutSet[]
): Pick<WorkoutSet, 'weightType' | 'weightKg' | 'reps' | 'loadMode' | 'perSideKg' | 'barWeightKg'> | null {
  const valid = sets.filter((s) => s.reps > 0);
  if (valid.length === 0) return null;
  return valid.reduce((best, cur) => {
    if (cur.weightKg > best.weightKg) return cur;
    if (cur.weightKg === best.weightKg && cur.reps > best.reps) return cur;
    return best;
  });
}

function getTopSetForMode(
  sets: WorkoutSet[],
  isTimed: boolean
): Pick<WorkoutSet, 'weightType' | 'weightKg' | 'reps' | 'loadMode' | 'perSideKg' | 'barWeightKg'> | null {
  const valid = sets.filter((s) => s.reps > 0);
  if (valid.length === 0) return null;
  if (isTimed) {
    return valid.reduce((best, cur) => {
      if (cur.reps > best.reps) return cur;
      if (cur.reps === best.reps && cur.weightKg > best.weightKg) return cur;
      return best;
    });
  }
  return getTopSet(valid);
}

export function getLastTimeForExercise(
  exerciseId: string,
  currentDateKey: string,
  workoutsByDate: Record<string, WorkoutLog>
): TopSetRecord | null {
  const dates = Object.keys(workoutsByDate)
    .filter((d) => d < currentDateKey)
    .sort((a, b) => (a > b ? -1 : 1));

  for (const d of dates) {
    const completedExercises = getCompletedWorkoutExercises(workoutsByDate[d]);
    if (completedExercises.length === 0) continue;
    const matchingExercises = completedExercises.filter((e) => e.exerciseId === exerciseId);
    const matchingSets = matchingExercises.flatMap((e) => e.sets);
    if (matchingSets.length === 0) continue;
    const timed = isTimedExercise({ exerciseId, name: matchingExercises[0]?.name });
    const top = getTopSetForMode(matchingSets, timed);
    if (top) {
      const exMode = matchingExercises[0]?.weightInputMode;
      const loadMode = top.loadMode ?? exMode;
      return {
        date: d,
        weightType: top.weightType,
        weightKg: top.weightKg,
        reps: top.reps,
        ...(loadMode ? { loadMode } : {}),
        ...(top.perSideKg !== undefined ? { perSideKg: top.perSideKg } : {}),
        ...(top.barWeightKg !== undefined ? { barWeightKg: top.barWeightKg } : {}),
      };
    }
  }
  return null;
}

export function isSetPR(
  set: WorkoutSet,
  exerciseId: string,
  currentDateKey: string,
  workoutsByDate: Record<string, WorkoutLog>,
  isTimed: boolean = false
): boolean {
  if (set.reps <= 0) return false;
  const currentWorkout = workoutsByDate[currentDateKey];
  if (currentWorkout && (currentWorkout.status === 'rest' || currentWorkout.status === 'skipped')) {
    return false;
  }

  let matchedName = '';
  const allPriorSets: WorkoutSet[] = [];
  for (const d of Object.keys(workoutsByDate)) {
    if (d >= currentDateKey) continue;
    const completedExercises = getCompletedWorkoutExercises(workoutsByDate[d]);
    for (const found of completedExercises) {
      if (found.exerciseId !== exerciseId) continue;
      if (!matchedName && found.name) matchedName = found.name;
      for (const s of found.sets) {
        if (s.reps > 0) {
          allPriorSets.push(s);
        }
      }
    }
  }
  if (allPriorSets.length === 0) return false;

  const timed = isTimed || isTimedExercise({ exerciseId, name: matchedName });
  if (timed) {
    let bestReps = 0;
    let maxWeightAtBestReps = 0;
    for (const s of allPriorSets) {
      if (s.reps > bestReps) {
        bestReps = s.reps;
        maxWeightAtBestReps = s.weightKg;
      } else if (s.reps === bestReps && s.weightKg > maxWeightAtBestReps) {
        maxWeightAtBestReps = s.weightKg;
      }
    }
    return set.reps > bestReps || (set.reps === bestReps && set.weightKg > maxWeightAtBestReps);
  }

  const priorSets = allPriorSets.filter((s) => s.weightType === set.weightType);
  if (priorSets.length === 0) return false;

  const bestWeight = Math.max(...priorSets.map((s) => s.weightKg));
  const bestRepsAtOrAboveWeight = priorSets
    .filter((s) => s.weightKg >= set.weightKg)
    .reduce((max, s) => Math.max(max, s.reps), 0);

  if (set.weightKg > bestWeight) return true;
  if (set.reps > bestRepsAtOrAboveWeight && set.weightKg >= 0) {
    const anyAtWeight = priorSets.some((s) => s.weightKg === set.weightKg);
    if (anyAtWeight || set.weightKg === bestWeight) return true;
  }
  return false;
}

export interface PriorWeightTypeStats {
  bestWeight: number;
  maxRepsByWeight: Map<number, number>;
}

export interface PriorExerciseStats {
  lastTime: TopSetRecord | null;
  lastSets?: WorkoutSet[];
  bestTimedReps: number;
  maxWeightAtBestTimedReps: number;
  byWeightType: Partial<Record<WeightType, PriorWeightTypeStats>>;
}

/**
 * Single-pass index of all completed workouts strictly before `currentDateKey`.
 * Allows O(1) lookup of last-time top set and PR status per exercise without
 * scanning historical workouts on every set edit or render.
 */
export function buildPriorExerciseIndex(
  workoutsByDate: Record<string, WorkoutLog>,
  currentDateKey: string
): Map<string, PriorExerciseStats> {
  const index = new Map<string, PriorExerciseStats>();
  const priorDates = Object.keys(workoutsByDate)
    .filter((d) => d < currentDateKey)
    .sort((a, b) => (a > b ? -1 : 1));

  for (const d of priorDates) {
    const completedExercises = getCompletedWorkoutExercises(workoutsByDate[d]);
    if (completedExercises.length === 0) continue;

    // Collect sets per exercise on this date to compute exact top set for lastTime
    const daySetsByEx = new Map<
      string,
      { name: string; weightInputMode?: WeightInputMode; sets: WorkoutSet[] }
    >();
    for (const ex of completedExercises) {
      if (!ex || !Array.isArray(ex.sets) || ex.sets.length === 0) continue;
      let bucket = daySetsByEx.get(ex.exerciseId);
      if (!bucket) {
        bucket = { name: ex.name || '', weightInputMode: ex.weightInputMode, sets: [] };
        daySetsByEx.set(ex.exerciseId, bucket);
      } else {
        if (!bucket.name && ex.name) bucket.name = ex.name;
        if (!bucket.weightInputMode && ex.weightInputMode) {
          bucket.weightInputMode = ex.weightInputMode;
        }
      }
      for (const s of ex.sets) {
        if (s.reps > 0) {
          bucket.sets.push(s);
        }
      }
    }

    for (const [exerciseId, { name, weightInputMode, sets: validSets }] of daySetsByEx.entries()) {
      if (validSets.length === 0) continue;
      let stats = index.get(exerciseId);
      if (!stats) {
        stats = {
          lastTime: null,
          bestTimedReps: 0,
          maxWeightAtBestTimedReps: 0,
          byWeightType: {},
        };
        index.set(exerciseId, stats);
      }

      if (stats.lastTime === null) {
        const timed = isTimedExercise({ exerciseId, name });
        const top = getTopSetForMode(validSets, timed);
        if (top) {
          const loadMode = top.loadMode ?? weightInputMode;
          stats.lastTime = {
            date: d,
            weightType: top.weightType,
            weightKg: top.weightKg,
            reps: top.reps,
            ...(loadMode ? { loadMode } : {}),
            ...(top.perSideKg !== undefined ? { perSideKg: top.perSideKg } : {}),
            ...(top.barWeightKg !== undefined ? { barWeightKg: top.barWeightKg } : {}),
          };
          stats.lastSets = validSets.map((s) => ({
            ...s,
            ...(s.loadMode ? { loadMode: s.loadMode } : weightInputMode ? { loadMode: weightInputMode } : {}),
          }));
        }
      }

      for (const s of validSets) {
        if (s.reps > stats.bestTimedReps) {
          stats.bestTimedReps = s.reps;
          stats.maxWeightAtBestTimedReps = s.weightKg;
        } else if (s.reps === stats.bestTimedReps && s.weightKg > stats.maxWeightAtBestTimedReps) {
          stats.maxWeightAtBestTimedReps = s.weightKg;
        }

        let typeStats = stats.byWeightType[s.weightType];
        if (!typeStats) {
          typeStats = {
            bestWeight: s.weightKg,
            maxRepsByWeight: new Map<number, number>(),
          };
          stats.byWeightType[s.weightType] = typeStats;
        }
        if (s.weightKg > typeStats.bestWeight) {
          typeStats.bestWeight = s.weightKg;
        }
        const prevReps = typeStats.maxRepsByWeight.get(s.weightKg) ?? 0;
        if (s.reps > prevReps) {
          typeStats.maxRepsByWeight.set(s.weightKg, s.reps);
        }
      }
    }
  }

  return index;
}

export function isSetPRFromIndex(
  set: Pick<WorkoutSet, 'weightType' | 'weightKg' | 'reps'>,
  priorStats: PriorExerciseStats | undefined,
  currentWorkoutStatus?: WorkoutLog['status'],
  isTimed: boolean = false
): boolean {
  if (set.reps <= 0) return false;
  if (currentWorkoutStatus === 'rest' || currentWorkoutStatus === 'skipped') return false;
  if (!priorStats) return false;

  if (isTimed) {
    if (priorStats.bestTimedReps <= 0) return false;
    return (
      set.reps > priorStats.bestTimedReps ||
      (set.reps === priorStats.bestTimedReps && set.weightKg > priorStats.maxWeightAtBestTimedReps)
    );
  }

  const typeStats = priorStats.byWeightType[set.weightType];
  if (!typeStats || typeStats.maxRepsByWeight.size === 0) return false;

  if (set.weightKg > typeStats.bestWeight) return true;

  let bestRepsAtOrAboveWeight = 0;
  for (const [wt, reps] of typeStats.maxRepsByWeight.entries()) {
    if (wt >= set.weightKg && reps > bestRepsAtOrAboveWeight) {
      bestRepsAtOrAboveWeight = reps;
    }
  }

  if (set.reps > bestRepsAtOrAboveWeight && set.weightKg >= 0) {
    const anyAtWeight = typeStats.maxRepsByWeight.has(set.weightKg);
    if (anyAtWeight || set.weightKg === typeStats.bestWeight) return true;
  }
  return false;
}

export interface ExercisePRItem {
  exerciseId: string;
  name: string;
  category: string;
  weightKg: number;
  weightType: WeightType;
  reps: number;
  date: string;
}

export function estimateOneRepMaxKg(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps <= 0) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  // Standard Epley formula, capped at 30 reps to avoid distortion on high-rep sets
  const effectiveReps = Math.min(30, reps);
  return Math.round(weightKg * (1 + effectiveReps / 30) * 10) / 10;
}

export interface PRSessionPoint {
  date: string;
  weightKg: number;
  weightType: WeightType;
  reps: number;
  totalReps: number;
  est1RmKg: number | null;
  isPR: boolean;
}

export interface PRMilestone {
  date: string;
  weightKg: number;
  weightType: WeightType;
  reps: number;
  est1RmKg: number | null;
}

export interface DetailedPRRecord extends ExercisePRItem {
  type: WorkoutExercise['type'];
  isTimed: boolean;
  isRepsOnly: boolean;
  est1RmKg: number | null;
  prCount: number;
  sessionsCount: number;
  firstDate: string;
  firstWeightKg: number;
  firstReps: number;
  weightGainKg: number;
  repsGain: number;
  bestSessionTotalReps: number;
  bestSessionTotalRepsDate: string;
  history: PRMilestone[];
  sessionPoints: PRSessionPoint[];
}

export function getDetailedPRRecords(
  workoutsByDate: Record<string, WorkoutLog>
): DetailedPRRecord[] {
  const sortedWorkouts = Object.values(workoutsByDate)
    .filter((w) => hasCompletedWorkout(w))
    .sort((a, b) => a.date.localeCompare(b.date));

  const map = new Map<string, DetailedPRRecord>();

  for (const w of sortedWorkouts) {
    const completedExercises: WorkoutExercise[] = getCompletedWorkoutExercises(w);

    // Group same exercise within the same day's completed sessions so duplicate entries merge cleanly
    const sessionBestByEx = new Map<
      string,
      {
        ex: WorkoutExercise;
        top: Pick<WorkoutSet, 'weightType' | 'weightKg' | 'reps'>;
        totalReps: number;
      }
    >();

    for (const ex of completedExercises) {
      const validSets = (ex.sets || [])
        .filter((s) => Number.isFinite(s.reps) && s.reps > 0)
        .map((s) => ({
          ...s,
          weightKg: Number.isFinite(s.weightKg) && s.weightKg > 0 ? s.weightKg : 0,
        }));
      if (validSets.length === 0) continue;

      const timed = isTimedExercise({ exerciseId: ex.exerciseId, name: ex.name });
      let top: Pick<WorkoutSet, 'weightType' | 'weightKg' | 'reps'> | null = null;
      if (timed) {
        top = validSets.reduce((best, s) =>
          s.reps > best.reps || (s.reps === best.reps && s.weightKg > best.weightKg) ? s : best
        );
      } else {
        top = getTopSet(validSets);
      }
      if (!top) continue;

      const exReps = validSets.reduce((sum, s) => {
        const mainReps = s.reps > 0 ? s.reps : 0;
        const dropReps = Array.isArray(s.drops)
          ? s.drops.reduce((dSum, d) => dSum + (Number.isFinite(d.reps) && d.reps > 0 ? d.reps : 0), 0)
          : 0;
        return sum + mainReps + dropReps;
      }, 0);

      const existingInSession = sessionBestByEx.get(ex.exerciseId);
      if (!existingInSession) {
        sessionBestByEx.set(ex.exerciseId, { ex, top, totalReps: exReps });
      } else {
        const isBetter = timed
          ? top.reps > existingInSession.top.reps ||
            (top.reps === existingInSession.top.reps && top.weightKg > existingInSession.top.weightKg)
          : top.weightKg > existingInSession.top.weightKg ||
            (top.weightKg === existingInSession.top.weightKg && top.reps > existingInSession.top.reps);
        sessionBestByEx.set(ex.exerciseId, {
          ex,
          top: isBetter ? top : existingInSession.top,
          totalReps: existingInSession.totalReps + exReps,
        });
      }
    }

    for (const [exerciseId, { ex, top, totalReps }] of sessionBestByEx.entries()) {
      const timed = isTimedExercise({ exerciseId, name: ex.name });
      const est1RmKg = timed ? null : estimateOneRepMaxKg(top.weightKg, top.reps);
      const cur = map.get(exerciseId);

      if (!cur) {
        map.set(exerciseId, {
          exerciseId,
          name: ex.name,
          category: ex.category,
          type: ex.type,
          isTimed: timed,
          isRepsOnly: !timed && top.weightKg <= 0,
          weightKg: top.weightKg,
          weightType: top.weightType,
          reps: top.reps,
          date: w.date,
          est1RmKg,
          prCount: 1,
          sessionsCount: 1,
          firstDate: w.date,
          firstWeightKg: top.weightKg,
          firstReps: top.reps,
          weightGainKg: 0,
          repsGain: 0,
          bestSessionTotalReps: totalReps,
          bestSessionTotalRepsDate: w.date,
          history: [
            {
              date: w.date,
              weightKg: top.weightKg,
              weightType: top.weightType,
              reps: top.reps,
              est1RmKg,
            },
          ],
          sessionPoints: [
            {
              date: w.date,
              weightKg: top.weightKg,
              weightType: top.weightType,
              reps: top.reps,
              totalReps,
              est1RmKg,
              isPR: true,
            },
          ],
        });
      } else {
        cur.sessionsCount += 1;
        cur.name = ex.name;
        cur.category = ex.category;
        cur.type = ex.type;
        cur.isTimed = timed;

        if (totalReps > cur.bestSessionTotalReps) {
          cur.bestSessionTotalReps = totalReps;
          cur.bestSessionTotalRepsDate = w.date;
        }

        const isNewBest = timed
          ? top.reps > cur.reps || (top.reps === cur.reps && top.weightKg > cur.weightKg)
          : top.weightKg > cur.weightKg ||
            (top.weightKg === cur.weightKg && top.reps > cur.reps);

        cur.sessionPoints.push({
          date: w.date,
          weightKg: top.weightKg,
          weightType: top.weightType,
          reps: top.reps,
          totalReps,
          est1RmKg,
          isPR: isNewBest,
        });

        if (isNewBest) {
          cur.weightKg = top.weightKg;
          cur.weightType = top.weightType;
          cur.reps = top.reps;
          cur.date = w.date;
          cur.isRepsOnly = !timed && top.weightKg <= 0;
          cur.est1RmKg = est1RmKg;
          cur.prCount += 1;
          cur.weightGainKg = Math.round((cur.weightKg - cur.firstWeightKg) * 10) / 10;
          cur.repsGain = cur.reps - cur.firstReps;
          cur.history.push({
            date: w.date,
            weightKg: top.weightKg,
            weightType: top.weightType,
            reps: top.reps,
            est1RmKg,
          });
        }
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.date.localeCompare(a.date) || b.prCount - a.prCount || a.name.localeCompare(b.name)
  );
}

export function calculateSleepGuidance(
  selectedDateKey: string,
  sleepByDate: Record<string, SleepLog>,
  workoutsByDate: Record<string, WorkoutLog>
): { aimHours: number; debt7d: number; avg3Nights: number | null; didLegsToday: boolean } {
  // Look at last 3 nights prior to selectedDateKey
  const last3Values: number[] = [];
  for (let i = 1; i <= 3; i++) {
    const k = addDaysToKey(selectedDateKey, -i);
    if (sleepByDate[k] && typeof sleepByDate[k].hours === 'number') {
      last3Values.push(sleepByDate[k].hours);
    }
  }
  const avg3Nights =
    last3Values.length > 0
      ? Math.round((last3Values.reduce((a, b) => a + b, 0) / last3Values.length) * 10) / 10
      : null;

  const todayWorkout = workoutsByDate[selectedDateKey];
  const didLegsToday = Boolean(
    todayWorkout &&
      todayWorkout.status !== 'rest' &&
      todayWorkout.status !== 'skipped' &&
      (todayWorkout.exercises.some(
        (e) =>
          e.category === 'Legs' &&
          e.sets.some((s) => s.reps > 0 || Boolean(s.drops?.some((d) => d.reps > 0)))
      ) ||
        (todayWorkout.status === 'done' && todayWorkout.templateLabel.toLowerCase().includes('legs')))
  );

  let aimHours = 8.0;
  if (avg3Nights !== null && avg3Nights < 7) {
    aimHours += 0.5;
  }
  if (didLegsToday) {
    aimHours += 0.5;
  }
  aimHours = Math.min(9.5, aimHours);

  // 7-day sleep debt vs 8h across logged nights in the 7-day window ending selectedDateKey
  let debt7d = 0;
  for (let i = 0; i < 7; i++) {
    const k = addDaysToKey(selectedDateKey, -i);
    if (sleepByDate[k] && typeof sleepByDate[k].hours === 'number') {
      debt7d += 8 - sleepByDate[k].hours;
    }
  }
  debt7d = Math.round(Math.max(0, debt7d) * 10) / 10;

  return { aimHours, debt7d, avg3Nights, didLegsToday };
}

export function sumFoodTotals(log: FoodDayLog | undefined): { calories: number; protein: number } {
  if (!log) return { calories: 0, protein: 0 };
  let calories = 0;
  let protein = 0;
  for (const e of log.entries) {
    calories += e.caloriesPerServing * e.quantity;
    protein += e.proteinPerServing * e.quantity;
  }
  return {
    calories: Math.round(calories),
    protein: Math.round(protein * 10) / 10,
  };
}

export function sumWaterMl(log: WaterDayLog | undefined): number {
  if (!log) return 0;
  return log.entries.reduce((sum, e) => sum + e.ml, 0);
}

export function getLatestWeight(
  weightsByDate: Record<string, WeightLog>,
  upToDateKey?: string
): WeightLog | null {
  const keys = Object.keys(weightsByDate)
    .filter((k) => (!upToDateKey ? true : k <= upToDateKey))
    .sort((a, b) => (a > b ? -1 : 1));
  return keys.length > 0 ? weightsByDate[keys[0]] : null;
}

export function generateCsvExport(data: {
  workouts: WorkoutLog[];
  foodLogs: FoodDayLog[];
  waterLogs: WaterDayLog[];
  sleep: SleepLog[];
  weights: WeightLog[];
  naamJapLogs?: Array<{
    date: string;
    completedMalas: number;
    currentBeads: number;
    totalBeads: number;
    brahmaMuhurat?: string;
  }>;
}): string {
  const rows: string[] = [];
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  rows.push('type,date,detail_1,detail_2,detail_3,value_1,value_2,note');

  for (const w of [...data.workouts].sort((a, b) => a.date.localeCompare(b.date))) {
    if (w.exercises.length === 0) {
      // Recompute from exercises so empty/rest/skipped logs never export stale stored totals.
      const emptySummary = calculateWorkoutSummary(w.exercises);
      rows.push(
        ['workout', w.date, w.status, w.templateLabel, '', emptySummary.totalSets, emptySummary.totalVolumeKg, '']
          .map(esc)
          .join(',')
      );
    } else {
      for (const ex of w.exercises) {
        const noteText = [ex.targetNote, ex.notes].filter(Boolean).join(' | ');
        for (const s of ex.sets) {
          rows.push(
            [
              'workout_set',
              w.date,
              ex.name,
              ex.category,
              s.weightType,
              resolveEffectiveStageWeightKg(s),
              s.reps,
              noteText,
            ]
              .map(esc)
              .join(',')
          );
          if (Array.isArray(s.drops) && s.drops.length > 0) {
            s.drops.forEach((d, dropIdx) => {
              rows.push(
                [
                  'workout_drop_set',
                  w.date,
                  ex.name,
                  ex.category,
                  `${d.weightType} (drop ${dropIdx + 1})`,
                  resolveEffectiveStageWeightKg(d),
                  d.reps,
                  noteText,
                ]
                  .map(esc)
                  .join(',')
              );
            });
          }
        }
      }
    }
  }

  for (const f of [...data.foodLogs].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of f.entries) {
      rows.push(
        [
          'food',
          f.date,
          e.meal,
          e.name,
          `${e.quantity} x ${e.servingSize}`,
          Math.round(e.caloriesPerServing * e.quantity),
          Math.round(e.proteinPerServing * e.quantity * 10) / 10,
          '',
        ]
          .map(esc)
          .join(',')
      );
    }
  }

  for (const wl of [...data.waterLogs].sort((a, b) => a.date.localeCompare(b.date))) {
    const total = sumWaterMl(wl);
    rows.push(['water', wl.date, `${wl.entries.length} drinks`, '', '', total, 'ml', ''].map(esc).join(','));
  }

  for (const sl of [...data.sleep].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push(['sleep', sl.date, 'hours', '', '', sl.hours, 'h', ''].map(esc).join(','));
  }

  for (const wt of [...data.weights].sort((a, b) => a.date.localeCompare(b.date))) {
    rows.push(['weight', wt.date, 'kg', '', '', wt.weightKg, 'kg', ''].map(esc).join(','));
  }

  if (Array.isArray(data.naamJapLogs)) {
    for (const nj of [...data.naamJapLogs].sort((a, b) => a.date.localeCompare(b.date))) {
      rows.push(
        [
          'naam_jap',
          nj.date,
          `${nj.completedMalas} malas + ${nj.currentBeads} beads`,
          nj.brahmaMuhurat || '',
          '',
          nj.totalBeads,
          'beads',
          '',
        ]
          .map(esc)
          .join(',')
      );
    }
  }

  return rows.join('\n');
}

export interface ConsistencyCell {
  date: string;
  dayNum: number;
  weekdayIdx: number; // 0=Mon .. 6=Sun
  weekdayShort: string;
  isToday: boolean;
  isFuture: boolean;
  status: 'done' | 'rest' | 'skipped' | 'none' | 'future';
  label: string;
}

const CONSISTENCY_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface MonthConsistencyCalendar {
  year: number;
  monthIndex: number; // 0=Jan .. 11=Dec
  monthLabel: string;
  monthShortLabel: string;
  leadingBlanks: number; // 0=Mon .. 6=Sun
  daysInMonth: number;
  doneCount: number;
  cells: ConsistencyCell[];
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Builds a true Mon–Sun calendar grid for any (year, monthIndex) pair (0=Jan..11=Dec).
 * Every date sits under its exact real-world weekday column and lights up 'done' whenever
 * a completed workout exists on that date.
 */
export function buildMonthConsistencyCalendar(
  year: number,
  monthIndex: number,
  todayKey: string,
  workoutsByDate: Record<string, WorkoutLog>
): MonthConsistencyCalendar {
  const safeMonth = ((monthIndex % 12) + 12) % 12;
  const firstDay = new Date(year, safeMonth, 1, 12, 0, 0, 0);
  const daysInMonth = new Date(year, safeMonth + 1, 0, 12, 0, 0, 0).getDate();
  // Convert JS getDay() (0=Sun..6=Sat) to Mon-first column index (0=Mon..6=Sun)
  const leadingBlanks = (firstDay.getDay() + 6) % 7;

  const monthPadded = String(safeMonth + 1).padStart(2, '0');
  const cells: ConsistencyCell[] = [];
  let doneCount = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dayPadded = String(day).padStart(2, '0');
    const date = `${year}-${monthPadded}-${dayPadded}`;
    const weekdayIdx = (leadingBlanks + day - 1) % 7;
    const weekdayShort = CONSISTENCY_WEEKDAYS[weekdayIdx];
    const isToday = date === todayKey;
    const isFuture = date > todayKey;
    const w = workoutsByDate[date];

    // If a workout has at least one completed session, light it up green; otherwise mark future dates upcoming
    const isCompletedDay = hasCompletedWorkout(w);
    const status: ConsistencyCell['status'] =
      isCompletedDay
        ? 'done'
        : w?.status === 'rest'
        ? 'rest'
        : w?.status === 'skipped'
        ? 'skipped'
        : isFuture
        ? 'future'
        : 'none';

    const completedCount =
      w && Array.isArray(w.sessions) && w.sessions.length > 0
        ? w.sessions.filter((s) => s.status === 'done').length
        : isCompletedDay
        ? 1
        : 0;

    if (status === 'done') doneCount += Math.max(1, completedCount);

    const statusText =
      status === 'done'
        ? completedCount > 1
          ? `${completedCount} sessions (${w?.templateLabel || 'Completed'})`
          : w?.templateLabel || 'Completed'
        : status === 'rest'
        ? 'Rest'
        : status === 'skipped'
        ? 'Skipped'
        : status === 'future'
        ? 'Upcoming'
        : 'No workout';

    cells.push({
      date,
      dayNum: day,
      weekdayIdx,
      weekdayShort,
      isToday,
      isFuture,
      status,
      label: `${weekdayShort}, ${MONTH_SHORT_NAMES[safeMonth]} ${day}, ${year}${isToday ? ' (Today)' : ''}: ${statusText}`,
    });
  }

  return {
    year,
    monthIndex: safeMonth,
    monthLabel: `${MONTH_NAMES[safeMonth]} ${year}`,
    monthShortLabel: `${MONTH_SHORT_NAMES[safeMonth]} ${year}`,
    leadingBlanks,
    daysInMonth,
    doneCount,
    cells,
  };
}

export function getCopyablePastWorkouts(
  workoutsByDate: Record<string, WorkoutLog>,
  currentDateKey: string
): WorkoutLog[] {
  return Object.values(workoutsByDate)
    .filter(
      (w) =>
        Boolean(w) &&
        w.date < currentDateKey &&
        w.status !== 'rest' &&
        w.status !== 'skipped' &&
        Array.isArray(w.exercises) &&
        w.exercises.length > 0
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function cloneWorkoutExercisesForCopy(
  sourceExercises: WorkoutExercise[]
): WorkoutExercise[] {
  const stamp = Date.now().toString(36);
  return sourceExercises.map((ex, exIdx) => ({
    exerciseId: ex.exerciseId,
    name: ex.name,
    category: ex.category,
    type: ex.type,
    imageUrl: ex.imageUrl || '',
    ...(ex.weightInputMode ? { weightInputMode: ex.weightInputMode } : {}),
    sets: ex.sets.map((s, setIdx) => {
      const clonedDrops =
        Array.isArray(s.drops) && s.drops.length > 0
          ? s.drops.slice(0, MAX_DROPS_PER_SET).map((d, dropIdx) => ({
              id: `d_${stamp}_${exIdx}_${setIdx}_${dropIdx}_${Math.random().toString(36).slice(2, 6)}`,
              weightType: d.weightType,
              weightKg: d.weightKg,
              reps: d.reps,
              ...(d.loadMode ? { loadMode: d.loadMode } : {}),
              ...(d.perSideKg !== undefined ? { perSideKg: d.perSideKg } : {}),
              ...(d.barWeightKg !== undefined ? { barWeightKg: d.barWeightKg } : {}),
            }))
          : undefined;
      return {
        id: `s_${stamp}_${exIdx}_${setIdx}_${Math.random().toString(36).slice(2, 6)}`,
        weightType: s.weightType,
        weightKg: s.weightKg,
        reps: s.reps,
        ...(s.loadMode ? { loadMode: s.loadMode } : {}),
        ...(s.perSideKg !== undefined ? { perSideKg: s.perSideKg } : {}),
        ...(s.barWeightKg !== undefined ? { barWeightKg: s.barWeightKg } : {}),
        ...(clonedDrops ? { drops: clonedDrops } : {}),
      };
    }),
  }));
}

export function parseGramsFromServing(servingSize: string): number | null {
  if (!servingSize) return null;
  const match = servingSize.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams?)\b/i);
  if (!match) return null;
  const val = parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  return val;
}

export {
  getHighlightSegments,
  matchesExerciseSearch,
  scoreExerciseMatch,
  scoreFoodMatch,
  searchExercises,
  searchFoods,
} from './search';

const GENERIC_WORKOUT_LABELS = new Set([
  '',
  'workout',
  'custom workout',
  'custom session',
  'my workout',
  'session',
  'rest',
  'skipped',
]);

export function isGenericWorkoutLabel(label?: string | null): boolean {
  return GENERIC_WORKOUT_LABELS.has((label || '').trim().toLowerCase());
}

export function deriveMuscleGroupLabel(exercises: Array<{ category: string }>): string {
  const muscles = Array.from(new Set(exercises.map((e) => e.category).filter(Boolean))).slice(0, 4);
  if (muscles.length === 0) return 'Workout';
  if (muscles.length === 1) return muscles[0];
  if (muscles.length === 2) return `${muscles[0]} & ${muscles[1]}`;
  return muscles.join(', ');
}

export function getWorkoutDisplayName(workout: {
  templateLabel?: string;
  exercises: Array<{ category: string }>;
}): string {
  const raw = (workout.templateLabel || '').trim();
  if (raw && !isGenericWorkoutLabel(raw)) {
    return raw;
  }
  return deriveMuscleGroupLabel(workout.exercises);
}

export function getFoodPerGramRates(food: {
  servingSize: string;
  calories: number;
  protein: number;
}): { caloriesPerGram: number; proteinPerGram: number } | null {
  const baseGrams = parseGramsFromServing(food.servingSize);
  if (baseGrams === null || baseGrams <= 0) return null;
  const cal = Math.max(0, Number(food.calories) || 0);
  const prot = Math.max(0, Number(food.protein) || 0);
  return {
    caloriesPerGram: Math.round((cal / baseGrams) * 10000) / 10000,
    proteinPerGram: Math.round((prot / baseGrams) * 10000) / 10000,
  };
}

export function calculateNutritionFromPerGram(params: {
  caloriesPerGram: number;
  proteinPerGram: number;
  grams: number;
}): { calories: number; protein: number } {
  const { caloriesPerGram, proteinPerGram, grams } = params;
  if (!Number.isFinite(grams) || grams <= 0) {
    return { calories: 0, protein: 0 };
  }
  return {
    calories: Math.round(Math.max(0, caloriesPerGram) * grams),
    protein: Math.round(Math.max(0, proteinPerGram) * grams * 10) / 10,
  };
}

export function formatPerGramValue(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const rounded = Math.round(val * 10000) / 10000;
  return String(rounded);
}

export interface ConsistencyStats {
  currentStreak: number;
  bestStreak: number;
  totalCompleted: number;
  thisWeekCompleted: number;
}

export function calculateConsistencyStats(
  workoutsByDate: Record<string, WorkoutLog>,
  todayKey: string = toLocalDateKey()
): ConsistencyStats {
  const allWorkouts = Object.values(workoutsByDate).filter(Boolean);
  const doneDates = allWorkouts
    .filter((w) => hasCompletedWorkout(w))
    .map((w) => w.date)
    .sort();

  const countDoneSessions = (w: WorkoutLog | undefined): number => {
    if (!w || w.status === 'rest' || w.status === 'skipped') return 0;
    if (Array.isArray(w.sessions) && w.sessions.length > 0) {
      return w.sessions.filter((s) => s.status === 'done').length;
    }
    return w.status === 'done' ? 1 : 0;
  };

  const totalCompleted = allWorkouts.reduce((sum, w) => sum + countDoneSessions(w), 0);
  const weekDates = getWeekDates(todayKey);
  const thisWeekCompleted = weekDates.reduce(
    (sum, d) => sum + countDoneSessions(workoutsByDate[d]),
    0
  );

  // Current streak: count consecutive completed workout days going back from today (or yesterday if today not logged yet);
  // logged rest days keep the streak alive without incrementing the workout count.
  let currentStreak = 0;
  let cursor = hasCompletedWorkout(workoutsByDate[todayKey]) ? todayKey : addDaysToKey(todayKey, -1);
  for (let i = 0; i < 400; i++) {
    const entry = workoutsByDate[cursor];
    if (hasCompletedWorkout(entry)) {
      currentStreak += 1;
      cursor = addDaysToKey(cursor, -1);
    } else if (entry?.status === 'rest') {
      cursor = addDaysToKey(cursor, -1);
    } else {
      break;
    }
  }

  // Best streak across all logged dates
  let bestStreak = currentStreak;
  if (doneDates.length > 0) {
    let run = 0;
    let cur = doneDates[0];
    const last = doneDates[doneDates.length - 1];
    let guard = 0;
    while (cur <= last && guard < 2000) {
      const entry = workoutsByDate[cur];
      if (hasCompletedWorkout(entry)) {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else if (entry?.status !== 'rest') {
        run = 0;
      }
      cur = addDaysToKey(cur, 1);
      guard += 1;
    }
  }

  return { currentStreak, bestStreak, totalCompleted, thisWeekCompleted };
}

export type DietDayStatus = 'hit' | 'partial' | 'none';

export interface DietDaySummary {
  calories: number;
  protein: number;
  entriesCount: number;
  caloriePct: number;
  proteinPct: number;
  status: DietDayStatus;
}

export function getDietDaySummary(
  log: { entries?: Array<{ quantity: number; caloriesPerServing: number; proteinPerServing: number }> } | undefined,
  calorieTarget: number,
  proteinTarget: number
): DietDaySummary {
  const entries = log?.entries ?? [];
  if (entries.length === 0) {
    return {
      calories: 0,
      protein: 0,
      entriesCount: 0,
      caloriePct: 0,
      proteinPct: 0,
      status: 'none',
    };
  }

  let calories = 0;
  let protein = 0;
  for (const e of entries) {
    calories += (Number(e.caloriesPerServing) || 0) * (Number(e.quantity) || 0);
    protein += (Number(e.proteinPerServing) || 0) * (Number(e.quantity) || 0);
  }
  const roundedCal = Math.round(calories);
  const roundedProt = Math.round(protein * 10) / 10;
  const calPct = calorieTarget > 0 ? Math.round((roundedCal / calorieTarget) * 100) : 100;
  const protPct = proteinTarget > 0 ? Math.round((roundedProt / proteinTarget) * 100) : 100;

  const calOk = calorieTarget <= 0 || roundedCal >= calorieTarget * 0.85;
  const protOk = proteinTarget <= 0 || roundedProt >= proteinTarget * 0.8;
  const status: DietDayStatus = calOk && protOk ? 'hit' : 'partial';

  return {
    calories: roundedCal,
    protein: roundedProt,
    entriesCount: entries.length,
    caloriePct: calPct,
    proteinPct: protPct,
    status,
  };
}

export interface DietConsistencyStats {
  currentHitStreak: number;
  bestHitStreak: number;
  currentLoggedStreak: number;
  bestLoggedStreak: number;
  totalHitDays: number;
  totalLoggedDays: number;
  thisWeekHit: number;
  thisWeekLogged: number;
}

export function calculateDietConsistencyStats(
  foodLogsByDate: Record<
    string,
    { date: string; entries?: Array<{ quantity: number; caloriesPerServing: number; proteinPerServing: number }> }
  >,
  calorieTarget: number,
  proteinTarget: number,
  todayKey: string = toLocalDateKey()
): DietConsistencyStats {
  const summaryByDate = new Map<string, DietDaySummary>();
  const loggedDates: string[] = [];
  const hitDates: string[] = [];

  for (const [dateKey, log] of Object.entries(foodLogsByDate)) {
    if (!log) continue;
    const summary = getDietDaySummary(log, calorieTarget, proteinTarget);
    if (summary.status !== 'none') {
      summaryByDate.set(dateKey, summary);
      loggedDates.push(dateKey);
      if (summary.status === 'hit') {
        hitDates.push(dateKey);
      }
    }
  }
  loggedDates.sort();
  hitDates.sort();

  const weekDates = getWeekDates(todayKey);
  const thisWeekLogged = weekDates.filter((d) => summaryByDate.has(d)).length;
  const thisWeekHit = weekDates.filter((d) => summaryByDate.get(d)?.status === 'hit').length;

  const computeStreak = (isActiveDate: (d: string) => boolean, allSorted: string[]) => {
    let current = 0;
    let cursor = isActiveDate(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
    for (let i = 0; i < 400; i++) {
      if (isActiveDate(cursor)) {
        current += 1;
        cursor = addDaysToKey(cursor, -1);
      } else {
        break;
      }
    }

    let best = current;
    if (allSorted.length > 0) {
      let run = 0;
      let prevDate: string | null = null;
      for (const d of allSorted) {
        if (prevDate && addDaysToKey(prevDate, 1) === d) {
          run += 1;
        } else {
          run = 1;
        }
        if (run > best) best = run;
        prevDate = d;
      }
    }
    return { current, best };
  };

  const hitStreaks = computeStreak((d) => summaryByDate.get(d)?.status === 'hit', hitDates);
  const loggedStreaks = computeStreak((d) => summaryByDate.has(d), loggedDates);

  return {
    currentHitStreak: hitStreaks.current,
    bestHitStreak: hitStreaks.best,
    currentLoggedStreak: loggedStreaks.current,
    bestLoggedStreak: loggedStreaks.best,
    totalHitDays: hitDates.length,
    totalLoggedDays: loggedDates.length,
    thisWeekHit,
    thisWeekLogged,
  };
}

export interface MonthDietSummary {
  hitDays: number;
  loggedDays: number;
  avgCalories: number;
  avgProtein: number;
}

export function getMonthDietSummary(
  year: number,
  monthIndex: number,
  foodLogsByDate: Record<
    string,
    { date: string; entries?: Array<{ quantity: number; caloriesPerServing: number; proteinPerServing: number }> }
  >,
  calorieTarget: number,
  proteinTarget: number
): MonthDietSummary {
  const safeMonth = ((monthIndex % 12) + 12) % 12;
  const prefix = `${year}-${String(safeMonth + 1).padStart(2, '0')}-`;
  let hitDays = 0;
  let loggedDays = 0;
  let totalCal = 0;
  let totalProt = 0;

  for (const [dateKey, log] of Object.entries(foodLogsByDate)) {
    if (!dateKey.startsWith(prefix)) continue;
    const s = getDietDaySummary(log, calorieTarget, proteinTarget);
    if (s.status !== 'none') {
      loggedDays += 1;
      totalCal += s.calories;
      totalProt += s.protein;
      if (s.status === 'hit') hitDays += 1;
    }
  }

  return {
    hitDays,
    loggedDays,
    avgCalories: loggedDays > 0 ? Math.round(totalCal / loggedDays) : 0,
    avgProtein: loggedDays > 0 ? Math.round((totalProt / loggedDays) * 10) / 10 : 0,
  };
}

// (Removed YearMonthLineSummary and buildYearConsistencyLines — Consistency monthly lines UI was removed.)

export function cascadeFoodRename(
  foodLogs: Record<string, FoodDayLog>,
  foodId: string,
  nextName: string,
  nowIso: string = new Date().toISOString()
): { nextFoodLogs: Record<string, FoodDayLog>; changedDates: string[] } {
  const cleanName = nextName.trim();
  if (!foodId || !cleanName) {
    return { nextFoodLogs: foodLogs, changedDates: [] };
  }
  let anyChanged = false;
  const changedDates: string[] = [];
  const nextFoodLogs: Record<string, FoodDayLog> = { ...foodLogs };

  for (const [dateKey, dayLog] of Object.entries(foodLogs)) {
    if (!dayLog?.entries?.length) continue;
    let dayChanged = false;
    const nextEntries = dayLog.entries.map((entry) => {
      if (entry.foodId === foodId && entry.name !== cleanName) {
        dayChanged = true;
        return { ...entry, name: cleanName };
      }
      return entry;
    });
    if (dayChanged) {
      anyChanged = true;
      changedDates.push(dateKey);
      nextFoodLogs[dateKey] = {
        ...dayLog,
        entries: nextEntries,
        updatedAt: nowIso,
      };
    }
  }

  return {
    nextFoodLogs: anyChanged ? nextFoodLogs : foodLogs,
    changedDates,
  };
}

export function cascadeBottleRename(
  waterLogs: Record<string, WaterDayLog>,
  oldName: string,
  nextName: string,
  nowIso: string = new Date().toISOString()
): { nextWaterLogs: Record<string, WaterDayLog>; changedDates: string[] } {
  const prevTrimmed = oldName.trim();
  const nextTrimmed = nextName.trim();
  if (!prevTrimmed || !nextTrimmed || prevTrimmed === nextTrimmed) {
    return { nextWaterLogs: waterLogs, changedDates: [] };
  }
  let anyChanged = false;
  const changedDates: string[] = [];
  const nextWaterLogs: Record<string, WaterDayLog> = { ...waterLogs };

  for (const [dateKey, dayLog] of Object.entries(waterLogs)) {
    if (!dayLog?.entries?.length) continue;
    let dayChanged = false;
    const nextEntries = dayLog.entries.map((entry) => {
      if (entry.bottleName === prevTrimmed) {
        dayChanged = true;
        return { ...entry, bottleName: nextTrimmed };
      }
      return entry;
    });
    if (dayChanged) {
      anyChanged = true;
      changedDates.push(dateKey);
      nextWaterLogs[dateKey] = {
        ...dayLog,
        entries: nextEntries,
        updatedAt: nowIso,
      };
    }
  }

  return {
    nextWaterLogs: anyChanged ? nextWaterLogs : waterLogs,
    changedDates,
  };
}

export function cascadeExerciseRename(
  workouts: Record<string, WorkoutLog>,
  exerciseId: string,
  nextMeta: { name: string; category?: WorkoutLog['exercises'][number]['category']; type?: WorkoutLog['exercises'][number]['type'] },
  nowIso: string = new Date().toISOString()
): { nextWorkouts: Record<string, WorkoutLog>; changedDates: string[] } {
  const cleanName = nextMeta.name.trim();
  if (!exerciseId || !cleanName) {
    return { nextWorkouts: workouts, changedDates: [] };
  }
  let anyChanged = false;
  const changedDates: string[] = [];
  const nextWorkouts: Record<string, WorkoutLog> = { ...workouts };

  const renameExerciseItem = (ex: WorkoutLog['exercises'][number]) => {
    if (ex.exerciseId !== exerciseId) return { ex, changed: false };
    const nextCat = nextMeta.category ?? ex.category;
    const nextType = nextMeta.type ?? ex.type;
    if (ex.name !== cleanName || ex.category !== nextCat || ex.type !== nextType) {
      return { ex: { ...ex, name: cleanName, category: nextCat, type: nextType }, changed: true };
    }
    return { ex, changed: false };
  };

  for (const [dateKey, w] of Object.entries(workouts)) {
    const hasTopExercises = Boolean(w?.exercises?.length);
    const hasSessions = Boolean(w?.sessions?.length);
    if (!hasTopExercises && !hasSessions) continue;

    let dayChanged = false;
    const nextExercises = (w.exercises || []).map((ex) => {
      const res = renameExerciseItem(ex);
      if (res.changed) dayChanged = true;
      return res.ex;
    });

    const nextSessions = w.sessions
      ? w.sessions.map((sess) => {
          let sessChanged = false;
          const updatedSessExercises = (sess.exercises || []).map((ex) => {
            const res = renameExerciseItem(ex);
            if (res.changed) {
              sessChanged = true;
              dayChanged = true;
            }
            return res.ex;
          });
          return sessChanged ? { ...sess, exercises: updatedSessExercises, updatedAt: nowIso } : sess;
        })
      : undefined;

    if (dayChanged) {
      anyChanged = true;
      changedDates.push(dateKey);
      nextWorkouts[dateKey] = nextSessions
        ? {
            ...w,
            exercises: nextExercises,
            sessions: nextSessions,
            updatedAt: nowIso,
          }
        : {
            ...w,
            exercises: nextExercises,
            updatedAt: nowIso,
          };
    }
  }

  return {
    nextWorkouts: anyChanged ? nextWorkouts : workouts,
    changedDates,
  };
}



