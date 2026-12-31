/**
 * @file src/components/PastePlanModal.tsx
 * Modal allowing users to paste a plain-text workout plan and preview parsed exercises/sets before importing.
 *
 * Links:
 * - Imports: src/components/ModalPortal.tsx, src/types.ts, src/utils/calculations.ts, src/utils/modalMotion.ts, src/utils/planParser.ts
 * - Imported by: src/components/WorkoutTab.tsx
 * - Note: Powered by src/utils/planParser.ts.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ClipboardPaste, Check, Trash2, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import type { ExerciseItem, Unit, WorkoutExercise } from '../types';
import {
  buildWorkoutExercisesFromParsedPlan,
  parseWorkoutPlanText,
  type ParsedPlanExercise,
} from '../utils/planParser';
import { formatWeight } from '../utils/calculations';

interface PastePlanModalProps {
  open: boolean;
  onClose: () => void;
  exercises: ExerciseItem[];
  unit: Unit;
  onImport: (imported: WorkoutExercise[], mode: 'replace' | 'append') => Promise<void> | void;
  hasExistingExercises: boolean;
}

const EXAMPLE_PLAN = `Incline Chest Press: 3x8-10 @ 15kg/side — pause at bottom
Lat Pulldown: 12x50, 10x55, 8x60
Lateral Raise: 3x15 @ 7.5kg — strict control`;

export const PastePlanModal: React.FC<PastePlanModalProps> = ({
  open,
  onClose,
  exercises,
  unit,
  onImport,
  hasExistingExercises,
}) => {
  const [rawText, setRawText] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedPlanExercise[]>([]);
  const [importMode, setImportMode] = useState<'replace' | 'append'>(
    hasExistingExercises ? 'append' : 'replace'
  );
  const [submitting, setSubmitting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setImportMode(hasExistingExercises ? 'append' : 'replace');
      setImportError(null);
    } else {
      setRawText('');
      setParsedItems([]);
      setImportError(null);
      setSubmitting(false);
    }
  }, [open, hasExistingExercises]);

  const activeLibrary = useMemo(
    () => exercises.filter((e) => !e.hidden).sort((a, b) => a.name.localeCompare(b.name)),
    [exercises]
  );

  const handleParse = (text: string) => {
    setRawText(text);
    setParsedItems(parseWorkoutPlanText(text, exercises, unit));
  };

  const handleRematch = (itemId: string, exerciseId: string) => {
    const matched = exercises.find((e) => e.id === exerciseId);
    setParsedItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        if (!matched) {
          return {
            ...item,
            matchedExerciseId: null,
            matchedName: item.rawName,
            confidence: 'new',
          };
        }
        return {
          ...item,
          matchedExerciseId: matched.id,
          matchedName: matched.name,
          category: matched.category,
          type: matched.type,
          confidence: 'exact',
        };
      })
    );
  };

  const handleRemoveItem = (itemId: string) => {
    setParsedItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleConfirmImport = async () => {
    if (parsedItems.length === 0 || submitting) return;
    setSubmitting(true);
    setImportError(null);
    try {
      const built = buildWorkoutExercisesFromParsedPlan(parsedItems, exercises);
      await onImport(built, importMode);
      onClose();
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Could not import workout plan. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            key="paste-plan-backdrop"
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          >
            <motion.div
              key="paste-plan-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="paste-plan-title"
              {...MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden"
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
                    <ClipboardPaste className="w-4 h-4" strokeWidth={1.8} />
                  </div>
                  <div className="min-w-0">
                    <h2 id="paste-plan-title" className="text-base font-semibold tracking-tight">
                      Paste workout plan
                    </h2>
                    {/* Shortened header subtitle. */}
                    <p className="text-xs text-[var(--muted)] truncate">
                      Paste sets from notes or a coach
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close paste plan modal"
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.7} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="paste-plan-textarea"
                      className="text-xs font-medium text-[var(--muted)]"
                    >
                      Workout text
                    </label>
                    <button
                      type="button"
                      onClick={() => handleParse(EXAMPLE_PLAN)}
                      className="text-[11px] font-medium text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      Load example
                    </button>
                  </div>
                  <textarea
                    id="paste-plan-textarea"
                    rows={5}
                    value={rawText}
                    onChange={(e) => handleParse(e.target.value)}
                    placeholder={EXAMPLE_PLAN}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--text)] placeholder:text-[var(--muted)]/60 focus:border-[var(--accent-ink)] focus:outline-none resize-y"
                  />
                </div>

                {importError && (
                  <p role="alert" className="text-xs font-medium text-[#B5523B] bg-[#B5523B]/8 border border-[#B5523B]/30 rounded-xl px-3 py-2">
                    {importError}
                  </p>
                )}

                {/* Live Parsed Preview */}
                {parsedItems.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text)] tabular-nums">
                        Preview ({parsedItems.length}{' '}
                        {parsedItems.length === 1 ? 'exercise' : 'exercises'})
                      </span>
                      {hasExistingExercises && (
                        <div className="inline-grid grid-cols-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setImportMode('append')}
                            className={`h-6 px-2.5 rounded-md font-medium cursor-pointer transition-colors ${
                              importMode === 'append'
                                ? 'accent-fill text-[var(--accent-fg)]'
                                : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            Append
                          </button>
                          <button
                            type="button"
                            onClick={() => setImportMode('replace')}
                            className={`h-6 px-2.5 rounded-md font-medium cursor-pointer transition-colors ${
                              importMode === 'replace'
                                ? 'accent-fill text-[var(--accent-fg)]'
                                : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            Replace
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 overflow-hidden">
                      {parsedItems.map((item) => (
                        <div key={item.id} className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-[var(--text)] truncate">
                                  {item.matchedName}
                                </span>
                                {item.weightInputMode === 'plates' && (
                                  <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[var(--accent-ink)]/12 text-[var(--accent-ink)]">
                                    Plates ×2
                                  </span>
                                )}
                                <span className="text-[10px] font-medium text-[var(--muted)]">
                                  {item.confidence === 'exact'
                                    ? 'Matched'
                                    : item.confidence === 'fuzzy'
                                    ? 'Closest match'
                                    : 'New exercise'}
                                </span>
                              </div>
                              <select
                                aria-label={`Match exercise for ${item.rawName}`}
                                value={item.matchedExerciseId ?? ''}
                                onChange={(e) => handleRematch(item.id, e.target.value)}
                                className="h-7 max-w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] text-[var(--text)] focus:border-[var(--accent-ink)] focus:outline-none"
                              >
                                <option value="">Keep as “{item.rawName}”</option>
                                {activeLibrary.map((lib) => (
                                  <option key={lib.id} value={lib.id}>
                                    {lib.name} ({lib.category})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              aria-label={`Remove ${item.matchedName} from import`}
                              className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--surface)] cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums text-[var(--muted)]">
                            {item.sets.map((s, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                              >
                                {s.loadMode === 'plates' && s.perSideKg !== undefined
                                  ? `${formatWeight(s.perSideKg, unit)}/side × ${s.reps}`
                                  : s.weightKg > 0
                                  ? `${formatWeight(s.weightKg, unit)} × ${s.reps}`
                                  : `${s.reps} reps`}
                              </span>
                            ))}
                          </div>

                          {item.targetNote && (
                            <p className="text-[11px] text-[var(--muted)] leading-snug">
                              {item.targetNote}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {rawText.trim().length > 0 && parsedItems.length === 0 && (
                  <p className="text-xs text-[var(--muted)] bg-[var(--bg)] border border-[var(--border)] rounded-xl px-3.5 py-3">
                    No exercise lines recognized yet. Try one exercise per line, like{' '}
                    <span className="font-medium text-[var(--text)]">
                      Incline Chest Press: 3x10 @ 15kg/side
                    </span>
                    .
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 border-t border-[var(--border)] flex items-center justify-end gap-2 shrink-0 bg-[var(--surface)]">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={parsedItems.length === 0 || submitting}
                  onClick={handleConfirmImport}
                  className="h-9 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                  <span>
                    Import {parsedItems.length > 0 ? `${parsedItems.length} ` : ''}
                    {parsedItems.length === 1 ? 'exercise' : 'exercises'}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
