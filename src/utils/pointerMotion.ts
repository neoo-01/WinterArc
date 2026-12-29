/**
 * @file src/utils/pointerMotion.ts
 * Pure 3D card tilt, magnetic offset, wind/snowflake particle kinematics, and pointer velocity math.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/AuthAndOnboarding.tsx, src/components/InteractiveTiltCard.tsx, src/components/WelcomeAmbientCanvas.tsx, src/components/WelcomeFeatureShowcase.tsx
 * - Tests: src/utils/pointerMotion.test.ts
 * - Note: Powers InteractiveTiltCard and WelcomeAmbientCanvas.
 */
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

export type SnowflakeKind = 'far' | 'flakeA' | 'flakeB' | 'bokeh' | 'dust';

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
  depth: number; // 0.24..1.0 (far specks -> mid natural flakes -> near bokeh)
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
 * Computes the minimal perspective-compensation scale (`>= 1`) so that when a card
 * tilts in 3D around its center (`rotateX`, `rotateY`), the receding edge (such as
 * the bottom edge when hovering near the bottom) never pulls inward away from the
 * pointer and drops hover.
 */
export function computeEdgeSafeTiltScale(
  widthPx: number,
  heightPx: number,
  rotateXDeg: number,
  rotateYDeg: number,
  perspectivePx = 1600
): number {
  const p = Math.max(200, Number.isFinite(perspectivePx) ? perspectivePx : 1600);
  const w = Math.max(0, Number.isFinite(widthPx) ? widthPx : 0);
  const h = Math.max(0, Number.isFinite(heightPx) ? heightPx : 0);
  const radX = (Math.abs(Number.isFinite(rotateXDeg) ? rotateXDeg : 0) * Math.PI) / 180;
  const radY = (Math.abs(Number.isFinite(rotateYDeg) ? rotateYDeg : 0) * Math.PI) / 180;

  if (radX < 1e-4 && radY < 1e-4) return 1;

  const farZY = h * 0.5 * Math.sin(radX);
  const projY = Math.cos(radX) * (p / (p + farZY));
  const farZX = w * 0.5 * Math.sin(radY);
  const projX = Math.cos(radY) * (p / (p + farZX));

  const minProj = Math.min(projX, projY);
  if (minProj <= 0.5) return 1.022;
  return Number(Math.min(1.022, Math.max(1, 1 / minProj)).toFixed(4));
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
 * Computes the global diagonal winter breeze velocity (px/s) at time `timeSec` so flakes
 * sweep smoothly together on natural swelling gusts rather than dropping flat vertically.
 */
export function computeWinterWind(timeSec: number): number {
  return 26 + Math.sin(timeSec * 0.28) * 13 + Math.sin(timeSec * 0.74 + 1.3) * 6;
}

/**
 * Deterministically seeds a 4-layer cinematic depth-of-field winter snowfall field:
 * - `far`: tiny distant pinpoint snow specks drifting slowly in the background
 * - `flakeA` / `flakeB`: natural, soft-edged organic mid-ground snowflakes fluttering on the breeze
 * - `bokeh`: dreamy out-of-focus foreground snow puffs gliding closer to the lens
 * - `dust`: ultra-fine cold "diamond dust" ice motes that faintly glint and fade
 */
export function createAmbientParticles(
  count: number,
  width: number,
  height: number
): AmbientParticle[] {
  const safeCount = Math.max(0, Math.min(180, Math.floor(count)));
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
      // Layer 1: Distant crisp snow specks
      kind = 'far';
      depth = 0.26 + nextRand() * 0.22;
      baseRadius = 0.9 + nextRand() * 1.1;
      baseAlpha = 0.22 + nextRand() * 0.26;
      vy = 11 + nextRand() * 11;
      windFactor = 0.45 + nextRand() * 0.3;
      swayAmp = 6 + nextRand() * 8;
      spinSpeed = (nextRand() - 0.5) * 0.3;
    } else if (roll < 0.58) {
      // Layer 2a: Soft organic natural mid-depth snowflake (cluster variant A)
      kind = 'flakeA';
      depth = 0.52 + nextRand() * 0.26;
      baseRadius = 2.2 + nextRand() * 2.1;
      baseAlpha = 0.34 + nextRand() * 0.34;
      vy = 17 + nextRand() * 15;
      windFactor = 0.78 + nextRand() * 0.4;
      swayAmp = 11 + nextRand() * 14;
      spinSpeed = (nextRand() < 0.5 ? -1 : 1) * (0.25 + nextRand() * 0.5);
    } else if (roll < 0.78) {
      // Layer 2b: Soft organic natural mid-depth snowflake (cluster variant B)
      kind = 'flakeB';
      depth = 0.5 + nextRand() * 0.28;
      baseRadius = 2.0 + nextRand() * 1.9;
      baseAlpha = 0.32 + nextRand() * 0.32;
      vy = 16 + nextRand() * 14;
      windFactor = 0.75 + nextRand() * 0.42;
      swayAmp = 10 + nextRand() * 13;
      spinSpeed = (nextRand() < 0.5 ? -1 : 1) * (0.22 + nextRand() * 0.46);
    } else if (roll < 0.89) {
      // Layer 3: Subtle shimmering diamond dust ice motes
      kind = 'dust';
      depth = 0.4 + nextRand() * 0.45;
      baseRadius = 0.85 + nextRand() * 0.75;
      baseAlpha = 0.24 + nextRand() * 0.36;
      vy = 9 + nextRand() * 10;
      windFactor = 0.65 + nextRand() * 0.45;
      swayAmp = 8 + nextRand() * 10;
      spinSpeed = 0;
    } else {
      // Layer 4: Dreamy out-of-focus foreground snow bokeh puffs
      kind = 'bokeh';
      depth = 0.86 + nextRand() * 0.14;
      baseRadius = 6.5 + nextRand() * 6.5;
      baseAlpha = 0.1 + nextRand() * 0.12;
      vy = 25 + nextRand() * 18;
      windFactor = 1.08 + nextRand() * 0.38;
      swayAmp = 14 + nextRand() * 14;
      spinSpeed = (nextRand() - 0.5) * 0.18;
    }

    out.push({
      x: nextRand() * w,
      y: nextRand() * h,
      vx: (nextRand() - 0.35) * 6 * depth,
      vy,
      baseRadius,
      baseAlpha,
      phase: nextRand() * Math.PI * 2,
      swayAmp,
      swayFreq: 0.68 + nextRand() * 0.72,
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
