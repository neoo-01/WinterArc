/**
 * @file src/components/WrappedModal.tsx
 * Editorial Month/Year Wrapped summary modal with 12-month rhythm chart, proportional 4-stat strip, best streak, top 3 muscles, PR highlight, and Share poster action.
 *
 * Links:
 * - Imports: src/components/ModalPortal.tsx, src/components/ShareCardModal.tsx, src/types.ts, src/utils/calculations.ts, src/utils/modalMotion.ts, src/utils/trainingInsights.ts
 * - Imported by: src/components/DashboardTab.tsx
 * - Note: Opened from DashboardTab DateBar. Uses computeWrappedSummary() from trainingInsights.ts and launches ShareCardModal. Proportional stat grid prevents "8.5k kg" truncation on 390px screens.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Share2, X } from 'lucide-react';
import type { Unit, WorkoutLog } from '../types';
import { displayWeightNumber } from '../utils/calculations';
import { computeWrappedSummary } from '../utils/trainingInsights';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import { ModalPortal } from './ModalPortal';
import { ShareCardModal } from './ShareCardModal';

interface WrappedModalProps {
  open: boolean;
  onClose: () => void;
  workouts: Record<string, WorkoutLog>;
  unit: Unit;
  accentHex?: string;
}

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

function formatCompactTonnage(kg: number, unit: Unit): string {
  const val = displayWeightNumber(Math.max(0, kg), unit);
  if (val >= 1000) return `${(val / 1000).toFixed(1)}k ${unit}`;
  return `${Math.round(val).toLocaleString()} ${unit}`;
}

export const WrappedModal: React.FC<WrappedModalProps> = ({
  open,
  onClose,
  workouts,
  unit,
  accentHex,
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const [scope, setScope] = useState<'year' | 'month'>('year');
  const [year, setYear] = useState(currentYear);
  const [monthIndex, setMonthIndex] = useState(currentMonth);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setShareOpen(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !shareOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, shareOpen]);

  const wrapped = useMemo(
    () => computeWrappedSummary(workouts, scope, year, monthIndex, unit),
    [workouts, scope, year, monthIndex, unit]
  );

  const canGoNext =
    scope === 'year'
      ? year < currentYear
      : year < currentYear || (year === currentYear && monthIndex < currentMonth);

  const handlePrev = () => {
    if (scope === 'year') {
      setYear((y) => y - 1);
      return;
    }
    if (monthIndex === 0) {
      setYear((y) => y - 1);
      setMonthIndex(11);
    } else {
      setMonthIndex((m) => m - 1);
    }
  };

  const handleNext = () => {
    if (!canGoNext) return;
    if (scope === 'year') {
      setYear((y) => y + 1);
      return;
    }
    if (monthIndex === 11) {
      setYear((y) => y + 1);
      setMonthIndex(0);
    } else {
      setMonthIndex((m) => m + 1);
    }
  };

  const maxMonthly = Math.max(1, ...wrapped.monthlyCounts);
  const topMuscleMax = Math.max(1, wrapped.topMuscles[0]?.sets ?? 1);
  const periodSubtitle =
    scope === 'year'
      ? `${Math.round((wrapped.workoutsCount / 365) * 100)}% of the year active`
      : `${wrapped.totalSets} working sets logged`;

  return (
    <>
      <ModalPortal>
        <AnimatePresence>
          {open && (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={onClose}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Training Wrapped"
                className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
              >
                {/* Header */}
                <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <h2 className="text-base font-semibold tracking-tight">Wrapped</h2>
                    <div
                      role="group"
                      aria-label="Wrapped period scope"
                      className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs"
                    >
                      <button
                        type="button"
                        aria-pressed={scope === 'month'}
                        onClick={() => setScope('month')}
                        className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-colors ${
                          scope === 'month'
                            ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        Month
                      </button>
                      <button
                        type="button"
                        aria-pressed={scope === 'year'}
                        onClick={() => setScope('year')}
                        className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-colors ${
                          scope === 'year'
                            ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        Year
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close wrapped"
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
                  {/* Period navigator */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label={scope === 'year' ? 'Previous year' : 'Previous month'}
                      className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                      <div className="text-sm font-semibold tracking-tight">
                        {scope === 'year' ? wrapped.periodKey : wrapped.title}
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        {scope === 'year' ? 'Yearly training recap' : 'Monthly training recap'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleNext}
                      disabled={!canGoNext}
                      aria-label={scope === 'year' ? 'Next year' : 'Next month'}
                      className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Hero numeral */}
                  <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg)]/70 px-5 py-6">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-25 dark:opacity-20"
                      style={{
                        background:
                          'radial-gradient(circle, color-mix(in srgb, var(--accent) 75%, transparent) 0%, transparent 70%)',
                      }}
                    />
                    <div className="relative flex items-end gap-4">
                      <div className="text-6xl sm:text-7xl font-bold tracking-tight leading-none tabular-nums text-[var(--text)]">
                        {wrapped.workoutsCount}
                      </div>
                      <div className="pb-1.5 space-y-0.5 min-w-0">
                        <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-ink)]">
                          {wrapped.workoutsCount === 1 ? 'Training day' : 'Training days'}
                        </div>
                        <div className="text-xs text-[var(--muted)] tabular-nums">
                          {wrapped.sessionsCount > wrapped.workoutsCount
                            ? `${wrapped.sessionsCount} total sessions`
                            : periodSubtitle}
                        </div>
                      </div>
                    </div>
                    <div className="relative mt-5 flex items-center">
                      <span className="h-[3px] w-16 rounded-full accent-fill" />
                      <span className="h-px flex-1 bg-[var(--border)]" />
                    </div>
                  </div>

                  {/* 12-month bar rhythm on Year scope */}
                  {scope === 'year' && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        <span>Monthly rhythm</span>
                        <span className="tabular-nums normal-case font-medium">
                          Peak {Math.max(0, ...wrapped.monthlyCounts)} d
                        </span>
                      </div>
                      <div className="grid grid-cols-12 gap-1.5 items-end">
                        {wrapped.monthlyCounts.map((count, idx) => {
                          const pct = count > 0 ? Math.max(14, Math.round((count / maxMonthly) * 100)) : 0;
                          const isPeak = count > 0 && count === maxMonthly;
                          return (
                            <div
                              key={MONTH_LETTERS[idx] + idx}
                              className="flex flex-col items-center gap-1.5"
                              title={`${new Date(year, idx, 1).toLocaleDateString(undefined, { month: 'short' })}: ${count} ${count === 1 ? 'day' : 'days'}`}
                            >
                              <div className="w-full h-16 rounded-md bg-[var(--bg)] border border-[var(--border)]/60 flex items-end overflow-hidden p-[1px]">
                                {pct > 0 && (
                                  <div
                                    className="w-full rounded-[4px] transition-all duration-300"
                                    style={{
                                      height: `${pct}%`,
                                      backgroundColor: 'var(--accent)',
                                      opacity: isPeak ? 1 : 0.68,
                                    }}
                                  />
                                )}
                              </div>
                              <span
                                className={`text-[10px] font-semibold ${
                                  count > 0 ? 'text-[var(--text)]' : 'text-[var(--muted)]'
                                }`}
                              >
                                {MONTH_LETTERS[idx]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Hairline 4-column stat strip */}
                  <div className="grid grid-cols-[1fr_0.75fr_1.4fr_0.65fr] border-y border-[var(--border)] divide-x divide-[var(--border)] py-3.5 tabular-nums">
                    <div className="pr-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Sessions
                      </div>
                      <div className="mt-1 text-base sm:text-lg font-semibold text-[var(--text)]">
                        {wrapped.sessionsCount}
                      </div>
                    </div>
                    <div className="px-2 sm:px-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Sets
                      </div>
                      <div className="mt-1 text-base sm:text-lg font-semibold text-[var(--text)]">
                        {wrapped.totalSets}
                      </div>
                    </div>
                    <div className="px-2 sm:px-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Volume
                      </div>
                      <div className="mt-1 text-base sm:text-lg font-semibold text-[var(--text)] whitespace-nowrap">
                        {formatCompactTonnage(wrapped.totalVolumeKg, unit)}
                      </div>
                    </div>
                    <div className="pl-2 sm:pl-3">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        PRs
                      </div>
                      <div
                        className={`mt-1 text-base sm:text-lg font-semibold ${
                          wrapped.prsBroken > 0 ? 'text-[#6B7F4E]' : 'text-[var(--text)]'
                        }`}
                      >
                        {wrapped.prsBroken}
                      </div>
                    </div>
                  </div>

                  {/* Best streak + Most trained muscles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Best streak
                      </div>
                      <div className="text-3xl font-bold tracking-tight tabular-nums text-[var(--text)]">
                        {wrapped.longestStreak}
                        <span className="ml-1 text-sm font-medium text-[var(--muted)]">
                          {wrapped.longestStreak === 1 ? 'day' : 'days'}
                        </span>
                      </div>
                      {wrapped.cardioMinutes > 0 && (
                        <div className="text-xs text-[var(--muted)] tabular-nums pt-0.5">
                          + {wrapped.cardioMinutes} min cardio logged
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Most trained
                      </div>
                      {wrapped.topMuscles.length === 0 ? (
                        <div className="text-sm text-[var(--muted)]">No sets logged yet</div>
                      ) : (
                        <div className="space-y-2">
                          {wrapped.topMuscles.map((m, idx) => (
                            <div key={m.category} className="space-y-1">
                              <div className="flex items-center justify-between text-xs tabular-nums">
                                <span
                                  className={
                                    idx === 0
                                      ? 'font-semibold text-[var(--text)]'
                                      : 'font-medium text-[var(--muted)]'
                                  }
                                >
                                  {m.category}
                                </span>
                                <span className="text-[var(--muted)]">{m.sets} sets</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-[var(--bg)] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-[width] duration-300"
                                  style={{
                                    width: `${Math.max(8, Math.round((m.sets / topMuscleMax) * 100))}%`,
                                    backgroundColor: 'var(--accent)',
                                    opacity: idx === 0 ? 1 : 0.55,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Latest PR highlight */}
                  {wrapped.biggestPR && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/55 pl-4 pr-4 py-3 flex items-center gap-3">
                      <span aria-hidden="true" className="w-1 self-stretch rounded-full bg-[#6B7F4E] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7F4E]">
                          Latest PR highlight
                        </div>
                        <div className="text-sm font-semibold text-[var(--text)] truncate tabular-nums">
                          {wrapped.biggestPR.exerciseName} · {wrapped.biggestPR.valueLabel}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 border-t border-[var(--border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--surface)]">
                  <span className="text-xs text-[var(--muted)] tabular-nums">
                    {wrapped.workoutsCount === 0
                      ? 'Log a workout to fill this recap'
                      : `Recap for ${wrapped.periodKey}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="glow-btn-primary h-9 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share card</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={{ kind: 'wrapped', wrapped, unit }}
        accentHex={accentHex}
      />
    </>
  );
};
