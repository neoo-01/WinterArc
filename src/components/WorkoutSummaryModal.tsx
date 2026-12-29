/**
 * @file src/components/WorkoutSummaryModal.tsx
 * Post-workout summary dialog displaying sets, volume, duration, PR highlights, and Share Card launch.
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/components/ShareCardModal.tsx, src/types.ts, src/utils/modalMotion.ts, src/utils/trainingInsights.ts, src/utils/workoutSummary.ts
 * - Imported by: src/components/WorkoutTab.tsx
 * - Note: Data assembled by src/utils/workoutSummary.ts; launches ShareCardModal.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ClipboardList, Copy, Share2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Unit, WorkoutExercise, WorkoutLog, WorkoutSession } from '../types';
import {
  buildMultiSessionWorkoutSummary,
  buildWorkoutSummary,
  copyTextToClipboard,
  formatSummaryVolume,
  formatWorkoutSummaryText,
} from '../utils/workoutSummary';
import { computeWorkoutComparison } from '../utils/trainingInsights';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';
import { ShareCardModal } from './ShareCardModal';

interface WorkoutSummaryModalProps {
  open: boolean;
  onClose: () => void;
  dateKey: string;
  workoutTitle: string;
  status: 'in_progress' | 'done';
  exercises: WorkoutExercise[];
  unit: Unit;
  allSessions?: WorkoutSession[];
  activeSessionIndex?: number;
  workoutsByDate?: Record<string, WorkoutLog>;
  durationLabel?: string | null;
  accentHex?: string;
}

export const WorkoutSummaryModal: React.FC<WorkoutSummaryModalProps> = ({
  open,
  onClose,
  dateKey,
  workoutTitle,
  status,
  exercises,
  unit,
  allSessions,
  activeSessionIndex = 0,
  workoutsByDate,
  durationLabel,
  accentHex,
}) => {
  const hasMultipleSessions = Boolean(allSessions && allSessions.length > 1);
  const [scope, setScope] = useState<'session' | 'all'>('session');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [shareOpen, setShareOpen] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setCopyState('idle');
      setScope('session');
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const summary = useMemo(() => {
    if (hasMultipleSessions && scope === 'all' && allSessions) {
      return buildMultiSessionWorkoutSummary({
        dateKey,
        sessions: allSessions,
        unit,
      });
    }
    return buildWorkoutSummary({
      dateKey,
      title: workoutTitle,
      status,
      exercises,
      unit,
    });
  }, [hasMultipleSessions, scope, allSessions, dateKey, workoutTitle, status, exercises, unit]);

  const clipboardText = useMemo(() => formatWorkoutSummaryText(summary), [summary]);

  const comparison = useMemo(() => {
    if (!workoutsByDate || exercises.length === 0) return null;
    const activeEx =
      hasMultipleSessions && scope === 'all' && allSessions
        ? allSessions.flatMap((s) => s.exercises || [])
        : exercises;
    return computeWorkoutComparison({
      currentDateKey: dateKey,
      currentTitle: summary.title,
      currentExercises: activeEx,
      workoutsByDate,
      unit,
    });
  }, [workoutsByDate, hasMultipleSessions, scope, allSessions, exercises, dateKey, summary.title, unit]);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(clipboardText);
    setCopyState(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
    }, 2200);
  };

  return (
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
              className="w-full max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <InteractiveTiltCard
                size="medium"
                role="dialog"
                aria-modal="true"
                aria-label="Workout summary"
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] max-h-[86vh] flex flex-col shadow-xl overflow-hidden"
              >
                {/* Header */}
                <div className="relative z-10 px-5 pt-5 pb-4 border-b border-[var(--border)] space-y-3 shrink-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                        <ClipboardList
                          className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />
                        <span>Workout summary</span>
                        <span aria-hidden="true">·</span>
                        <span>{summary.formattedDate}</span>
                      </div>
                      <h3 className="text-lg font-semibold tracking-tight text-[var(--text)] truncate">
                        {summary.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close workout summary"
                      className="h-10 w-10 -mr-1.5 -mt-1 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" strokeWidth={1.7} />
                    </button>
                  </div>

                  {/* Multi-session scope selector when 2+ sessions logged today */}
                  {hasMultipleSessions && (
                    <div
                      role="tablist"
                      aria-label="Summary scope"
                      className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg)] border border-[var(--border)]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={scope === 'session'}
                        onClick={() => {
                          setScope('session');
                          setCopyState('idle');
                        }}
                        className={`h-8 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          scope === 'session'
                            ? 'accent-fill text-[var(--accent-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        Session {activeSessionIndex + 1}
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={scope === 'all'}
                        onClick={() => {
                          setScope('all');
                          setCopyState('idle');
                        }}
                        className={`h-8 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          scope === 'all'
                            ? 'accent-fill text-[var(--accent-fg)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]'
                        }`}
                      >
                        All {allSessions?.length} sessions
                      </button>
                    </div>
                  )}

                  {/* Clean unboxed totals line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)] tabular-nums">
                    <span className="font-medium text-[var(--text)]">
                      {summary.status === 'done' ? 'Completed' : 'In progress'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {summary.exerciseCount}{' '}
                      {summary.exerciseCount === 1 ? 'exercise' : 'exercises'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {summary.totalSets} {summary.totalSets === 1 ? 'set' : 'sets'}
                    </span>
                    {summary.totalVolumeKg > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{summary.formattedTotalVolume}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Scrollable ordered exercises list */}
                <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
                  {comparison && (
                    <div
                      data-workout-comparison="true"
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/55 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text)]">
                          vs. {comparison.previousTitle} ({comparison.previousDate})
                        </span>
                        <span className="text-[var(--muted)] tabular-nums">
                          {comparison.progressedCount} up · {comparison.matchedCount} same
                          {comparison.droppedCount > 0 ? ` · ${comparison.droppedCount} down` : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="text-[var(--muted)]">
                          Sets:{' '}
                          <strong
                            className={
                              comparison.setsDelta > 0
                                ? 'text-[#6B7F4E]'
                                : comparison.setsDelta < 0
                                ? 'text-[#B5523B]'
                                : 'text-[var(--text)]'
                            }
                          >
                            {comparison.setsDelta > 0 ? `+${comparison.setsDelta}` : comparison.setsDelta}
                          </strong>
                        </span>
                        {(comparison.volumeDeltaKg !== 0 || comparison.volumePctDelta !== null) && (
                          <span className="text-[var(--muted)]">
                            Volume:{' '}
                            <strong
                              className={
                                comparison.volumeDeltaKg > 0
                                  ? 'text-[#6B7F4E]'
                                  : comparison.volumeDeltaKg < 0
                                  ? 'text-[#B5523B]'
                                  : 'text-[var(--text)]'
                              }
                            >
                              {comparison.volumeDeltaKg > 0
                                ? '+'
                                : comparison.volumeDeltaKg < 0
                                ? '-'
                                : ''}
                              {formatSummaryVolume(Math.abs(comparison.volumeDeltaKg), unit)}
                              {comparison.volumePctDelta !== null
                                ? ` (${comparison.volumePctDelta > 0 ? '+' : ''}${comparison.volumePctDelta}%)`
                                : ''}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {summary.exerciseCount === 0 ? (
                    <div className="py-10 text-center text-sm text-[var(--muted)]">
                      No exercises logged in this workout yet.
                    </div>
                  ) : (
                    summary.sessions.map((section) => (
                      <div key={section.sessionIndex} className="space-y-3">
                        {summary.isMultiSession && (
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border)]">
                            <span className="text-xs font-semibold text-[var(--accent-ink)]">
                              Session {section.sessionIndex + 1} · {section.sessionLabel}
                            </span>
                            <span className="text-[11px] text-[var(--muted)] tabular-nums">
                              {section.totalSets} {section.totalSets === 1 ? 'set' : 'sets'}
                            </span>
                          </div>
                        )}

                        <ol className="divide-y divide-[var(--border)]">
                          {section.exercises.map((ex) => (
                            <li
                              key={`${section.sessionIndex}-${ex.order}-${ex.exerciseId}`}
                              className="py-3.5 first:pt-0 last:pb-0 space-y-2"
                            >
                              <div className="flex items-baseline justify-between gap-3">
                                <div className="min-w-0 flex items-baseline gap-2">
                                  <span className="text-xs font-semibold text-[var(--accent-ink)] tabular-nums shrink-0">
                                    {ex.order}.
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[var(--text)] leading-snug">
                                      {ex.name}
                                    </div>
                                    <div className="text-xs text-[var(--muted)]">
                                      {ex.category}
                                      {ex.type ? ` · ${ex.type}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-xs text-[var(--muted)] tabular-nums shrink-0">
                                  {ex.sets.length} {ex.sets.length === 1 ? 'set' : 'sets'}
                                </span>
                              </div>

                              {ex.sets.length === 0 ? (
                                <p className="pl-5 text-xs text-[var(--muted)]">No sets logged</p>
                              ) : (
                                <div className="pl-5 space-y-1">
                                  {ex.sets.map((s) => (
                                    <div
                                      key={s.setNumber}
                                      className="flex items-start justify-between gap-3 text-xs tabular-nums"
                                    >
                                      <span className="inline-flex items-center gap-1.5 text-[var(--muted)] shrink-0">
                                        <span>Set {s.setNumber}</span>
                                        {s.isDropSet && (
                                          <span className="px-1.5 py-0.25 rounded bg-[var(--accent-ink)]/12 text-[10px] font-semibold text-[var(--accent-ink)]">
                                            Drop
                                          </span>
                                        )}
                                      </span>
                                      <span
                                        className={`text-right ${
                                          s.isEmpty
                                            ? 'text-[var(--muted)]'
                                            : 'font-medium text-[var(--text)]'
                                        }`}
                                      >
                                        {s.formatted}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {ex.notes && (
                                <p className="pl-5 text-xs text-[var(--muted)] leading-relaxed">
                                  Note: {ex.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))
                  )}
                </div>

                {/* Fixed bottom footer with Copy & Share Card CTAs */}
                <div className="relative z-10 px-5 py-4 border-t border-[var(--border)] bg-[var(--surface)] space-y-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      disabled={summary.exerciseCount === 0}
                      className={`flex-1 h-11 px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        copyState === 'copied'
                          ? 'bg-[#6B7F4E] text-white'
                          : 'accent-fill text-[var(--accent-fg)] hover:opacity-92 active:scale-[0.99]'
                      }`}
                    >
                      {copyState === 'copied' ? (
                        <>
                          <Check className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                          <span>Copy text</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      disabled={summary.exerciseCount === 0}
                      className="h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                    >
                      <Share2 className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                      <span>Share card</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-center text-[var(--muted)]">
                    {copyState === 'failed'
                      ? 'Could not access clipboard — please try again.'
                      : 'Copy as plain text or export a PNG recap card.'}
                  </p>
                </div>
              </InteractiveTiltCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        accentHex={accentHex}
        payload={{
          kind: 'workout',
          summary,
          durationLabel,
          prCount: comparison?.progressedCount ?? 0,
        }}
      />
    </ModalPortal>
  );
};
