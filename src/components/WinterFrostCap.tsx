import React from 'react';

export type FrostVariant = 'workouts' | 'hydration' | 'nutrition' | 'naam-jap' | 'signin';

interface IcicleSpec {
  x: number;
  w: number;
  h: number;
  opacity?: number;
}

interface FrostConfig {
  viewW: number;
  /** Organic snow shelf path that tapers smoothly to 0 at both ends along the straight top rail */
  snowTopPath: string;
  /** Subtle glacial underside rim highlight */
  snowShadowPath: string;
  /** Slim translucent crystal icicles hanging delicately from the snow shelf (clear of icons/text) */
  topIcicles: IcicleSpec[];
  /** Delicate translucent crystal icicles hanging beneath the bottom outer card edge */
  bottomIcicles: IcicleSpec[];
}

const FROST_CONFIGS: Record<FrostVariant, FrostConfig> = {
  workouts: {
    viewW: 240,
    snowTopPath:
      'M0 6.5 C12 2.2 28 1.4 48 2.8 C70 4.4 92 5.4 118 4.4 C144 3.4 166 2 192 2.4 C214 2.8 230 3.6 240 6.5 C226 7.8 206 8.4 182 7.6 C158 6.8 134 7.4 108 6.8 C82 6.2 54 7.8 28 7.4 C14 7.2 5 7 0 6.5 Z',
    snowShadowPath:
      'M4 6.9 C36 7.8 74 6.8 112 7.1 C154 7.4 196 8.2 236 6.9',
    topIcicles: [
      { x: 196, w: 3.2, h: 8.5, opacity: 0.8 },
      { x: 204, w: 4.2, h: 12.5, opacity: 0.92 },
      { x: 212, w: 2.6, h: 7, opacity: 0.72 },
      { x: 221, w: 3.4, h: 9.5, opacity: 0.84 },
    ],
    bottomIcicles: [
      { x: 18, w: 3.4, h: 9.5, opacity: 0.78 },
      { x: 25, w: 2.3, h: 6, opacity: 0.65 },
      { x: 214, w: 3.8, h: 11, opacity: 0.82 },
      { x: 222, w: 2.4, h: 6.5, opacity: 0.68 },
    ],
  },
  hydration: {
    viewW: 240,
    snowTopPath:
      'M0 6.5 C16 2.8 36 2.2 60 3.4 C86 4.8 112 3.2 138 2.4 C166 1.6 192 4 216 3.2 C228 2.8 235 4.2 240 6.5 C222 8 198 7.2 174 7.4 C148 7.6 122 6.4 96 6.8 C68 7.2 40 8 18 7.2 C8 6.9 3 6.8 0 6.5 Z',
    snowShadowPath:
      'M4 6.8 C40 7.7 80 6.7 124 7 C168 7.3 206 7.8 236 6.8',
    topIcicles: [
      { x: 190, w: 2.8, h: 7.5, opacity: 0.74 },
      { x: 199, w: 4.3, h: 13, opacity: 0.92 },
      { x: 208, w: 3, h: 8.5, opacity: 0.8 },
      { x: 218, w: 3.5, h: 10, opacity: 0.85 },
    ],
    bottomIcicles: [
      { x: 16, w: 3.2, h: 8.5, opacity: 0.74 },
      { x: 208, w: 2.5, h: 6.5, opacity: 0.68 },
      { x: 217, w: 3.9, h: 11.5, opacity: 0.82 },
    ],
  },
  nutrition: {
    viewW: 240,
    snowTopPath:
      'M0 6.5 C14 2.4 34 2.8 58 4 C84 5.2 110 3.6 140 3.2 C168 2.8 194 4.6 218 3.2 C229 2.6 236 4.2 240 6.5 C224 7.6 202 8.2 176 7.4 C150 6.6 124 7 96 7.2 C68 7.4 40 7.8 18 7.3 C8 7.1 3 6.9 0 6.5 Z',
    snowShadowPath:
      'M4 6.9 C42 7.8 84 7 128 7 C172 7 208 7.9 236 6.9',
    topIcicles: [
      { x: 194, w: 3.8, h: 11, opacity: 0.88 },
      { x: 203, w: 2.6, h: 7, opacity: 0.72 },
      { x: 212, w: 4.1, h: 12, opacity: 0.9 },
      { x: 221, w: 2.7, h: 7.5, opacity: 0.74 },
    ],
    bottomIcicles: [
      { x: 20, w: 3.6, h: 10, opacity: 0.78 },
      { x: 28, w: 2.2, h: 6, opacity: 0.64 },
      { x: 216, w: 3.4, h: 9.5, opacity: 0.76 },
    ],
  },
  'naam-jap': {
    viewW: 240,
    snowTopPath:
      'M0 6.5 C16 2.2 38 1.8 64 3.4 C90 5 116 4.2 144 3 C172 1.8 196 3.8 218 3 C229 2.6 236 4.4 240 6.5 C222 7.8 196 7.2 170 7.5 C144 7.8 118 6.6 90 7 C62 7.4 36 8 16 7.3 C7 7 3 6.8 0 6.5 Z',
    snowShadowPath:
      'M4 6.9 C40 7.7 82 6.8 126 7.1 C170 7.4 206 7.8 236 6.9',
    topIcicles: [
      { x: 192, w: 3.4, h: 9.5, opacity: 0.82 },
      { x: 201, w: 4.2, h: 12.5, opacity: 0.92 },
      { x: 210, w: 2.6, h: 7, opacity: 0.72 },
      { x: 219, w: 3.2, h: 9, opacity: 0.82 },
    ],
    bottomIcicles: [
      { x: 17, w: 3.3, h: 9, opacity: 0.76 },
      { x: 210, w: 3.8, h: 11, opacity: 0.8 },
      { x: 219, w: 2.4, h: 6.5, opacity: 0.66 },
    ],
  },
  signin: {
    viewW: 400,
    snowTopPath:
      'M0 7.5 C20 2.4 48 1.4 82 3.2 C116 5 144 6.2 180 5.2 C214 4.2 242 2.4 278 3.6 C312 4.8 340 5.6 368 3.4 C382 2.4 393 3.8 400 7.5 C378 9.2 350 9.6 320 8.6 C290 7.6 258 8.2 226 7.6 C192 7 158 9 124 8.8 C90 8.6 56 9.8 26 8.8 C12 8.4 4 8 0 7.5 Z',
    snowShadowPath:
      'M5 8 C54 9.5 106 8.5 162 8 C218 7.4 276 8.2 334 9 C362 9.4 384 8.6 395 8',
    topIcicles: [
      { x: 16, w: 4.4, h: 14.5, opacity: 0.88 },
      { x: 25, w: 2.9, h: 9, opacity: 0.74 },
      { x: 34, w: 4.8, h: 16.5, opacity: 0.92 },
      { x: 43, w: 2.7, h: 8, opacity: 0.7 },
      { x: 348, w: 3.1, h: 9.5, opacity: 0.76 },
      { x: 358, w: 4.8, h: 17, opacity: 0.92 },
      { x: 368, w: 2.9, h: 8.5, opacity: 0.72 },
      { x: 377, w: 4.4, h: 14.5, opacity: 0.9 },
      { x: 386, w: 2.6, h: 7.5, opacity: 0.68 },
    ],
    bottomIcicles: [
      { x: 20, w: 4.2, h: 14, opacity: 0.84 },
      { x: 29, w: 2.8, h: 8.5, opacity: 0.7 },
      { x: 38, w: 3.4, h: 10.5, opacity: 0.76 },
      { x: 142, w: 2.7, h: 7.5, opacity: 0.58 },
      { x: 262, w: 2.6, h: 7, opacity: 0.56 },
      { x: 358, w: 3.4, h: 10.5, opacity: 0.74 },
      { x: 368, w: 4.6, h: 15.5, opacity: 0.86 },
      { x: 378, w: 2.7, h: 8, opacity: 0.68 },
    ],
  },
};

function renderIcicle(icicle: IcicleSpec, baseY: number, gradId: string, edgeId: string, key: string) {
  const half = icicle.w / 2;
  const tipY = baseY + icicle.h;
  const shoulderY = baseY + icicle.h * 0.24;
  const bodyPath = `M${icicle.x - half} ${baseY} Q${icicle.x - half * 0.72} ${shoulderY} ${icicle.x} ${tipY} Q${icicle.x + half * 0.78} ${shoulderY} ${icicle.x + half} ${baseY} Z`;
  const glintX = icicle.x - half * 0.26;

  return (
    <g key={key} opacity={icicle.opacity ?? 0.85}>
      <path d={bodyPath} fill={`url(#${gradId})`} stroke={`url(#${edgeId})`} strokeWidth="0.55" />
      <line
        x1={glintX}
        y1={baseY + 1}
        x2={icicle.x - half * 0.05}
        y2={tipY - Math.max(1.8, icicle.h * 0.24)}
        stroke="#FFFFFF"
        strokeOpacity="0.76"
        strokeWidth="0.65"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * Sleek, architectural winter snow cap & translucent crystal icicles for the login cards.
 * Aligned strictly to the straight horizontal card rails (`left-[10px] right-[10px]`) so snow
 * tapers seamlessly into the rounded card corners without overhang or touching inner icons.
 */
export const WinterFrostCap: React.FC<{ variant: FrostVariant }> = ({ variant }) => {
  const cfg = FROST_CONFIGS[variant];
  const isSignIn = variant === 'signin';
  const topHeight = isSignIn ? 28 : 22;
  const bottomHeight = isSignIn ? 20 : 15;
  const snowGradId = `wa-snow-${variant}`;
  const icicleGradId = `wa-icicle-${variant}`;
  const icicleEdgeId = `wa-icicle-edge-${variant}`;

  return (
    <>
      {/* Top Frosted Snow Shelf + Delicate Upper Hanging Crystal Icicles */}
      <svg
        data-winter-frost-top={variant}
        aria-hidden="true"
        viewBox={`0 0 ${cfg.viewW} ${topHeight}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute -top-[2px] left-[10px] right-[10px] w-[calc(100%-20px)] z-20 overflow-visible"
        style={{ height: `${topHeight}px` }}
      >
        <defs>
          <linearGradient id={snowGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="56%" stopColor="var(--accent)" stopOpacity="0.48" />
            <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id={icicleGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
            <stop offset="46%" stopColor="var(--accent)" stopOpacity="0.56" />
            <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id={icicleEdgeId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-ink)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {cfg.topIcicles.map((ic, idx) =>
          renderIcicle(ic, isSignIn ? 7.8 : 6.8, icicleGradId, icicleEdgeId, `t-${idx}`)
        )}

        <path
          d={cfg.snowShadowPath}
          fill="none"
          stroke="var(--accent-ink)"
          strokeOpacity="0.22"
          strokeWidth="1.35"
          strokeLinecap="round"
        />

        <path
          d={cfg.snowTopPath}
          fill={`url(#${snowGradId})`}
          stroke="var(--accent-ink)"
          strokeOpacity="0.16"
          strokeWidth="0.6"
        />
      </svg>

      {/* Delicate Translucent Glass Icicles Hanging Beneath the Bottom Outer Edge */}
      <svg
        data-winter-frost-bottom={variant}
        aria-hidden="true"
        viewBox={`0 0 ${cfg.viewW} ${bottomHeight}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute left-[10px] right-[10px] w-[calc(100%-20px)] z-20 overflow-visible"
        style={{
          bottom: `-${bottomHeight - 1}px`,
          height: `${bottomHeight}px`,
        }}
      >
        {cfg.bottomIcicles.map((ic, idx) =>
          renderIcicle(ic, 0.5, icicleGradId, icicleEdgeId, `b-${idx}`)
        )}
      </svg>
    </>
  );
};
