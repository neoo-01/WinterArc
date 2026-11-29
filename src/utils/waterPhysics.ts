export interface FluidSpringState {
  pos: number;
  vel: number;
  slosh: number;
  swirlDir: 1 | -1;
}

const SPRING_STIFFNESS = 48;
// Near-critically damped (~0.95) for snappy, organic liquid travel with clean settle
const SPRING_DAMPING = 2 * Math.sqrt(SPRING_STIFFNESS) * 0.95;
const SLOSH_DECAY = 2.8;

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function createInitialFluidState(hasInitialWater: boolean): FluidSpringState {
  return {
    pos: 0,
    vel: 0,
    slosh: hasInitialWater ? 0.78 : 0,
    swirlDir: 1,
  };
}

/**
 * Apply a smooth, direction-aware slosh impulse when water is added (delta > 0)
 * or undone/removed (delta < 0).
 */
export function triggerFluidImpulse(
  state: FluidSpringState,
  deltaRatio: number
): FluidSpringState {
  if (!Number.isFinite(deltaRatio) || Math.abs(deltaRatio) < 0.0001) {
    return state;
  }
  const magnitude = Math.min(1, Math.max(0.32, Math.abs(deltaRatio) * 2.4));
  const swirlDir: 1 | -1 = deltaRatio > 0 ? 1 : -1;
  return {
    ...state,
    slosh: Math.min(1.25, state.slosh * 0.45 + magnitude * 0.85),
    swirlDir,
  };
}

/**
 * Advance the fluid spring one simulation step with guaranteed numerical stability,
 * zero negative values, and clean convergence to both 0 (empty) and 1 (full).
 */
export function stepFluidSpring(
  state: FluidSpringState,
  rawTargetRatio: number,
  rawDt: number
): FluidSpringState {
  const target = clamp01(rawTargetRatio);
  const dt = Math.min(0.033, Math.max(0.001, Number.isFinite(rawDt) ? rawDt : 0.016));

  let { pos, vel, slosh, swirlDir } = state;

  const displacement = target - pos;
  const accel = displacement * SPRING_STIFFNESS - vel * SPRING_DAMPING;

  vel += accel * dt;
  pos += vel * dt;

  // Never dip below empty or excessively past full
  if (pos < 0) {
    pos = 0;
    if (vel < 0) vel = 0;
  } else if (pos > 1.012) {
    pos = 1.012;
    if (vel > 0) vel = 0;
  }

  // Clean snap once imperceptibly close and nearly at rest
  if (Math.abs(target - pos) < 0.0012 && Math.abs(vel) < 0.008) {
    pos = target;
    vel = 0;
  }

  slosh = slosh * Math.exp(-dt * SLOSH_DECAY);
  if (slosh < 0.003) {
    slosh = 0;
  }

  return { pos, vel, slosh, swirlDir };
}

/**
 * Smoothly tapers wave height near 0% (empty) and 100% (full) so draining to zero
 * on Undo glides seamlessly beneath the rim instead of abruptly popping off.
 */
export function computeWaveDamping(ratio: number): number {
  const r = clamp01(ratio);
  const bottomFade = smoothstep(0, 0.09, r);
  const topFade = 1 - smoothstep(0.94, 1.0, r) * 0.72;
  return bottomFade * topFade;
}

/**
 * Computes vertical waterline coordinate (in CSS pixels) inside a circular vessel.
 * Below 0.02 ratio, subtly sinks below cssSize so waves never flicker at the rim.
 */
export function computeFluidBaseY(
  ratio: number,
  cssSize: number,
  maxWaveAmp: number
): number {
  const r = clamp01(ratio);
  if (r <= 0.0005) {
    return cssSize + maxWaveAmp + 4;
  }
  const sinkOffset = (1 - smoothstep(0, 0.04, r)) * (maxWaveAmp + 4);
  return cssSize * (1 - r) + sinkOffset;
}

export function formatWaterReadout(
  displayMl: number,
  targetMl: number
): { litersLabel: string; remainingLabel: string } {
  const safeMl = Math.max(0, Math.round(Number.isFinite(displayMl) ? displayMl : 0));
  const safeTarget = Math.max(1, Math.round(Number.isFinite(targetMl) ? targetMl : 3000));
  const remaining = Math.max(0, safeTarget - safeMl);
  return {
    litersLabel: `${(safeMl / 1000).toFixed(2)} L`,
    remainingLabel: remaining > 0 ? `${remaining} ml remaining` : 'Target reached',
  };
}
