/**
 * @file src/components/AmbientMotionOptInModal.tsx
 * One-time modal asking users whether to enable ambient snowfall/particle motion.
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/utils/modalMotion.ts
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Shown by AuthGateAndShell after onboarding/tab setup; persists preference via ambientMotion.ts.
 */
import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Sparkles } from 'lucide-react';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';

interface AmbientMotionOptInModalProps {
  open: boolean;
  onChoose: (enableFullExperience: boolean) => void;
}

export const AmbientMotionOptInModal: React.FC<AmbientMotionOptInModalProps> = ({
  open,
  onChoose,
}) => {
  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-black/10 dark:bg-black/20"
          >
            <motion.div
              {...MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              className="w-full max-w-sm"
            >
              <InteractiveTiltCard
                size="compact"
                role="dialog"
                aria-modal="true"
                aria-labelledby="ambient-motion-optin-title"
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl"
              >
                <div className="relative z-10 space-y-5">
                  {/* Minimalist Emblem */}
                  <div className="flex items-center justify-center">
                    <div className="h-12 w-12 rounded-2xl border border-[var(--accent-ink)]/30 bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent-ink)]">
                      <Sparkles className="w-6 h-6" strokeWidth={1.65} />
                    </div>
                  </div>

                  <div className="text-center space-y-2.5">
                    <div className="text-xs font-medium text-[var(--accent-ink)]">Step 4 of 4 · Final step</div>
                    <h2
                      id="ambient-motion-optin-title"
                      className="text-lg font-semibold tracking-tight text-balance"
                    >
                      Want the full animated experience?
                    </h2>
                    {/* Shortened motion summary copy. */}
                    <p className="text-sm text-[var(--muted)] leading-relaxed">
                      Waves, glow, and motion effects.
                    </p>

                    {/* Small GPU warning */}
                    <div className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C2762E]/30 bg-[#C2762E]/10 dark:border-[#E8A85A]/30 dark:bg-[#E8A85A]/10 px-3 py-1.5 text-xs text-[#8F4C12] dark:text-[#F0BA75]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                      <span>Uses more GPU and battery.</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onChoose(true)}
                      className="h-11 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => onChoose(false)}
                      className="h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] text-sm font-medium hover:border-[var(--accent-ink)]/60 transition-colors cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                </div>
              </InteractiveTiltCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
