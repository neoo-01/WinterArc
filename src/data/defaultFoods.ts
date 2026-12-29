/**
 * @file src/data/defaultFoods.ts
 * Built-in default food catalog seeded for new accounts.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/context/GymDataContext.tsx
 * - Tests: src/data/seedCheck.test.ts, src/utils/search.test.ts
 * - Note: Seeded by GymDataContext.createInitialSeedBundle(). Covered by src/data/seedCheck.test.ts.
 */
import type { FoodItem } from '../types';

export type SeedFood = Omit<FoodItem, 'uid'>;

// User-managed food library: no pre-seeded dishes so users add accurate homemade portions themselves.
export const DEFAULT_FOODS: SeedFood[] = [];
