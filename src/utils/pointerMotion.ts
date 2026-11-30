export interface PointerVec2 {
  x: number;
  y: number;
  active: boolean;
}

export interface CardTiltResult {
  rotateX: number;
  rotateY: number;
  spotX: number; // 0..100 (%)
  spotY: number; // 0..100 (%)
}

export interface MagneticOffset {
  x: number;
  y: number;
}

export type TiltCardSize = 'compact' | 'medium' | 'large';

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  baseAlpha: number;
  phase: number;
  swayAmp: number;
  depth: number; // 0.35..1.0 (far bokeh -> crisp near snow)
  glow: number; // 0..1 proximity illumination
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Returns a calibrated max 3D tilt angle (degrees) based on modal/card footprint
 * so compact cards feel lively while larger form/scrollable modals stay steady and easy to click.
 */
export function getCalibratedTiltMaxDeg(size: TiltCardSize): number {
  switch (size) {
    case 'compact':
      return 4.4;
    case 'medium':
      return 2.2;
    case 'large':
      return 1.35;
  }
}

/**
 * Computes subtle Apple-style 3D perspective tilt and specular spotlight coordinates
 * from normalized local pointer coordinates `nx, ny` in `[-1, 1]`.
 */
export function computeTiltTransform(
  nx: number,
  ny: number,
  maxDeg = 4.4
): CardTiltResult {
  const cx = clamp(nx, -1, 1);
  const cy = clamp(ny, -1, 1);
  const limit = Math.max(0, maxDeg);
  return {
    rotateX: Number((-cy * limit).toFixed(3)),
    rotateY: Number((cx * limit).toFixed(3)),
    spotX: Number((((cx + 1) * 0.5) * 100).toFixed(2)),
    spotY: Number((((cy + 1) * 0.5) * 100).toFixed(2)),
  };
}

/**
 * Computes a refined magnetic translation offset for buttons and interactive tiles.
 */
export function computeMagneticOffset(
  nx: number,
  ny: number,
  maxPx = 6
): MagneticOffset {
  const cx = clamp(nx, -1, 1);
  const cy = clamp(ny, -1, 1);
  const limit = Math.max(0, maxPx);
  return {
    x: Number((cx * limit).toFixed(2)),
    y: Number((cy * limit).toFixed(2)),
  };
}

/**
 * Deterministically seeds a layered organic winter snow & bokeh dust field
 * across `[0..width, 0..height]`. Far particles float softly as larger blurred bokeh orbs;
 * near particles drift slightly faster as crisp winter snow motes.
 */
export function createAmbientParticles(
  count: number,
  width: number,
  height: number
): AmbientParticle[] {
  const safeCount = Math.max(0, Math.min(140, Math.floor(count)));
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const out: AmbientParticle[] = [];

  // Deterministic LCG so SSR/tests/first-paint are reproducible and evenly distributed
  let seed = 48271;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < safeCount; i += 1) {
    const depth = 0.35 + nextRand() * 0.65;
    // Far bokeh orbs are larger & softer; near snow specks are crisp & compact
    const isFarBokeh = depth < 0.56;
    const baseRadius = isFarBokeh
      ? 2.8 + nextRand() * 3.4
      : 1.05 + nextRand() * 1.9 * depth;
    const baseAlpha = isFarBokeh
      ? 0.12 + nextRand() * 0.16
      : 0.24 + nextRand() * 0.42;

    out.push({
      x: nextRand() * w,
      y: nextRand() * h,
      vx: (nextRand() - 0.45) * 6.5 * depth, // gentle winter breeze drift
      vy: (7 + nextRand() * 17) * depth, // natural calm downward winter snowfall
      baseRadius,
      baseAlpha,
      phase: nextRand() * Math.PI * 2,
      swayAmp: 6 + nextRand() * 12 * depth,
      depth,
      glow: 0,
    });
  }
  return out;
}

/**
 * Advances organic winter snow & bokeh dust positions in-place with soft cursor
 * parting/swirl and proximity glow. Zero per-frame allocations for locked 60–120fps.
 */
export function stepAmbientParticles(
  particles: AmbientParticle[],
  width: number,
  height: number,
  pointer: PointerVec2,
  dtSec: number,
  influenceRadius = 165
): void {
  const dt = clamp(dtSec, 0, 0.05);
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const rMax = Math.max(1, influenceRadius);
  const rMaxSq = rMax * rMax;

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.phase += dt * (0.9 + p.depth * 0.7);

    // Calm winter snowfall with organic lateral flutter
    let stepVx = p.vx + Math.sin(p.phase) * p.swayAmp;
    let stepVy = p.vy + Math.cos(p.phase * 0.7) * 2.2 * p.depth;
    let targetGlow = 0;

    if (pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0.01 && distSq < rMaxSq) {
        const dist = Math.sqrt(distSq);
        const proximity = 1 - dist / rMax; // 0..1
        targetGlow = proximity;
        // Soft organic parting + subtle curl around the pointer like winter air
        const push = proximity * proximity * 96 * p.depth;
        const nx = dx / dist;
        const ny = dy / dist;
        stepVx += (nx * push) + (-ny * push * 0.32);
        stepVy += (ny * push) + (nx * push * 0.32);
      }
    }

    p.x += stepVx * dt;
    p.y += stepVy * dt;
    p.glow += (targetGlow - p.glow) * Math.min(1, dt * 8);

    // Seamless wrap-around with generous margin so bokeh orbs never pop in/out
    const pad = 20;
    if (p.x < -pad) p.x = w + pad;
    else if (p.x > w + pad) p.x = -pad;

    if (p.y > h + pad) p.y = -pad;
    else if (p.y < -pad) p.y = h + pad;
  }
}
