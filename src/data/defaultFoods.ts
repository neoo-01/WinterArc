import type { FoodItem } from '../types';

export type SeedFood = Omit<FoodItem, 'uid'>;

// User-managed food library: no pre-seeded dishes so users add accurate homemade portions themselves.
export const DEFAULT_FOODS: SeedFood[] = [];
