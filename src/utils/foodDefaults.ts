/**
 * @file src/utils/foodDefaults.ts
 * Normalization and clamp helpers for per-food default gram quantities.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/components/FoodTab.tsx, src/context/GymDataContext.tsx
 * - Tests: src/utils/foodDefaults.test.ts
 * - Note: Used by GymDataContext sanitizers and FoodTab.
 */
import type { FoodItem } from '../types';

export const MIN_DEFAULT_GRAMS = 0.5;
export const MAX_DEFAULT_GRAMS = 10000;

/**
 * Normalizes a food item's optional fixed/usual serving weight in grams.
 * Returns undefined when unset, blank, non-finite, or <= 0 so callers can omit
 * the optional key from Firestore documents cleanly.
 */
export function normalizeDefaultGrams(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const parsed = typeof raw === 'number' ? raw : parseFloat(String(raw).trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  const rounded = Math.round(parsed * 10) / 10;
  return Math.min(MAX_DEFAULT_GRAMS, Math.max(MIN_DEFAULT_GRAMS, rounded));
}

/**
 * Returns the initial grams string to pre-fill in the Log Food modal.
 */
export function resolveInitialLogGrams(
  food: Pick<FoodItem, 'defaultGrams'> | null | undefined
): string {
  const normalized = normalizeDefaultGrams(food?.defaultGrams);
  return normalized !== undefined ? String(normalized) : '';
}

/**
 * Builds an updated FoodItem payload (without uid) with defaultGrams set or cleared.
 */
export function buildFoodWithDefaultGrams(
  food: FoodItem,
  nextDefaultGrams: unknown
): Omit<FoodItem, 'uid'> {
  const normalized = normalizeDefaultGrams(nextDefaultGrams);
  const base: Omit<FoodItem, 'uid'> = {
    id: food.id,
    name: food.name,
    servingSize: food.servingSize,
    calories: food.calories,
    protein: food.protein,
    isCustom: food.isCustom,
  };
  if (food.category !== undefined) {
    base.category = food.category;
  }
  if (normalized !== undefined) {
    base.defaultGrams = normalized;
  }
  return base;
}

/**
 * Returns true when a valid entered gram value differs from the saved default weight.
 */
export function hasChangedDefaultGrams(
  savedDefault: number | undefined,
  enteredGrams: number | null
): boolean {
  const normalizedEntered = normalizeDefaultGrams(enteredGrams);
  if (normalizedEntered === undefined) return false;
  const normalizedSaved = normalizeDefaultGrams(savedDefault);
  return normalizedSaved !== normalizedEntered;
}
