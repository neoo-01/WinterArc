import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';

interface NaamJapOptInModalProps {
  open: boolean;
  onChoose: (enableNaamJap: boolean) => Promise<void> | void;
}

export const NaamJapOptInModal: React.FC<NaamJapOptInModalProps> = ({ open, onChoose }) => {
  const [submitting, setSubmitting] = useState<'yes' | 'no' | null>(null);

  const handleSelect = async (enable: boolean) => {
    if (submitting) return;
    setSubmitting(enable ? 'yes' : 'no');
    try {
      await onChoose(enable);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/10 dark:bg-black/20"
          >
            <motion.div
              {...MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              className="w-full max-w-md"
            >
              <InteractiveTiltCard
                size="compact"
                sheenColor="#D99446"
                role="dialog"
                aria-modal="true"
                aria-labelledby="naam-jap-optin-title"
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 shadow-xl"
              >
                <div className="relative z-10 space-y-5">
                  {/* Minimalist Sacred Mala & Lotus Emblem */}
                  <div className="flex items-center justify-center">
                    <div className="h-14 w-14 rounded-2xl border border-[#C2762E]/30 bg-[#C2762E]/10 dark:border-[#E8A85A]/30 dark:bg-[#E8A85A]/10 flex items-center justify-center">
                      <svg viewBox="0 0 48 48" className="w-8 h-8" fill="none" aria-hidden="true">
                        {/* Dotted mala circle */}
                        <circle
                          cx="24"
                          cy="26"
                          r="14"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeDasharray="1.5 4.3"
                          strokeLinecap="round"
                          className="text-[#B86A24] dark:text-[#E8A85A]"
                        />
                        {/* Sumeru crown bead */}
                        <circle
                          cx="24"
                          cy="11"
                          r="3.2"
                          fill="currentColor"
                          className="text-[#B86A24] dark:text-[#E8A85A]"
                        />
                        {/* Subtle central lotus petal */}
                        <path
                          d="M24 19C26.4 22.3 26.4 26.2 24 29.2C21.6 26.2 21.6 22.3 24 19Z"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                          className="text-[#B86A24] dark:text-[#E8A85A]"
                        />
                        <path
                          d="M24 29C27.5 28.4 29.8 25.8 30.2 22.8C27.4 23.4 25.2 25.4 24 29ZM24 29C20.5 28.4 18.2 25.8 17.8 22.8C20.6 23.4 22.8 25.4 24 29Z"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                          className="text-[#B86A24]/80 dark:text-[#E8A85A]/80"
                        />
                      </svg>
                    </div>
                  </div>

                  <div className="text-center space-y-2">
                    <div className="text-xs font-medium text-[var(--accent-ink)]">Step 2 of 4 · Optional sanctuary</div>
                    <h2
                      id="naam-jap-optin-title"
                      className="text-lg sm:text-xl font-semibold tracking-tight text-balance"
                    >
                      Do you also want to log Naam Jap?
                    </h2>
                    <p className="text-sm text-[var(--muted)] leading-relaxed">
                      Add an optional <span className="text-[var(--text)] font-medium">Naam Jap</span> tab to log your daily malas (default 16 a day).
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      Choose No to keep only the gym log — you can toggle it anytime in Settings.
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => handleSelect(true)}
                      className="w-full h-12 px-4 rounded-xl bg-[#B86A24] dark:bg-[#D99446] text-white dark:text-[#1A130C] text-sm font-medium hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                    >
                      {submitting === 'yes' ? 'Enabling...' : 'Yes, add Naam Jap tab'}
                    </button>
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => handleSelect(false)}
                      className="w-full h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] text-sm font-medium hover:border-[var(--accent-ink)]/60 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {submitting === 'no' ? 'Saving...' : 'No, gym log only'}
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
