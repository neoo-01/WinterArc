import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Sparkles } from 'lucide-react';

interface AmbientMotionOptInModalProps {
  open: boolean;
  onChoose: (enableFullExperience: boolean) => void;
}

export const AmbientMotionOptInModal: React.FC<AmbientMotionOptInModalProps> = ({
  open,
  onChoose,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-black/55"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ambient-motion-optin-title"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5 shadow-xl"
          >
            {/* Minimalist Emblem */}
            <div className="flex items-center justify-center">
              <div className="h-12 w-12 rounded-2xl border border-[var(--accent-ink)]/30 bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent-ink)]">
                <Sparkles className="w-6 h-6" strokeWidth={1.65} />
              </div>
            </div>

            <div className="text-center space-y-2.5">
              <h2
                id="ambient-motion-optin-title"
                className="text-lg font-semibold tracking-tight text-balance"
              >
                Want the full animated experience?
              </h2>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                Ambient motion, water waves, and glow effects across the app.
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
