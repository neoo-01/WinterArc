import type { RectLike } from './touchPointer';

export interface TouchHintEnvironment {
  isCoarsePointer: boolean;
  hasTouchPoints: boolean;
  viewportWidth: number;
  prefersReducedMotion: boolean;
  alreadyShownInSession: boolean;
  forcePreview?: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface TouchHintFrame {
  /** Viewport X coordinate of the fingertip contact point */
  x: number;
  /** Viewport Y coordinate of the fingertip contact point */
  y: number;
  /** Smooth 0..1 visibility envelope (fades in at start, fades out at end) */
  opacity: number;
  /** Gentle touch-down / lift-up scale (1.12 -> 1.0 -> 1.08) */
  scale: number;
  /** Subtle wrist rotation (deg) leaning organically into horizontal glide velocity */
  tiltDeg: number;
  /** Soft frost-contact ring pulse intensity (0..1) */
  contactStrength: number;
  /** Whether synthetic touch hover should be emitted on this frame */
  pointerActive: boolean;
}

export const TOUCH_HINT_SESSION_KEY = 'winterarc_signin_touch_hint_seen_v1';

/**
 * Decides whether the sleek one-shot mobile touch-hover hint should play on Sign-In.
 * - Never plays when reduced motion is enabled.
 * - Never plays on desktop fine-pointer mice (including touch-enabled laptops at wide desktop widths).
 * - Plays once per session on mobile/coarse-pointer devices (or when explicitly forced in local preview).
 */
export function shouldShowMobileTouchHint(env: TouchHintEnvironment): boolean {
  if (env.prefersReducedMotion) return false;
  if (env.forcePreview) return true;
  if (env.alreadyShownInSession) return false;
  if (env.isCoarsePointer) return true;
  return env.hasTouchPoints && env.viewportWidth <= 820;
}

/**
 * Builds an organic clockwise U-arc of waypoints across the 4 Sign-In showcase tiles:
 * Workouts (top-left) -> Hydration (top-right) -> Naam Jap (bottom-right) -> Nutrition (bottom-left).
 * Adjacent-only transitions keep the fingertip continuously illuminating frosted tiles with zero dead jumps.
 */
export function buildTouchHintWaypoints(tileRects: {
  workouts?: RectLike | null;
  hydration?: RectLike | null;
  nutrition?: RectLike | null;
  naamJap?: RectLike | null;
}): Point2D[] {
  const ordered: Point2D[] = [];

  if (tileRects.workouts && tileRects.workouts.width > 0 && tileRects.workouts.height > 0) {
    ordered.push({
      x: tileRects.workouts.left + tileRects.workouts.width * 0.26,
      y: tileRects.workouts.top + tileRects.workouts.height * 0.56,
    });
  }
  if (tileRects.hydration && tileRects.hydration.width > 0 && tileRects.hydration.height > 0) {
    ordered.push({
      x: tileRects.hydration.left + tileRects.hydration.width * 0.72,
      y: tileRects.hydration.top + tileRects.hydration.height * 0.46,
    });
  }
  if (tileRects.naamJap && tileRects.naamJap.width > 0 && tileRects.naamJap.height > 0) {
    ordered.push({
      x: tileRects.naamJap.left + tileRects.naamJap.width * 0.72,
      y: tileRects.naamJap.top + tileRects.naamJap.height * 0.56,
    });
  }
  if (tileRects.nutrition && tileRects.nutrition.width > 0 && tileRects.nutrition.height > 0) {
    ordered.push({
      x: tileRects.nutrition.left + tileRects.nutrition.width * 0.28,
      y: tileRects.nutrition.top + tileRects.nutrition.height * 0.52,
    });
  }

  return ordered;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleSplinePoint(waypoints: readonly Point2D[], u: number): Point2D {
  const n = waypoints.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n === 1) return waypoints[0];

  const clamped = clamp01(u);
  const segCount = n - 1;
  const scaled = clamped * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = waypoints[Math.max(0, idx - 1)];
  const p1 = waypoints[idx];
  const p2 = waypoints[Math.min(n - 1, idx + 1)];
  const p3 = waypoints[Math.min(n - 1, idx + 2)];

  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
    y: catmullRom(p0.y, p1.y, p2.y, p3.y, localT),
  };
}

/**
 * Samples the complete visual & pointer state for a given normalized animation progress `progress ∈ [0, 1]`.
 *
 * Phases:
 * - [0.00, 0.14]: Graceful fade-in + fingertip touch-down onto the first card
 * - [0.14, 0.86]: Silky Catmull-Rom glide illuminating cards directly beneath the fingertip
 * - [0.86, 1.00]: Gentle fingertip lift-off + clean fade-out (releases synthetic pointer)
 */
export function sampleTouchHintFrame(
  waypoints: readonly Point2D[],
  rawProgress: number
): TouchHintFrame {
  const p = clamp01(rawProgress);
  if (waypoints.length === 0) {
    return {
      x: 0,
      y: 0,
      opacity: 0,
      scale: 1,
      tiltDeg: 0,
      contactStrength: 0,
      pointerActive: false,
    };
  }

  // Remap motion travel smoothly over [0.06, 0.94] so touch-down settles briefly before gliding
  const travelU = easeInOutSine(clamp01((p - 0.06) / 0.88));
  const pos = sampleSplinePoint(waypoints, travelU);
  const ahead = sampleSplinePoint(waypoints, Math.min(1, travelU + 0.02));
  const dx = ahead.x - pos.x;

  // Opacity & touch-down/lift-off envelope
  let opacity = 1;
  let scale = 1;
  let contactStrength = 1;

  if (p < 0.14) {
    const enterT = easeInOutSine(p / 0.14);
    opacity = enterT;
    scale = 1.12 - 0.12 * enterT;
    contactStrength = enterT;
  } else if (p > 0.86) {
    const exitT = easeInOutSine((p - 0.86) / 0.14);
    opacity = 1 - exitT;
    scale = 1 + 0.08 * exitT;
    contactStrength = 1 - exitT;
  }

  // Lean wrist subtly (-7° to +7°) with horizontal travel direction
  const tiltDeg = Math.max(-7, Math.min(7, dx * 0.55));
  const pointerActive = p >= 0.06 && p <= 0.9;

  return {
    x: Number(pos.x.toFixed(2)),
    y: Number(pos.y.toFixed(2)),
    opacity: Number(opacity.toFixed(3)),
    scale: Number(scale.toFixed(3)),
    tiltDeg: Number(tiltDeg.toFixed(2)),
    contactStrength: Number(contactStrength.toFixed(3)),
    pointerActive,
  };
}
