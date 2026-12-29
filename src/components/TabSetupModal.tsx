/**
 * @file src/components/TabSetupModal.tsx
 * First-run customization modal letting users toggle optional core tabs (Food, Water, Body, Milestones, Consistency) and Naam Jap.
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/types.ts, src/utils/modalMotion.ts, src/utils/tabPreferences.ts
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Supersedes legacy NaamJapOptInModal.tsx (deleted during cleanup). Uses tabPreferences.ts.
 */
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  CalendarCheck2,
  Droplets,
  Flower2,
  Salad,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import type { CustomizableTabId } from '../types';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import {
  CUSTOMIZABLE_TAB_OPTIONS,
  getDefaultEnabledOptionalTabIds,
} from '../utils/tabPreferences';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';

const TAB_ICONS: Record<
  CustomizableTabId,
  React.FC<{ className?: string; strokeWidth?: number }>
> = {
  food: Salad,
  water: Droplets,
  body: Activity,
  milestones: Trophy,
  consistency: CalendarCheck2,
  naamjap: Flower2,
};

interface TabSetupModalProps {
  open: boolean;
  initialEnabledTabs?: CustomizableTabId[];
  onSave: (enabledTabs: CustomizableTabId[]) => Promise<void> | void;
}

export const TabSetupModal: React.FC<TabSetupModalProps> = ({
  open,
  initialEnabledTabs,
  onSave,
}) => {
  const [selected, setSelected] = useState<Set<CustomizableTabId>>(
    () => new Set(initialEnabledTabs ?? getDefaultEnabledOptionalTabIds())
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setSelected(new Set(initialEnabledTabs ?? getDefaultEnabledOptionalTabIds()));
      setSubmitting(false);
    }
  }, [open, initialEnabledTabs]);

  const toggleTab = (id: CustomizableTabId) => {
    if (submitting) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleContinue = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSave(Array.from(selected));
    } finally {
      setSubmitting(false);
    }
  };

  // Dashboard + Workout are always enabled
  const totalNavTabs = 2 + selected.size;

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
                size="medium"
                role="dialog"
                aria-modal="true"
                aria-labelledby="tab-setup-title"
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] max-h-[90vh] flex flex-col shadow-xl overflow-hidden"
              >
                {/* Header */}
                <div className="relative z-10 px-5 sm:px-6 pt-6 pb-4 space-y-2.5 text-center shrink-0">
                  <div className="flex items-center justify-center">
                    <div className="h-12 w-12 rounded-2xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--accent-ink)]">
                      <SlidersHorizontal className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                  </div>
                  <div className="text-xs font-medium text-[var(--accent-ink)]">
                    Step 2 of 4 · Customize your tabs
                  </div>
                  <h2
                    id="tab-setup-title"
                    className="text-lg sm:text-xl font-semibold tracking-tight text-balance"
                  >
                    Choose what you want to track
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
                    Toggle off anything you don&apos;t use to keep your Dashboard and mobile bar clean.
                  </p>
                </div>

                {/* Scrollable checklist */}
                <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 pb-2">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 divide-y divide-[var(--border)] overflow-hidden">
                    {CUSTOMIZABLE_TAB_OPTIONS.map((opt) => {
                      const Icon = TAB_ICONS[opt.id];
                      const enabled = selected.has(opt.id);
                      const isNaamJap = opt.id === 'naamjap';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          disabled={submitting}
                          onClick={() => toggleTab(opt.id)}
                          className="w-full min-h-[58px] px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface)]/80 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                                enabled
                                  ? isNaamJap
                                    ? 'border-[#C2762E]/35 bg-[#C2762E]/12 text-[#B86A24] dark:border-[#E8A85A]/35 dark:bg-[#E8A85A]/12 dark:text-[#E8A85A]'
                                    : 'border-[var(--accent-ink)]/35 bg-[var(--surface)] text-[var(--accent-ink)]'
                                  : 'border-[var(--border)] bg-[var(--surface)]/60 text-[var(--muted)]'
                              }`}
                            >
                              <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[var(--text)] leading-tight">
                                {opt.label}
                              </div>
                              <div className="text-xs text-[var(--muted)] truncate mt-0.5">
                                {opt.description}
                              </div>
                            </div>
                          </div>

                          <span
                            aria-hidden="true"
                            className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors ${
                              enabled
                                ? isNaamJap
                                  ? 'bg-[#B86A24] dark:bg-[#D99446] border-transparent'
                                  : 'accent-fill border-transparent'
                                : 'bg-[var(--surface)] border-[var(--border)]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full shadow-sm transition-transform duration-150 ${
                                enabled
                                  ? isNaamJap
                                    ? 'translate-x-5 bg-white dark:bg-[#1A130C]'
                                    : 'translate-x-5 bg-[var(--accent-fg)]'
                                  : 'translate-x-1 bg-[var(--muted)]/75'
                              }`}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fixed footer */}
                <div className="relative z-10 px-5 sm:px-6 pt-3 pb-5 sm:pb-6 space-y-2.5 shrink-0">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums px-0.5">
                    <span>Dashboard &amp; Workout always on</span>
                    <span className="font-medium text-[var(--text)] whitespace-nowrap">
                      {totalNavTabs} {totalNavTabs === 1 ? 'tab' : 'tabs'} total
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleContinue}
                    className="w-full h-12 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Saving preferences...' : 'Continue'}
                  </button>
                  <p className="text-[11px] text-center text-[var(--muted)]">
                    You can toggle any tab on or off anytime in Settings without losing data.
                  </p>
                </div>
              </InteractiveTiltCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
