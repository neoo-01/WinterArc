import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CornerDownRight,
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  Unit,
  WeightType,
  WorkoutDrop,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';
import {
  displayWeightNumber,
  formatDurationSeconds,
  formatSetSummary,
  formatWeight,
  getExerciseLogMode,
  isSetPRFromIndex,
  lbsToKg,
  MAX_DROPS_PER_SET,
  type PriorExerciseStats,
} from '../utils/calculations';
import { ExerciseImage } from './ExerciseImage';

const QUICK_DURATION_PRESETS = [30, 45, 60, 90, 120, 180];

export interface DraftNumberInputProps {
  id?: string;
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  step?: string;
  allowDecimal?: boolean;
  dataRepFocus?: string;
  onEnterKey?: (committed: number) => void;
  onCommit: (num: number) => void;
  className?: string;
}

export const DraftNumberInput: React.FC<DraftNumberInputProps> = ({
  id,
  ariaLabel,
  value,
  min,
  max,
  step = '1',
  allowDecimal = false,
  dataRepFocus,
  onEnterKey,
  onCommit,
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  return (
    <input
      id={id}
      type="number"
      step={step}
      min={min}
      max={max}
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      aria-label={ariaLabel}
      data-rep-focus={dataRepFocus}
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw === '' || raw === '.' || raw === '-') return;
        const parsed = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
        if (!Number.isNaN(parsed)) {
          const clamped = Math.min(max, Math.max(min, parsed));
          onCommit(clamped);
        }
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const parsed = allowDecimal ? parseFloat(draft) : parseInt(draft, 10);
        const committed = Number.isNaN(parsed)
          ? value
          : Math.min(max, Math.max(min, parsed));
        setDraft(String(committed));
        if (committed !== value) {
          onCommit(committed);
        }
        onEnterKey?.(committed);
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = allowDecimal ? parseFloat(draft) : parseInt(draft, 10);
        if (Number.isNaN(parsed)) {
          setDraft(String(value));
        } else {
          const clamped = Math.min(max, Math.max(min, parsed));
          setDraft(String(clamped));
          onCommit(clamped);
        }
      }}
      className={className}
    />
  );
};

export interface SortableExerciseCardProps {
  ex: WorkoutExercise;
  exIdx: number;
  totalCount: number;
  isDragging: boolean;
  onDragHandlePointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  unit: Unit;
  workoutStatus?: WorkoutLog['status'];
  priorStats?: PriorExerciseStats;
  exerciseImageUrl?: string;
  noteExpanded: boolean;
  quickWeights: number[];
  prPulseSetId: string | null;
  copyEntranceIndex: number | null;
  onExpandNote: (exerciseId: string) => void;
  onMove: (fromIdx: number, toIdx: number) => void;
  onSwapExercise: (exIdx: number) => void;
  onResetSets: (exIdx: number) => void;
  onRemoveExercise: (exIdx: number) => void;
  onAddSet: (exIdx: number) => void;
  onAddDropSet: (exIdx: number) => void;
  onRepEnter: (exIdx: number, setIdx: number) => void;
  onUpdateSet: (exIdx: number, setIdx: number, patch: Partial<WorkoutSet>) => void;
  onDeleteSet: (exIdx: number, setIdx: number) => void;
  onAddDrop: (exIdx: number, setIdx: number) => void;
  onUpdateDrop: (
    exIdx: number,
    setIdx: number,
    dropIdx: number,
    patch: Partial<WorkoutDrop>
  ) => void;
  onDeleteDrop: (exIdx: number, setIdx: number, dropIdx: number) => void;
  onUpdateNotes: (exIdx: number, notes: string) => void;
  onStartRest: () => void;
}

export const SortableExerciseCard: React.FC<SortableExerciseCardProps> = React.memo(
  ({
    ex,
    exIdx,
    totalCount,
    isDragging,
    onDragHandlePointerDown,
    unit,
    workoutStatus,
    priorStats,
    exerciseImageUrl,
    noteExpanded,
    quickWeights,
    prPulseSetId,
    copyEntranceIndex,
    onExpandNote,
    onMove,
    onSwapExercise,
    onResetSets,
    onRemoveExercise,
    onAddSet,
    onAddDropSet,
    onRepEnter,
    onUpdateSet,
    onDeleteSet,
    onAddDrop,
    onUpdateDrop,
    onDeleteDrop,
    onUpdateNotes,
    onStartRest,
  }) => {
    const [expandedWeightSetIds, setExpandedWeightSetIds] = useState<Record<string, boolean>>({});
    const [noteDraft, setNoteDraft] = useState<string>(ex.notes || '');
    const noteFocusedRef = useRef(false);

    useEffect(() => {
      if (!noteFocusedRef.current) {
        setNoteDraft(ex.notes || '');
      }
    }, [ex.notes]);

    const lastTime = priorStats?.lastTime ?? null;
    const logMode = getExerciseLogMode(ex);
    const isTimed = logMode === 'timed';
    const isUnweightedDefault = logMode === 'timed' || logMode === 'reps';

    const weightStep = unit === 'lbs' ? 5 : 2.5;
    const maxDisplayWeight = unit === 'lbs' ? 1100 : 500;
    const isCopyEntrance = copyEntranceIndex !== null;

    return (
      <motion.section
        initial={isCopyEntrance ? { opacity: 0, y: 18, scale: 0.975 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={
          isCopyEntrance
            ? {
                opacity: {
                  duration: 0.28,
                  delay: Math.min(copyEntranceIndex * 0.065, 0.42),
                  ease: [0.16, 1, 0.3, 1],
                },
                y: {
                  duration: 0.34,
                  delay: Math.min(copyEntranceIndex * 0.065, 0.42),
                  ease: [0.16, 1, 0.3, 1],
                },
                scale: {
                  duration: 0.32,
                  delay: Math.min(copyEntranceIndex * 0.065, 0.42),
                  ease: [0.16, 1, 0.3, 1],
                },
              }
            : undefined
        }
        aria-label={ex.name}
        data-exercise-card={ex.exerciseId}
        className={`surface-card border p-4 sm:p-5 space-y-4 select-none transition-[border-color,box-shadow] duration-200 ${
          isDragging
            ? 'border-[var(--accent-ink)] shadow-xl ring-1 ring-[var(--accent-ink)]/30'
            : isCopyEntrance
            ? 'border-[var(--accent-ink)]'
            : 'border-[var(--border)]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onPointerDown={onDragHandlePointerDown}
              aria-label={`Drag to reorder ${ex.name}`}
              title="Drag to reorder"
              className="h-9 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-grab active:cursor-grabbing touch-none shrink-0"
            >
              <GripVertical className="w-4 h-4" strokeWidth={1.7} />
            </button>

            <ExerciseImage
              src={exerciseImageUrl || ex.imageUrl}
              alt={ex.name}
              size="sm"
            />

            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold truncate">{ex.name}</h2>
              <p className="text-xs text-[var(--muted)] tabular-nums truncate">
                {lastTime
                  ? `Last time: ${formatSetSummary(lastTime, unit, logMode)}`
                  : `${ex.category} · ${
                      isTimed ? 'Timed' : logMode === 'reps' ? 'Reps-focused' : ex.type
                    }`}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1 pl-10 sm:pl-0 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-swap-exercise-btn="true"
                onClick={() => onSwapExercise(exIdx)}
                aria-label={`Swap ${ex.name}`}
                title="Swap exercise"
                className="h-8 sm:h-9 px-2.5 sm:px-2 rounded-xl border border-[var(--border)] sm:border-transparent bg-[var(--bg)] sm:bg-transparent flex items-center gap-1.5 sm:gap-1 text-xs font-medium text-[var(--text)] sm:text-[var(--muted)] hover:text-[var(--accent-ink)] hover:border-[var(--accent-ink)]/50 sm:hover:border-transparent hover:bg-[var(--bg)] transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent-ink)] sm:text-current" strokeWidth={1.75} />
                <span>Swap</span>
              </button>
              <button
                type="button"
                onClick={() => onResetSets(exIdx)}
                aria-label={`Reset sets for ${ex.name}`}
                title="Reset sets"
                className="h-8 sm:h-9 px-2 rounded-xl flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex items-center gap-0.5">
              {totalCount > 1 && (
                <>
                  <button
                    type="button"
                    disabled={exIdx === 0}
                    onClick={() => onMove(exIdx, exIdx - 1)}
                    aria-label={`Move ${ex.name} up`}
                    title="Move up"
                    className="h-8 w-8 sm:h-9 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                  >
                    <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                  <button
                    type="button"
                    disabled={exIdx === totalCount - 1}
                    onClick={() => onMove(exIdx, exIdx + 1)}
                    aria-label={`Move ${ex.name} down`}
                    title="Move down"
                    className="h-8 w-8 sm:h-9 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                  >
                    <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => onRemoveExercise(exIdx)}
                aria-label={`Remove ${ex.name} from workout`}
                title="Remove exercise"
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--bg)] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>

        {/* Sets list */}
        <div className="space-y-3">
          {ex.sets.map((set, setIdx) => {
            const drops = Array.isArray(set.drops) ? set.drops : [];
            const isDropSet = drops.length > 0;
            const pr = isSetPRFromIndex(set, priorStats, workoutStatus, isTimed);
            const displayWt = displayWeightNumber(set.weightKg, unit);
            const showWeightControls =
              !isUnweightedDefault || set.weightKg > 0 || Boolean(expandedWeightSetIds[set.id]);

            const totalSeconds = Math.max(0, Math.round(set.reps));
            const durationMins = Math.floor(totalSeconds / 60);
            const durationSecs = totalSeconds % 60;

            const commitDurationSeconds = (nextTotal: number) => {
              const clamped = Math.min(3600, Math.max(0, Math.round(nextTotal)));
              onUpdateSet(exIdx, setIdx, { reps: clamped });
            };

            const setWeightFromDisplay = (nextDisplay: number, nextType?: WeightType) => {
              const clamped = Math.min(maxDisplayWeight, Math.max(0, nextDisplay));
              const nextKg = unit === 'lbs' ? lbsToKg(clamped) : Math.round(clamped * 100) / 100;
              const resolvedType: WeightType =
                nextType ?? (isUnweightedDefault ? 'bodyweight' : 'weight');
              onUpdateSet(exIdx, setIdx, {
                weightType: resolvedType,
                weightKg: nextKg,
              });
            };

            const weightLabel = isUnweightedDefault ? `+ Added (${unit})` : `Weight (${unit})`;
            const isPulsing = pr && prPulseSetId === set.id;

            return (
              <div
                key={set.id}
                data-drop-set={isDropSet ? 'true' : undefined}
                className={`rounded-xl border p-3 space-y-3 transition-colors duration-300 ${
                  isPulsing
                    ? 'border-[#6B7F4E] bg-[#6B7F4E]/5'
                    : isDropSet
                    ? 'border-[var(--accent-ink)]/45 bg-[var(--bg)]'
                    : 'border-[var(--border)] bg-[var(--bg)]'
                }`}
              >
                {/* Header line */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs min-w-0 pt-1">
                    <span className="font-medium text-[var(--muted)] tabular-nums shrink-0">
                      Set {setIdx + 1}
                    </span>
                    {isDropSet && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--accent-ink)]/12 text-[10px] font-semibold text-[var(--accent-ink)] shrink-0">
                        {drops.length > 1 ? `Drop ×${drops.length}` : 'Drop set'}
                      </span>
                    )}
                    <span aria-hidden="true" className="text-[var(--muted)]">
                      ·
                    </span>
                    <span className="font-semibold tabular-nums break-words">
                      {formatSetSummary(set, unit, logMode)}
                    </span>
                    {pr && (
                      <motion.span
                        key={isPulsing ? 'pulse' : 'steady'}
                        initial={isPulsing ? { scale: 0.72 } : false}
                        animate={isPulsing ? { scale: [0.72, 1.18, 1] } : { scale: 1 }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#6B7F4E]/15 text-[11px] font-semibold text-[#6B7F4E]"
                      >
                        PR
                      </motion.span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isUnweightedDefault && !showWeightControls && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWeightSetIds((prev) => ({ ...prev, [set.id]: true }))
                        }
                        className="h-7 px-2 rounded-lg text-[11px] font-medium text-[var(--muted)] hover:text-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        + Add weight
                      </button>
                    )}
                    {isUnweightedDefault && showWeightControls && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedWeightSetIds((prev) => ({ ...prev, [set.id]: false }));
                          if (set.weightKg > 0) {
                            setWeightFromDisplay(0, 'bodyweight');
                          }
                        }}
                        className="h-7 px-2 rounded-lg text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        {isTimed ? 'Timed only' : 'Reps only'}
                      </button>
                    )}
                    {drops.length < MAX_DROPS_PER_SET && (
                      <button
                        type="button"
                        onClick={() => onAddDrop(exIdx, setIdx)}
                        aria-label={`Add drop to set ${setIdx + 1} of ${ex.name}`}
                        title="Add drop set stage"
                        className="h-7 px-2 rounded-lg text-[11px] font-medium text-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        + Drop
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onStartRest}
                      aria-label={`Start rest timer after set ${setIdx + 1} of ${ex.name}`}
                      title="Start rest timer"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                    >
                      <Timer className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSet(exIdx, setIdx)}
                      aria-label={`Delete set ${setIdx + 1} of ${ex.name}`}
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                    >
                      <X className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  </div>
                </div>

                {/* Timed (Minutes & Seconds), Reps-only, or Weight + Reps controls */}
                <div
                  className={`grid gap-2.5 ${
                    isTimed
                      ? showWeightControls
                        ? 'grid-cols-1 sm:grid-cols-3'
                        : 'grid-cols-2'
                      : showWeightControls
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {showWeightControls && (
                    <div className="space-y-1">
                      <label
                        htmlFor={`wt-${set.id}`}
                        className="block text-[11px] font-medium text-[var(--muted)]"
                      >
                        {weightLabel}
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setWeightFromDisplay(displayWt - weightStep)}
                          aria-label={`Decrease weight for set ${setIdx + 1} of ${ex.name}`}
                          className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" strokeWidth={1.7} />
                        </button>
                        <DraftNumberInput
                          id={`wt-${set.id}`}
                          ariaLabel={`${weightLabel} for set ${setIdx + 1} of ${ex.name}`}
                          value={displayWt}
                          min={0}
                          max={maxDisplayWeight}
                          step="0.5"
                          allowDecimal
                          onCommit={(num) => setWeightFromDisplay(num)}
                          className="flex-1 min-w-0 h-9 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-center tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setWeightFromDisplay(displayWt + weightStep)}
                          aria-label={`Increase weight for set ${setIdx + 1} of ${ex.name}`}
                          className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
                        </button>
                      </div>
                    </div>
                  )}

                  {isTimed ? (
                    <>
                      <div className="space-y-1">
                        <label
                          htmlFor={`mins-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Minutes (min)
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds - 60)}
                            aria-label={`Decrease minutes for set ${setIdx + 1} of ${ex.name}`}
                            className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" strokeWidth={1.7} />
                          </button>
                          <DraftNumberInput
                            id={`mins-${set.id}`}
                            ariaLabel={`Minutes for set ${setIdx + 1} of ${ex.name}`}
                            value={durationMins}
                            min={0}
                            max={60}
                            step="1"
                            onCommit={(nextMins) =>
                              commitDurationSeconds(Math.round(nextMins) * 60 + durationSecs)
                            }
                            className="flex-1 min-w-0 h-9 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-center tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds + 60)}
                            aria-label={`Increase minutes for set ${setIdx + 1} of ${ex.name}`}
                            className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`secs-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Seconds (sec)
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds - 5)}
                            aria-label={`Decrease seconds for set ${setIdx + 1} of ${ex.name}`}
                            className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" strokeWidth={1.7} />
                          </button>
                          <DraftNumberInput
                            id={`secs-${set.id}`}
                            ariaLabel={`Seconds for set ${setIdx + 1} of ${ex.name}`}
                            dataRepFocus={`${exIdx}:${setIdx}`}
                            value={durationSecs}
                            min={0}
                            max={59}
                            step="1"
                            onEnterKey={() => onRepEnter(exIdx, setIdx)}
                            onCommit={(nextSecs) =>
                              commitDurationSeconds(durationMins * 60 + Math.round(nextSecs))
                            }
                            className="flex-1 min-w-0 h-9 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-center tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds + 5)}
                            aria-label={`Increase seconds for set ${setIdx + 1} of ${ex.name}`}
                            className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <label
                        htmlFor={`reps-${set.id}`}
                        className="block text-[11px] font-medium text-[var(--muted)]"
                      >
                        Reps
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(exIdx, setIdx, { reps: Math.max(0, set.reps - 1) })
                          }
                          aria-label={`Decrease reps for set ${setIdx + 1} of ${ex.name}`}
                          className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" strokeWidth={1.7} />
                        </button>
                        <DraftNumberInput
                          id={`reps-${set.id}`}
                          ariaLabel={`Reps for set ${setIdx + 1} of ${ex.name}`}
                          dataRepFocus={`${exIdx}:${setIdx}`}
                          value={set.reps}
                          min={0}
                          max={500}
                          step="1"
                          onEnterKey={() => onRepEnter(exIdx, setIdx)}
                          onCommit={(num) => onUpdateSet(exIdx, setIdx, { reps: Math.round(num) })}
                          className="flex-1 min-w-0 h-9 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-center tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(exIdx, setIdx, { reps: Math.min(500, set.reps + 1) })
                          }
                          aria-label={`Increase reps for set ${setIdx + 1} of ${ex.name}`}
                          className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Duration Presets for timed holds */}
                {isTimed && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {QUICK_DURATION_PRESETS.map((presetSec) => {
                      const active = totalSeconds === presetSec;
                      return (
                        <button
                          key={presetSec}
                          type="button"
                          onClick={() => commitDurationSeconds(presetSec)}
                          className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {formatDurationSeconds(presetSec)}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Quick Weight Presets (shown only when weight input is active; 0 = No plates) */}
                {showWeightControls && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {quickWeights.map((presetVal) => {
                      const presetKg = unit === 'lbs' ? lbsToKg(presetVal) : presetVal;
                      const active = Math.abs(set.weightKg - presetKg) < 0.2;
                      const label =
                        presetVal === 0
                          ? isUnweightedDefault
                            ? 'Bodyweight (0)'
                            : 'No plates (0)'
                          : isUnweightedDefault
                          ? `+${presetVal}`
                          : `${presetVal}`;
                      return (
                        <button
                          key={presetVal}
                          type="button"
                          onClick={() => setWeightFromDisplay(presetVal)}
                          className={`h-7 px-2 rounded-lg border text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Drop Set Sequence Stages */}
                {isDropSet && (
                  <div className="border-l-2 border-[var(--accent-ink)]/40 pl-3 ml-1 pt-0.5 space-y-2.5">
                    {drops.map((drop, dropIdx) => {
                      const prevStageWeightKg =
                        dropIdx === 0 ? set.weightKg : drops[dropIdx - 1].weightKg;
                      const dropDisplayWt = displayWeightNumber(drop.weightKg, unit);
                      const weightDeltaKg = prevStageWeightKg - drop.weightKg;
                      const showDropWeight =
                        showWeightControls || drop.weightKg > 0 || !isUnweightedDefault;

                      const dropSeconds = Math.max(0, Math.round(drop.reps));
                      const dropMins = Math.floor(dropSeconds / 60);
                      const dropSecs = dropSeconds % 60;

                      const commitDropSeconds = (nextTotal: number) => {
                        const clamped = Math.min(3600, Math.max(0, Math.round(nextTotal)));
                        onUpdateDrop(exIdx, setIdx, dropIdx, { reps: clamped });
                      };

                      const setDropWeightFromDisplay = (nextDisplay: number) => {
                        const clamped = Math.min(maxDisplayWeight, Math.max(0, nextDisplay));
                        const nextKg =
                          unit === 'lbs' ? lbsToKg(clamped) : Math.round(clamped * 100) / 100;
                        const resolvedType: WeightType = isUnweightedDefault
                          ? 'bodyweight'
                          : 'weight';
                        onUpdateDrop(exIdx, setIdx, dropIdx, {
                          weightType: resolvedType,
                          weightKg: nextKg,
                        });
                      };

                      return (
                        <div
                          key={drop.id}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)]/75 p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                              <CornerDownRight
                                className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                                strokeWidth={1.8}
                                aria-hidden="true"
                              />
                              <span className="font-semibold text-[var(--accent-ink)] tabular-nums">
                                Drop {dropIdx + 1}
                              </span>
                              {showDropWeight && weightDeltaKg > 0.05 && (
                                <span className="text-[var(--muted)] tabular-nums">
                                  · -{formatWeight(weightDeltaKg, unit)}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteDrop(exIdx, setIdx, dropIdx)}
                              aria-label={`Remove drop ${dropIdx + 1} from set ${setIdx + 1} of ${ex.name}`}
                              title="Remove drop"
                              className="h-7 w-7 rounded-md flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--bg)] transition-colors cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" strokeWidth={1.7} />
                            </button>
                          </div>

                          <div
                            className={`grid gap-2 ${
                              isTimed
                                ? showDropWeight
                                  ? 'grid-cols-1 sm:grid-cols-3'
                                  : 'grid-cols-2'
                                : showDropWeight
                                ? 'grid-cols-2'
                                : 'grid-cols-1'
                            }`}
                          >
                            {showDropWeight && (
                              <div className="space-y-1">
                                <label
                                  htmlFor={`drop-wt-${drop.id}`}
                                  className="block text-[10px] font-medium text-[var(--muted)]"
                                >
                                  {weightLabel}
                                </label>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDropWeightFromDisplay(dropDisplayWt - weightStep)
                                    }
                                    aria-label={`Decrease weight for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" strokeWidth={1.7} />
                                  </button>
                                  <DraftNumberInput
                                    id={`drop-wt-${drop.id}`}
                                    ariaLabel={`${weightLabel} for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    value={dropDisplayWt}
                                    min={0}
                                    max={maxDisplayWeight}
                                    step="0.5"
                                    allowDecimal
                                    onCommit={(num) => setDropWeightFromDisplay(num)}
                                    className="flex-1 min-w-0 h-8 sm:h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs sm:text-sm font-medium text-center tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDropWeightFromDisplay(dropDisplayWt + weightStep)
                                    }
                                    aria-label={`Increase weight for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" strokeWidth={1.7} />
                                  </button>
                                </div>
                              </div>
                            )}

                            {isTimed ? (
                              <>
                                <div className="space-y-1">
                                  <label
                                    htmlFor={`drop-mins-${drop.id}`}
                                    className="block text-[10px] font-medium text-[var(--muted)]"
                                  >
                                    Min
                                  </label>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => commitDropSeconds(dropSeconds - 60)}
                                      aria-label={`Decrease minutes for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" strokeWidth={1.7} />
                                    </button>
                                    <DraftNumberInput
                                      id={`drop-mins-${drop.id}`}
                                      ariaLabel={`Minutes for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      value={dropMins}
                                      min={0}
                                      max={60}
                                      step="1"
                                      onCommit={(nextMins) =>
                                        commitDropSeconds(Math.round(nextMins) * 60 + dropSecs)
                                      }
                                      className="flex-1 min-w-0 h-8 sm:h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs sm:text-sm font-medium text-center tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitDropSeconds(dropSeconds + 60)}
                                      aria-label={`Increase minutes for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" strokeWidth={1.7} />
                                    </button>
                                  </div>
                                </div>
                                <div className="space-y-1">
                                  <label
                                    htmlFor={`drop-secs-${drop.id}`}
                                    className="block text-[10px] font-medium text-[var(--muted)]"
                                  >
                                    Sec
                                  </label>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => commitDropSeconds(dropSeconds - 5)}
                                      aria-label={`Decrease seconds for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                    >
                                      <Minus className="w-3 h-3" strokeWidth={1.7} />
                                    </button>
                                    <DraftNumberInput
                                      id={`drop-secs-${drop.id}`}
                                      ariaLabel={`Seconds for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      value={dropSecs}
                                      min={0}
                                      max={59}
                                      step="1"
                                      onCommit={(nextSecs) =>
                                        commitDropSeconds(dropMins * 60 + Math.round(nextSecs))
                                      }
                                      className="flex-1 min-w-0 h-8 sm:h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs sm:text-sm font-medium text-center tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitDropSeconds(dropSeconds + 5)}
                                      aria-label={`Increase seconds for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" strokeWidth={1.7} />
                                    </button>
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div className="space-y-1">
                                <label
                                  htmlFor={`drop-reps-${drop.id}`}
                                  className="block text-[10px] font-medium text-[var(--muted)]"
                                >
                                  Reps
                                </label>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateDrop(exIdx, setIdx, dropIdx, {
                                        reps: Math.max(0, drop.reps - 1),
                                      })
                                    }
                                    aria-label={`Decrease reps for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" strokeWidth={1.7} />
                                  </button>
                                  <DraftNumberInput
                                    id={`drop-reps-${drop.id}`}
                                    ariaLabel={`Reps for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    value={drop.reps}
                                    min={0}
                                    max={500}
                                    step="1"
                                    onCommit={(num) =>
                                      onUpdateDrop(exIdx, setIdx, dropIdx, {
                                        reps: Math.round(num),
                                      })
                                    }
                                    className="flex-1 min-w-0 h-8 sm:h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs sm:text-sm font-medium text-center tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateDrop(exIdx, setIdx, dropIdx, {
                                        reps: Math.min(500, drop.reps + 1),
                                      })
                                    }
                                    aria-label={`Increase reps for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" strokeWidth={1.7} />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex items-center justify-between gap-2">
                      {drops.length < MAX_DROPS_PER_SET ? (
                        <button
                          type="button"
                          onClick={() => onAddDrop(exIdx, setIdx)}
                          aria-label={`Add another drop to set ${setIdx + 1} of ${ex.name}`}
                          className="h-7 px-2.5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] text-[11px] font-medium text-[var(--muted)] hover:text-[var(--accent-ink)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3 h-3" strokeWidth={1.8} />
                          <span>Another drop</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[var(--muted)]">
                          Max {MAX_DROPS_PER_SET} drops per set
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Add set, Add drop set & collapsed Add note */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAddSet(exIdx)}
              aria-label={`Add set to ${ex.name}`}
              className="h-10 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Add set</span>
            </button>
            <button
              type="button"
              onClick={() => onAddDropSet(exIdx)}
              aria-label={`Add drop set to ${ex.name}`}
              className="h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--accent-ink)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            >
              <CornerDownRight className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>Drop set</span>
            </button>
          </div>

          {!noteExpanded && (
            <button
              type="button"
              onClick={() => onExpandNote(ex.exerciseId)}
              className="text-xs text-[var(--muted)] hover:text-[var(--text)] underline underline-offset-2 cursor-pointer"
            >
              Add note
            </button>
          )}
        </div>

        {noteExpanded && (
          <input
            type="text"
            aria-label={`Note for ${ex.name}`}
            placeholder="Session note for this exercise..."
            value={noteDraft}
            onFocus={() => {
              noteFocusedRef.current = true;
            }}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            onBlur={() => {
              noteFocusedRef.current = false;
              if (noteDraft !== (ex.notes || '')) {
                onUpdateNotes(exIdx, noteDraft);
              }
            }}
            className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
          />
        )}
      </motion.section>
    );
  }
);

SortableExerciseCard.displayName = 'SortableExerciseCard';
