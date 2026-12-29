/**
 * @file src/utils/exerciseReorder.ts
 * Pure array move, pointer drag-target index, and edge auto-scroll speed calculations.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/ExerciseReorderList.tsx
 * - Tests: src/utils/exerciseReorder.test.ts
 * - Note: Used by ExerciseReorderList.
 */
export interface ItemRect {
  top: number;
  height: number;
}

/**
 * Moves an element immutably from `fromIndex` to `toIndex`, clamping bounds safely.
 */
export function moveItem<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  const len = list.length;
  if (len <= 1) return [...list];
  const from = Math.max(0, Math.min(len - 1, fromIndex));
  const to = Math.max(0, Math.min(len - 1, toIndex));
  if (from === to) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Computes the destination slot index for a dragged card using midpoint comparison
 * with a directional hysteresis threshold to prevent oscillation on variable-height cards.
 */
export function computeDragTargetIndex(
  rects: readonly ItemRect[],
  activeIndex: number,
  pointerY: number,
  hysteresis = 0.08
): number {
  const len = rects.length;
  if (len <= 1) return 0;
  const clampedActive = Math.max(0, Math.min(len - 1, activeIndex));
  const clampedHyst = Math.max(0, Math.min(0.35, hysteresis));

  // Moving upward: must cross above the item's upper threshold (0.5 - hysteresis)
  for (let i = 0; i < clampedActive; i++) {
    const r = rects[i];
    const threshold = r.top + r.height * (0.5 - clampedHyst);
    if (pointerY < threshold) {
      return i;
    }
  }

  // Moving downward: must cross below the item's lower threshold (0.5 + hysteresis)
  for (let i = len - 1; i > clampedActive; i--) {
    const r = rects[i];
    const threshold = r.top + r.height * (0.5 + clampedHyst);
    if (pointerY > threshold) {
      return i;
    }
  }

  return clampedActive;
}

/**
 * Calculates smooth quadratic edge auto-scroll velocity (px per 16ms frame)
 * when dragging near the top or bottom of the viewport.
 */
export function computeEdgeScrollSpeed(
  pointerClientY: number,
  viewportHeight: number,
  edgeZonePx = 88,
  maxSpeedPx = 18
): number {
  if (!Number.isFinite(pointerClientY) || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return 0;
  }
  const zone = Math.max(20, Math.min(edgeZonePx, viewportHeight * 0.35));

  if (pointerClientY < zone) {
    const ratio = Math.min(1, Math.max(0, (zone - pointerClientY) / zone));
    return -Math.round(ratio * ratio * maxSpeedPx * 100) / 100;
  }

  const distFromBottom = viewportHeight - pointerClientY;
  if (distFromBottom < zone) {
    const ratio = Math.min(1, Math.max(0, (zone - distFromBottom) / zone));
    return Math.round(ratio * ratio * maxSpeedPx * 100) / 100;
  }

  return 0;
}
