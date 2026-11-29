import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import type { WelcomeRevealPhase } from '../utils/welcomeFlow';
import { ModalPortal } from './ModalPortal';

interface WelcomeRevealPillProps {
  phase: WelcomeRevealPhase;
}

/**
 * Floating top status indicator for the live assembling stage:
 *   - `assembling`: calmly shows "Getting things ready…" while tiles cascade in below
 *   - `ready`: morphs into "You're ready to go" right as the final tile settles, then floats away
 */
export const WelcomeRevealPill: React.FC<WelcomeRevealPillProps> = ({ phase }) => {
  const visible = phase !== 'idle';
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
              initial={{ opacity: 0, y: -18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.8 }}
              style={{
                willChange: 'transform, opacity',
                borderColor: isReady ? 'var(--accent-ink)' : 'var(--border)',
              }}
              className="inline-flex items-center gap-2.5 h-10 px-4 rounded-2xl border bg-[var(--surface)] text-[var(--text)] shadow-xl transition-colors duration-300"
            >
              <AnimatePresence mode="wait" initial={false}>
                {isReady ? (
                  <motion.span
                    key="ready-state"
                    initial={{ opacity: 0, y: 5, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -5, scale: 0.95 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center gap-2"
                  >
                    <span className="h-5 w-5 rounded-full accent-fill text-[var(--accent-fg)] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                    </span>
                    <span className="text-xs sm:text-sm font-medium tracking-tight">
                      You&apos;re ready to go
                    </span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="assembling-state"
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="inline-flex items-center gap-2.5"
                  >
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span
                        className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60"
                        style={{ backgroundColor: 'var(--accent-ink)' }}
                      />
                      <span
                        className="relative inline-flex rounded-full h-2.5 w-2.5"
                        style={{ backgroundColor: 'var(--accent-ink)' }}
                      />
                    </span>
                    <span className="text-xs sm:text-sm font-medium tracking-tight text-[var(--text)]">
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
