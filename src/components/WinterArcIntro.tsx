/**
 * @file src/components/WinterArcIntro.tsx
 * Animated startup splash overlay displaying the WinterArc wordmark and GPU progress bar while initial auth/theme hydrate.
 *
 * Links:
 * - Imports: src/utils/previewAuth.ts, src/utils/pwaAutoUpdate.ts, src/utils/sessionKeepAlive.ts
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Coordinates with pwaAutoUpdate.ts so update reloads happen cleanly before active workout use.
 */
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  closeIntroUpdateWindow,
  consumeSkipIntroAfterPwaUpdate,
} from '../utils/pwaAutoUpdate';
import { getBrowserLocalPreviewMode } from '../utils/previewAuth';
import { hasFreshResumeSession } from '../utils/sessionKeepAlive';

export type IntroPhase = 'assemble' | 'zoom' | 'done';

interface WinterArcIntroProps {
  /** True once auth and initial user data have finished loading */
  ready: boolean;
  onPhaseChange?: (phase: IntroPhase) => void;
}

const MIN_READABLE_MS = 3000;
const EXIT_DURATION_MS = 240;

export const WinterArcIntro: React.FC<WinterArcIntroProps> = ({
  ready,
  onPhaseChange,
}) => {
  const isInstantSkipParam = () => {
    if (typeof window === 'undefined') return true;
    const params = new URLSearchParams(window.location.search);
    return params.get('skipIntro') === '1' || getBrowserLocalPreviewMode() !== 'none';
  };

  const prefersReducedMotion = () => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  };

  const [justUpdatedSkip] = useState<boolean>(
    () => consumeSkipIntroAfterPwaUpdate() || hasFreshResumeSession()
  );

  const [minTimeElapsed, setMinTimeElapsed] = useState<boolean>(
    () => isInstantSkipParam() || prefersReducedMotion() || justUpdatedSkip
  );
  const [phase, setPhase] = useState<IntroPhase>(() =>
    isInstantSkipParam() || justUpdatedSkip ? 'done' : 'assemble'
  );

  useEffect(() => {
    onPhaseChange?.(phase);
    if (phase !== 'assemble') {
      closeIntroUpdateWindow();
    }
  }, [phase, onPhaseChange]);

  // Brief readable hold before fading out once auth & data are ready
  useEffect(() => {
    if (phase !== 'assemble' || minTimeElapsed) return;
    const t = window.setTimeout(() => setMinTimeElapsed(true), MIN_READABLE_MS);
    return () => window.clearTimeout(t);
  }, [phase, minTimeElapsed]);

  // Fade out smoothly once both the minimum hold and initial data load have finished
  useEffect(() => {
    if (phase === 'assemble' && minTimeElapsed && ready) {
      setPhase(prefersReducedMotion() ? 'done' : 'zoom');
    }
  }, [phase, minTimeElapsed, ready]);

  // Unmount overlay right after the fade completes
  useEffect(() => {
    if (phase !== 'zoom') return;
    const t = window.setTimeout(() => setPhase('done'), EXIT_DURATION_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  const handleSkip = () => {
    if (phase === 'assemble' && ready) {
      setPhase('zoom');
    } else if (phase === 'zoom') {
      setPhase('done');
    }
  };

  return (
    <AnimatePresence>
      {phase !== 'done' && (
        <motion.div
          key="winterarc-intro"
          data-testid="winterarc-intro"
          role="presentation"
          aria-hidden="true"
          onClick={handleSkip}
          initial={{ opacity: 1 }}
          animate={{ opacity: phase === 'zoom' ? 0 : 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          className={`fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[var(--bg)] [background-image:var(--bg-gradient)] select-none overflow-hidden ${
            phase === 'zoom' ? 'pointer-events-none' : ready ? 'cursor-pointer' : 'cursor-wait'
          }`}
        >
          {/* Subtle static radial ambient glow (100% GPU composited, zero blur pass) */}
          <div
            aria-hidden="true"
            className="absolute w-[380px] h-[380px] rounded-full pointer-events-none opacity-40"
            style={{
              background:
                'radial-gradient(circle, color-mix(in srgb, var(--accent) 52%, transparent) 0%, transparent 68%)',
            }}
          />

          {/* Minimal Intro: Live Synced App Icon + WinterArc Title + Single Smooth Loading Bar */}
          <motion.div
            initial={{ opacity: 1, scale: 1 }}
            animate={
              phase === 'zoom'
                ? { opacity: 0, scale: 1.04 }
                : { opacity: 1, scale: 1 }
            }
            transition={{
              duration: 0.26,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex flex-col items-center gap-5 px-6"
          >
            {/* Circular App Icon automatically synced with the published PWA icon */}
            <div className="relative h-24 w-24 rounded-full overflow-hidden shadow-[0_12px_30px_rgba(0,0,0,0.22)] ring-1 ring-[var(--border)]">
              <img
                src={`/pwa-512x512.png?v=${typeof __APP_ICON_VERSION__ !== 'undefined' ? __APP_ICON_VERSION__ : '1'}`}
                alt="WinterArc"
                width={96}
                height={96}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                draggable={false}
                className="h-full w-full object-cover select-none"
              />
            </div>

            <div className="text-2xl font-semibold tracking-tight text-[var(--text)]">
              WinterArc
            </div>

            {/* Smooth GPU-composited left-to-right progress bar paced across the 3-second intro */}
            <div className="w-44 pt-1">
              <div className="h-[3px] w-full rounded-full bg-[var(--border)] overflow-hidden">
                <div
                  data-testid="winterarc-intro-bar"
                  className="winterarc-intro-bar h-full w-full rounded-full bg-[var(--accent-ink)]"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
