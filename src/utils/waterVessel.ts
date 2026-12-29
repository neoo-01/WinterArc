/**
 * @file src/utils/waterVessel.ts
 * SVG geometry path constants & specular band coordinates for the sculpted glass water bottle in WaterTab.
 *
 * Links:
 * - Imports: src/utils/waterPhysics.ts
 * - Imported by: src/components/WaterTab.tsx
 * - Tests: src/utils/waterVessel.test.ts
 * - Note: Keep viewBox constants aligned with WaterTab fluid clipPath.
 */
import { clamp01, smoothstep } from './waterPhysics';

export const BOTTLE_VIEWBOX_W = 180;
export const BOTTLE_VIEWBOX_H = 310;

/**
 * Sleek cylindrical blown-glass bottle silhouette (viewBox 0 0 180 310)
 * matching the brushed-silver-cap glass bottle with slim neck, rounded shoulders,
 * straight vertical walls, and softly arched elliptical base.
 */
export const BOTTLE_OUTER_PATH =
  'M 60 58 ' +
  'C 59 71, 31 80, 31 108 ' +
  'L 31 273 ' +
  'C 31 287, 56 294, 90 294 ' +
  'C 124 294, 149 287, 149 273 ' +
  'L 149 108 ' +
  'C 149 80, 121 71, 120 58 Z';

/**
 * Inner liquid cavity inset evenly inside the thick icy glass wall so
 * the translucent glass border frames the animated water cleanly.
 */
export const BOTTLE_INNER_PATH =
  'M 66 62 ' +
  'C 65 75, 39 84, 39 110 ' +
  'L 39 271 ' +
  'C 39 281, 61 286, 90 286 ' +
  'C 119 286, 141 281, 141 271 ' +
  'L 141 110 ' +
  'C 141 84, 115 75, 114 62 Z';

/** Signature left vertical curved specular highlight band (shoulder down to base) */
export const BOTTLE_SPECULAR_LEFT_BAND =
  'M 68 83 ' +
  'C 58 91, 46 101, 46 116 ' +
  'L 46 266 ' +
  'C 46 271, 52 275, 59 277 ' +
  'L 59 116 ' +
  'C 59 102, 68 91, 77 83 Z';

/** Signature right curved shoulder & upper wall highlight band */
export const BOTTLE_SPECULAR_RIGHT_BAND =
  'M 111 81 ' +
  'C 121 89, 132 100, 132 115 ' +
  'L 132 252 ' +
  'C 132 257, 129 262, 125 266 ' +
  'L 125 115 ' +
  'C 125 101, 117 90, 106 81 Z';

/** Crisp inner left shoulder edge glint */
export const BOTTLE_SPECULAR_NECK_GLINT = 'M 69 66 C 67 72, 62 77, 56 82';

export const BOTTLE_FLUID_TOP_Y = 92;
export const BOTTLE_FLUID_BOTTOM_Y = 286;

/**
 * Maps a hydration fill ratio [0, 1] to the vertical waterline Y coordinate inside
 * the cylindrical glass bottle (in viewBox coordinates: 92 = 100% full at upper shoulder,
 * 286 = inner glass floor).
 */
export function computeBottleFluidY(ratio: number, maxWaveAmp = 0): number {
  const r = clamp01(ratio);
  const safeAmp = Math.max(0, Number.isFinite(maxWaveAmp) ? maxWaveAmp : 0);

  if (r <= 0.0005) {
    return BOTTLE_FLUID_BOTTOM_Y + safeAmp + 8;
  }

  const span = BOTTLE_FLUID_BOTTOM_Y - BOTTLE_FLUID_TOP_Y;
  const sinkOffset = (1 - smoothstep(0, 0.04, r)) * (safeAmp + 8);
  return BOTTLE_FLUID_BOTTOM_Y - span * r + sinkOffset;
}
