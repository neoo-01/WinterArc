/**
 * @file src/components/WorkoutExerciseCard.tsx
 * Individual exercise logging card supporting weight/reps, plate-per-side math, drop sets, dedicated cardio fields, inline today-vs-last-time delta, notes, swap, and reorder.
 *
 * Links:
 * - Imports: src/components/ExerciseImage.tsx, src/types.ts, src/utils/calculations.ts, src/utils/trainingInsights.ts, src/utils/weightLoading.ts
 * - Imported by: src/components/WorkoutTab.tsx
 * - Note: Major child of WorkoutTab. Deliberately omits the old per-exercise "Done" button per user request.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  WeightInputMode,
  WeightType,
  WorkoutDrop,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';
import {
  displayWeightNumber,
  formatCardioPace,
  formatDurationSeconds,
  formatSetSummary,
  formatWeight,
  getExerciseLogMode,
  isSetPRFromIndex,
  lbsToKg,
  MAX_DROPS_PER_SET,
  type PriorExerciseStats,
} from '../utils/calculations';
import { computeExerciseProgressionDelta } from '../utils/trainingInsights';
import {
  adjustPerSidePlate,
  computeTotalKgFromPerSide,
  decomposePlatesPerSide,
  formatPlateEquation,
  getDefaultBarWeightKg,
  getEffectivePerSideKg,
  getExerciseWeightInputMode,
  getPlateDenominations,
  isBarbellEligibleExercise,
} from '../utils/weightLoading';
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
  onFocusField?: () => void;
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
  onFocusField,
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
        onFocusField?.();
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
  onChangeWeightMode: (exIdx: number, mode: WeightInputMode) => void;
  onChangeBarWeight: (exIdx: number, barWeightKg: number) => void;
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
    onChangeWeightMode,
    onChangeBarWeight,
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
    const [targetNoteExpanded, setTargetNoteExpanded] = useState(false);
    const [activeSetId, setActiveSetId] = useState<string | null>(
      ex.sets[ex.sets.length - 1]?.id ?? null
    );
    const [noteDraft, setNoteDraft] = useState<string>(ex.notes || '');
    const noteFocusedRef = useRef(false);
    const prevSetCountRef = useRef(ex.sets.length);

    useEffect(() => {
      if (!noteFocusedRef.current) {
        setNoteDraft(ex.notes || '');
      }
    }, [ex.notes]);

    // Keep active set synced when a new set is added or the active set is deleted
    useEffect(() => {
      const currentCount = ex.sets.length;
      if (currentCount === 0) {
        setActiveSetId(null);
      } else if (
        currentCount > prevSetCountRef.current ||
        !activeSetId ||
        !ex.sets.some((s) => s.id === activeSetId)
      ) {
        setActiveSetId(ex.sets[currentCount - 1].id);
      }
      prevSetCountRef.current = currentCount;
    }, [ex.sets, activeSetId]);

    const lastTime = priorStats?.lastTime ?? null;
    const logMode = getExerciseLogMode(ex);
    const isCardio = logMode === 'cardio';
    const isTimed = logMode === 'timed';
    const isWeighted = logMode === 'weighted';
    const isUnweightedDefault = logMode === 'timed' || logMode === 'reps' || isCardio;
    const progressDelta = useMemo(
      () => computeExerciseProgressionDelta(ex, lastTime, unit),
      [ex, lastTime, unit]
    );

    const weightInputMode = isWeighted ? getExerciseWeightInputMode(ex) : 'total';
    const isPlatesMode = isWeighted && weightInputMode === 'plates';
    const barbellEligible = isWeighted && isBarbellEligibleExercise(ex);
    const defaultBarKg = getDefaultBarWeightKg(unit);
    const currentBarWeightKg = useMemo(() => {
      if (!isPlatesMode) return 0;
      const withBar = ex.sets.find((s) => (s.barWeightKg || 0) > 0);
      return withBar?.barWeightKg || 0;
    }, [ex.sets, isPlatesMode]);
    const barEnabled = currentBarWeightKg > 0;

    const exerciseVolumeKg = useMemo(() => {
      let vol = 0;
      for (const s of ex.sets) {
        if (s.reps > 0) vol += (s.weightKg || 0) * s.reps;
        if (Array.isArray(s.drops)) {
          for (const d of s.drops) {
            if (d.reps > 0) vol += (d.weightKg || 0) * d.reps;
          }
        }
      }
      return Math.round(vol * 10) / 10;
    }, [ex.sets]);

    const plateDenoms = useMemo(() => getPlateDenominations(unit), [unit]);
    const compactTotalPresets = useMemo(
      () =>
        unit === 'kg'
          ? [0, 10, 20, 30, 40, 50, 60, 80, 100]
          : [0, 25, 45, 65, 95, 115, 135, 185, 225],
      [unit]
    );
    // Keep quickWeights referenced cleanly as fallback if customized
    const totalPresets = quickWeights.length <= 9 ? quickWeights : compactTotalPresets;

    const weightStep = unit === 'lbs' ? 5 : 2.5;
    const maxDisplayWeight = unit === 'lbs' ? 1100 : 500;
    const maxPerSideDisplay = unit === 'lbs' ? 550 : 250;
    const isCopyEntrance = copyEntranceIndex !== null;
    const indexLabel = String(exIdx + 1).padStart(2, '0');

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
        className={`surface-card border p-4 sm:p-5 space-y-3.5 select-none transition-[border-color,box-shadow,opacity] duration-200 ${
          isDragging
            ? 'border-[var(--accent-ink)] shadow-xl ring-1 ring-[var(--accent-ink)]/30'
            : isCopyEntrance
            ? 'border-[var(--accent-ink)]'
            : 'border-[var(--border)]'
        }`}
      >
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onPointerDown={onDragHandlePointerDown}
              aria-label={`Drag to reorder ${ex.name}`}
              title="Drag to reorder"
              className="h-9 w-7 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-grab active:cursor-grabbing touch-none shrink-0"
            >
              <GripVertical className="w-4 h-4" strokeWidth={1.7} />
            </button>

            <ExerciseImage
              src={exerciseImageUrl || ex.imageUrl}
              alt={ex.name}
              size="sm"
            />

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-[11px] font-semibold tracking-wider text-[var(--muted)] tabular-nums shrink-0">
                  {indexLabel}
                </span>
                <h2 className="text-base sm:text-[17px] font-semibold tracking-tight truncate">
                  {ex.name}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)] tabular-nums">
                <span className="truncate">
                  {lastTime
                    ? `Last: ${formatSetSummary(lastTime, unit, logMode)}`
                    : `${ex.category} · ${
                        isCardio
                          ? 'Cardio'
                          : isTimed
                          ? 'Timed'
                          : logMode === 'reps'
                          ? 'Bodyweight'
                          : ex.type
                      }`}
                </span>
                {progressDelta && (
                  <span
                    data-exercise-delta={progressDelta.direction}
                    className={`font-semibold px-1.5 py-0.5 rounded text-[10px] leading-none shrink-0 ${
                      progressDelta.direction === 'up'
                        ? 'bg-[#6B7F4E]/15 text-[#4E6036] dark:text-[#A4BA82]'
                        : progressDelta.direction === 'down'
                        ? 'bg-[#B5523B]/15 text-[#B5523B]'
                        : 'bg-[var(--bg)] text-[var(--muted)] border border-[var(--border)]'
                    }`}
                  >
                    {progressDelta.label}
                  </span>
                )}
                {exerciseVolumeKg > 0 && !isCardio && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[var(--text)]">
                      {formatWeight(exerciseVolumeKg, unit)} vol
                    </span>
                  </>
                )}
              </div>
              {ex.targetNote && (
                <button
                  type="button"
                  data-exercise-target-note="true"
                  onClick={() => setTargetNoteExpanded((v) => !v)}
                  aria-expanded={targetNoteExpanded}
                  title={targetNoteExpanded ? 'Tap to collapse note' : 'Tap to expand full target note'}
                  className={`block max-w-full text-left text-[11px] font-medium text-[var(--accent-ink)]/90 pt-0.5 cursor-pointer hover:underline ${
                    targetNoteExpanded ? 'whitespace-normal break-words' : 'truncate'
                  }`}
                >
                  Target: {ex.targetNote.replace(/^target:\s*/i, '')}
                </button>
              )}
            </div>
          </div>

          {/* Card Controls */}
          <div className="flex items-center justify-between sm:justify-end gap-1 pl-9 sm:pl-0 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-swap-exercise-btn="true"
                onClick={() => onSwapExercise(exIdx)}
                aria-label={`Swap ${ex.name}`}
                title="Swap exercise"
                className="h-9 px-2.5 rounded-lg border border-[var(--border)] sm:border-transparent bg-[var(--bg)] sm:bg-transparent flex items-center gap-1.5 text-xs font-medium text-[var(--text)] sm:text-[var(--muted)] hover:text-[var(--accent-ink)] hover:border-[var(--accent-ink)]/45 sm:hover:border-transparent hover:bg-[var(--bg)] transition-colors cursor-pointer"
              >
                <ArrowLeftRight
                  className="w-3.5 h-3.5 text-[var(--accent-ink)] sm:text-current"
                  strokeWidth={1.75}
                />
                <span>Swap</span>
              </button>
              <button
                type="button"
                onClick={() => onResetSets(exIdx)}
                aria-label={`Reset sets for ${ex.name}`}
                title="Reset sets"
                className="h-9 px-2 rounded-lg flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span className="hidden sm:inline">Reset</span>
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
                    className="h-9 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                  >
                    <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </button>
                  <button
                    type="button"
                    disabled={exIdx === totalCount - 1}
                    onClick={() => onMove(exIdx, exIdx + 1)}
                    aria-label={`Move ${ex.name} down`}
                    title="Move down"
                    className="h-9 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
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
                className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--bg)] transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>

        {/* Weight Input Mode Switcher: Total vs Plates ×2 (weighted exercises only) */}
        {isWeighted && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)]/70">
            <div
              role="radiogroup"
              aria-label={`Weight entry mode for ${ex.name}`}
              className="inline-grid grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5"
            >
              {(
                [
                  { id: 'total', label: 'Total' },
                  { id: 'plates', label: 'Plates ×2' },
                ] as const
              ).map((opt) => {
                const active = weightInputMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    data-weight-mode-btn={opt.id}
                    onClick={() => {
                      if (!active) onChangeWeightMode(exIdx, opt.id);
                    }}
                    className={`h-8 px-3 rounded-[9px] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'accent-fill text-[var(--accent-fg)] shadow-xs'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
              {isPlatesMode && barbellEligible && (
                <button
                  type="button"
                  aria-pressed={barEnabled}
                  onClick={() => onChangeBarWeight(exIdx, barEnabled ? 0 : defaultBarKg)}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    barEnabled
                      ? 'border-[var(--accent-ink)] bg-[var(--accent-ink)]/10 text-[var(--accent-ink)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {barEnabled
                    ? `Bar +${displayWeightNumber(currentBarWeightKg, unit)} ${unit}`
                    : `+${unit === 'lbs' ? '45 lb' : '20 kg'} bar`}
                </button>
              )}
              {/* Shortened load-mode indicator text. */}
              <span className="tabular-nums hidden sm:inline">
                {isPlatesMode
                  ? barEnabled
                    ? 'Per side × 2 + bar'
                    : 'Per side × 2'
                  : `Total load (${unit})`}
              </span>
            </div>
          </div>
        )}

        {/* Hairline-Divided Set Ledger */}
        <div className="divide-y divide-[var(--border)]/75 border-t border-[var(--border)]/70">
          {ex.sets.map((set, setIdx) => {
            const drops = Array.isArray(set.drops) ? set.drops : [];
            const isDropSet = drops.length > 0;
            const pr = isSetPRFromIndex(set, priorStats, workoutStatus, isTimed);
            const displayWt = displayWeightNumber(set.weightKg, unit);
            const effectivePerSideKg = getEffectivePerSideKg(set);
            const displayPerSide = displayWeightNumber(effectivePerSideKg, unit);
            const setBarKg = isPlatesMode ? set.barWeightKg ?? currentBarWeightKg : 0;
            const showWeightControls =
              !isUnweightedDefault || set.weightKg > 0 || Boolean(expandedWeightSetIds[set.id]);

            const isActiveSet = activeSetId === set.id;
            const isPulsing = pr && prPulseSetId === set.id;
            const prevSetTarget = priorStats?.lastSets?.[setIdx] ?? null;

            const totalSeconds = Math.max(0, Math.round(set.reps));
            const durationMins = Math.floor(totalSeconds / 60);
            const durationSecs = totalSeconds % 60;

            const commitDurationSeconds = (nextTotal: number) => {
              const clamped = Math.min(3600, Math.max(0, Math.round(nextTotal)));
              onUpdateSet(exIdx, setIdx, { reps: clamped });
            };

            const setTotalWeightFromDisplay = (nextDisplay: number, nextType?: WeightType) => {
              const clamped = Math.min(maxDisplayWeight, Math.max(0, nextDisplay));
              const nextKg = unit === 'lbs' ? lbsToKg(clamped) : Math.round(clamped * 100) / 100;
              const resolvedType: WeightType =
                nextType ?? (isUnweightedDefault ? 'bodyweight' : 'weight');
              onUpdateSet(exIdx, setIdx, {
                weightType: resolvedType,
                weightKg: nextKg,
                ...(isWeighted ? { loadMode: 'total', perSideKg: undefined, barWeightKg: undefined } : {}),
              });
            };

            const setPerSideFromDisplay = (nextSideDisplay: number) => {
              const clampedSide = Math.min(maxPerSideDisplay, Math.max(0, nextSideDisplay));
              const nextSideKg =
                unit === 'lbs' ? lbsToKg(clampedSide) : Math.round(clampedSide * 100) / 100;
              const nextTotalKg = computeTotalKgFromPerSide(nextSideKg, setBarKg);
              onUpdateSet(exIdx, setIdx, {
                weightType: 'weight',
                loadMode: 'plates',
                perSideKg: nextSideKg,
                ...(setBarKg > 0 ? { barWeightKg: setBarKg } : { barWeightKg: undefined }),
                weightKg: nextTotalKg,
              });
            };

            const addPlateToSet = (plateDisplay: number) => {
              setActiveSetId(set.id);
              const { perSideKg, weightKg } = adjustPerSidePlate(
                effectivePerSideKg,
                plateDisplay,
                unit,
                setBarKg
              );
              onUpdateSet(exIdx, setIdx, {
                weightType: 'weight',
                loadMode: 'plates',
                perSideKg,
                ...(setBarKg > 0 ? { barWeightKg: setBarKg } : { barWeightKg: undefined }),
                weightKg,
              });
            };

            const sideBreakdown = isPlatesMode ? decomposePlatesPerSide(displayPerSide, unit) : [];
            const weightFieldLabel = isPlatesMode
              ? `Per side (${unit})`
              : isUnweightedDefault
              ? `+ Added (${unit})`
              : `Weight (${unit})`;

            return (
              <div
                key={set.id}
                data-drop-set={isDropSet ? 'true' : undefined}
                data-set-active={isActiveSet ? 'true' : undefined}
                onClick={() => {
                  if (!isActiveSet) setActiveSetId(set.id);
                }}
                className={`py-3.5 first:pt-3 last:pb-1 space-y-2.5 -mx-2 px-2 rounded-xl transition-colors duration-200 ${
                  isPulsing
                    ? 'bg-[#6B7F4E]/8'
                    : isActiveSet
                    ? 'bg-[var(--bg)]/65'
                    : 'hover:bg-[var(--bg)]/35'
                }`}
              >
                {/* Set Summary Header Strip */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs min-w-0">
                    <span
                      className={`font-semibold tabular-nums shrink-0 ${
                        isActiveSet ? 'text-[var(--accent-ink)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      Set {setIdx + 1}
                    </span>
                    {isDropSet && (
                      <>
                        <span aria-hidden="true" className="text-[var(--muted)]">
                          ·
                        </span>
                        <span className="font-semibold text-[var(--accent-ink)] shrink-0">
                          {drops.length > 1 ? `Drop ×${drops.length}` : 'Drop set'}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[var(--muted)]">
                      ·
                    </span>
                    <span className="font-semibold text-[var(--text)] tabular-nums break-words">
                      {formatSetSummary(set, unit, logMode)}
                    </span>
                    {prevSetTarget && (
                      <span
                        data-set-ghost-target="true"
                        className="text-[11px] text-[var(--muted)] tabular-nums"
                      >
                        Prev: {formatSetSummary(prevSetTarget, unit, logMode)}
                      </span>
                    )}
                    {pr && (
                      <motion.span
                        key={isPulsing ? 'pulse' : 'steady'}
                        initial={isPulsing ? { scale: 0.78 } : false}
                        animate={isPulsing ? { scale: [0.78, 1.15, 1] } : { scale: 1 }}
                        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                        className="text-[11px] font-bold tracking-wide text-[#6B7F4E] uppercase"
                      >
                        PR
                      </motion.span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {isUnweightedDefault && !isCardio && !showWeightControls && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSetId(set.id);
                          setExpandedWeightSetIds((prev) => ({ ...prev, [set.id]: true }));
                        }}
                        className="h-8 px-2 rounded-lg text-[11px] font-medium text-[var(--muted)] hover:text-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        + Weight
                      </button>
                    )}
                    {isUnweightedDefault && showWeightControls && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedWeightSetIds((prev) => ({ ...prev, [set.id]: false }));
                          if (set.weightKg > 0) {
                            setTotalWeightFromDisplay(0, 'bodyweight');
                          }
                        }}
                        className="h-8 px-2 rounded-lg text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        {isTimed ? 'Timed only' : 'BW only'}
                      </button>
                    )}
                    {drops.length < MAX_DROPS_PER_SET && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveSetId(set.id);
                          onAddDrop(exIdx, setIdx);
                        }}
                        aria-label={`Add drop to set ${setIdx + 1} of ${ex.name}`}
                        title="Add drop set stage"
                        className="h-8 px-2 rounded-lg text-[11px] font-medium text-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        + Drop
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartRest();
                      }}
                      aria-label={`Start rest timer after set ${setIdx + 1} of ${ex.name}`}
                      title="Start rest timer"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                    >
                      <Timer className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSet(exIdx, setIdx);
                      }}
                      aria-label={`Delete set ${setIdx + 1} of ${ex.name}`}
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  </div>
                </div>

                {/* Steppers Grid */}
                <div
                  className={`grid gap-2.5 ${
                    isCardio
                      ? 'grid-cols-2 sm:grid-cols-4'
                      : isTimed
                      ? showWeightControls
                        ? 'grid-cols-1 sm:grid-cols-3'
                        : 'grid-cols-2'
                      : showWeightControls
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {isCardio && (
                    <>
                      <div className="space-y-1">
                        <label
                          htmlFor={`cmin-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Duration (min)
                        </label>
                        <DraftNumberInput
                          id={`cmin-${set.id}`}
                          ariaLabel={`Duration in minutes for set ${setIdx + 1} of ${ex.name}`}
                          value={Number(set.durationMinutes) || 0}
                          min={0}
                          max={600}
                          step="1"
                          allowDecimal
                          onFocusField={() => setActiveSetId(set.id)}
                          onCommit={(num) =>
                            onUpdateSet(exIdx, setIdx, {
                              durationMinutes: num,
                              reps: num > 0 ? Math.max(1, Math.round(num)) : 0,
                              weightKg: 0,
                            })
                          }
                          className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor={`cdist-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Distance ({unit === 'lbs' ? 'mi' : 'km'})
                        </label>
                        <DraftNumberInput
                          id={`cdist-${set.id}`}
                          ariaLabel={`Distance for set ${setIdx + 1} of ${ex.name}`}
                          value={
                            unit === 'lbs'
                              ? Math.round((Number(set.distanceKm) || 0) * 0.621371 * 100) / 100
                              : Math.round((Number(set.distanceKm) || 0) * 100) / 100
                          }
                          min={0}
                          max={300}
                          step="0.1"
                          allowDecimal
                          onFocusField={() => setActiveSetId(set.id)}
                          onCommit={(num) =>
                            onUpdateSet(exIdx, setIdx, {
                              distanceKm:
                                unit === 'lbs'
                                  ? Math.round((num / 0.621371) * 100) / 100
                                  : Math.round(num * 100) / 100,
                              weightKg: 0,
                            })
                          }
                          className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor={`cincl-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Incline (%)
                        </label>
                        <DraftNumberInput
                          id={`cincl-${set.id}`}
                          ariaLabel={`Incline percent for set ${setIdx + 1} of ${ex.name}`}
                          value={Number(set.incline) || 0}
                          min={0}
                          max={30}
                          step="0.5"
                          allowDecimal
                          onFocusField={() => setActiveSetId(set.id)}
                          onCommit={(num) => onUpdateSet(exIdx, setIdx, { incline: num })}
                          className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor={`ccal-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Calories (kcal)
                        </label>
                        <DraftNumberInput
                          id={`ccal-${set.id}`}
                          ariaLabel={`Calories for set ${setIdx + 1} of ${ex.name}`}
                          value={Number(set.calories) || 0}
                          min={0}
                          max={5000}
                          step="10"
                          onFocusField={() => setActiveSetId(set.id)}
                          onCommit={(num) => onUpdateSet(exIdx, setIdx, { calories: Math.round(num) })}
                          className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  {!isCardio && showWeightControls && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`wt-${set.id}`}
                          className="text-[11px] font-medium text-[var(--muted)]"
                        >
                          {weightFieldLabel}
                        </label>
                        {isPlatesMode && (
                          <span
                            data-plate-equation="true"
                            className="text-[11px] font-semibold text-[var(--accent-ink)] tabular-nums"
                          >
                            {formatPlateEquation(
                              {
                                weightKg: set.weightKg,
                                perSideKg: effectivePerSideKg,
                                barWeightKg: setBarKg,
                              },
                              unit
                            )}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            isPlatesMode
                              ? setPerSideFromDisplay(displayPerSide - weightStep)
                              : setTotalWeightFromDisplay(displayWt - weightStep)
                          }
                          aria-label={
                            isPlatesMode
                              ? `Decrease per-side weight for set ${setIdx + 1} of ${ex.name}`
                              : `Decrease weight for set ${setIdx + 1} of ${ex.name}`
                          }
                          className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                        <DraftNumberInput
                          id={`wt-${set.id}`}
                          ariaLabel={`${weightFieldLabel} for set ${setIdx + 1} of ${ex.name}`}
                          value={isPlatesMode ? displayPerSide : displayWt}
                          min={0}
                          max={isPlatesMode ? maxPerSideDisplay : maxDisplayWeight}
                          step="0.5"
                          allowDecimal
                          onFocusField={() => setActiveSetId(set.id)}
                          onCommit={(num) =>
                            isPlatesMode
                              ? setPerSideFromDisplay(num)
                              : setTotalWeightFromDisplay(num)
                          }
                          className="flex-1 min-w-0 h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            isPlatesMode
                              ? setPerSideFromDisplay(displayPerSide + weightStep)
                              : setTotalWeightFromDisplay(displayWt + weightStep)
                          }
                          aria-label={
                            isPlatesMode
                              ? `Increase per-side weight for set ${setIdx + 1} of ${ex.name}`
                              : `Increase weight for set ${setIdx + 1} of ${ex.name}`
                          }
                          className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                      </div>
                    </div>
                  )}

                  {isCardio ? (
                    (() => {
                      const pace = formatCardioPace(set.durationMinutes, set.distanceKm, unit);
                      return pace ? (
                        <div className="col-span-full text-[11px] text-[var(--accent-ink)] font-medium tabular-nums">
                          Pace: {pace}
                        </div>
                      ) : null;
                    })()
                  ) : isTimed ? (
                    <>
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`mins-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Minutes
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds - 60)}
                            aria-label={`Decrease minutes for set ${setIdx + 1} of ${ex.name}`}
                            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" strokeWidth={1.8} />
                          </button>
                          <DraftNumberInput
                            id={`mins-${set.id}`}
                            ariaLabel={`Minutes for set ${setIdx + 1} of ${ex.name}`}
                            value={durationMins}
                            min={0}
                            max={60}
                            step="1"
                            onFocusField={() => setActiveSetId(set.id)}
                            onCommit={(nextMins) =>
                              commitDurationSeconds(Math.round(nextMins) * 60 + durationSecs)
                            }
                            className="flex-1 min-w-0 h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds + 60)}
                            aria-label={`Increase minutes for set ${setIdx + 1} of ${ex.name}`}
                            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor={`secs-${set.id}`}
                          className="block text-[11px] font-medium text-[var(--muted)]"
                        >
                          Seconds
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds - 5)}
                            aria-label={`Decrease seconds for set ${setIdx + 1} of ${ex.name}`}
                            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" strokeWidth={1.8} />
                          </button>
                          <DraftNumberInput
                            id={`secs-${set.id}`}
                            ariaLabel={`Seconds for set ${setIdx + 1} of ${ex.name}`}
                            dataRepFocus={`${exIdx}:${setIdx}`}
                            value={durationSecs}
                            min={0}
                            max={59}
                            step="1"
                            onFocusField={() => setActiveSetId(set.id)}
                            onEnterKey={() => onRepEnter(exIdx, setIdx)}
                            onCommit={(nextSecs) =>
                              commitDurationSeconds(durationMins * 60 + Math.round(nextSecs))
                            }
                            className="flex-1 min-w-0 h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitDurationSeconds(totalSeconds + 5)}
                            aria-label={`Increase seconds for set ${setIdx + 1} of ${ex.name}`}
                            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`reps-${set.id}`}
                        className="block text-[11px] font-medium text-[var(--muted)]"
                      >
                        Reps
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(exIdx, setIdx, { reps: Math.max(0, set.reps - 1) })
                          }
                          aria-label={`Decrease reps for set ${setIdx + 1} of ${ex.name}`}
                          className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                        <DraftNumberInput
                          id={`reps-${set.id}`}
                          ariaLabel={`Reps for set ${setIdx + 1} of ${ex.name}`}
                          dataRepFocus={`${exIdx}:${setIdx}`}
                          value={set.reps}
                          min={0}
                          max={500}
                          step="1"
                          onFocusField={() => setActiveSetId(set.id)}
                          onEnterKey={() => onRepEnter(exIdx, setIdx)}
                          onCommit={(num) => onUpdateSet(exIdx, setIdx, { reps: Math.round(num) })}
                          className="flex-1 min-w-0 h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-center tabular-nums focus:border-[var(--accent-ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSet(exIdx, setIdx, { reps: Math.min(500, set.reps + 1) })
                          }
                          aria-label={`Increase reps for set ${setIdx + 1} of ${ex.name}`}
                          className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] active:scale-95 transition-[border-color,transform] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Active-Set Quick Controls (only shown on the currently focused/active set to eliminate clutter) */}
                {isActiveSet && isTimed && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {QUICK_DURATION_PRESETS.map((presetSec) => {
                      const active = totalSeconds === presetSec;
                      return (
                        <button
                          key={presetSec}
                          type="button"
                          onClick={() => commitDurationSeconds(presetSec)}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]'
                          }`}
                        >
                          {formatDurationSeconds(presetSec)}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Active-Set Plate Loader (Plates ×2 mode) */}
                {isActiveSet && showWeightControls && isPlatesMode && (
                  <div
                    data-plate-loader="true"
                    className="pt-1 space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-[var(--muted)] mr-0.5">
                        Add / side:
                      </span>
                      {plateDenoms.map((plate) => (
                        <button
                          key={plate}
                          type="button"
                          data-plate-add={plate}
                          onClick={() => addPlateToSet(plate)}
                          aria-label={`Add ${plate} ${unit} plate per side`}
                          className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--text)] hover:border-[var(--accent-ink)] hover:text-[var(--accent-ink)] active:scale-95 tabular-nums transition-[border-color,color,transform] cursor-pointer"
                        >
                          +{plate}
                        </button>
                      ))}
                      {displayPerSide > 0 && (
                        <button
                          type="button"
                          onClick={() => setPerSideFromDisplay(0)}
                          className="h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    {sideBreakdown.length > 0 && (
                      <div className="text-[11px] text-[var(--muted)] tabular-nums">
                        Each side: <span className="font-medium text-[var(--text)]">{sideBreakdown.join(' + ')} {unit}</span>
                        {' · '}
                        Total:{' '}
                        <span className="font-semibold text-[var(--text)]">
                          {formatWeight(set.weightKg, unit)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Active-Set Compact Total Presets (Total mode) */}
                {isActiveSet && showWeightControls && !isPlatesMode && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {totalPresets.map((presetVal) => {
                      const presetKg = unit === 'lbs' ? lbsToKg(presetVal) : presetVal;
                      const active = Math.abs(set.weightKg - presetKg) < 0.2;
                      const label =
                        presetVal === 0
                          ? isUnweightedDefault
                            ? 'BW (0)'
                            : '0'
                          : isUnweightedDefault
                          ? `+${presetVal}`
                          : `${presetVal}`;
                      return (
                        <button
                          key={presetVal}
                          type="button"
                          onClick={() => setTotalWeightFromDisplay(presetVal)}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Drop Set Sequence Stages (Clean hairline indented sub-rows — no border-l-2 stripe) */}
                {isDropSet && (
                  <div className="pt-2.5 mt-1 border-t border-dashed border-[var(--border)] space-y-2.5 pl-2 sm:pl-4">
                    {drops.map((drop, dropIdx) => {
                      const prevStageWeightKg =
                        dropIdx === 0 ? set.weightKg : drops[dropIdx - 1].weightKg;
                      const dropDisplayWt = displayWeightNumber(drop.weightKg, unit);
                      const dropPerSideKg = getEffectivePerSideKg(drop);
                      const dropDisplayPerSide = displayWeightNumber(dropPerSideKg, unit);
                      const dropBarKg = isPlatesMode ? drop.barWeightKg ?? currentBarWeightKg : 0;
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

                      const setDropTotalFromDisplay = (nextDisplay: number) => {
                        const clamped = Math.min(maxDisplayWeight, Math.max(0, nextDisplay));
                        const nextKg =
                          unit === 'lbs' ? lbsToKg(clamped) : Math.round(clamped * 100) / 100;
                        const resolvedType: WeightType = isUnweightedDefault
                          ? 'bodyweight'
                          : 'weight';
                        onUpdateDrop(exIdx, setIdx, dropIdx, {
                          weightType: resolvedType,
                          weightKg: nextKg,
                          ...(isWeighted
                            ? { loadMode: 'total', perSideKg: undefined, barWeightKg: undefined }
                            : {}),
                        });
                      };

                      const setDropPerSideFromDisplay = (nextSideDisplay: number) => {
                        const clampedSide = Math.min(maxPerSideDisplay, Math.max(0, nextSideDisplay));
                        const nextSideKg =
                          unit === 'lbs'
                            ? lbsToKg(clampedSide)
                            : Math.round(clampedSide * 100) / 100;
                        const nextTotalKg = computeTotalKgFromPerSide(nextSideKg, dropBarKg);
                        onUpdateDrop(exIdx, setIdx, dropIdx, {
                          weightType: 'weight',
                          loadMode: 'plates',
                          perSideKg: nextSideKg,
                          ...(dropBarKg > 0 ? { barWeightKg: dropBarKg } : { barWeightKg: undefined }),
                          weightKg: nextTotalKg,
                        });
                      };

                      return (
                        <div key={drop.id} className="space-y-2 pt-1 first:pt-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] min-w-0">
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
                              {isPlatesMode && showDropWeight && (
                                <span className="text-[var(--muted)] tabular-nums">
                                  ·{' '}
                                  {formatPlateEquation(
                                    {
                                      weightKg: drop.weightKg,
                                      perSideKg: dropPerSideKg,
                                      barWeightKg: dropBarKg,
                                    },
                                    unit
                                  )}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteDrop(exIdx, setIdx, dropIdx)}
                              aria-label={`Remove drop ${dropIdx + 1} from set ${setIdx + 1} of ${ex.name}`}
                              title="Remove drop"
                              className="h-7 w-7 rounded-md flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] hover:bg-[var(--surface)] transition-colors cursor-pointer shrink-0"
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
                                  {weightFieldLabel}
                                </label>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isPlatesMode
                                        ? setDropPerSideFromDisplay(dropDisplayPerSide - weightStep)
                                        : setDropTotalFromDisplay(dropDisplayWt - weightStep)
                                    }
                                    aria-label={`Decrease weight for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" strokeWidth={1.7} />
                                  </button>
                                  <DraftNumberInput
                                    id={`drop-wt-${drop.id}`}
                                    ariaLabel={`${weightFieldLabel} for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    value={isPlatesMode ? dropDisplayPerSide : dropDisplayWt}
                                    min={0}
                                    max={isPlatesMode ? maxPerSideDisplay : maxDisplayWeight}
                                    step="0.5"
                                    allowDecimal
                                    onCommit={(num) =>
                                      isPlatesMode
                                        ? setDropPerSideFromDisplay(num)
                                        : setDropTotalFromDisplay(num)
                                    }
                                    className="flex-1 min-w-0 h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs sm:text-sm font-semibold text-center tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      isPlatesMode
                                        ? setDropPerSideFromDisplay(dropDisplayPerSide + weightStep)
                                        : setDropTotalFromDisplay(dropDisplayWt + weightStep)
                                    }
                                    aria-label={`Increase weight for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                                      className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                                      className="flex-1 min-w-0 h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs sm:text-sm font-semibold text-center tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitDropSeconds(dropSeconds + 60)}
                                      aria-label={`Increase minutes for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                                      className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                                      className="flex-1 min-w-0 h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs sm:text-sm font-semibold text-center tabular-nums"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitDropSeconds(dropSeconds + 5)}
                                      aria-label={`Increase seconds for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                      className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                                    className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                                    className="flex-1 min-w-0 h-9 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs sm:text-sm font-semibold text-center tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateDrop(exIdx, setIdx, dropIdx, {
                                        reps: Math.min(500, drop.reps + 1),
                                      })
                                    }
                                    aria-label={`Increase reps for drop ${dropIdx + 1} of set ${setIdx + 1} of ${ex.name}`}
                                    className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center hover:border-[var(--accent-ink)] cursor-pointer"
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
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Inline Exercise Note (expanded only when requested or non-empty) */}
        {noteExpanded && (
          <div className="pt-1">
            <input
              type="text"
              aria-label={`Notes for ${ex.name}`}
              placeholder="Form cue, seat pin, grip width..."
              value={noteDraft}
              onFocus={() => {
                noteFocusedRef.current = true;
              }}
              onChange={(e) => {
                setNoteDraft(e.target.value);
                onUpdateNotes(exIdx, e.target.value);
              }}
              onBlur={() => {
                noteFocusedRef.current = false;
              }}
              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs placeholder:text-[var(--muted)] focus:border-[var(--accent-ink)] focus:outline-none"
            />
          </div>
        )}

        {/* Clean Card Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)]/70">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAddSet(exIdx)}
              className="h-9 px-3.5 rounded-xl bg-[var(--accent-ink)]/10 text-[var(--accent-ink)] hover:bg-[var(--accent-ink)]/16 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Add set</span>
            </button>
            <button
              type="button"
              onClick={() => onAddDropSet(exIdx)}
              className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CornerDownRight className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.8} />
              <span>Drop set</span>
            </button>
          </div>

          {!noteExpanded && (
            <button
              type="button"
              onClick={() => onExpandNote(ex.exerciseId)}
              className="h-9 px-2.5 rounded-lg text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] transition-colors cursor-pointer"
            >
              + Note
            </button>
          )}
        </div>
      </motion.section>
    );
  }
);

SortableExerciseCard.displayName = 'SortableExerciseCard';
