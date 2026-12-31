/**
 * @file src/components/WrappedCelebrationBackdrop.tsx
 * Lightweight GPU-composited New Year celebration backdrop for WrappedStoryStage.
 * Renders per-beat drifting mesh-aurora orbs, subtle static film grain, twinkling background sparks,
 * multi-wave firework streak bursts, falling confetti ribbons (opener), and upward-arcing
 * bottom-left & bottom-right corner confetti cannons (muscles PR finale).
 *
 * Links:
 * - Imports: src/utils/wrappedStory.ts
 * - Imported by: src/components/WrappedStoryStage.tsx
 * - CSS rules: .wa-wrapped-aurora-orb, .wa-wrapped-grain, .wa-wrapped-confetti,
 *   .wa-wrapped-cannon, .wa-wrapped-fw-ray, .wa-wrapped-sparkle in src/index.css
 * - Note: Automatically returns null when disabled (low-GPU mode or OS reduced motion).
 *   Pinned to z-0 so particles always stay strictly behind z-10 story cards and z-20 controls.
 */
import React, { useMemo } from 'react';
import {
  NEW_YEAR_PALETTE,
  generateCannonParticles,
  generateCelebrationParticles,
  generateFireworkBursts,
  generateTwinkleSparks,
  getBeatAuroraPalette,
  type WrappedStoryBeatId,
} from '../utils/wrappedStory';

interface WrappedCelebrationBackdropProps {
  /** Disables all celebration elements in low-GPU or reduced-motion modes. */
  enabled: boolean;
  /** Active story beat ID driving living per-slide aurora hues and corner cannon triggers. */
  beat: WrappedStoryBeatId;
  /** True on Year scope during New Year season (Dec/Jan) for champagne-gold fireworks & confetti. */
  festive: boolean;
  /** Incremented/changed per beat trigger so one-shot confetti/fireworks/cannons replay cleanly. */
  burstKey: string;
  /** True on beats that deserve an active celebration burst (opener & finale). */
  showBurst: boolean;
  /** Active user accent hex used when not in New Year festive mode. */
  accentHex?: string;
}

export const WrappedCelebrationBackdrop: React.FC<WrappedCelebrationBackdropProps> = ({
  enabled,
  beat,
  festive,
  burstKey,
  showBurst,
  accentHex,
}) => {
  const safeAccent =
    accentHex && /^#?[0-9a-f]{6}$/i.test(accentHex)
      ? accentHex.startsWith('#')
        ? accentHex
        : `#${accentHex}`
      : '#8CC0EA';

  // Palette shifts to champagne-gold + pearl + frost blue during New Year season, or stays
  // harmonized with the user's chosen accent color on calm monthly recaps.
  const palette = useMemo<readonly string[]>(() => {
    if (festive) return NEW_YEAR_PALETTE;
    return [safeAccent, '#F8FAFC', '#C8DCF0', safeAccent];
  }, [festive, safeAccent]);

  // Living per-slide mesh-gradient mood transitioning smoothly across beats.
  const aurora = useMemo(
    () => getBeatAuroraPalette(beat, festive, safeAccent),
    [beat, festive, safeAccent]
  );

  const numericSeed = useMemo(() => {
    let h = 2166136261;
    for (let i = 0; i < burstKey.length; i++) {
      h ^= burstKey.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }, [burstKey]);

  const particles = useMemo(
    () => (showBurst ? generateCelebrationParticles(numericSeed, festive ? 42 : 24, palette) : []),
    [showBurst, numericSeed, festive, palette]
  );

  // Corner confetti cannons fire upward from bottom-left & bottom-right on the Finale (`muscles`) beat.
  const cannonParticles = useMemo(
    () =>
      beat === 'muscles'
        ? generateCannonParticles(numericSeed, festive ? 20 : 12, palette)
        : [],
    [beat, numericSeed, festive, palette]
  );

  // Second delayed wave of fireworks on the festive opener makes 2026 -> 2027 feel alive.
  const fireworks = useMemo(() => {
    if (!showBurst || !festive) return [];
    const wave1 = generateFireworkBursts(numericSeed, palette);
    if (beat !== 'opener') return wave1;
    const wave2 = generateFireworkBursts(numericSeed + 4241, palette).map((fw, idx) => ({
      ...fw,
      id: `${fw.id}-w2`,
      delayMs: fw.delayMs + 1080 + (idx % 2) * 140,
      radiusPx: Math.round(fw.radiusPx * 0.88),
    }));
    return [...wave1, ...wave2];
  }, [showBurst, festive, numericSeed, palette, beat]);

  const sparkles = useMemo(
    () => generateTwinkleSparks(festive ? 2026 : 101, festive ? 20 : 11, palette),
    [festive, palette]
  );

  if (!enabled) return null;

  return (
    // Explicit absolute z-0 (not nested fixed) keeps ambient glows, grain, fireworks, and confetti strictly behind the z-10 story stage and z-20 controls.
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      style={{ background: aurora.backdropBase }}
    >
      {/* Single oversized seamless multi-radial aurora wash drifting smoothly — zero box edges or seams at any viewport ratio */}
      <div
        className="wa-wrapped-aurora-orb wa-wrapped-aurora-a absolute -inset-[22%]"
        style={{
          background: [
            `radial-gradient(ellipse 46% 42% at 24% 26%, ${aurora.orbA} 0%, transparent 72%)`,
            `radial-gradient(ellipse 48% 44% at 78% 76%, ${aurora.orbB} 0%, transparent 74%)`,
            `radial-gradient(ellipse 42% 38% at 52% 48%, ${aurora.orbC} 0%, transparent 72%)`,
          ].join(', '),
        }}
      />

      {/* Subtle cinema film grain for atmospheric depth over dark gradients */}
      <div className="wa-wrapped-grain absolute inset-0" />

      {/* Quiet twinkling background sparks framing the dark midnight stage */}
      {sparkles.map((sp) => (
        <span
          key={sp.id}
          className="wa-wrapped-sparkle absolute rounded-full"
          style={
            {
              left: `${sp.xPct}%`,
              top: `${sp.yPct}%`,
              width: `${sp.size}px`,
              height: `${sp.size}px`,
              backgroundColor: sp.color,
              '--tw-delay': `${sp.delayMs}ms`,
              '--tw-dur': `${sp.durMs}ms`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* One-shot radial New Year firework bursts on Opener (two waves) and PR Finale beats */}
      {fireworks.map((fw) => (
        <div
          key={`${burstKey}-${fw.id}`}
          className="absolute"
          style={{
            left: `${fw.cxPct}%`,
            top: `${fw.cyPct}%`,
            width: 0,
            height: 0,
          }}
        >
          {Array.from({ length: fw.rayCount }).map((_, idx) => {
            const angle = Math.round((360 / fw.rayCount) * idx);
            const rayColor = idx % 2 === 0 ? fw.color : fw.secondaryColor;
            return (
              <span
                key={idx}
                className="wa-wrapped-fw-ray absolute left-0 top-0 origin-left rounded-full"
                style={
                  {
                    width: `${fw.radiusPx}px`,
                    height: '2px',
                    background: `linear-gradient(90deg, transparent 0%, ${rayColor} 45%, #FFFFFF 100%)`,
                    '--fw-angle': `${angle}deg`,
                    '--fw-delay': `${fw.delayMs}ms`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      ))}

      {/* One-shot falling champagne-gold confetti ribbons and frost sparks */}
      {particles.map((p) => (
        <span
          key={`${burstKey}-${p.id}`}
          className={`wa-wrapped-confetti absolute top-[-24px] ${
            p.kind === 'dot' ? 'rounded-full' : p.kind === 'spark' ? 'rounded-full' : 'rounded-[2px]'
          }`}
          style={
            {
              left: `${p.xPct}%`,
              width: `${p.w}px`,
              height: `${p.h}px`,
              backgroundColor: p.color,
              '--cf-drift': `${p.driftX}px`,
              '--cf-fall': `${p.fallVh}vh`,
              '--cf-rot': `${p.rotDeg}deg`,
              '--cf-delay': `${p.delayMs}ms`,
              '--cf-dur': `${p.durMs}ms`,
            } as React.CSSProperties
          }
        />
      ))}

      {/* Bottom-left & bottom-right corner confetti cannons fired on the PR Finale slide */}
      {cannonParticles.map((cp) => (
        <span
          key={`${burstKey}-${cp.id}`}
          className={`wa-wrapped-cannon absolute bottom-[6%] ${
            cp.side === 'left' ? 'left-[4%]' : 'right-[4%]'
          } ${cp.kind === 'dot' ? 'rounded-full' : 'rounded-[2px]'}`}
          style={
            {
              width: `${cp.w}px`,
              height: `${cp.h}px`,
              backgroundColor: cp.color,
              '--cn-dx': `${cp.dx}px`,
              '--cn-dy': `${cp.dy}px`,
              '--cn-rot': `${cp.rotDeg}deg`,
              '--cn-delay': `${cp.delayMs}ms`,
              '--cn-dur': `${cp.durMs}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
