/**
 * @file src/utils/dayTransition.ts
 * Pure direction comparison (-1/0/1) and slide offset math for date-switching animations.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/AuthGateAndShell.tsx, src/components/BodyTab.tsx, src/components/DashboardTab.tsx, src/components/DayTransitionStage.tsx, src/components/FoodTab.tsx, src/components/NaamJapTab.tsx, src/components/WaterTab.tsx, src/components/WorkoutTab.tsx
 * - Tests: src/utils/dayTransition.test.ts
 * - Note: Used by DayTransitionStage and all day-scoped tabs.
 */
export type DayDirection = -1 | 0 | 1;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Compares two YYYY-MM-DD local date keys and returns the chronological step direction:
 * - `-1` when moving to an earlier day (e.g., Yesterday)
 * - `+1` when moving to a later day (e.g., Tomorrow)
 * - `0` when dates are identical or malformed
 */
export function compareDateDirection(prevDate: string, nextDate: string): DayDirection {
  if (!DATE_KEY_RE.test(prevDate) || !DATE_KEY_RE.test(nextDate)) return 0;
  if (nextDate < prevDate) return -1;
  if (nextDate > prevDate) return 1;
  return 0;
}

/**
 * Returns horizontal slide offsets (in px) for the day-switch page animation:
 * - Moving to an earlier day (`-1`, Yesterday): current page glides RIGHT (`exitX > 0`)
 *   and the previous day enters from the LEFT (`enterX < 0`).
 * - Moving to a later day (`+1`, Tomorrow): current page glides LEFT (`exitX < 0`)
 *   and the next day enters from the RIGHT (`enterX > 0`).
 */
export function getDaySlideOffsets(
  direction: DayDirection,
  distance = 48
): { enterX: number; exitX: number } {
  if (direction < 0) {
    return { enterX: -distance, exitX: distance };
  }
  if (direction > 0) {
    return { enterX: distance, exitX: -distance };
  }
  return { enterX: 0, exitX: 0 };
}
