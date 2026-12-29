/**
 * @file src/utils/weightLoading.ts
 * Barbell plate-per-side <-> total weight math, unit rounding, and barbell-eligibility checks.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts
 * - Imported by: src/components/WorkoutExerciseCard.tsx, src/components/WorkoutTab.tsx, src/utils/planParser.ts
 * - Tests: src/utils/weightLoading.test.ts
 * - Note: Supports loadMode="plates" on WorkoutSet/WorkoutDrop.
 * - CLEANUP (internal-only export; keep code, optional un-export): DEFAULT_BARBELL_KG, DEFAULT_BARBELL_LBS, roundWeight2
 */
import type { Unit, WeightInputMode, WorkoutDrop, WorkoutExercise, WorkoutSet } from '../types';
import { displayWeightNumber, lbsToKg } from './calculations';

export const DEFAULT_BARBELL_KG = 20;
export const DEFAULT_BARBELL_LBS = 45;

export function roundWeight2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(Math.max(0, val) * 100) / 100;
}

/**
 * Computes total weight in kg from per-side plate load (`perSideKg * 2 + barWeightKg`).
 * Always returns a clamped, non-negative kg value rounded to 2 decimals.
 */
export function computeTotalKgFromPerSide(
  perSideKg: number,
  barWeightKg: number = 0
): number {
  const safeSide = Number.isFinite(perSideKg) ? Math.max(0, perSideKg) : 0;
  const safeBar = Number.isFinite(barWeightKg) ? Math.max(0, barWeightKg) : 0;
  return Math.min(1000, roundWeight2(safeSide * 2 + safeBar));
}

/**
 * Derives per-side plate weight in kg from a total weight in kg and optional bar weight.
 */
export function derivePerSideKgFromTotal(
  totalKg: number,
  barWeightKg: number = 0
): number {
  const safeTotal = Number.isFinite(totalKg) ? Math.max(0, totalKg) : 0;
  const safeBar = Number.isFinite(barWeightKg) ? Math.max(0, barWeightKg) : 0;
  return roundWeight2(Math.max(0, safeTotal - safeBar) / 2);
}

/**
 * Returns standard gym plate denominations (per side) for the active display unit.
 */
export function getPlateDenominations(unit: Unit): number[] {
  return unit === 'lbs' ? [2.5, 5, 10, 25, 35, 45] : [1.25, 2.5, 5, 10, 15, 20];
}

/**
 * Returns the standard Olympic bar weight in kg for the active display unit.
 */
export function getDefaultBarWeightKg(unit: Unit): number {
  return unit === 'lbs' ? lbsToKg(DEFAULT_BARBELL_LBS) : DEFAULT_BARBELL_KG;
}

/**
 * Detects whether an exercise uses a barbell/smith bar where an optional "+20 kg bar"
 * toggle is helpful in Plates ×2 mode. Plate-loaded machines (e.g. Incline Chest Press,
 * Leg Press, Hack Squat) return false so their default stays pure `perSide × 2`.
 */
export function isBarbellEligibleExercise(ex: {
  id?: string;
  exerciseId?: string;
  name?: string;
  type?: string;
}): boolean {
  const id = (ex.id || ex.exerciseId || '').toLowerCase();
  const name = (ex.name || '').toLowerCase();
  const combined = `${id} ${name}`;

  if (/\b(dumbbell|db|cable|bodyweight|machine|pec dec|fly|pulldown|pushdown|leg press|hack squat|calf raise|goblet|bulgarian|chest press)\b/.test(combined)) {
    if (!/\b(barbell|smith|ez-bar|ez bar)\b/.test(combined)) {
      return false;
    }
  }

  return /\b(barbell|bench press|squats?|deadlift|pendlay|rack pull|ez[- ]?bar|smith|overhead barbell|barbell hip|sumo deadlift|romanian deadlift)\b/.test(
    combined
  );
}

/**
 * Resolves the effective per-side weight in kg for a set or drop stage.
 */
export function getEffectivePerSideKg(
  stage: Pick<WorkoutSet, 'weightKg' | 'perSideKg' | 'barWeightKg'>
): number {
  if (typeof stage.perSideKg === 'number' && Number.isFinite(stage.perSideKg) && stage.perSideKg >= 0) {
    return roundWeight2(stage.perSideKg);
  }
  return derivePerSideKgFromTotal(stage.weightKg, stage.barWeightKg || 0);
}

/**
 * Adds (or subtracts) a single plate increment (in display units) to one side
 * and returns the synchronized `{ perSideKg, weightKg }` pair.
 */
export function adjustPerSidePlate(
  currentPerSideKg: number,
  plateDeltaDisplay: number,
  unit: Unit,
  barWeightKg: number = 0
): { perSideKg: number; weightKg: number } {
  const currentDisplay = displayWeightNumber(currentPerSideKg, unit);
  const nextDisplay = Math.max(0, Math.round((currentDisplay + plateDeltaDisplay) * 100) / 100);
  const nextPerSideKg = unit === 'lbs' ? lbsToKg(nextDisplay) : roundWeight2(nextDisplay);
  const weightKg = computeTotalKgFromPerSide(nextPerSideKg, barWeightKg);
  return { perSideKg: nextPerSideKg, weightKg };
}

/**
 * Greedily decomposes a per-side weight (in display units) into standard gym plates
 * for quick visual confirmation (e.g. `17.5 kg` -> `[15, 2.5]`, `30 kg` -> `[20, 10]`).
 */
export function decomposePlatesPerSide(perSideDisplay: number, unit: Unit): number[] {
  if (!Number.isFinite(perSideDisplay) || perSideDisplay <= 0) return [];
  const denoms = [...getPlateDenominations(unit)].sort((a, b) => b - a);
  const plates: number[] = [];
  let remaining = Math.round(perSideDisplay * 100) / 100;
  let guard = 0;

  while (remaining >= denoms[denoms.length - 1] - 0.001 && guard < 12) {
    let matched = false;
    for (const d of denoms) {
      if (remaining + 0.001 >= d) {
        plates.push(d);
        remaining = Math.round((remaining - d) * 100) / 100;
        matched = true;
        break;
      }
    }
    if (!matched) break;
    guard += 1;
  }

  return plates;
}

/**
 * Computes a plate-friendly drop-set weight per side (~20% lower, snapped to a clean step).
 */
export function computeSuggestedDropPerSideKg(prevPerSideKg: number, unit: Unit): number {
  if (!Number.isFinite(prevPerSideKg) || prevPerSideKg <= 0) return 0;
  if (unit === 'lbs') {
    const prevLbs = displayWeightNumber(prevPerSideKg, 'lbs');
    if (prevLbs <= 2.5) return 0;
    let droppedLbs = Math.floor((prevLbs * 0.75) / 2.5) * 2.5;
    if (droppedLbs >= prevLbs) droppedLbs = Math.max(0, prevLbs - 2.5);
    return lbsToKg(droppedLbs);
  }
  if (prevPerSideKg <= 1.25) return 0;
  const step = prevPerSideKg >= 10 ? 2.5 : 1.25;
  let droppedKg = Math.floor((prevPerSideKg * 0.75) / step) * step;
  if (droppedKg >= prevPerSideKg) droppedKg = Math.max(0, prevPerSideKg - step);
  return roundWeight2(droppedKg);
}

/**
 * Formats a concise human-readable equation for a plate-loaded stage, e.g.:
 * - `10 × 2 = 20 kg`
 * - `10 × 2 + 20 bar = 40 kg`
 * - `0 kg (no plates)`
 */
export function formatPlateEquation(
  stage: Pick<WorkoutSet, 'weightKg' | 'perSideKg' | 'barWeightKg'>,
  unit: Unit
): string {
  const perSideDisplay = displayWeightNumber(getEffectivePerSideKg(stage), unit);
  const barDisplay = displayWeightNumber(stage.barWeightKg || 0, unit);
  const totalDisplay = displayWeightNumber(stage.weightKg, unit);

  if (perSideDisplay <= 0 && barDisplay <= 0) {
    return `0 ${unit}`;
  }
  if (barDisplay > 0) {
    return `${perSideDisplay} × 2 + ${barDisplay} bar = ${totalDisplay} ${unit}`;
  }
  return `${perSideDisplay} × 2 = ${totalDisplay} ${unit}`;
}

/**
 * Resolves the active input mode (`'total' | 'plates'`) for a WorkoutExercise,
 * checking explicit `weightInputMode` first and falling back to sets.
 */
export function getExerciseWeightInputMode(ex: Pick<WorkoutExercise, 'weightInputMode' | 'sets'>): WeightInputMode {
  if (ex.weightInputMode === 'plates' || ex.weightInputMode === 'total') {
    return ex.weightInputMode;
  }
  if (Array.isArray(ex.sets) && ex.sets.some((s) => s.loadMode === 'plates')) {
    return 'plates';
  }
  return 'total';
}

function convertStageLoadMode<T extends WorkoutDrop>(
  stage: T,
  nextMode: WeightInputMode,
  barWeightKg: number
): T {
  if (nextMode === 'plates') {
    const safeBar = Math.max(0, barWeightKg);
    const perSideKg = derivePerSideKgFromTotal(stage.weightKg, safeBar);
    return {
      ...stage,
      loadMode: 'plates',
      perSideKg,
      ...(safeBar > 0 ? { barWeightKg: safeBar } : { barWeightKg: undefined }),
    };
  }
  const rest = { ...stage };
  delete rest.perSideKg;
  delete rest.barWeightKg;
  return {
    ...rest,
    loadMode: 'total',
  };
}

/**
 * Converts a WorkoutExercise between `total` and `plates` input modes while keeping
 * every set's and drop's total `weightKg` completely invariant.
 */
export function convertExerciseWeightInputMode(
  ex: WorkoutExercise,
  nextMode: WeightInputMode,
  barWeightKg: number = 0
): WorkoutExercise {
  const safeBar = nextMode === 'plates' ? Math.max(0, barWeightKg) : 0;
  return {
    ...ex,
    weightInputMode: nextMode,
    sets: ex.sets.map((s) => {
      const converted = convertStageLoadMode(s, nextMode, safeBar);
      if (Array.isArray(s.drops) && s.drops.length > 0) {
        converted.drops = s.drops.map((d) => convertStageLoadMode(d, nextMode, safeBar));
      }
      return converted;
    }),
  };
}

/**
 * Toggles the optional barbell weight on all sets of a plate-loaded exercise,
 * keeping each set's `perSideKg` fixed and updating `weightKg = perSideKg * 2 + barWeightKg`.
 */
export function setExerciseBarWeightKg(
  ex: WorkoutExercise,
  barWeightKg: number
): WorkoutExercise {
  const safeBar = Math.max(0, roundWeight2(barWeightKg));
  return {
    ...ex,
    weightInputMode: 'plates',
    sets: ex.sets.map((s) => {
      const perSideKg = getEffectivePerSideKg(s);
      const nextWeightKg = computeTotalKgFromPerSide(perSideKg, safeBar);
      const nextDrops = Array.isArray(s.drops)
        ? s.drops.map((d) => {
            const dropSide = getEffectivePerSideKg(d);
            return {
              ...d,
              loadMode: 'plates' as const,
              perSideKg: dropSide,
              ...(safeBar > 0 ? { barWeightKg: safeBar } : { barWeightKg: undefined }),
              weightKg: computeTotalKgFromPerSide(dropSide, safeBar),
            };
          })
        : undefined;
      return {
        ...s,
        loadMode: 'plates' as const,
        perSideKg,
        ...(safeBar > 0 ? { barWeightKg: safeBar } : { barWeightKg: undefined }),
        weightKg: nextWeightKg,
        ...(nextDrops ? { drops: nextDrops } : {}),
      };
    }),
  };
}
