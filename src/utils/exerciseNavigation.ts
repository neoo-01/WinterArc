/**
 * @file src/utils/exerciseNavigation.ts
 * Pure scroll-targeting helpers for jumping cleanly to next/previous exercises inside WorkoutTab.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/ScrollNavButtons.tsx, src/components/WorkoutTab.tsx
 * - Tests: src/utils/exerciseNavigation.test.ts
 * - Note: Shared between WorkoutTab and ScrollNavButtons.
 * - CLEANUP (internal-only export; keep code, optional un-export): DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
 */
export const DEFAULT_EXERCISE_SCROLL_OFFSET_PX = 76;
export const DEFAULT_EXERCISE_MATCH_TOLERANCE_PX = 28;
export const RAPID_JUMP_CHAIN_WINDOW_MS = 850;
export const RECENT_SELECTION_WINDOW_MS = 4500;

export interface ExerciseJumpTarget {
  targetIndex: number;
  total: number;
  wrapped: boolean;
}

export type NextExerciseTarget = ExerciseJumpTarget;

export interface LastExerciseJump {
  index: number;
  timestamp: number;
}

/**
 * Given the viewport-relative `top` coordinates (from `getBoundingClientRect().top`)
 * of all rendered exercise cards in DOM order, selects the next exercise card below
 * the sticky header anchor line.
 */
export function findNextExerciseTarget(
  cardViewportTops: readonly number[],
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): ExerciseJumpTarget | null {
  const total = cardViewportTops.length;
  if (total === 0) return null;
  if (total === 1) {
    return { targetIndex: 0, total: 1, wrapped: false };
  }

  const threshold = headerOffsetPx + tolerancePx;
  for (let i = 0; i < total; i++) {
    if (cardViewportTops[i] > threshold) {
      return { targetIndex: i, total, wrapped: false };
    }
  }

  return { targetIndex: 0, total, wrapped: true };
}

/**
 * Given the viewport-relative `top` coordinates of all rendered exercise cards,
 * selects the previous exercise card above the sticky header anchor line.
 *
 * - Returns `null` if there are no exercise cards.
 * - If only one card exists, targets index `0` without wrapping.
 * - Finds the last card strictly above `headerOffsetPx - tolerancePx` so clicking
 *   while aligned on Exercise k moves cleanly to Exercise k - 1.
 * - When already at or above Exercise 1, wraps cleanly to the last exercise.
 */
export function findPrevExerciseTarget(
  cardViewportTops: readonly number[],
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): ExerciseJumpTarget | null {
  const total = cardViewportTops.length;
  if (total === 0) return null;
  if (total === 1) {
    return { targetIndex: 0, total: 1, wrapped: false };
  }

  const threshold = headerOffsetPx - tolerancePx;
  for (let i = total - 1; i >= 0; i--) {
    if (cardViewportTops[i] < threshold) {
      return { targetIndex: i, total, wrapped: false };
    }
  }

  return { targetIndex: total - 1, total, wrapped: true };
}

/**
 * Resolves the next exercise target while supporting rapid consecutive taps
 * during an in-flight smooth scroll.
 */
export function resolveNextExerciseJump(
  cardViewportTops: readonly number[],
  lastJump: LastExerciseJump | null,
  nowMs: number,
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): ExerciseJumpTarget | null {
  const total = cardViewportTops.length;
  if (total === 0) return null;
  if (total === 1) {
    return { targetIndex: 0, total: 1, wrapped: false };
  }

  if (
    lastJump &&
    lastJump.index >= 0 &&
    lastJump.index < total &&
    nowMs - lastJump.timestamp >= 0 &&
    nowMs - lastJump.timestamp <= RAPID_JUMP_CHAIN_WINDOW_MS
  ) {
    const nextIndex = (lastJump.index + 1) % total;
    return {
      targetIndex: nextIndex,
      total,
      wrapped: nextIndex === 0,
    };
  }

  return findNextExerciseTarget(cardViewportTops, headerOffsetPx, tolerancePx);
}

/**
 * Resolves the previous exercise target while supporting rapid consecutive taps
 * during an in-flight smooth scroll.
 */
export function resolvePrevExerciseJump(
  cardViewportTops: readonly number[],
  lastJump: LastExerciseJump | null,
  nowMs: number,
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): ExerciseJumpTarget | null {
  const total = cardViewportTops.length;
  if (total === 0) return null;
  if (total === 1) {
    return { targetIndex: 0, total: 1, wrapped: false };
  }

  if (
    lastJump &&
    lastJump.index >= 0 &&
    lastJump.index < total &&
    nowMs - lastJump.timestamp >= 0 &&
    nowMs - lastJump.timestamp <= RAPID_JUMP_CHAIN_WINDOW_MS
  ) {
    const prevIndex = (lastJump.index - 1 + total) % total;
    return {
      targetIndex: prevIndex,
      total,
      wrapped: prevIndex === total - 1,
    };
  }

  return findPrevExerciseTarget(cardViewportTops, headerOffsetPx, tolerancePx);
}

/**
 * Determines which exercise card is currently focused/selected in the viewport
 * so the floating "+" button inserts the new exercise right after it.
 *
 * - If the user recently jumped to an exercise via Next/Prev (within the active
 *   selection window and still not manually scrolled away), honors that index.
 * - Otherwise picks the last card whose top is at or above `headerOffsetPx + tolerancePx`
 *   (the card currently occupying the reading anchor), or index `0` if the user is above
 *   the first card.
 */
export function findCurrentExerciseIndex(
  cardViewportTops: readonly number[],
  lastJump: LastExerciseJump | null,
  nowMs: number,
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): number | null {
  const total = cardViewportTops.length;
  if (total === 0) return null;
  if (total === 1) return 0;

  if (
    lastJump &&
    lastJump.index >= 0 &&
    lastJump.index < total &&
    nowMs - lastJump.timestamp >= 0 &&
    nowMs - lastJump.timestamp <= RECENT_SELECTION_WINDOW_MS
  ) {
    return lastJump.index;
  }

  const anchor = headerOffsetPx + tolerancePx;
  let currentIndex = -1;
  for (let i = 0; i < total; i++) {
    if (cardViewportTops[i] <= anchor) {
      currentIndex = i;
    } else {
      break;
    }
  }

  return currentIndex >= 0 ? currentIndex : 0;
}

/**
 * Pure immutable insertion helper: inserts `item` immediately after `afterIndex`.
 * If `afterIndex` is null, undefined, or out of upper bounds, appends to the end.
 * Returns both the updated array and the exact index where the item was placed.
 */
export function insertExerciseAfterIndex<T>(
  list: readonly T[],
  item: T,
  afterIndex: number | null | undefined
): { items: T[]; insertedIndex: number } {
  if (
    afterIndex === null ||
    afterIndex === undefined ||
    !Number.isInteger(afterIndex) ||
    afterIndex < 0 ||
    afterIndex >= list.length
  ) {
    return {
      items: [...list, item],
      insertedIndex: list.length,
    };
  }

  const insertAt = afterIndex + 1;
  const items = [...list.slice(0, insertAt), item, ...list.slice(insertAt)];
  return { items, insertedIndex: insertAt };
}

/**
 * Computes the target document `scrollY` needed to align an exercise card's top
 * edge cleanly below the sticky top navigation bar, clamped to `>= 0`.
 */
export function computeExerciseScrollTop(
  currentScrollY: number,
  cardViewportTop: number,
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX
): number {
  if (!Number.isFinite(currentScrollY) || !Number.isFinite(cardViewportTop)) {
    return 0;
  }
  return Math.max(0, Math.round(currentScrollY + cardViewportTop - headerOffsetPx));
}

export const INSERT_EXERCISE_AFTER_EVENT = 'winterarc:insert-exercise-after';

export interface InsertExerciseAfterDetail {
  afterIndex: number | null;
  afterName: string | null;
}
