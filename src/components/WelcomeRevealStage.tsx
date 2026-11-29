import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { WelcomeRevealPhase } from '../utils/welcomeFlow';
import { ModalPortal } from './ModalPortal';

interface OnboardingStageBackdropProps {
  /** Subtle live glow color for the ambient horizon light */
  accentHex?: string;
}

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

      {/* Quiet studio wordmark anchored at top-left */}
      <div className="relative z-10 h-14 px-5 sm:px-8 pt-[env(safe-area-inset-top)] flex items-center justify-between">
        <span className="text-base font-semibold tracking-tight text-[var(--text)] whitespace-nowrap">
          WinterArc
        </span>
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
 * Beat 1 of the 3-beat choreographed welcome reveal:
 * Covers the viewport cleanly in the user's chosen palette while drawing the orbital
 * monogram ring, lighting up their chosen palette swatches, and sweeping the progress
 * beam — then lifts smoothly upward as the entire workspace assembles tile-by-tile below.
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
  const [copyStep, setCopyStep] = useState<0 | 1>(0);

  useEffect(() => {
    if (!isPreparing) {
      setCopyStep(0);
      return;
    }
    setCopyStep(0);
    const t = window.setTimeout(() => setCopyStep(1), lowGpu ? 400 : 500);
    return () => window.clearTimeout(t);
  }, [isPreparing, lowGpu]);

  const swatches = [
    { id: 'surface', color: surfacePreviewHex, label: 'Surface' },
    { id: 'accent', color: accentHex, label: 'Accent' },
    ...(naamJapEnabled && naamJapGlowHex
      ? [{ id: 'orb', color: naamJapGlowHex, label: 'Orb' }]
      : []),
  ];

  const durationSec = lowGpu ? 0.78 : 1.0;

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
              y: lowGpu ? -10 : -22,
              scale: lowGpu ? 1 : 1.03,
              transition: { duration: lowGpu ? 0.28 : 0.44, ease: [0.22, 1, 0.36, 1] },
            }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)] overflow-hidden"
          >
            {/* Atmospheric radial accent bloom behind the crest */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0.35, scale: 0.84 }}
              animate={{ opacity: 1, scale: 1.08 }}
              transition={{ duration: durationSec, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute w-[420px] h-[420px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, color-mix(in srgb, var(--accent) 28%, transparent) 0%, transparent 66%)',
              }}
            />

            <div className="relative z-10 flex flex-col items-center text-center max-w-xs w-full space-y-6">
              {/* Orbital SVG Crest */}
              <div className="relative w-20 h-20 flex items-center justify-center">
                <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90" fill="none" aria-hidden="true">
                  <circle
                    cx="44"
                    cy="44"
                    r="38"
                    stroke="var(--border)"
                    strokeWidth="2"
                  />
                  <motion.circle
                    cx="44"
                    cy="44"
                    r="38"
                    stroke="var(--accent-ink)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0.5 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: durationSec, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>

                <motion.div
                  initial={{ opacity: 0.65, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <span className="text-xl font-semibold tracking-tight text-[var(--text)]">
                    W
                  </span>
                </motion.div>
              </div>

              {/* Morphing Preparation Line */}
              <div className="h-7 flex items-center justify-center">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={copyStep}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="text-base sm:text-lg font-medium tracking-tight text-[var(--text)]"
                  >
                    {copyStep === 0 ? 'Applying your palette…' : 'Getting your space ready…'}
                  </motion.p>
                </AnimatePresence>
              </div>

              {/* Live Chosen Palette Swatches lighting up in sequence */}
              <div className="flex items-center justify-center gap-3" aria-hidden="true">
                {swatches.map((swatch, idx) => (
                  <motion.span
                    key={swatch.id}
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{
                      duration: 0.28,
                      delay: 0.08 + idx * 0.12,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="h-3.5 w-3.5 rounded-full border border-[var(--border)] shadow-sm"
                    style={{ backgroundColor: swatch.color }}
                  />
                ))}
              </div>

              {/* Razor-thin GPU Progress Beam */}
              <div className="w-44 h-[2px] rounded-full bg-[var(--border)] overflow-hidden">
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
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.8 }}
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
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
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
                          transition={{ duration: 0.34, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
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
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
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
