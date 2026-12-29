/**
 * @file src/components/WinterFrostCap.tsx
 * Decorative SVG frost cap accent placed along the top edge of welcome/showcase surfaces.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/AuthAndOnboarding.tsx, src/components/WelcomeFeatureShowcase.tsx
 * - Note: Pure presentational SVG/CSS frost layer. Its inline blur filters on .wa-snow-crest
 *   are explicitly stripped (`filter: none !important`) by `html[data-ambient-motion="off"]` in
 *   src/index.css when low-GPU mode is active.
 */
import React from 'react';

export type FrostVariant = 'workouts' | 'hydration' | 'nutrition' | 'naam-jap' | 'signin';

interface SnowDustSpec {
  /** Horizontal center (%) of the primary soft settled snow dusting along the top rim */
  primaryCenter: number;
  /** Width (%) of the primary soft snow dusting */
  primaryWidth: number;
  /** Optional subtle secondary micro-drift so every card feels naturally unique */
  secondaryCenter?: number;
  secondaryWidth?: number;
}

const SNOW_DUST_SPECS: Record<FrostVariant, SnowDustSpec> = {
  workouts: {
    primaryCenter: 34,
    primaryWidth: 54,
  },
  hydration: {
    primaryCenter: 66,
    primaryWidth: 50,
  },
  nutrition: {
    primaryCenter: 44,
    primaryWidth: 52,
  },
  'naam-jap': {
    primaryCenter: 60,
    primaryWidth: 48,
  },
  signin: {
    primaryCenter: 38,
    primaryWidth: 62,
    secondaryCenter: 78,
    secondaryWidth: 32,
  },
};

/**
 * Option 2 + Option 3 Winter Glass Surface Layer:
 * - At rest: zero geometric lines, webs, or spikes — only a whisper-soft, naturally
 *   diffused powdery snow dusting resting gently along a varied stretch of the top rim.
 * - On hover / single-finger touch: the frosted condensation mist intensifies subtly
 *   along the chilled rim to complement the localized pointer-freeze layer.
 */
export const WinterFrostCap: React.FC<{ variant: FrostVariant }> = ({ variant }) => {
  const spec = SNOW_DUST_SPECS[variant];
  const isSignIn = variant === 'signin';

  return (
    <div
      data-winter-frost={variant}
      aria-hidden="true"
      className="wa-snow-dust-layer pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-[1]"
    >
      {/* Primary soft settled snow powder resting along the upper lip (varied per card) */}
      <div
        className="wa-snow-crest absolute top-0 transition-opacity duration-300"
        style={{
          left: `${Math.max(4, spec.primaryCenter - spec.primaryWidth / 2)}%`,
          width: `${spec.primaryWidth}%`,
          height: isSignIn ? '3px' : '2.5px',
          background:
            'radial-gradient(ellipse 50% 100% at 50% 0%, rgba(255,255,255,0.96) 0%, color-mix(in srgb, var(--accent) 42%, white 58%) 52%, transparent 100%)',
          filter: 'blur(0.6px)',
        }}
      />

      {/* Soft downward snow-light mist diffusing gently into the frosted glass */}
      <div
        className="wa-snow-mist absolute inset-x-0 top-0 transition-opacity duration-300"
        style={{
          height: isSignIn ? '30px' : '20px',
          background: `radial-gradient(${spec.primaryWidth * 0.72}% 100% at ${spec.primaryCenter}% 0%, color-mix(in srgb, var(--accent) 18%, white 48%) 0%, color-mix(in srgb, var(--accent) 8%, transparent) 55%, transparent 100%)`,
        }}
      />

      {/* Secondary understated snow dusting on the wider sign-in card for organic asymmetry */}
      {spec.secondaryCenter !== undefined && spec.secondaryWidth !== undefined && (
        <>
          <div
            className="wa-snow-crest absolute top-0 transition-opacity duration-300"
            style={{
              left: `${Math.max(4, spec.secondaryCenter - spec.secondaryWidth / 2)}%`,
              width: `${spec.secondaryWidth}%`,
              height: '2px',
              background:
                'radial-gradient(ellipse 50% 100% at 50% 0%, rgba(255,255,255,0.85) 0%, color-mix(in srgb, var(--accent) 34%, white 50%) 52%, transparent 100%)',
              filter: 'blur(0.7px)',
            }}
          />
          <div
            className="wa-snow-mist absolute inset-x-0 top-0 transition-opacity duration-300"
            style={{
              height: '22px',
              background: `radial-gradient(${spec.secondaryWidth * 0.8}% 100% at ${spec.secondaryCenter}% 0%, color-mix(in srgb, var(--accent) 13%, white 34%) 0%, transparent 100%)`,
            }}
          />
        </>
      )}
    </div>
  );
};
