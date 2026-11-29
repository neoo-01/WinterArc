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

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  baseAlpha: number;
  phase: number;
  depth: number; // 0.4..1.0 parallax layer weight
  glow: number; // 0..1 proximity boost
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes subtle Apple-style 3D perspective tilt and specular spotlight coordinates
 * from normalized local pointer coordinates `nx, ny` in `[-1, 1]`.
 */
export function computeTiltTransform(
  nx: number,
  ny: number,
  maxDeg = 5.5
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
 * Deterministically seeds a layered ambient particle field across `[0..width, 0..height]`.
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
    const depth = 0.42 + nextRand() * 0.58;
    const speed = (6 + nextRand() * 14) * depth;
    const angle = nextRand() * Math.PI * 2;
    out.push({
      x: nextRand() * w,
      y: nextRand() * h,
      vx: Math.cos(angle) * speed * 0.65,
      vy: -Math.abs(Math.sin(angle) * speed) - 4 * depth, // gentle upward winter-light drift
      baseRadius: 1.1 + nextRand() * 2.1 * depth,
      baseAlpha: 0.16 + nextRand() * 0.34,
      phase: nextRand() * Math.PI * 2,
      depth,
      glow: 0,
    });
  }
  return out;
}

/**
 * Advances particle positions in-place with soft cursor repulsion and proximity illumination.
 * Mutates `particles` cleanly for zero per-frame garbage collection in RAF loops.
 */
export function stepAmbientParticles(
  particles: AmbientParticle[],
  width: number,
  height: number,
  pointer: PointerVec2,
  dtSec: number,
  influenceRadius = 155
): void {
  const dt = clamp(dtSec, 0, 0.05);
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const rMax = Math.max(1, influenceRadius);
  const rMaxSq = rMax * rMax;

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.phase += dt * 1.4;

    // Gentle organic sway + upward drift
    let stepVx = p.vx + Math.sin(p.phase) * 4.5 * p.depth;
    let stepVy = p.vy;
    let targetGlow = 0;

    if (pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0.01 && distSq < rMaxSq) {
        const dist = Math.sqrt(distSq);
        const proximity = 1 - dist / rMax; // 0..1
        targetGlow = proximity;
        // Soft radial push + delicate tangential swirl for fluid Apple-like feel
        const push = proximity * proximity * 92 * p.depth;
        const nx = dx / dist;
        const ny = dy / dist;
        stepVx += (nx * push) + (-ny * push * 0.28);
        stepVy += (ny * push) + (nx * push * 0.28);
      }
    }

    p.x += stepVx * dt;
    p.y += stepVy * dt;
    p.glow += (targetGlow - p.glow) * Math.min(1, dt * 8.5);

    // Seamless wrap-around with 16px margin
    const pad = 16;
    if (p.x < -pad) p.x = w + pad;
    else if (p.x > w + pad) p.x = -pad;

    if (p.y < -pad) p.y = h + pad;
    else if (p.y > h + pad) p.y = -pad;
  }
}
