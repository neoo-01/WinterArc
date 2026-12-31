/**
 * @file src/components/WrappedModal.tsx
 * Month/Year Wrapped orchestrator combining:
 * - Full-screen animated WrappedStoryStage (when ambient animations are ON and workouts exist)
 * - Instant crisp static Summary modal (always used in low-GPU / reduced-motion modes or after Skip/Finish)
 *
 * Links:
 * - Imports: src/components/ModalPortal.tsx, src/components/ShareCardModal.tsx,
 *   src/components/WrappedStoryStage.tsx, src/types.ts, src/utils/calculations.ts,
 *   src/utils/modalMotion.ts, src/utils/trainingInsights.ts, src/utils/wrappedStory.ts
 * - Imported by: src/components/DashboardTab.tsx
 * - Note: Uses best streak only (`longestStreak`) per user request. Proportional stat grid prevents
 *   "8.5k kg" truncation on 390px screens.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, RotateCcw, Share2, X } from 'lucide-react';
import type { Unit, WorkoutLog } from '../types';
import {
  formatExactVolume,
  formatWrappedVolume,
} from '../utils/calculations';
import {
  computeWrappedSummary,
  formatWrappedPeriodSubtitle,
} from '../utils/trainingInsights';
import {
  isFestiveWrapped,
  shouldPlayWrappedStory,
  type WrappedViewMode,
} from '../utils/wrappedStory';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';
import { ShareCardModal } from './ShareCardModal';
import { WrappedStoryStage } from './WrappedStoryStage';

interface WrappedModalProps {
  open: boolean;
  onClose: () => void;
  workouts: Record<string, WorkoutLog>;
  unit: Unit;
  accentHex?: string;
  /** Mirrors the app's ambient-motion/low-GPU toggle so low-GPU mode skips straight to static summary. */
  lowGpuMotion?: boolean;
}

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
// (Removed duplicate local formatCompactTonnage — uses shared formatCompactVolume from calculations.ts.)

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const WrappedModal: React.FC<WrappedModalProps> = ({
  open,
  onClose,
  workouts,
  unit,
  accentHex,
  lowGpuMotion = false,
}) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const [scope, setScope] = useState<'year' | 'month'>('year');
  const [year, setYear] = useState(currentYear);
  const [monthIndex, setMonthIndex] = useState(currentMonth);
  const [shareOpen, setShareOpen] = useState(false);
  const [viewMode, setViewMode] = useState<WrappedViewMode>('summary');
  const [replayToken, setReplayToken] = useState(0);
  const wasOpenRef = useRef(false);

  const wrapped = useMemo(
    () => computeWrappedSummary(workouts, scope, year, monthIndex, unit),
    [workouts, scope, year, monthIndex, unit]
  );

  const prefersReduced = getPrefersReducedMotion();
  const canAnimateStory = shouldPlayWrappedStory({
    lowGpuMotion,
    prefersReducedMotion: prefersReduced,
    workoutsCount: wrapped.workoutsCount,
  });
  const festive = isFestiveWrapped(scope, year);
  const showFestiveStyle = festive && !lowGpuMotion;

  // Choose initial view mode strictly on open transition so toggling Month/Year inside Summary
  // never unexpectedly hijacks the user back into Story mode.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      if (canAnimateStory) {
        setViewMode('story');
        setReplayToken((t) => t + 1);
      } else {
        setViewMode('summary');
      }
    }
    if (!open && wasOpenRef.current) {
      setShareOpen(false);
      setViewMode('summary');
    }
    wasOpenRef.current = open;
  }, [open, canAnimateStory]);

  // If user turns low-GPU mode ON while viewing the Story, drop immediately to static Summary.
  useEffect(() => {
    if (open && viewMode === 'story' && lowGpuMotion) {
      setViewMode('summary');
    }
  }, [open, viewMode, lowGpuMotion]);

  // Keyboard Escape closes Summary modal (WrappedStoryStage handles its own keyboard shortcuts).
  useEffect(() => {
    if (!open || viewMode === 'story') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !shareOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, viewMode, onClose, shareOpen]);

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

  const handleReplay = () => {
    if (!canAnimateStory) return;
    setReplayToken((t) => t + 1);
    setViewMode('story');
  };

  const maxMonthly = Math.max(1, ...wrapped.monthlyCounts);
  const topMuscleMax = Math.max(1, wrapped.topMuscles[0]?.sets ?? 1);
  // Leap-year and year-to-date aware subtitle shared with exported ShareCard PNGs.
  const periodSubtitle = formatWrappedPeriodSubtitle(wrapped, year);

  return (
    <>
      <ModalPortal>
        <AnimatePresence>
          {open && viewMode === 'story' && canAnimateStory && (
            <WrappedStoryStage
              key="wrapped-story"
              wrapped={wrapped}
              unit={unit}
              year={year}
              festive={festive}
              accentHex={accentHex}
              replayToken={replayToken}
              onFinishToSummary={() => setViewMode('summary')}
              onClose={onClose}
            />
          )}

          {open && (viewMode === 'summary' || !canAnimateStory) && (
            <motion.div
              key="wrapped-summary"
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={onClose}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                onClick={(e) => e.stopPropagation()}
                data-testid="wrapped-summary-modal"
                className="w-full max-w-lg"
              >
                {/* Reusable 3D mouse-tilt + spotlight sheen wrapper (auto-disabled in low-GPU & touch modes) */}
                <InteractiveTiltCard
                  size="large"
                  sheenColor={showFestiveStyle ? '#E6C67A' : undefined}
                  disabled={lowGpuMotion}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Training Wrapped"
                  className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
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
                  <div className="flex items-center gap-1.5">
                    {canAnimateStory && (
                      <button
                        type="button"
                        onClick={handleReplay}
                        aria-label="Replay wrapped animation"
                        className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Replay</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close wrapped"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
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
                      {showFestiveStyle && (
                        <div className="text-[11px] font-medium text-[#B88B36] dark:text-[#E6C67A]">
                          Happy New Year
                        </div>
                      )}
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
                  <div
                    className={`relative overflow-hidden rounded-2xl border px-5 py-4 ${
                      showFestiveStyle
                        ? 'border-[#D4A64E]/45 bg-[var(--bg)]/80'
                        : 'border-[var(--border)] bg-[var(--bg)]/70'
                    }`}
                  >
                    {!lowGpuMotion && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-25 dark:opacity-20"
                        style={{
                          background: showFestiveStyle
                            ? 'radial-gradient(circle, rgba(230,198,122,0.85) 0%, transparent 70%)'
                            : 'radial-gradient(circle, color-mix(in srgb, var(--accent) 75%, transparent) 0%, transparent 70%)',
                        }}
                      />
                    )}
                    <div className="relative flex items-end gap-4">
                      <div className="text-5xl sm:text-6xl font-bold tracking-tight leading-none tabular-nums text-[var(--text)]">
                        {wrapped.workoutsCount}
                      </div>
                      <div className="pb-1 space-y-0.5 min-w-0">
                        <div
                          className={`text-xs font-bold uppercase tracking-wider ${
                            showFestiveStyle
                              ? 'text-[#B88B36] dark:text-[#E6C67A]'
                              : 'text-[var(--accent-ink)]'
                          }`}
                        >
                          {wrapped.workoutsCount === 1 ? 'Training day' : 'Training days'}
                        </div>
                        <div className="text-xs text-[var(--muted)] tabular-nums">
                          {wrapped.sessionsCount > wrapped.workoutsCount
                            ? `${wrapped.sessionsCount} total sessions`
                            : periodSubtitle}
                        </div>
                      </div>
                    </div>
                    <div className="relative mt-3.5 flex items-center">
                      <span
                        className={`h-[3px] w-16 rounded-full ${
                          showFestiveStyle ? 'bg-[#D4A64E] dark:bg-[#E6C67A]' : 'accent-fill'
                        }`}
                      />
                      <span className="h-px flex-1 bg-[var(--border)]" />
                    </div>
                  </div>

                  {/* 12-month bar rhythm on Year scope */}
                  {scope === 'year' && (
                    <div className="space-y-2">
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
                              className="flex flex-col items-center gap-1"
                              title={`${new Date(year, idx, 1).toLocaleDateString(undefined, { month: 'short' })}: ${count} ${count === 1 ? 'day' : 'days'}`}
                            >
                              <div className="w-full h-13 rounded-md bg-[var(--bg)] border border-[var(--border)]/60 flex items-end overflow-hidden p-[1px]">
                                {pct > 0 && (
                                  <div
                                    className="w-full rounded-[4px] transition-all duration-300"
                                    style={{
                                      height: `${pct}%`,
                                      backgroundColor:
                                        showFestiveStyle && isPeak ? '#D4A64E' : 'var(--accent)',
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

                  {/* Hairline 4-column stat strip (widened Volume slot fits exact Indian-grouped digits like "1,42,300 kg" cleanly) */}
                  <div className="grid grid-cols-[0.8fr_0.58fr_1.8fr_0.52fr] sm:grid-cols-[0.9fr_0.7fr_1.7fr_0.58fr] border-y border-[var(--border)] divide-x divide-[var(--border)] py-3.5 tabular-nums">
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
                    <div className="px-2 sm:px-3 min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Volume
                      </div>
                      {(() => {
                        const volLabel = formatWrappedVolume(wrapped.totalVolumeKg, unit);
                        const isLong = volLabel.length >= 11;
                        return (
                          <div
                            className={`mt-1 font-semibold text-[var(--text)] whitespace-nowrap ${
                              isLong ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                            }`}
                            title={formatExactVolume(wrapped.totalVolumeKg, unit)}
                          >
                            {volLabel}
                          </div>
                        );
                      })()}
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
                                <span className="text-[var(--muted)]">
                                  {m.sets} {m.sets === 1 ? 'set' : 'sets'}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-[var(--bg)] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-[width] duration-300"
                                  style={{
                                    width: `${Math.max(8, Math.round((m.sets / topMuscleMax) * 100))}%`,
                                    backgroundColor:
                                      showFestiveStyle && idx === 0 ? '#D4A64E' : 'var(--accent)',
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

                  {/* Strength growth: Start -> Best per muscle group */}
                  {wrapped.muscleGrowth.length > 0 && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                          Strength growth
                        </div>
                        <div className="text-[11px] text-[var(--muted)]">
                          Earliest logged to best
                        </div>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/55 divide-y divide-[var(--border)]">
                        {wrapped.muscleGrowth.slice(0, 5).map((g) => (
                          <div
                            key={`${g.category}-${g.exerciseId}`}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 tabular-nums"
                          >
                            <div className="min-w-0">
                              <div
                                className={`text-[10px] font-bold uppercase tracking-wider ${
                                  showFestiveStyle
                                    ? 'text-[#B88B36] dark:text-[#E6C67A]'
                                    : 'text-[var(--accent-ink)]'
                                }`}
                              >
                                {g.category}
                              </div>
                              <div className="text-xs sm:text-sm font-medium text-[var(--text)] truncate">
                                {g.exerciseName}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text)] whitespace-nowrap">
                                <span className="text-[var(--muted)] font-normal">
                                  {g.startLabel}
                                  {g.startMonthLabel ? (
                                    <span className="text-[10px] opacity-75 ml-0.5">
                                      ({g.startMonthLabel})
                                    </span>
                                  ) : null}
                                </span>
                                <ArrowRight className="w-3 h-3 text-[var(--muted)] shrink-0" />
                                <span>{g.bestLabel}</span>
                              </div>
                              <div className="text-[10px] font-semibold text-[#6B7F4E]">
                                {g.deltaLabel}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Best PRs (up to 5 unique lifts broken during the period) */}
                  {(wrapped.topPRs.length > 0 || wrapped.biggestPR) && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/55 px-4 py-3 space-y-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B7F4E]">
                        {wrapped.topPRs.length > 1 ? 'Best PRs' : 'Latest PR highlight'}
                      </div>
                      <div className="space-y-1.5 tabular-nums">
                        {(wrapped.topPRs.length > 0
                          ? wrapped.topPRs
                          : wrapped.biggestPR
                          ? [wrapped.biggestPR]
                          : []
                        ).map((pr, idx) => (
                          <div
                            key={`${pr.exerciseName}-${pr.date}-${idx}`}
                            className="flex items-baseline justify-between gap-3 text-sm"
                          >
                            <span className="font-semibold text-[var(--text)] truncate">
                              {pr.exerciseName}
                            </span>
                            <span className="text-xs font-semibold text-[#6B7F4E] shrink-0 whitespace-nowrap">
                              {pr.valueLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3.5 border-t border-[var(--border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--surface)]">
                  <span className="text-xs text-[var(--muted)] tabular-nums">
                    {wrapped.workoutsCount === 0 ? 'No workouts logged' : wrapped.periodKey}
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
                </InteractiveTiltCard>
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

