export const DEFAULT_EXERCISE_SCROLL_OFFSET_PX = 76;
export const DEFAULT_EXERCISE_MATCH_TOLERANCE_PX = 28;

export interface NextExerciseTarget {
  targetIndex: number;
  total: number;
  wrapped: boolean;
}

/**
 * Given the viewport-relative `top` coordinates (from `getBoundingClientRect().top`)
 * of all rendered exercise cards in DOM order, selects the next exercise card below
 * the sticky header anchor line.
 *
 * - Returns `null` if there are no exercise cards.
 * - If only one card exists, targets index `0` without wrapping.
 * - Finds the first card strictly below `headerOffsetPx + tolerancePx` so clicking
 *   from the top of the page lands on Exercise 1, and clicking while viewing
 *   Exercise k advances cleanly to Exercise k + 1 without getting stuck on sub-pixel
 *   or slight scroll jitter.
 * - When already at or past the last exercise card, wraps cleanly back to index `0`.
 */
export function findNextExerciseTarget(
  cardViewportTops: readonly number[],
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): NextExerciseTarget | null {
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

export const RAPID_JUMP_CHAIN_WINDOW_MS = 850;

/**
 * Resolves the next exercise target while supporting rapid consecutive taps
 * during an in-flight smooth scroll: if the user taps again within the chain
 * window of a previous jump, advances directly from that previous target index
 * instead of re-reading mid-scroll card coordinates.
 */
export function resolveNextExerciseJump(
  cardViewportTops: readonly number[],
  lastJump: { index: number; timestamp: number } | null,
  nowMs: number,
  headerOffsetPx: number = DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  tolerancePx: number = DEFAULT_EXERCISE_MATCH_TOLERANCE_PX
): NextExerciseTarget | null {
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
