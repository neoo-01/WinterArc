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

export type SnowflakeKind = 'flurry' | 'crystalA' | 'crystalB' | 'bokeh';

export interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  baseAlpha: number;
  phase: number;
  swayAmp: number;
  swayFreq: number;
  depth: number; // 0.32..1.0 (far flurry -> mid crystal -> near foreground)
  glow: number; // 0..1 proximity illumination
  kind: SnowflakeKind;
  rotation: number;
  spinSpeed: number;
  windFactor: number;
  wakeVx: number;
  wakeVy: number;
  glintPhase: number;
}

export interface PointerVelocity {
  vx: number;
  vy: number;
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
 * Computes the global winter breeze velocity (px/s) at time `timeSec` so flakes
 * ride natural swelling gusts together rather than falling straight down in isolation.
 */
export function computeWinterWind(timeSec: number): number {
  return 16 + Math.sin(timeSec * 0.34) * 12 + Math.sin(timeSec * 0.87 + 1.1) * 5.5;
}

/**
 * Deterministically seeds a 3-layer realistic winter snowfall field across `[0..width, 0..height]`:
 * - Far flurry: fine distant snow grains drifting slowly on the breeze
 * - Mid dendritic crystals (`crystalA`, `crystalB`): 6-pointed snowflakes that flutter and tumble
 * - Near foreground bokeh puffs: soft out-of-focus snow drifting closer to the camera
 */
export function createAmbientParticles(
  count: number,
  width: number,
  height: number
): AmbientParticle[] {
  const safeCount = Math.max(0, Math.min(160, Math.floor(count)));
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
    const roll = nextRand();
    let kind: SnowflakeKind;
    let depth: number;
    let baseRadius: number;
    let baseAlpha: number;
    let vy: number;
    let windFactor: number;
    let swayAmp: number;
    let spinSpeed: number;

    if (roll < 0.36) {
      // Layer 1: Distant crisp snow flurry
      kind = 'flurry';
      depth = 0.32 + nextRand() * 0.24;
      baseRadius = 1.2 + nextRand() * 1.4;
      baseAlpha = 0.26 + nextRand() * 0.28;
      vy = 11 + nextRand() * 12;
      windFactor = 0.55 + nextRand() * 0.35;
      swayAmp = 8 + nextRand() * 11;
      spinSpeed = (nextRand() - 0.5) * 0.4;
    } else if (roll < 0.64) {
      // Layer 2a: Detailed 6-branch dendritic snowflake crystal
      kind = 'crystalA';
      depth = 0.55 + nextRand() * 0.32;
      baseRadius = 4.2 + nextRand() * 4.4;
      baseAlpha = 0.36 + nextRand() * 0.38;
      vy = 15 + nextRand() * 16;
      windFactor = 0.85 + nextRand() * 0.45;
      swayAmp = 14 + nextRand() * 18;
      spinSpeed = (nextRand() < 0.5 ? -1 : 1) * (0.28 + nextRand() * 0.58);
    } else if (roll < 0.86) {
      // Layer 2b: Delicate 6-petal star crystal
      kind = 'crystalB';
      depth = 0.52 + nextRand() * 0.34;
      baseRadius = 3.8 + nextRand() * 3.8;
      baseAlpha = 0.34 + nextRand() * 0.36;
      vy = 14 + nextRand() * 15;
      windFactor = 0.8 + nextRand() * 0.5;
      swayAmp = 13 + nextRand() * 17;
      spinSpeed = (nextRand() < 0.5 ? -1 : 1) * (0.24 + nextRand() * 0.52);
    } else {
      // Layer 3: Soft foreground out-of-focus snow bokeh
      kind = 'bokeh';
      depth = 0.84 + nextRand() * 0.16;
      baseRadius = 5.5 + nextRand() * 5.2;
      baseAlpha = 0.16 + nextRand() * 0.18;
      vy = 22 + nextRand() * 18;
      windFactor = 1.05 + nextRand() * 0.45;
      swayAmp = 16 + nextRand() * 16;
      spinSpeed = (nextRand() - 0.5) * 0.25;
    }

    out.push({
      x: nextRand() * w,
      y: nextRand() * h,
      vx: (nextRand() - 0.4) * 7 * depth,
      vy,
      baseRadius,
      baseAlpha,
      phase: nextRand() * Math.PI * 2,
      swayAmp,
      swayFreq: 0.72 + nextRand() * 0.78,
      depth,
      glow: 0,
      kind,
      rotation: nextRand() * Math.PI * 2,
      spinSpeed,
      windFactor,
      wakeVx: 0,
      wakeVy: 0,
      glintPhase: nextRand() * Math.PI * 2,
    });
  }
  return out;
}

/**
 * Advances realistic multi-layer winter snowfall in-place with a shared breathing breeze,
 * dual-harmonic flutter, crystal tumble rotation, and damped cursor wind-wake eddies.
 * Zero per-frame allocations for locked 60–120fps.
 */
export function stepAmbientParticles(
  particles: AmbientParticle[],
  width: number,
  height: number,
  pointer: PointerVec2,
  dtSec: number,
  influenceRadius = 175,
  timeSec = 0,
  pointerVel?: PointerVelocity
): void {
  const dt = clamp(dtSec, 0, 0.05);
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const rMax = Math.max(1, influenceRadius);
  const rMaxSq = rMax * rMax;

  const wind = computeWinterWind(timeSec);
  const wakeDecay = Math.exp(-dt * 2.35);
  const pvx = pointerVel ? clamp(pointerVel.vx, -650, 650) : 0;
  const pvy = pointerVel ? clamp(pointerVel.vy, -650, 650) : 0;

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.phase += dt * p.swayFreq;
    p.glintPhase += dt * (1.2 + p.depth * 0.9);

    // Shared winter wind + organic dual-harmonic lateral flutter (snow dances & swoops)
    const flutterX =
      Math.sin(p.phase) * p.swayAmp +
      Math.cos(p.phase * 1.73 + i * 0.37) * (p.swayAmp * 0.32);
    const flutterY = Math.cos(p.phase * 0.85) * 3.8 * p.depth;

    let stepVx = p.vx + wind * p.windFactor + flutterX;
    let stepVy = p.vy + flutterY;
    let targetGlow = 0;

    if (pointer.active) {
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0.01 && distSq < rMaxSq) {
        const dist = Math.sqrt(distSq);
        const proximity = 1 - dist / rMax; // 0..1
        const p2 = proximity * proximity;
        targetGlow = proximity;

        // Soft parting air pocket + gentle vortex curl
        const push = p2 * 92 * p.depth;
        const nx = dx / dist;
        const ny = dy / dist;
        stepVx += nx * push - ny * push * 0.36;
        stepVy += ny * push + nx * push * 0.36;

        // Impart a portion of cursor sweep velocity into persistent air wake
        if (pvx !== 0 || pvy !== 0) {
          const impulse = p2 * 0.24 * p.depth;
          p.wakeVx = clamp(p.wakeVx + pvx * impulse, -180, 180);
          p.wakeVy = clamp(p.wakeVy + pvy * impulse, -160, 160);
        }
      }
    }

    p.wakeVx *= wakeDecay;
    p.wakeVy *= wakeDecay;

    p.x += (stepVx + p.wakeVx) * dt;
    p.y += (stepVy + p.wakeVy) * dt;
    p.rotation += (p.spinSpeed + (p.wakeVx + flutterX * 0.25) * 0.012) * dt;
    p.glow += (targetGlow - p.glow) * Math.min(1, dt * 8);

    // Seamless wrap-around with generous margin so foreground flakes never pop
    const pad = 28;
    if (p.x < -pad) p.x = w + pad;
    else if (p.x > w + pad) p.x = -pad;

    if (p.y > h + pad) {
      p.y = -pad;
      // Gently re-phase on top re-entry for continuous organic variation
      p.wakeVx *= 0.25;
      p.wakeVy *= 0.25;
    } else if (p.y < -pad) {
      p.y = h + pad;
    }
  }
}
