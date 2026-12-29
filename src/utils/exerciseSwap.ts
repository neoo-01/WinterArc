/**
 * @file src/utils/exerciseSwap.ts
 * Pure helpers to swap an exercise inside a workout day while preserving compatible set structure.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts
 * - Imported by: src/components/WorkoutTab.tsx
 * - Tests: src/utils/exerciseSwap.test.ts
 * - Note: Used by WorkoutTab.
 */
import type { ExerciseItem, WorkoutExercise, WorkoutSet } from '../types';
import { getExerciseLogMode, type PriorExerciseStats } from './calculations';

export interface SwapExerciseResult<T> {
  items: T[];
  swapped: boolean;
  previous: T | null;
}

/**
 * Pure immutable replacement helper: replaces the item at `swapIndex` with `replacement`
 * while keeping all surrounding exercises in their exact order.
 */
export function swapExerciseAtIndex<T>(
  list: readonly T[],
  swapIndex: number,
  replacement: T
): SwapExerciseResult<T> {
  if (!Number.isInteger(swapIndex) || swapIndex < 0 || swapIndex >= list.length) {
    return {
      items: [...list],
      swapped: false,
      previous: null,
    };
  }

  const previous = list[swapIndex];
  const items = list.map((item, idx) => (idx === swapIndex ? replacement : item));
  return {
    items,
    swapped: true,
    previous,
  };
}

function makeFreshSetId(seed?: string): string {
  if (seed) return seed;
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Builds the replacement `WorkoutExercise` when swapping an exercise in-place.
 *
 * - Prefills the initial set from `priorStats.lastTime` when the user has previously
 *   logged the replacement exercise (respecting the replacement exercise's log mode).
 * - Otherwise initializes a clean mode-appropriate starter set (`10 kg × 10`, `10 reps`,
 *   or `60s` hold) with no stale notes or drop stages carried over from the old exercise.
 */
export function buildSwappedWorkoutExercise(
  replacement: Omit<ExerciseItem, 'uid'>,
  priorStats?: PriorExerciseStats,
  setIdOverride?: string
): WorkoutExercise {
  const mode = getExerciseLogMode(replacement);
  const last = priorStats?.lastTime ?? null;

  let starterSet: WorkoutSet;
  let initialWeightInputMode: WorkoutExercise['weightInputMode'];
  if (last && last.reps > 0) {
    if (mode === 'weighted') {
      if (last.loadMode === 'plates') {
        initialWeightInputMode = 'plates';
      }
      starterSet = {
        id: makeFreshSetId(setIdOverride),
        weightType: last.weightType === 'bodyweight' && last.weightKg <= 0 ? 'weight' : last.weightType,
        weightKg: Math.max(0, last.weightKg),
        reps: Math.max(1, Math.round(last.reps)),
        ...(last.loadMode === 'plates'
          ? {
              loadMode: 'plates' as const,
              perSideKg:
                last.perSideKg !== undefined
                  ? Math.max(0, last.perSideKg)
                  : Math.max(0, (last.weightKg - (last.barWeightKg || 0)) / 2),
              ...(last.barWeightKg && last.barWeightKg > 0 ? { barWeightKg: last.barWeightKg } : {}),
            }
          : {}),
      };
    } else if (mode === 'timed') {
      starterSet = {
        id: makeFreshSetId(setIdOverride),
        weightType: 'bodyweight',
        weightKg: Math.max(0, last.weightKg),
        reps: Math.min(3600, Math.max(5, Math.round(last.reps))),
      };
    } else {
      starterSet = {
        id: makeFreshSetId(setIdOverride),
        weightType: 'bodyweight',
        weightKg: Math.max(0, last.weightKg),
        reps: Math.max(1, Math.round(last.reps)),
      };
    }
  } else {
    starterSet = {
      id: makeFreshSetId(setIdOverride),
      weightType: mode === 'weighted' ? 'weight' : 'bodyweight',
      weightKg: mode === 'weighted' ? 10 : 0,
      reps: mode === 'timed' ? 60 : 10,
    };
  }

  return {
    exerciseId: replacement.id,
    name: replacement.name,
    category: replacement.category,
    type: replacement.type,
    imageUrl: replacement.imageUrl || '',
    ...(initialWeightInputMode ? { weightInputMode: initialWeightInputMode } : {}),
    sets: [starterSet],
  };
}
