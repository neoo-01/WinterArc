/**
 * @file src/utils/malaRingPhysics.ts
 * Spring physics & SVG ring geometry constants for SacredMalaOrb progress ring.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/SacredMalaOrb.tsx
 * - Tests: src/utils/malaRingPhysics.test.ts
 * - Note: Pure numeric module with unit tests.
 */
export interface MalaRingSpringState {
  pos: number;
  vel: number;
}

export interface MalaRingGeometry {
  ratio: number;
  strokeDashoffset: number;
  arcOpacity: number;
  leadingX: number;
  leadingY: number;
  sparkOpacity: number;
}

export const ORB_CENTER = 160;
export const ORB_RING_RADIUS = 128;
export const ORB_RING_CIRCUMFERENCE = 2 * Math.PI * ORB_RING_RADIUS;

/** Gentle settle beat when switching tabs or dates before sweeping up from 0 (matches Water bottle). */
export const ORB_TAB_SETTLE_DELAY_MS = 160;

// Near-critically damped organic spring — mirrors WaterTab's fluid feel tuned for a circular arc.
const SPRING_STIFFNESS = 56;
const SPRING_DAMPING = 2 * Math.sqrt(SPRING_STIFFNESS) * 0.94;

export function clampRingRatio(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clampRingRatio((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function createInitialMalaRingState(initialRatio = 0): MalaRingSpringState {
  return {
    pos: clampRingRatio(initialRatio),
    vel: 0,
  };
}

export function isMalaRingAtRest(
  state: MalaRingSpringState,
  rawTargetRatio: number
): boolean {
  const target = clampRingRatio(rawTargetRatio);
  return Math.abs(target - state.pos) < 0.0008 && Math.abs(state.vel) < 0.006;
}

/**
 * Advance the sacred ring spring by one frame (`rawDt` seconds).
 * Guaranteed numerically stable, clamped to [0, 1], and snaps cleanly to rest
 * so the requestAnimationFrame loop can stop with 0% idle CPU/GPU usage.
 */
export function stepMalaRingSpring(
  state: MalaRingSpringState,
  rawTargetRatio: number,
  rawDt: number
): MalaRingSpringState {
  const target = clampRingRatio(rawTargetRatio);
  const dt = Math.min(0.033, Math.max(0.001, Number.isFinite(rawDt) ? rawDt : 0.016));

  let { pos, vel } = state;

  const displacement = target - pos;
  const accel = displacement * SPRING_STIFFNESS - vel * SPRING_DAMPING;

  vel += accel * dt;
  pos += vel * dt;

  if (pos < 0) {
    pos = 0;
    if (vel < 0) vel = 0;
  } else if (pos > 1) {
    pos = 1;
    if (vel > 0) vel = 0;
  }

  if (Math.abs(target - pos) < 0.0008 && Math.abs(vel) < 0.006) {
    pos = target;
    vel = 0;
  }

  return { pos, vel };
}

/**
 * Compute synchronized SVG arc offset, arc visibility fade, and leading star tip
 * coordinates from a single animated progress ratio so arc & star stay in exact lockstep.
 */
export function computeMalaRingGeometry(rawRatio: number): MalaRingGeometry {
  const ratio = clampRingRatio(rawRatio);
  const strokeDashoffset = ORB_RING_CIRCUMFERENCE * (1 - ratio);

  // Smooth fade near 0 prevents a stray rounded stroke-cap dot when empty
  const arcOpacity = ratio <= 0.0005 ? 0 : smoothstep01(0, 0.016, ratio);

  const leadingAngleRad = ((-90 + ratio * 360) * Math.PI) / 180;
  const leadingX = ORB_CENTER + ORB_RING_RADIUS * Math.cos(leadingAngleRad);
  const leadingY = ORB_CENTER + ORB_RING_RADIUS * Math.sin(leadingAngleRad);

  // Leading star spark emerges smoothly out of the 12-o'clock Diya crest and merges cleanly back at 100%
  const emergeFade = smoothstep01(0.001, 0.022, ratio);
  const completeFade = 1 - smoothstep01(0.978, 0.999, ratio);
  const sparkOpacity = ratio <= 0.0005 || ratio >= 0.9995 ? 0 : emergeFade * completeFade;

  return {
    ratio,
    strokeDashoffset,
    arcOpacity,
    leadingX,
    leadingY,
    sparkOpacity,
  };
}

/**
 * Returns whether a milestone pearl at `beadIndex` (0-based out of `totalBeads`)
 * has been reached by the sweeping animated ratio.
 */
export function isMalaPearlLit(
  beadIndex: number,
  totalBeads: number,
  currentRatio: number
): boolean {
  if (totalBeads <= 0) return false;
  const threshold = (beadIndex + 1) / totalBeads;
  return clampRingRatio(currentRatio) >= threshold - 0.002;
}
