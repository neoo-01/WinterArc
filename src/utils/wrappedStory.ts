/**
 * @file src/utils/wrappedStory.ts
 * Pure pacing, festive season detection, count-up interpolation, and deterministic celebration
 * particle/firework generators for the grand animated Wrapped story reveal.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/components/WrappedModal.tsx, src/components/WrappedStoryStage.tsx,
 *   src/components/WrappedCelebrationBackdrop.tsx, src/components/DashboardTab.tsx,
 *   src/utils/shareCard.ts
 * - Tests: src/utils/wrappedStory.test.ts
 * - Note: Keeping particle generation deterministic (seeded LCG) avoids React hydration/render
 *   flicker and makes every animation timing & season rule directly unit-testable via node:test.
 */
import type { Unit } from '../types';
import { formatWrappedVolume } from './calculations';

/** Default ordered sequence of animated story beats leading into the final static summary view. */
export const WRAPPED_BEAT_IDS = ['opener', 'rhythm', 'volume', 'streak', 'muscles'] as const;

/** Extended beat IDs including the optional per-muscle Start -> Best strength growth slide. */
export type WrappedStoryBeatId = (typeof WRAPPED_BEAT_IDS)[number] | 'growth';
export type WrappedBeatId = WrappedStoryBeatId | 'summary';
export type WrappedViewMode = 'story' | 'summary';

/**
 * Returns the ordered story beats for a given Wrapped period.
 * Includes the dedicated 'growth' slide whenever at least one muscle improved across multiple days,
 * so users with real progression see their Start -> Best climb while new users never see an empty slide.
 */
export function getStoryBeatIds(hasGrowth: boolean): readonly WrappedStoryBeatId[] {
  if (!hasGrowth) return WRAPPED_BEAT_IDS;
  return ['opener', 'rhythm', 'volume', 'streak', 'growth', 'muscles'];
}

export interface CelebrationParticle {
  id: string;
  /** Horizontal start position across the viewport (0..100%). */
  xPct: number;
  /** Horizontal drift offset during fall (px). */
  driftX: number;
  /** Total downward travel distance (vh). */
  fallVh: number;
  /** Final rotation angle (deg). */
  rotDeg: number;
  /** Staggered launch delay (ms). */
  delayMs: number;
  /** One-shot travel duration (ms). */
  durMs: number;
  /** Rendered width (px). */
  w: number;
  /** Rendered height (px). */
  h: number;
  color: string;
  kind: 'ribbon' | 'spark' | 'dot';
}

export interface FireworkBurst {
  id: string;
  /** Center X position (0..100%). */
  cxPct: number;
  /** Center Y position (0..100%). */
  cyPct: number;
  /** Start delay (ms). */
  delayMs: number;
  /** Ray expansion length (px). */
  radiusPx: number;
  /** Number of evenly spaced radial streaks. */
  rayCount: number;
  color: string;
  secondaryColor: string;
}

export interface TwinkleSpark {
  id: string;
  xPct: number;
  yPct: number;
  size: number;
  delayMs: number;
  durMs: number;
  color: string;
}

/** Upward-and-outward confetti cannon piece launched from bottom-left or bottom-right corners. */
export interface CannonParticle {
  id: string;
  side: 'left' | 'right';
  /** Horizontal travel offset (px) during arc. */
  dx: number;
  /** Upward peak burst height (px, negative moves up). */
  dy: number;
  /** Rotation at end of burst (deg). */
  rotDeg: number;
  delayMs: number;
  durMs: number;
  w: number;
  h: number;
  color: string;
  kind: 'ribbon' | 'dot';
}

/** Soft rising ember floating upward inside the Best Streak halo ring. */
export interface StreakEmber {
  id: string;
  xPct: number;
  driftX: number;
  size: number;
  delayMs: number;
  durMs: number;
  color: string;
}

/** Per-beat drifting aurora gradient hues so each slide carries its own living celebration mood. */
export interface BeatAuroraMood {
  orbA: string;
  orbB: string;
  orbC: string;
  backdropBase: string;
}

/** Refined champagne-gold, pearl, ice, and warm amber palette that pops cleanly against monochrome WinterArc. */
export const NEW_YEAR_PALETTE = [
  '#E6C67A', // champagne gold
  '#F5E4B8', // soft gold highlight
  '#D4A64E', // warm antique gold
  '#F8FAFC', // crisp winter pearl
  '#A5D1F3', // frost ice blue
  '#8CC0EA', // winter sky accent
] as const;

/**
 * Deterministic linear congruential generator (Numerical Recipes constants).
 * Ensures identical particle choreography on repeated renders without calling Math.random().
 */
function createSeededRng(seed: number): () => number {
  let state = (Math.trunc(seed) >>> 0) || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Returns true during New Year celebration season (December or January).
 * Drives the festive gold trigger highlight on Dashboard and New Year fireworks inside Wrapped.
 */
export function isNewYearSeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  return month === 11 || month === 0;
}

/**
 * Determines which year the Dashboard festive trigger should advertise during New Year season.
 * In December it highlights the current year (e.g. "2026 Wrapped"); in January it celebrates the
 * year that just ended (e.g. "2026 Wrapped" on Jan 1, 2027).
 */
export function getFeaturedWrappedYear(now: Date = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/**
 * Short, single-line trigger button label for the Dashboard DateBar.
 * Shows "<year> Wrapped" during Dec/Jan New Year season and plain "Wrapped" otherwise.
 */
export function getWrappedTriggerLabel(now: Date = new Date()): string {
  if (!isNewYearSeason(now)) return 'Wrapped';
  return `${getFeaturedWrappedYear(now)} Wrapped`;
}

/**
 * Returns true when a specific Wrapped view should wear the festive champagne-gold New Year
 * celebration theme (Year scope during Dec/Jan for the just-ending or just-ended year).
 */
export function isFestiveWrapped(
  scope: 'month' | 'year',
  year: number,
  now: Date = new Date()
): boolean {
  if (scope !== 'year' || !isNewYearSeason(now)) return false;
  const featured = getFeaturedWrappedYear(now);
  return year === featured || year === now.getFullYear();
}

/**
 * Decides whether opening Wrapped should launch the full-screen animated story reveal
 * or jump straight to the crisp static summary modal.
 * Low-GPU mode, OS reduced-motion preference, or empty periods (0 workouts) always go straight
 * to summary so users never sit through animations they disabled or watch empty zeros count up.
 */
export function shouldPlayWrappedStory(params: {
  lowGpuMotion: boolean;
  prefersReducedMotion: boolean;
  workoutsCount: number;
}): boolean {
  if (params.lowGpuMotion || params.prefersReducedMotion) return false;
  return Number.isFinite(params.workoutsCount) && params.workoutsCount > 0;
}

/**
 * Pacing duration (ms) for each animated story beat.
 * Tuned around ~10 seconds per data slide (slightly snappier on opener) so users can read
 * every highlight comfortably or tap-and-hold to pause.
 */
export function getBeatDurationMs(
  beat: WrappedStoryBeatId,
  scope: 'month' | 'year',
  festive: boolean = false
): number {
  switch (beat) {
    case 'opener':
      return festive && scope === 'year' ? 7000 : 5500;
    case 'rhythm':
      return scope === 'year' ? 10000 : 8500;
    case 'volume':
      return 10000;
    case 'streak':
      return 9000;
    case 'growth':
      return 10000;
    case 'muscles':
      return 10000;
  }
}

/** Returns the zero-based beat index for progress bars, or `beats.length` on summary. */
export function getBeatIndex(
  beat: WrappedBeatId,
  beats: readonly WrappedStoryBeatId[] = WRAPPED_BEAT_IDS
): number {
  if (beat === 'summary') return beats.length;
  const idx = beats.indexOf(beat);
  return idx >= 0 ? idx : 0;
}

/** Steps forward through the active beats list and transitions into the final summary view. */
export function getNextBeat(
  current: WrappedBeatId,
  beats: readonly WrappedStoryBeatId[] = WRAPPED_BEAT_IDS
): WrappedBeatId {
  if (current === 'summary') return 'summary';
  const idx = beats.indexOf(current);
  if (idx < 0 || idx >= beats.length - 1) return 'summary';
  return beats[idx + 1];
}

/** Steps backward cleanly through the active beats list, clamping at the opener. */
export function getPrevBeat(
  current: WrappedBeatId,
  beats: readonly WrappedStoryBeatId[] = WRAPPED_BEAT_IDS
): WrappedBeatId {
  if (current === 'summary') return beats[beats.length - 1];
  const idx = beats.indexOf(current);
  if (idx <= 0) return beats[0];
  return beats[idx - 1];
}

/**
 * Ease-out cubic interpolation for crisp count-up numerals (`0 -> target`).
 * Clamps progress to [0, 1] and protects non-finite/negative targets.
 */
export function interpolateCountValue(target: number, progress: number): number {
  const safeTarget = Number.isFinite(target) && target > 0 ? target : 0;
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const eased = 1 - (1 - t) ** 3;
  return safeTarget * eased;
}

/**
 * Formats an animated count-up volume frame using formatWrappedVolume (Indian lakh/crore + en-IN commas)
 * so numbers on the Story beat match the Summary card and Share poster verbatim at t=1.
 */
export function formatCountUpVolume(
  targetVolumeKg: number,
  progress: number,
  unit: Unit
): string {
  if (progress >= 1) return formatWrappedVolume(targetVolumeKg, unit);
  return formatWrappedVolume(interpolateCountValue(targetVolumeKg, progress), unit);
}

/**
 * Generates deterministic one-shot falling confetti ribbons and sparks for celebratory beats.
 * Every piece uses GPU-composited transform/opacity only and finishes inside ~3.6 seconds.
 */
export function generateCelebrationParticles(
  seed: number,
  count: number = 34,
  palette: readonly string[] = NEW_YEAR_PALETTE
): CelebrationParticle[] {
  const safeCount = Math.max(0, Math.min(80, Math.trunc(count)));
  const colors = palette.length > 0 ? palette : NEW_YEAR_PALETTE;
  const rng = createSeededRng(seed);
  const particles: CelebrationParticle[] = [];

  for (let i = 0; i < safeCount; i++) {
    const roll = rng();
    const kind: CelebrationParticle['kind'] =
      roll < 0.52 ? 'ribbon' : roll < 0.82 ? 'spark' : 'dot';
    const w =
      kind === 'ribbon'
        ? Math.round(5 + rng() * 5)
        : kind === 'spark'
        ? Math.round(3 + rng() * 2.5)
        : Math.round(5 + rng() * 4);
    const h =
      kind === 'ribbon'
        ? Math.round(13 + rng() * 11)
        : kind === 'spark'
        ? Math.round(10 + rng() * 8)
        : w;

    particles.push({
      id: `cp-${seed}-${i}`,
      xPct: Math.round((4 + rng() * 92) * 10) / 10,
      driftX: Math.round((rng() - 0.5) * 150),
      fallVh: Math.round(68 + rng() * 44),
      rotDeg: Math.round((rng() - 0.5) * 620),
      delayMs: Math.round(rng() * 550),
      durMs: Math.round(2100 + rng() * 1200),
      w,
      h,
      color: colors[Math.floor(rng() * colors.length)],
      kind,
    });
  }

  return particles;
}

/**
 * Generates deterministic radial firework bursts rendered as lightweight CSS streak rays.
 * Placed asymmetrically around the edges/upper frame so center hero numbers stay fully legible.
 */
export function generateFireworkBursts(
  seed: number,
  palette: readonly string[] = NEW_YEAR_PALETTE
): FireworkBurst[] {
  const colors = palette.length > 0 ? palette : NEW_YEAR_PALETTE;
  const rng = createSeededRng(seed + 7919);
  const anchors: Array<[number, number]> = [
    [18, 22],
    [82, 20],
    [76, 68],
    [22, 74],
  ];

  return anchors.map(([baseX, baseY], idx) => {
    const primary = colors[idx % colors.length];
    const secondary = colors[(idx + 2) % colors.length];
    return {
      id: `fw-${seed}-${idx}`,
      cxPct: Math.round((baseX + (rng() - 0.5) * 10) * 10) / 10,
      cyPct: Math.round((baseY + (rng() - 0.5) * 10) * 10) / 10,
      delayMs: idx * 340 + Math.round(rng() * 180),
      radiusPx: Math.round(74 + rng() * 42),
      rayCount: 12,
      color: primary,
      secondaryColor: secondary,
    };
  });
}

/**
 * Generates quiet background twinkle sparks scattered outside the dead center of the story stage.
 */
export function generateTwinkleSparks(
  seed: number,
  count: number = 14,
  palette: readonly string[] = NEW_YEAR_PALETTE
): TwinkleSpark[] {
  const safeCount = Math.max(0, Math.min(32, Math.trunc(count)));
  const colors = palette.length > 0 ? palette : NEW_YEAR_PALETTE;
  const rng = createSeededRng(seed + 3571);
  const sparks: TwinkleSpark[] = [];

  for (let i = 0; i < safeCount; i++) {
    const xPct = Math.round((5 + rng() * 90) * 10) / 10;
    const yPct = Math.round((6 + rng() * 88) * 10) / 10;
    sparks.push({
      id: `tw-${seed}-${i}`,
      xPct,
      yPct,
      size: Math.round((2 + rng() * 2.5) * 10) / 10,
      delayMs: Math.round(rng() * 2200),
      durMs: Math.round(2400 + rng() * 2200),
      color: colors[Math.floor(rng() * colors.length)],
    });
  }

  return sparks;
}

/**
 * Generates deterministic bottom-left and bottom-right corner confetti cannon arcs for the finale.
 * Launching upward and outward from lower corners creates authentic celebration energy while
 * keeping center cards readable.
 */
export function generateCannonParticles(
  seed: number,
  perSide: number = 18,
  palette: readonly string[] = NEW_YEAR_PALETTE
): CannonParticle[] {
  const safePerSide = Math.max(0, Math.min(30, Math.trunc(perSide)));
  const colors = palette.length > 0 ? palette : NEW_YEAR_PALETTE;
  const rng = createSeededRng(seed + 12997);
  const out: CannonParticle[] = [];

  for (const side of ['left', 'right'] as const) {
    const dir = side === 'left' ? 1 : -1;
    for (let i = 0; i < safePerSide; i++) {
      const isDot = rng() < 0.28;
      const w = isDot ? Math.round(5 + rng() * 4) : Math.round(5 + rng() * 6);
      const h = isDot ? w : Math.round(11 + rng() * 11);
      out.push({
        id: `cn-${seed}-${side}-${i}`,
        side,
        dx: Math.round(dir * (90 + rng() * 340)),
        dy: Math.round(-(240 + rng() * 390)),
        rotDeg: Math.round(dir * (220 + rng() * 520)),
        delayMs: Math.round(rng() * 320),
        durMs: Math.round(1500 + rng() * 900),
        w,
        h,
        color: colors[Math.floor(rng() * colors.length)],
        kind: isDot ? 'dot' : 'ribbon',
      });
    }
  }
  return out;
}

/**
 * Generates deterministic rising gold embers drifting inside the Best Streak spotlight halo.
 */
export function generateStreakEmbers(
  seed: number,
  count: number = 14,
  palette: readonly string[] = NEW_YEAR_PALETTE
): StreakEmber[] {
  const safeCount = Math.max(0, Math.min(24, Math.trunc(count)));
  const colors = palette.length > 0 ? palette : NEW_YEAR_PALETTE;
  const rng = createSeededRng(seed + 6151);
  const out: StreakEmber[] = [];

  for (let i = 0; i < safeCount; i++) {
    out.push({
      id: `em-${seed}-${i}`,
      xPct: Math.round((12 + rng() * 76) * 10) / 10,
      driftX: Math.round((rng() - 0.5) * 34),
      size: Math.round((2.5 + rng() * 3) * 10) / 10,
      delayMs: Math.round(rng() * 1800),
      durMs: Math.round(1700 + rng() * 1400),
      color: colors[Math.floor(rng() * Math.min(3, colors.length))],
    });
  }
  return out;
}

/**
 * Returns the living mesh-gradient color palette for each story beat so advancing slides shifts
 * the entire atmosphere smoothly (gold opener, frost rhythm, electric volume, amber streak,
 * sage-emerald growth, celebratory gold-and-ice finale).
 */
export function getBeatAuroraPalette(
  beat: WrappedStoryBeatId,
  festive: boolean,
  safeAccent: string = '#8CC0EA'
): BeatAuroraMood {
  switch (beat) {
    case 'opener':
      return festive
        ? {
            orbA: 'rgba(230, 198, 122, 0.34)',
            orbB: 'rgba(140, 192, 234, 0.24)',
            orbC: 'rgba(212, 166, 78, 0.22)',
            backdropBase: 'linear-gradient(155deg, #070A12 0%, #101522 52%, #181B26 100%)',
          }
        : {
            orbA: `${safeAccent}44`,
            orbB: 'rgba(248, 250, 252, 0.16)',
            orbC: `${safeAccent}2E`,
            backdropBase: 'linear-gradient(155deg, #090E16 0%, #101622 52%, #161E2C 100%)',
          };
    case 'rhythm':
      return {
        orbA: festive ? 'rgba(165, 209, 243, 0.30)' : `${safeAccent}40`,
        orbB: festive ? 'rgba(230, 198, 122, 0.20)' : `${safeAccent}24`,
        orbC: 'rgba(99, 149, 214, 0.22)',
        backdropBase: 'linear-gradient(160deg, #070C14 0%, #0E1726 55%, #121D2D 100%)',
      };
    case 'volume':
      return {
        orbA: 'rgba(96, 165, 250, 0.30)',
        orbB: festive ? 'rgba(230, 198, 122, 0.22)' : `${safeAccent}30`,
        orbC: 'rgba(56, 189, 248, 0.18)',
        backdropBase: 'linear-gradient(150deg, #060B16 0%, #0D1629 52%, #121B2E 100%)',
      };
    case 'streak':
      return {
        orbA: 'rgba(245, 181, 86, 0.32)',
        orbB: 'rgba(230, 134, 78, 0.22)',
        orbC: 'rgba(245, 228, 184, 0.18)',
        backdropBase: 'linear-gradient(155deg, #100B07 0%, #1A1412 52%, #131622 100%)',
      };
    case 'growth':
      return {
        orbA: 'rgba(134, 178, 114, 0.28)',
        orbB: festive ? 'rgba(230, 198, 122, 0.22)' : `${safeAccent}28`,
        orbC: 'rgba(107, 159, 122, 0.20)',
        backdropBase: 'linear-gradient(155deg, #07100C 0%, #0F1A18 54%, #131924 100%)',
      };
    case 'muscles':
      return {
        orbA: festive ? 'rgba(230, 198, 122, 0.36)' : `${safeAccent}42`,
        orbB: 'rgba(165, 209, 243, 0.26)',
        orbC: 'rgba(163, 190, 124, 0.22)',
        backdropBase: 'linear-gradient(155deg, #080B14 0%, #121726 50%, #1B1821 100%)',
      };
  }
}
