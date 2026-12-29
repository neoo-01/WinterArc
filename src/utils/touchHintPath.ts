/**
 * @file src/utils/touchHintPath.ts
 * Path-waypoint generator & sampler animating the mobile touch-glide hint on SignInScreen.
 *
 * Links:
 * - Imports: src/utils/touchPointer.ts
 * - Imported by: src/components/SignInTouchHint.tsx
 * - Tests: src/utils/touchHintPath.test.ts
 * - Note: Used by SignInTouchHint.
 * - CLEANUP (test-only, not called internally): buildTouchHintWaypoints, sampleTouchHintFrame, sampleTouchHintTrail, buildTrailSvgPath
 */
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
  /** Gentle touch-down / lift-up scale (1.10 -> 1.0 -> 1.06) */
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
 * Decides whether the sleek mobile touch-hover hint should play on Sign-In.
 * - Never plays when reduced motion is enabled.
 * - Never plays on desktop fine-pointer mice (including touch-enabled laptops at wide desktop widths).
 * - Plays on mobile/coarse-pointer devices (or when explicitly forced in local preview).
 */
export function shouldShowMobileTouchHint(env: TouchHintEnvironment): boolean {
  if (env.prefersReducedMotion) return false;
  if (env.forcePreview) return true;
  if (env.alreadyShownInSession) return false;
  if (env.isCoarsePointer) return true;
  return env.hasTouchPoints && env.viewportWidth <= 820;
}

/**
 * Pure launch gate that guarantees the Sign-In touch-hover intro NEVER starts
 * before the 3-second startup splash has completely finished (`introDone === true`).
 */
export function canLaunchMobileTouchHint(
  introDone: boolean,
  env: TouchHintEnvironment
): boolean {
  if (!introDone) return false;
  return shouldShowMobileTouchHint(env);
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
      x: tileRects.workouts.left + tileRects.workouts.width * 0.24,
      y: tileRects.workouts.top + tileRects.workouts.height * 0.54,
    });
  }
  if (tileRects.hydration && tileRects.hydration.width > 0 && tileRects.hydration.height > 0) {
    ordered.push({
      x: tileRects.hydration.left + tileRects.hydration.width * 0.74,
      y: tileRects.hydration.top + tileRects.hydration.height * 0.46,
    });
  }
  if (tileRects.naamJap && tileRects.naamJap.width > 0 && tileRects.naamJap.height > 0) {
    ordered.push({
      x: tileRects.naamJap.left + tileRects.naamJap.width * 0.74,
      y: tileRects.naamJap.top + tileRects.naamJap.height * 0.56,
    });
  }
  if (tileRects.nutrition && tileRects.nutrition.width > 0 && tileRects.nutrition.height > 0) {
    ordered.push({
      x: tileRects.nutrition.left + tileRects.nutrition.width * 0.26,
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
 * Samples the complete visual & pointer state for a given normalized pass progress `progress ∈ [0, 1]`.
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
    scale = 1.1 - 0.1 * enterT;
    contactStrength = enterT;
  } else if (p > 0.86) {
    const exitT = easeInOutSine((p - 0.86) / 0.14);
    opacity = 1 - exitT;
    scale = 1 + 0.06 * exitT;
    contactStrength = 1 - exitT;
  }

  // Lean pointer subtly (-8° to +8°) into horizontal travel direction
  const tiltDeg = Math.max(-8, Math.min(8, dx * 0.55));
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

/**
 * Samples a trailing ribbon of points immediately behind the fingertip for the icy glide wake.
 * Returns points ordered from oldest (tail) to newest (fingertip head).
 */
export function sampleTouchHintTrail(
  waypoints: readonly Point2D[],
  rawProgress: number,
  segments = 14,
  span = 0.13
): Point2D[] {
  if (waypoints.length < 2) return [];
  const p = clamp01(rawProgress);
  if (p <= 0.07 || p >= 0.96) return [];

  const headU = easeInOutSine(clamp01((p - 0.06) / 0.88));
  const tailU = Math.max(0, headU - span);
  const count = Math.max(2, segments);
  const pts: Point2D[] = [];
  for (let i = 0; i < count; i += 1) {
    const frac = i / (count - 1);
    const u = tailU + (headU - tailU) * frac;
    const pt = sampleSplinePoint(waypoints, u);
    pts.push({ x: Number(pt.x.toFixed(1)), y: Number(pt.y.toFixed(1)) });
  }
  return pts;
}

/**
 * Converts a sequence of trail points into a smooth SVG path `d` string.
 */
export function buildTrailSvgPath(points: readonly Point2D[]): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  return d;
}

export interface CenteredGlideFrame {
  /** Horizontal offset in px relative to stage center (-48..+48) */
  x: number;
  /** Gentle figure-8 vertical float in px (-6.5..+6.5) */
  y: number;
  /** Velocity-coupled pointer lean in degrees (-9.5..+9.5) */
  tiltDeg: number;
  /** Subtle speed-coupled scale breath (1.0..1.025) */
  scale: number;
  /** Synchronized horizontal translation in px for the 64px track glow inside the 128px rail */
  trackGlowX: number;
  /** Synchronized glow opacity peaking smoothly at maximum glide speed through center */
  trackGlowOpacity: number;
}

export const CENTERED_GLIDE_PERIOD_MS = 2600;

/**
 * Pure C-infinity harmonic figure-8 motion sampler for the centered Sign-In touch hint.
 * Eliminates multi-stop CSS keyframe braking by driving x, y, tilt, and track glow
 * from continuous trigonometric phase so motion stays liquid smooth at 60-120Hz.
 */
export function sampleCenteredGlideMotion(elapsedMs: number): CenteredGlideFrame {
  const safeMs = Number.isFinite(elapsedMs) ? elapsedMs : 0;
  const theta = (safeMs / CENTERED_GLIDE_PERIOD_MS) * Math.PI * 2;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  const x = sinT * 48;
  const y = -Math.sin(theta * 2) * 6.5;
  const tiltDeg = cosT * 9.5;
  const scale = 1 + 0.025 * cosT * cosT;
  // Track rail is 128px wide, highlight bar is 64px wide (center offset = 32px)
  const trackGlowX = 32 + x;
  const trackGlowOpacity = 0.6 + 0.38 * Math.abs(cosT);

  return {
    x: Number(x.toFixed(2)) || 0,
    y: Number(y.toFixed(2)) || 0,
    tiltDeg: Number(tiltDeg.toFixed(2)) || 0,
    scale: Number(scale.toFixed(4)) || 1,
    trackGlowX: Number(trackGlowX.toFixed(2)) || 0,
    trackGlowOpacity: Number(trackGlowOpacity.toFixed(3)) || 0,
  };
}

