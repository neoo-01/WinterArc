/**
 * @file src/components/WelcomeRevealStage.tsx
 * Exports OnboardingStageBackdrop, WelcomeRevealCurtain, and WelcomeRevealPill used for the choreographed post-onboarding workspace reveal.
 *
 * Links:
 * - Imports: src/components/ModalPortal.tsx, src/utils/welcomeFlow.ts
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Timed using WELCOME_REVEAL_DELAYS and helpers in src/utils/welcomeFlow.ts.
 */
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { WelcomeRevealPhase } from '../utils/welcomeFlow';
import { ModalPortal } from './ModalPortal';

interface OnboardingStageBackdropProps {
  /** Subtle live glow color for the ambient horizon light */
  accentHex?: string;
}

const CURTAIN_SPARKS = [
  { id: 'cs1', left: '18%', top: '72%', size: 4, dx: '12px', dy: '-70px', dur: '3.6s', delay: '0s' },
  { id: 'cs2', left: '34%', top: '78%', size: 3, dx: '-14px', dy: '-82px', dur: '4.1s', delay: '0.25s' },
  { id: 'cs3', left: '49%', top: '68%', size: 3.5, dx: '10px', dy: '-66px', dur: '3.8s', delay: '0.45s' },
  { id: 'cs4', left: '65%', top: '76%', size: 4, dx: '-10px', dy: '-76px', dur: '3.9s', delay: '0.15s' },
  { id: 'cs5', left: '80%', top: '70%', size: 3, dx: '14px', dy: '-68px', dur: '4.2s', delay: '0.35s' },
  { id: 'cs6', left: '26%', top: '58%', size: 2.5, dx: '8px', dy: '-58px', dur: '3.5s', delay: '0.55s' },
  { id: 'cs7', left: '72%', top: '60%', size: 2.5, dx: '-9px', dy: '-60px', dur: '3.7s', delay: '0.65s' },
] as const;

const CURTAIN_STATUS_LINES = [
  'Applying your palette…',
  'Preparing your workspace…',
  'Getting things ready…',
] as const;

/**
 * Full-viewport sealed thematic studio canvas rendered behind onboarding Steps 2–4
 * so the real Dashboard is NEVER spoiled prematurely while still letting the user
 * feel their Light/Dark, gradient, and accent choices come alive around the modal.
 */
export const OnboardingStageBackdrop: React.FC<OnboardingStageBackdropProps> = () => {
  return (
    <div
      data-onboarding-sealed-stage="true"
      className="fixed inset-0 z-40 overflow-hidden bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)] transition-colors duration-300"
    >
      {/* Subtle atmospheric top horizon light tinted by live user accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(62% 48% at 50% 0%, color-mix(in srgb, var(--accent) 22%, transparent) 0%, transparent 72%)',
        }}
      />
      {/* Soft bottom counter-glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(45% 36% at 50% 100%, color-mix(in srgb, var(--accent-ink) 11%, transparent) 0%, transparent 72%)',
        }}
      />

      {/* Quiet studio wordmark anchored at top-left, clearing camera notch cleanly */}
      <div className="relative z-10 pt-[env(safe-area-inset-top)]">
        <div className="h-14 px-5 sm:px-8 flex items-center justify-between">
          <span className="text-base font-semibold tracking-tight text-[var(--text)] whitespace-nowrap">
            WinterArc
          </span>
        </div>
      </div>
    </div>
  );
};

interface WelcomeRevealCurtainProps {
  phase: WelcomeRevealPhase;
  lowGpu: boolean;
  accentHex: string;
  surfacePreviewHex: string;
  naamJapEnabled: boolean;
  naamJapGlowHex?: string;
  fromSealedStage?: boolean;
}

/**
 * Beat 1 of the grand 3-beat choreographed welcome reveal:
 * Covers the viewport cleanly in the user's chosen palette while drawing dual
 * orbital monogram rings, floating quiet ambient light dust, cycling through
 * three deliberate preparation beats, lighting up their chosen palette swatches,
 * and sweeping the progress beam — then lifting smoothly as the workspace builds below.
 */
export const WelcomeRevealCurtain: React.FC<WelcomeRevealCurtainProps> = ({
  phase,
  lowGpu,
  accentHex,
  surfacePreviewHex,
  naamJapEnabled,
  naamJapGlowHex,
  fromSealedStage = false,
}) => {
  const isPreparing = phase === 'preparing';
  const [copyStep, setCopyStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (!isPreparing) {
      setCopyStep(0);
      return;
    }
    setCopyStep(0);
    const t1 = window.setTimeout(() => setCopyStep(1), lowGpu ? 480 : 680);
    const t2 = window.setTimeout(() => setCopyStep(2), lowGpu ? 980 : 1380);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isPreparing, lowGpu]);

  const swatches = [
    { id: 'surface', color: surfacePreviewHex, label: 'Surface' },
    { id: 'accent', color: accentHex, label: 'Accent' },
    ...(naamJapEnabled && naamJapGlowHex
      ? [{ id: 'orb', color: naamJapGlowHex, label: 'Orb' }]
      : []),
  ];

  const durationSec = lowGpu ? 1.42 : 2.02;

  return (
    <ModalPortal>
      <AnimatePresence>
        {isPreparing && (
          <motion.div
            data-welcome-reveal-curtain="preparing"
            aria-live="polite"
            initial={fromSealedStage ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              y: lowGpu ? -12 : -26,
              scale: lowGpu ? 1 : 1.035,
              transition: { duration: lowGpu ? 0.34 : 0.56, ease: [0.22, 1, 0.36, 1] },
            }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)] overflow-hidden"
          >
            {/* Expanding atmospheric radial accent bloom */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0.28, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1.18 }}
              transition={{ duration: durationSec, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute w-[520px] h-[520px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, color-mix(in srgb, var(--accent) 28%, transparent) 0%, transparent 66%)',
              }}
            />

            {/* Delicate rising light dust inside the curtain (GPU CSS only, skipped in low-GPU mode) */}
            {!lowGpu && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {CURTAIN_SPARKS.map((spark) => (
                  <span
                    key={spark.id}
                    className="nj-ember absolute rounded-full"
                    style={
                      {
                        left: spark.left,
                        top: spark.top,
                        width: spark.size,
                        height: spark.size,
                        backgroundColor: accentHex,
                        '--ember-dx': spark.dx,
                        '--ember-dy': spark.dy,
                        '--ember-dur': spark.dur,
                        '--ember-delay': spark.delay,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <div className="relative z-10 flex flex-col items-center text-center max-w-sm w-full space-y-6">
              {/* Dual Orbital SVG Crest */}
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90" fill="none" aria-hidden="true">
                  {/* Outer dashed subtle orbit */}
                  <circle
                    cx="50"
                    cy="50"
                    r="45"
                    stroke="var(--border)"
                    strokeWidth="1"
                    strokeDasharray="2 5"
                  />
                  {/* Primary track */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="var(--border)"
                    strokeWidth="2"
                  />
                  {/* Sweeping progress arc */}
                  <motion.circle
                    cx="50"
                    cy="50"
                    r="38"
                    stroke="var(--accent-ink)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0.45 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: durationSec, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>

                <motion.div
                  initial={{ opacity: 0.55, scale: 0.84 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="text-2xl font-semibold tracking-tight text-[var(--text)]">
                    W
                  </span>
                </motion.div>
              </div>

              {/* Deliberate 3-Stage Morphing Preparation Copy */}
              <div className="h-8 flex items-center justify-center">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={copyStep}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="text-base sm:text-lg font-medium tracking-tight text-[var(--text)]"
                  >
                    {CURTAIN_STATUS_LINES[copyStep]}
                  </motion.p>
                </AnimatePresence>
              </div>

              {/* Live Chosen Palette Swatches lighting up in sequence */}
              <div className="flex items-center justify-center gap-3.5" aria-hidden="true">
                {swatches.map((swatch, idx) => (
                  <motion.span
                    key={swatch.id}
                    initial={{ opacity: 0, scale: 0.45 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{
                      duration: 0.36,
                      delay: 0.14 + idx * 0.18,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="h-3.5 w-3.5 rounded-full border border-[var(--border)] shadow-sm"
                    style={{ backgroundColor: swatch.color }}
                  />
                ))}
              </div>

              {/* Razor-thin GPU Progress Beam */}
              <div className="w-52 h-[2px] rounded-full bg-[var(--border)] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: durationSec, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: 'left center', willChange: 'transform' }}
                  className="h-full w-full accent-fill"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};

interface WelcomeRevealPillProps {
  phase: WelcomeRevealPhase;
}

/**
 * Beats 2 & 3 floating status anchor centered cleanly in the top header bar:
 *   - `assembling`: animated mini orbital indicator + "Getting things ready…" while tiles cascade in
 *   - `ready`: morphs into a stroke-drawn SVG checkmark + "You're ready to go", then glides away
 */
export const WelcomeRevealPill: React.FC<WelcomeRevealPillProps> = ({ phase }) => {
  const visible = phase === 'assembling' || phase === 'ready';
  const isReady = phase === 'ready';

  return (
    <ModalPortal>
      <AnimatePresence>
        {visible && (
          <div
            aria-live="polite"
            aria-atomic="true"
            className="pointer-events-none fixed inset-x-0 md:pl-60 top-[calc(0.5rem+env(safe-area-inset-top))] z-[65] flex justify-center px-4"
          >
            <motion.div
              data-welcome-reveal-pill={phase}
              initial={{ opacity: 0, y: -18, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28, mass: 0.85 }}
              style={{
                willChange: 'transform, opacity',
                borderColor: isReady ? 'var(--accent-ink)' : 'var(--border)',
              }}
              className="inline-flex items-center gap-2.5 h-10 px-4 rounded-xl border bg-[var(--surface)] text-[var(--text)] shadow-xl transition-colors duration-300"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isReady ? (
                  <motion.span
                    key="ready-state"
                    initial={{ opacity: 0, y: 6, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.94 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center gap-2"
                  >
                    <span className="h-5 w-5 rounded-full accent-fill text-[var(--accent-fg)] inline-flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 16 16" className="w-3 h-3" fill="none" aria-hidden="true">
                        <motion.path
                          d="M3.2 8.4L6.5 11.6L12.8 4.8"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          animate={{ pathLength: 1 }}
                          transition={{ duration: 0.4, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </svg>
                    </span>
                    <span className="text-xs sm:text-sm font-medium tracking-tight whitespace-nowrap">
                      You&apos;re ready to go
                    </span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="assembling-state"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center gap-2.5"
                  >
                    <svg
                      viewBox="0 0 20 20"
                      className="w-4 h-4 shrink-0 animate-spin"
                      style={{ animationDuration: '1.15s' }}
                      fill="none"
                      aria-hidden="true"
                    >
                      <circle cx="10" cy="10" r="7.5" stroke="var(--border)" strokeWidth="2.2" />
                      <path
                        d="M10 2.5A7.5 7.5 0 0 1 17.5 10"
                        stroke="var(--accent-ink)"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="text-xs sm:text-sm font-medium tracking-tight text-[var(--text)] whitespace-nowrap">
                      Getting things ready…
                    </span>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
