import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  Check,
  ClipboardList,
  Copy,
  Dumbbell,
  Edit2,
  ExternalLink,
  GripVertical,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useGymData } from '../context/GymDataContext';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';
import {
  INLINE_ALERT_MOTION,
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import type {
  DayKey,
  ExerciseCategory,
  ExerciseItem,
  ExerciseType,
  Unit,
  WeightType,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';
import {
  calculateWorkoutSummary,
  cloneWorkoutExercisesForCopy,
  deriveMuscleGroupLabel,
  displayWeightNumber,
  formatDurationSeconds,
  formatSetSummary,
  formatWeight,
  getCopyablePastWorkouts,
  getExerciseLogMode,
  getLastTimeForExercise,
  getQuickWeightPresets,
  getWeekdayKey,
  getWorkoutDisplayName,
  isGenericWorkoutLabel,
  isSetPR,
  lbsToKg,
  matchesExerciseSearch,
  parseLocalDateKey,
  reorderArray,
} from '../utils/calculations';
import {
  appendNewSession,
  buildWorkoutLogFromSessions,
  getDaySessions,
  getSessionDisplayName,
  MAX_SESSIONS_PER_DAY,
  removeSessionAtIndex,
  updateSessionAtIndex,
} from '../utils/workoutSessions';
import { DateBar } from './DateBar';
import { DayTransitionStage } from './DayTransitionStage';
import { ExerciseImage } from './ExerciseImage';
import { ExerciseReorderList } from './ExerciseReorderList';
import { WorkoutRestTimer, type RestTimerTrigger } from './WorkoutRestTimer';
import { WorkoutSummaryModal } from './WorkoutSummaryModal';
import type { DayDirection } from '../utils/dayTransition';

function formatPastSessionDate(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

interface WorkoutTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (d: string) => void;
}

const QUICK_DURATION_PRESETS = [30, 45, 60, 90, 120, 180];

const EXERCISE_CATEGORIES: ExerciseCategory[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Legs',
  'Core',
  'Cardio',
];

const EXERCISE_TYPES: ExerciseType[] = ['Bodyweight', 'Machine', 'Free weight', 'Cable'];

const WEEKDAY_ORDER: { key: DayKey; short: string }[] = [
  { key: 'mon', short: 'Mon' },
  { key: 'tue', short: 'Tue' },
  { key: 'wed', short: 'Wed' },
  { key: 'thu', short: 'Thu' },
  { key: 'fri', short: 'Fri' },
  { key: 'sat', short: 'Sat' },
  { key: 'sun', short: 'Sun' },
];

function makeSet(ex: {
  id?: string;
  exerciseId?: string;
  name?: string;
  type: ExerciseItem['type'];
  category?: ExerciseItem['category'];
}): WorkoutSet {
  const mode = getExerciseLogMode(ex);
  return {
    id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    weightType: mode === 'weighted' ? 'weight' : 'bodyweight',
    weightKg: mode === 'weighted' ? 10 : 0,
    reps: mode === 'timed' ? 60 : 10,
  };
}

interface DraftNumberInputProps {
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

const DraftNumberInput: React.FC<DraftNumberInputProps> = ({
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

interface SortableExerciseCardProps {
  ex: WorkoutExercise;
  exIdx: number;
  totalCount: number;
  isDragging: boolean;
  onDragHandlePointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  unit: Unit;
  selectedDate: string;
  workouts: Record<string, WorkoutLog>;
  exerciseMap: Map<string, ExerciseItem>;
  noteExpanded: boolean;
  quickWeights: number[];
  prPulseSetId: string | null;
  copyEntranceIndex: number | null;
  onExpandNote: (exerciseId: string) => void;
  onMove: (fromIdx: number, toIdx: number) => void;
  onResetSets: (exIdx: number) => void;
  onRemoveExercise: (exIdx: number) => void;
  onAddSet: (exIdx: number) => void;
  onRepEnter: (exIdx: number, setIdx: number) => void;
  onUpdateSet: (exIdx: number, setIdx: number, patch: Partial<WorkoutSet>) => void;
  onDeleteSet: (exIdx: number, setIdx: number) => void;
  onUpdateNotes: (exIdx: number, notes: string) => void;
  onStartRest: () => void;
}

const SortableExerciseCard: React.FC<SortableExerciseCardProps> = React.memo(({
  ex,
  exIdx,
  totalCount,
  isDragging,
  onDragHandlePointerDown,
  unit,
  selectedDate,
  workouts,
  exerciseMap,
  noteExpanded,
  quickWeights,
  prPulseSetId,
  copyEntranceIndex,
  onExpandNote,
  onMove,
  onResetSets,
  onRemoveExercise,
  onAddSet,
  onRepEnter,
  onUpdateSet,
  onDeleteSet,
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
  const lastTime = getLastTimeForExercise(ex.exerciseId, selectedDate, workouts);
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
      <div className="flex items-start justify-between gap-2">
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
            src={exerciseMap.get(ex.exerciseId)?.imageUrl || ex.imageUrl}
            alt={ex.name}
            size="sm"
          />

          <div className="min-w-0">
            <h2 className="text-base font-semibold truncate">{ex.name}</h2>
            <p className="text-xs text-[var(--muted)] tabular-nums">
              {lastTime
                ? `Last time: ${formatSetSummary(lastTime, unit, logMode)}`
                : `${ex.category} · ${
                    isTimed ? 'Timed' : logMode === 'reps' ? 'Reps-focused' : ex.type
                  }`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {totalCount > 1 && (
            <>
              <button
                type="button"
                disabled={exIdx === 0}
                onClick={() => onMove(exIdx, exIdx - 1)}
                aria-label={`Move ${ex.name} up`}
                title="Move up"
                className="h-9 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
              >
                <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
              <button
                type="button"
                disabled={exIdx === totalCount - 1}
                onClick={() => onMove(exIdx, exIdx + 1)}
                aria-label={`Move ${ex.name} down`}
                title="Move down"
                className="h-9 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
              >
                <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onResetSets(exIdx)}
            aria-label={`Reset sets for ${ex.name}`}
            title="Reset sets"
            className="h-9 px-2 rounded-xl flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span className="hidden sm:inline">Reset</span>
          </button>
          <button
            type="button"
            onClick={() => onRemoveExercise(exIdx)}
            aria-label={`Remove ${ex.name} from workout`}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Sets list */}
      <div className="space-y-3">
        {ex.sets.map((set, setIdx) => {
          const pr = isSetPR(set, ex.exerciseId, selectedDate, workouts);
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
              className={`rounded-xl border p-3 space-y-3 transition-colors duration-300 ${
                isPulsing
                  ? 'border-[#6B7F4E] bg-[#6B7F4E]/5'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              {/* Header line */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-[var(--muted)] tabular-nums">
                    Set {setIdx + 1}
                  </span>
                  <span aria-hidden="true" className="text-[var(--muted)]">
                    ·
                  </span>
                  <span className="font-semibold tabular-nums">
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

                <div className="flex items-center gap-1">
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
                        onClick={() => onUpdateSet(exIdx, setIdx, { reps: Math.max(0, set.reps - 1) })}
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
                        onClick={() => onUpdateSet(exIdx, setIdx, { reps: Math.min(500, set.reps + 1) })}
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
            </div>
          );
        })}
      </div>

      {/* Add set & collapsed Add note */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => onAddSet(exIdx)}
          className="h-10 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
          <span>Add set</span>
        </button>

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
});

SortableExerciseCard.displayName = 'SortableExerciseCard';

export const WorkoutTab: React.FC<WorkoutTabProps> = ({
  selectedDate,
  dateDirection = 0,
  onChangeDate,
}) => {
  const { settings, templates, exercises, workouts, saveWorkout, deleteWorkout, saveExercise } =
    useGymData();

  const unit = settings?.unit ?? 'kg';
  const weekdayKey = getWeekdayKey(selectedDate);
  const template = templates[weekdayKey];
  const currentWorkout = workouts[selectedDate];

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [createExOpen, setCreateExOpen] = useState(false);
  const [newExName, setNewExName] = useState('');
  const [newExCategory, setNewExCategory] = useState<ExerciseCategory>('Chest');
  const [newExType, setNewExType] = useState<ExerciseType>('Machine');
  const [newExMachineName, setNewExMachineName] = useState('');
  const [newExImageUrl, setNewExImageUrl] = useState('');
  const [newExNotes, setNewExNotes] = useState('');
  const [addCreatedToWorkout, setAddCreatedToWorkout] = useState(true);
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [confirmClearDay, setConfirmClearDay] = useState(false);
  const [undoBanner, setUndoBanner] = useState<{
    label: string;
    snapshot: WorkoutLog | null;
  } | null>(null);
  const [prPulseSetId, setPrPulseSetId] = useState<string | null>(null);
  const [sessionToast, setSessionToast] = useState<{
    message: string;
    isPr?: boolean;
    showSummaryAction?: boolean;
  } | null>(null);
  const [pendingRepFocus, setPendingRepFocus] = useState<{
    exIdx: number;
    setIdx: number;
  } | null>(null);
  const [activeSessionIdx, setActiveSessionIdx] = useState(0);
  const [addSessionModalOpen, setAddSessionModalOpen] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [reorderMode, setReorderMode] = useState(false);
  const [copyingSourceDate, setCopyingSourceDate] = useState<string | null>(null);
  const [copiedAnimActive, setCopiedAnimActive] = useState(false);
  const [restTrigger, setRestTrigger] = useState<RestTimerTrigger | null>(null);

  const prPulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const copyAnimTimerRef = useRef<number | null>(null);
  const nextRestTriggerIdRef = useRef<number>(1);
  const selectedDateRef = useRef<string>(selectedDate);
  selectedDateRef.current = selectedDate;

  const daySessions = useMemo(() => getDaySessions(currentWorkout), [currentWorkout]);
  const isMultiSession = daySessions.length > 1;
  const safeSessionIdx =
    daySessions.length > 0 ? Math.min(activeSessionIdx, daySessions.length - 1) : 0;
  const activeSession = daySessions[safeSessionIdx] ?? null;
  const activeExercises = activeSession?.exercises ?? [];

  useEffect(() => {
    if (reorderMode && activeExercises.length <= 1) {
      setReorderMode(false);
    }
  }, [reorderMode, activeExercises.length]);

  const triggerRestTimer = (mode: 'auto' | 'manual', seconds?: number) => {
    setRestTrigger({
      id: nextRestTriggerIdRef.current++,
      mode,
      seconds,
    });
  };

  useEffect(() => {
    return () => {
      if (prPulseTimerRef.current !== null) window.clearTimeout(prPulseTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (copyAnimTimerRef.current !== null) window.clearTimeout(copyAnimTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setExpandedNotes({});
    setUndoBanner(null);
    setPickerOpen(false);
    setPickerQuery('');
    setCreateExOpen(false);
    setAddSessionModalOpen(false);
    setSummaryModalOpen(false);
    setNewSessionName('');
    setReorderMode(false);
    setActiveSessionIdx(0);
    setEditingName(false);
    setNameDraft('');
    setConfirmClearDay(false);
    setPrPulseSetId(null);
    setSessionToast(null);
    setPendingRepFocus(null);
    setCopyingSourceDate(null);
    setCopiedAnimActive(false);
  }, [selectedDate]);

  useEffect(() => {
    if (!pickerOpen && !createExOpen && !addSessionModalOpen && !summaryModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
        setCreateExOpen(false);
        setAddSessionModalOpen(false);
        setSummaryModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, createExOpen, addSessionModalOpen, summaryModalOpen]);

  useEffect(() => {
    if (!pendingRepFocus) return;
    const selector = `[data-rep-focus="${pendingRepFocus.exIdx}:${pendingRepFocus.setIdx}"]`;
    const raf = requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>(selector);
      if (input) {
        input.focus();
        input.select();
        setPendingRepFocus(null);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [pendingRepFocus, activeExercises]);

  const triggerPrPulse = (setId: string) => {
    if (prPulseTimerRef.current !== null) window.clearTimeout(prPulseTimerRef.current);
    setPrPulseSetId(setId);
    prPulseTimerRef.current = window.setTimeout(() => {
      setPrPulseSetId(null);
    }, 1600);
  };

  const showSessionToast = (message: string, isPr = false) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setSessionToast({ message, isPr });
    toastTimerRef.current = window.setTimeout(() => {
      setSessionToast(null);
    }, 4500);
  };

  const quickWeights = useMemo(() => getQuickWeightPresets(unit), [unit]);
  const exerciseMap = useMemo(() => {
    const m = new Map<string, ExerciseItem>();
    for (const ex of exercises) m.set(ex.id, ex);
    return m;
  }, [exercises]);

  const exerciseEntries = useMemo(() => {
    const seen = new Map<string, number>();
    return activeExercises.map((ex) => {
      const count = (seen.get(ex.exerciseId) || 0) + 1;
      seen.set(ex.exerciseId, count);
      const key = `${ex.exerciseId}__${count}`;
      return { key, ex };
    });
  }, [activeExercises]);

  const recentPastWorkouts = useMemo(
    () => getCopyablePastWorkouts(workouts, selectedDate).slice(0, 20),
    [workouts, selectedDate]
  );

  const weeklyPlanTemplates = useMemo(() => {
    return WEEKDAY_ORDER.map((day) => ({
      day,
      template: templates[day.key],
    })).filter(
      (item): item is { day: { key: DayKey; short: string }; template: NonNullable<typeof item.template> } =>
        Boolean(item.template && !item.template.isRest && item.template.exerciseIds.length > 0)
    );
  }, [templates]);

  const selectSession = (idx: number) => {
    setActiveSessionIdx(idx);
    setReorderMode(false);
    setEditingName(false);
    setNameDraft('');
    setPendingRepFocus(null);
  };

  const persistWorkout = async (
    nextExercises: WorkoutExercise[],
    nextStatus: WorkoutLog['status'],
    label: string
  ) => {
    const summary = calculateWorkoutSummary(nextExercises);
    await saveWorkout({
      date: selectedDate,
      status: nextStatus,
      templateLabel: label,
      exercises: nextExercises,
      totalSets: summary.totalSets,
      totalVolumeKg: summary.totalVolumeKg,
    });
  };

  const persistActiveSession = async (
    nextExercises: WorkoutExercise[],
    nextStatus: 'in_progress' | 'done',
    label: string
  ) => {
    if (daySessions.length <= 1) {
      await persistWorkout(nextExercises, nextStatus, label);
      return;
    }
    const updatedSessions = updateSessionAtIndex(daySessions, safeSessionIdx, (sess) => ({
      ...sess,
      label,
      status: nextStatus,
      exercises: nextExercises,
    }));
    const payload = buildWorkoutLogFromSessions(selectedDate, updatedSessions);
    await saveWorkout(payload);
  };

  const copyWorkoutFromPast = async (source: WorkoutLog) => {
    if (copyingSourceDate) return;
    const targetDate = selectedDate;
    setCopyingSourceDate(source.date);
    const cloned = cloneWorkoutExercisesForCopy(source.exercises);
    const copiedName = getWorkoutDisplayName(source);

    // Brief tactile confirmation pulse on the chosen row before morphing into the active workout
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      await new Promise((resolve) => window.setTimeout(resolve, 180));
    }

    // Abort safely if user switched dates while the brief confirmation pulse was running
    if (selectedDateRef.current !== targetDate) {
      setCopyingSourceDate(null);
      return;
    }

    if (copyAnimTimerRef.current !== null) window.clearTimeout(copyAnimTimerRef.current);
    setCopiedAnimActive(true);
    setActiveSessionIdx(0);
    await persistWorkout(cloned, 'in_progress', copiedName);
    setCopyingSourceDate(null);
    setConfirmClearDay(false);
    showSessionToast(
      `Copied "${copiedName}" (${formatPastSessionDate(source.date)}) · tweak sets or add exercises`,
      false
    );
    copyAnimTimerRef.current = window.setTimeout(() => {
      setCopiedAnimActive(false);
    }, 950);
  };

  const startEmpty = async () => {
    setActiveSessionIdx(0);
    await persistWorkout([], 'in_progress', 'Workout');
    setConfirmClearDay(false);
    setPickerOpen(true);
  };

  const openAddSessionModal = () => {
    setNewSessionName('');
    setConfirmClearDay(false);
    setAddSessionModalOpen(true);
  };

  const handleCreateExtraSession = async (options: {
    label?: string;
    exercises?: WorkoutExercise[];
    openPicker?: boolean;
  }) => {
    if (daySessions.length === 0 || daySessions.length >= MAX_SESSIONS_PER_DAY) return;
    const { sessions: nextSessions, newIndex } = appendNewSession(daySessions, {
      label: options.label,
      exercises: options.exercises,
    });
    const payload = buildWorkoutLogFromSessions(selectedDate, nextSessions);
    await saveWorkout(payload);
    setActiveSessionIdx(newIndex);
    setAddSessionModalOpen(false);
    setNewSessionName('');
    setEditingName(false);
    setConfirmClearDay(false);
    if (options.openPicker) {
      setPickerOpen(true);
    }
    const createdLabel = getSessionDisplayName(nextSessions[newIndex], newIndex);
    showSessionToast(`Started Session ${newIndex + 1} · ${createdLabel}`, false);
  };

  const handleCreateSessionFromTemplate = async (dayKey: DayKey) => {
    const tpl = templates[dayKey];
    if (!tpl || tpl.isRest) return;
    const mapped: WorkoutExercise[] = tpl.exerciseIds
      .map((id) => exerciseMap.get(id))
      .filter((ex): ex is ExerciseItem => Boolean(ex))
      .map((ex) => ({
        exerciseId: ex.id,
        name: ex.name,
        category: ex.category,
        type: ex.type,
        imageUrl: ex.imageUrl || '',
        sets: [makeSet(ex)],
      }));
    const customName = newSessionName.trim();
    await handleCreateExtraSession({
      label: customName || tpl.label,
      exercises: mapped,
      openPicker: mapped.length === 0,
    });
  };

  const handleCreateSessionFromPast = async (source: WorkoutLog) => {
    const cloned = cloneWorkoutExercisesForCopy(source.exercises);
    const customName = newSessionName.trim();
    await handleCreateExtraSession({
      label: customName || getWorkoutDisplayName(source),
      exercises: cloned,
      openPicker: false,
    });
  };

  const handleRemoveActiveSession = async () => {
    if (!currentWorkout || !activeSession || daySessions.length <= 1) return;
    const removedName = getSessionDisplayName(activeSession, safeSessionIdx);
    setConfirmClearDay(false);
    setEditingName(false);
    setUndoBanner({
      label: `Removed Session ${safeSessionIdx + 1} (${removedName})`,
      snapshot: currentWorkout,
    });
    const { sessions: remaining, nextActiveIndex } = removeSessionAtIndex(
      daySessions,
      safeSessionIdx
    );
    const payload = buildWorkoutLogFromSessions(selectedDate, remaining);
    await saveWorkout(payload);
    setActiveSessionIdx(nextActiveIndex);
  };

  const startEditingName = () => {
    if (!currentWorkout || !activeSession) return;
    setNameDraft(
      isMultiSession
        ? getSessionDisplayName(activeSession, safeSessionIdx)
        : getWorkoutDisplayName(currentWorkout)
    );
    setEditingName(true);
  };

  const handleSaveWorkoutName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorkout || !activeSession) return;
    const trimmed = nameDraft.trim().slice(0, 120);
    const nextLabel =
      trimmed ||
      (activeExercises.length > 0
        ? deriveMuscleGroupLabel(activeExercises)
        : `Session ${safeSessionIdx + 1}`);
    await persistActiveSession(activeExercises, activeSession.status, nextLabel);
    setEditingName(false);
    showSessionToast(
      isMultiSession
        ? `Renamed Session ${safeSessionIdx + 1} to "${nextLabel}"`
        : `Renamed workout to "${nextLabel}"`,
      false
    );
  };

  const markStatus = async (status: 'rest' | 'skipped') => {
    setConfirmClearDay(false);
    setActiveSessionIdx(0);
    await persistWorkout(
      currentWorkout?.exercises ?? [],
      status,
      status === 'rest' ? 'Rest' : 'Skipped'
    );
  };

  const addExerciseToSession = async (ex: Omit<ExerciseItem, 'uid'>) => {
    const next: WorkoutExercise[] = [
      ...activeExercises,
      {
        exerciseId: ex.id,
        name: ex.name,
        category: ex.category,
        type: ex.type,
        imageUrl: ex.imageUrl || '',
        sets: [makeSet(ex)],
      },
    ];
    const currentLabel = activeSession?.label ?? currentWorkout?.templateLabel ?? '';
    const isAutoLabel =
      !currentLabel ||
      isGenericWorkoutLabel(currentLabel) ||
      /^session\s*\d+$/i.test(currentLabel.trim());
    const resolvedLabel = !isAutoLabel ? currentLabel : deriveMuscleGroupLabel(next);
    await persistActiveSession(
      next,
      activeSession?.status === 'done' ? 'done' : 'in_progress',
      resolvedLabel
    );
    setPickerOpen(false);
    setPickerQuery('');
  };

  const openCreateExerciseModal = (prefillName = '', defaultAddToWorkout?: boolean) => {
    const hasActiveWorkout = Boolean(
      currentWorkout && currentWorkout.status !== 'rest' && currentWorkout.status !== 'skipped'
    );
    setNewExName(prefillName);
    setNewExCategory('Chest');
    setNewExType('Machine');
    setNewExMachineName('');
    setNewExImageUrl('');
    setNewExNotes('');
    setAddCreatedToWorkout(defaultAddToWorkout ?? (hasActiveWorkout || pickerOpen));
    setPickerOpen(false);
    setCreateExOpen(true);
  };

  const handleSaveCustomExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newExName.trim();
    if (!trimmedName) return;

    const id = `custom_${trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 40)}_${Date.now().toString(36)}`;

    const createdExercise: Omit<ExerciseItem, 'uid'> = {
      id,
      name: trimmedName,
      category: newExCategory,
      type: newExType,
      machineName: newExMachineName.trim(),
      imageUrl: newExImageUrl.trim(),
      notes: newExNotes.trim(),
      isCustom: true,
      hidden: false,
    };

    await saveExercise(createdExercise);
    setCreateExOpen(false);

    if (addCreatedToWorkout) {
      await addExerciseToSession(createdExercise);
      showSessionToast(`Created "${trimmedName}" and added to workout`, false);
    } else {
      showSessionToast(`Created "${trimmedName}" in your exercise library`, false);
    }
  };

  const findImageUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
    `${newExName.trim() || 'gym'} machine`
  )}`;

  const handleCommitReorderEntries = async (
    nextEntries: Array<{ key: string; ex: WorkoutExercise }>
  ) => {
    if (!currentWorkout || !activeSession) return;
    const nextExercises = nextEntries.map((entry) => entry.ex);
    if (nextExercises.length === activeExercises.length) {
      await persistActiveSession(nextExercises, activeSession.status, activeSession.label);
    }
  };

  const handleMoveExercise = async (fromIdx: number, toIdx: number) => {
    if (!currentWorkout || !activeSession) return;
    const nextExercises = reorderArray(activeExercises, fromIdx, toIdx);
    await persistActiveSession(nextExercises, activeSession.status, activeSession.label);
  };

  const removeExerciseFromSession = async (index: number) => {
    if (!currentWorkout || !activeSession) return;
    const removed = activeExercises[index];
    setUndoBanner({
      label: `Removed ${removed?.name || 'exercise'}`,
      snapshot: currentWorkout,
    });
    const next = activeExercises.filter((_, i) => i !== index);
    await persistActiveSession(next, activeSession.status, activeSession.label);
  };

  const resetExerciseSets = async (exIdx: number) => {
    if (!currentWorkout || !activeSession) return;
    const target = activeExercises[exIdx];
    setUndoBanner({
      label: `Reset sets for ${target?.name || 'exercise'}`,
      snapshot: currentWorkout,
    });
    const next = activeExercises.map((ex, i) =>
      i === exIdx ? { ...ex, sets: [makeSet(ex)] } : ex
    );
    await persistActiveSession(next, activeSession.status, activeSession.label);
  };

  const addSetToExercise = async (exIdx: number) => {
    if (!currentWorkout || !activeSession) return;
    const next = activeExercises.map((ex, i) => {
      if (i !== exIdx) return ex;
      const prev = ex.sets[ex.sets.length - 1];
      const newSet: WorkoutSet = prev
        ? {
            ...prev,
            id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          }
        : makeSet(ex);
      return { ...ex, sets: [...ex.sets, newSet] };
    });
    await persistActiveSession(next, activeSession.status, activeSession.label);
    triggerRestTimer('auto');
  };

  const handleRepEnter = async (exIdx: number, setIdx: number) => {
    const ex = activeExercises[exIdx];
    if (!ex) return;
    if (setIdx + 1 < ex.sets.length) {
      triggerRestTimer('auto');
      requestAnimationFrame(() => {
        const nextInput = document.querySelector<HTMLInputElement>(
          `[data-rep-focus="${exIdx}:${setIdx + 1}"]`
        );
        if (nextInput) {
          nextInput.focus();
          nextInput.select();
        }
      });
    } else {
      setPendingRepFocus({ exIdx, setIdx: ex.sets.length });
      await addSetToExercise(exIdx);
    }
  };

  const updateSet = async (exIdx: number, setIdx: number, patch: Partial<WorkoutSet>) => {
    if (!currentWorkout || !activeSession) return;
    const targetEx = activeExercises[exIdx];
    const oldSet = targetEx?.sets[setIdx];
    const nextSet = oldSet ? { ...oldSet, ...patch } : null;
    if (targetEx && oldSet && nextSet) {
      const wasPr = isSetPR(oldSet, targetEx.exerciseId, selectedDate, workouts);
      const nowPr = isSetPR(nextSet, targetEx.exerciseId, selectedDate, workouts);
      if (!wasPr && nowPr) {
        triggerPrPulse(nextSet.id);
        showSessionToast(
          `New PR on ${targetEx.name} · ${formatSetSummary(nextSet, unit, getExerciseLogMode(targetEx))}`,
          true
        );
      }
    }
    const next = activeExercises.map((ex, i) => {
      if (i !== exIdx) return ex;
      return {
        ...ex,
        sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, ...patch } : s)),
      };
    });
    await persistActiveSession(next, activeSession.status, activeSession.label);
  };

  const deleteSet = async (exIdx: number, setIdx: number) => {
    if (!currentWorkout || !activeSession) return;
    const targetEx = activeExercises[exIdx];
    setUndoBanner({
      label: `Deleted set ${setIdx + 1} of ${targetEx?.name || 'exercise'}`,
      snapshot: currentWorkout,
    });
    const next = activeExercises.map((ex, i) => {
      if (i !== exIdx) return ex;
      return { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) };
    });
    await persistActiveSession(next, activeSession.status, activeSession.label);
  };

  const handleDeleteWorkout = async () => {
    if (!currentWorkout) return;
    setConfirmClearDay(false);
    setEditingName(false);
    setActiveSessionIdx(0);
    setUndoBanner({
      label: 'Cleared all workouts for this day',
      snapshot: currentWorkout,
    });
    await deleteWorkout(selectedDate);
  };

  const handleUndo = async () => {
    if (!undoBanner) return;
    const snap = undoBanner.snapshot;
    setUndoBanner(null);
    if (snap) {
      await saveWorkout({
        date: snap.date,
        status: snap.status,
        templateLabel: snap.templateLabel,
        exercises: snap.exercises,
        totalSets: snap.totalSets,
        totalVolumeKg: snap.totalVolumeKg,
        ...(snap.sessions && snap.sessions.length > 1 ? { sessions: snap.sessions } : {}),
      });
    }
  };

  const updateExerciseNotes = async (exIdx: number, notes: string) => {
    if (!currentWorkout || !activeSession) return;
    const next = activeExercises.map((ex, i) =>
      i === exIdx ? { ...ex, notes: notes.slice(0, 500) } : ex
    );
    await persistActiveSession(next, activeSession.status, activeSession.label);
  };

  const finishWorkout = async () => {
    if (!currentWorkout || !activeSession) return;
    const prCount = activeExercises.filter((ex) =>
      ex.sets.some((s) => isSetPR(s, ex.exerciseId, selectedDate, workouts))
    ).length;
    await persistActiveSession(activeExercises, 'done', activeSession.label);
    const prefix = isMultiSession ? `Session ${safeSessionIdx + 1} saved` : 'Session saved';
    const message =
      prCount > 0 ? `${prefix} · ${prCount} new ${prCount === 1 ? 'PR' : 'PRs'}` : prefix;
    setSessionToast({
      message,
      isPr: prCount > 0,
      showSummaryAction: activeExercises.length > 0,
    });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setSessionToast(null), 5000);
  };

  const filteredPickerExercises = useMemo(() => {
    return exercises
      .filter((e) => !e.hidden)
      .filter((e) => matchesExerciseSearch(e, pickerQuery))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [exercises, pickerQuery]);

  return (
    <div className="space-y-6">
      <DateBar selectedDate={selectedDate} onChangeDate={onChangeDate} />

      <DayTransitionStage dateKey={selectedDate} direction={dateDirection} className="space-y-6">
      <AnimatePresence>
        {undoBanner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            role="status"
            className="surface-card border border-[var(--accent-ink)] px-4 py-3 flex items-center justify-between gap-3 text-xs"
          >
            <span>{undoBanner.label}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                className="h-8 px-3 rounded-lg accent-fill text-[var(--accent-fg)] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                <span>Undo</span>
              </button>
              <button
                type="button"
                onClick={() => setUndoBanner(null)}
                aria-label="Dismiss undo notice"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {sessionToast && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.18 }}
            role="status"
            className={`surface-card px-4 py-3 flex items-center justify-between gap-3 text-xs border ${
              sessionToast.isPr ? 'border-[#6B7F4E] bg-[#6B7F4E]/10' : 'border-[var(--accent-ink)]'
            }`}
          >
            <div className="flex items-center gap-2 font-medium min-w-0">
              {sessionToast.isPr ? (
                <Award className="w-4 h-4 text-[#6B7F4E] shrink-0" strokeWidth={1.8} />
              ) : (
                <Check className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.8} />
              )}
              <span className="truncate">{sessionToast.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {sessionToast.showSummaryAction && activeExercises.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSummaryModalOpen(true);
                    setSessionToast(null);
                  }}
                  className="h-8 px-3 rounded-lg accent-fill text-[var(--accent-fg)] font-medium inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90 cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5" strokeWidth={1.8} />
                  <span>Summary</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSessionToast(null)}
                aria-label="Dismiss session notification"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Empty / Not Started / Rest / Skipped state vs Active / Done Workout */}
      {!currentWorkout || currentWorkout.status === 'rest' || currentWorkout.status === 'skipped' ? (
        <motion.div
          key="workout-empty"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card border border-[var(--border)] p-6 space-y-5"
        >
          <div className="space-y-1">
            <div className="text-xs text-[var(--muted)]">
              {currentWorkout?.status === 'rest'
                ? 'Marked as Rest'
                : currentWorkout?.status === 'skipped'
                ? 'Marked as Skipped'
                : 'No workout logged yet'}
            </div>
            <h1 className="text-xl font-semibold tracking-tight">
              {currentWorkout?.status === 'rest'
                ? 'Rest Day'
                : currentWorkout?.status === 'skipped'
                ? 'Skipped'
                : template?.isRest
                ? 'Rest Day'
                : 'Start a workout'}
            </h1>
          </div>

          <div
            className={`grid grid-cols-2 gap-2.5 ${
              currentWorkout ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
            }`}
          >
            <button
              type="button"
              onClick={startEmpty}
              className="group h-12 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] hover:bg-[var(--surface)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Dumbbell
                className="w-4 h-4 shrink-0 text-[var(--muted)] group-hover:text-[var(--accent-ink)] transition-colors"
                strokeWidth={1.7}
              />
              <span className="truncate">Empty workout</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateExerciseModal('', false)}
              className="group h-12 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] hover:bg-[var(--surface)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus
                className="w-4 h-4 shrink-0 text-[var(--muted)] group-hover:text-[var(--accent-ink)] transition-colors"
                strokeWidth={1.7}
              />
              <span className="truncate">New exercise</span>
            </button>
            <button
              type="button"
              onClick={() => markStatus('rest')}
              className={`group h-12 px-3.5 rounded-xl border bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] hover:bg-[var(--surface)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                currentWorkout?.status === 'rest'
                  ? 'border-[var(--accent-ink)] bg-[var(--surface)]'
                  : 'border-[var(--border)]'
              }`}
            >
              <Moon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  currentWorkout?.status === 'rest'
                    ? 'text-[var(--accent-ink)]'
                    : 'text-[var(--muted)] group-hover:text-[var(--accent-ink)]'
                }`}
                strokeWidth={1.7}
              />
              <span className="truncate">Mark rest</span>
            </button>
            <button
              type="button"
              onClick={() => markStatus('skipped')}
              className={`group h-12 px-3.5 rounded-xl border bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] hover:bg-[var(--surface)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                currentWorkout?.status === 'skipped'
                  ? 'border-[var(--accent-ink)] bg-[var(--surface)]'
                  : 'border-[var(--border)]'
              }`}
            >
              <SkipForward
                className={`w-4 h-4 shrink-0 transition-colors ${
                  currentWorkout?.status === 'skipped'
                    ? 'text-[var(--accent-ink)]'
                    : 'text-[var(--muted)] group-hover:text-[var(--accent-ink)]'
                }`}
                strokeWidth={1.7}
              />
              <span className="truncate">Mark skipped</span>
            </button>
            {currentWorkout && (
              <button
                type="button"
                onClick={handleDeleteWorkout}
                className="col-span-2 sm:col-span-1 h-12 px-3.5 rounded-xl border border-[#B5523B]/35 bg-[var(--bg)] text-sm font-medium text-[#B5523B] hover:bg-[#B5523B]/10 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span className="truncate">Clear day</span>
              </button>
            )}
          </div>

          {/* Copy from any recent past workout */}
          {recentPastWorkouts.length > 0 && (
            <div className="pt-4 border-t border-[var(--border)] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span className="font-medium">Copy a past workout</span>
                <span className="tabular-nums">{recentPastWorkouts.length} recent</span>
              </div>
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 max-h-72 overflow-y-auto overscroll-contain">
                {recentPastWorkouts.map((past) => {
                  const pastName = getWorkoutDisplayName(past);
                  const isCopyingThis = copyingSourceDate === past.date;
                  return (
                    <motion.button
                      key={past.date}
                      type="button"
                      disabled={Boolean(copyingSourceDate)}
                      whileTap={{ scale: 0.99 }}
                      animate={isCopyingThis ? { scale: 1.006 } : { scale: 1 }}
                      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      onClick={() => copyWorkoutFromPast(past)}
                      className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer first:rounded-t-xl last:rounded-b-xl ${
                        isCopyingThis
                          ? 'bg-[var(--surface)] ring-1 ring-inset ring-[var(--accent-ink)]'
                          : 'hover:bg-[var(--surface)]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold text-[var(--text)] truncate">
                          {pastName}
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                          {formatPastSessionDate(past.date)}
                        </div>
                      </div>
                      <motion.span
                        animate={isCopyingThis ? { scale: [0.88, 1.06, 1] } : { scale: 1 }}
                        transition={{ duration: 0.22 }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-ink)] shrink-0"
                      >
                        {isCopyingThis ? (
                          <>
                            <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                            <span>Copying...</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.7} />
                            <span>Copy</span>
                          </>
                        )}
                      </motion.span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}
        </motion.div>
      ) : (
        /* Active / Done Workout */
        <motion.div
          key="workout-active"
          initial={copiedAnimActive ? { opacity: 0, y: 12 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-5"
        >
          {/* Multi-Session Switcher Bar (only shown when 2+ sessions exist on this date) */}
          {isMultiSession && (
            <div className="surface-card border border-[var(--border)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Workout sessions for this day"
                  className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0"
                >
                  {daySessions.map((sess, idx) => {
                    const isSelected = idx === safeSessionIdx;
                    const displayName = getSessionDisplayName(sess, idx);
                    const defaultLabel = `Session ${idx + 1}`;
                    const showSubtitle =
                      displayName.toLowerCase() !== defaultLabel.toLowerCase();
                    return (
                      <button
                        key={sess.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => selectSession(idx)}
                        className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 max-w-full transition-colors cursor-pointer ${
                          isSelected
                            ? 'accent-fill border-transparent text-[var(--accent-fg)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                        }`}
                      >
                        <span className="shrink-0">{defaultLabel}</span>
                        {showSubtitle && (
                          <span
                            className={`truncate max-w-[140px] ${
                              isSelected ? 'opacity-85' : 'text-[var(--muted)]'
                            }`}
                          >
                            · {displayName}
                          </span>
                        )}
                        {sess.status === 'done' && (
                          <Check
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isSelected ? 'text-[var(--accent-fg)]' : 'text-[#6B7F4E]'
                            }`}
                            strokeWidth={2.2}
                            aria-label="Completed"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                {daySessions.length < MAX_SESSIONS_PER_DAY && (
                  <button
                    type="button"
                    onClick={openAddSessionModal}
                    aria-label="Add another workout session"
                    className="h-9 px-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                    <span>Add</span>
                  </button>
                )}
              </div>

              <div className="text-[11px] text-[var(--muted)] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-medium text-[var(--text)]">Day total</span>
                <span aria-hidden="true">·</span>
                <span>
                  {daySessions.length} sessions (
                  {daySessions.filter((s) => s.status === 'done').length} done)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentWorkout.totalSets}{' '}
                  {currentWorkout.totalSets === 1 ? 'set' : 'sets'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatWeight(currentWorkout.totalVolumeKg, unit)}</span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
                {isMultiSession && (
                  <>
                    <span className="font-medium text-[var(--accent-ink)]">
                      Session {safeSessionIdx + 1} of {daySessions.length}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>
                  {activeSession?.status === 'done' ? 'Completed' : 'In progress'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {activeExercises.length}{' '}
                  {activeExercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
                  {activeSession?.totalSets ?? 0}{' '}
                  {(activeSession?.totalSets ?? 0) === 1 ? 'set' : 'sets'} ·{' '}
                  {formatWeight(activeSession?.totalVolumeKg ?? 0, unit)}
                </span>
              </div>

              {editingName ? (
                <form
                  onSubmit={handleSaveWorkoutName}
                  className="mt-1.5 flex flex-wrap items-center gap-2 max-w-md"
                >
                  <input
                    type="text"
                    aria-label={isMultiSession ? 'Session name' : 'Workout name'}
                    autoFocus
                    maxLength={120}
                    placeholder="e.g. Chest & Arms, Evening Cardio, Pull Day"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditingName(false);
                      }
                    }}
                    className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-[var(--accent-ink)] bg-[var(--surface)] text-sm font-semibold"
                  />
                  <button
                    type="submit"
                    className="h-10 px-3.5 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="mt-0.5 flex items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-tight truncate">
                    {activeSession
                      ? isMultiSession
                        ? getSessionDisplayName(activeSession, safeSessionIdx)
                        : getWorkoutDisplayName(currentWorkout)
                      : getWorkoutDisplayName(currentWorkout)}
                  </h1>
                  <button
                    type="button"
                    onClick={startEditingName}
                    aria-label={isMultiSession ? 'Edit session name' : 'Edit workout name'}
                    title={isMultiSession ? 'Edit session name' : 'Edit workout name'}
                    className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Edit name</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isMultiSession ? (
                <button
                  type="button"
                  onClick={openAddSessionModal}
                  aria-label="Add 2nd session"
                  className="h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.8} />
                  <span>2nd session</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRemoveActiveSession}
                  aria-label={`Remove Session ${safeSessionIdx + 1}`}
                  className="h-10 px-3.5 rounded-xl border border-[#B5523B]/35 bg-[var(--surface)] text-xs font-medium text-[#B5523B] hover:bg-[#B5523B]/10 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  <span>Remove session</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmClearDay((v) => !v)}
                aria-label="Clear all workouts for this day"
                className="h-10 px-3.5 rounded-xl border border-[#B5523B]/35 bg-[var(--surface)] text-xs font-medium text-[#B5523B] hover:bg-[#B5523B]/10 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                <span>Clear day</span>
              </button>
              {activeExercises.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSummaryModalOpen(true)}
                  aria-label="View workout summary"
                  className={`h-10 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    activeSession?.status === 'done'
                      ? 'accent-fill text-[var(--accent-fg)] hover:opacity-90'
                      : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                  }`}
                >
                  <ClipboardList
                    className={`w-3.5 h-3.5 shrink-0 ${
                      activeSession?.status === 'done' ? '' : 'text-[var(--accent-ink)]'
                    }`}
                    strokeWidth={1.8}
                  />
                  <span>Summary</span>
                </button>
              )}
              {activeSession?.status !== 'done' ? (
                <button
                  type="button"
                  onClick={finishWorkout}
                  className="h-10 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-90 cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={1.8} />
                  <span>{isMultiSession ? 'Finish session' : 'Finish workout'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    activeSession &&
                    persistActiveSession(activeExercises, 'in_progress', activeSession.label)
                  }
                  className="h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium whitespace-nowrap hover:border-[var(--accent-ink)] transition-colors cursor-pointer"
                >
                  Reopen
                </button>
              )}
            </div>
          </div>

          {/* Minimal Workout Rest Timer */}
          <WorkoutRestTimer trigger={restTrigger} />

          <AnimatePresence>
            {confirmClearDay && (
              <motion.div
                {...INLINE_ALERT_MOTION}
                style={MODAL_CARD_STYLE}
                role="alertdialog"
                aria-label="Confirm clear day"
                className="surface-card border border-[#B5523B]/50 bg-[#B5523B]/5 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <span className="font-medium text-[var(--text)]">
                  {isMultiSession
                    ? `Delete all ${daySessions.length} sessions and clear this day's workouts?`
                    : "Delete all exercises and clear this day's workout?"}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDeleteWorkout}
                    className="h-8 px-3.5 rounded-lg bg-[#B5523B] text-white font-medium inline-flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                    <span>Yes, clear day</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDay(false)}
                    className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {activeExercises.length === 0 ? (
            <div className="surface-card border border-[var(--border)] p-8 text-center space-y-3">
              <p className="text-sm font-medium">
                {isMultiSession
                  ? `No exercises added to Session ${safeSessionIdx + 1} yet`
                  : 'No exercises added yet'}
              </p>
              <div className="grid grid-cols-2 max-w-sm mx-auto gap-2.5">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Dumbbell className="w-4 h-4 text-[var(--muted)]" strokeWidth={1.7} />
                  <span>Add exercise</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateExerciseModal('', true)}
                  className="h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[var(--muted)]" strokeWidth={1.7} />
                  <span>New exercise</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {activeExercises.length > 1 && (
                <div className="flex items-center justify-between gap-2 px-1">
                  <p className="text-[11px] text-[var(--muted)]">
                    {reorderMode
                      ? 'Drag any row or use arrows to reorder — saves automatically.'
                      : 'Drag the grip handle or tap Reorder for a compact list.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReorderMode((prev) => !prev)}
                    aria-pressed={reorderMode}
                    aria-label={reorderMode ? 'Finish reordering exercises' : 'Reorder exercises'}
                    className={`h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                      reorderMode
                        ? 'accent-fill border-transparent text-[var(--accent-fg)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                    }`}
                  >
                    {reorderMode ? (
                      <>
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Done</span>
                      </>
                    ) : (
                      <>
                        <ArrowUpDown className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.7} />
                        <span>Reorder</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <ExerciseReorderList
                key={`${activeSession?.id || 'single'}_${reorderMode ? 'compact' : 'full'}`}
                items={exerciseEntries}
                getKey={(entry) => entry.key}
                onCommitOrder={handleCommitReorderEntries}
                className={reorderMode ? 'space-y-2' : 'space-y-4'}
                renderItem={(entry, { index: idx, total, isDragging, onDragHandlePointerDown }) =>
                  reorderMode ? (
                    <div
                      data-reorder-row={entry.ex.exerciseId}
                      onPointerDown={onDragHandlePointerDown}
                      className={`surface-card border px-3 py-2.5 flex items-center justify-between gap-3 select-none touch-none cursor-grab active:cursor-grabbing transition-[border-color,box-shadow] duration-150 ${
                        isDragging
                          ? 'border-[var(--accent-ink)] shadow-xl ring-1 ring-[var(--accent-ink)]/30 bg-[var(--surface)]'
                          : 'border-[var(--border)] hover:border-[var(--accent-ink)]/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          aria-hidden="true"
                          className="h-8 w-6 rounded-lg flex items-center justify-center text-[var(--muted)] shrink-0"
                        >
                          <GripVertical className="w-4 h-4" strokeWidth={1.8} />
                        </span>
                        <span className="h-6 w-6 rounded-md bg-[var(--bg)] border border-[var(--border)] text-[11px] font-semibold tabular-nums flex items-center justify-center text-[var(--muted)] shrink-0">
                          {idx + 1}
                        </span>
                        <ExerciseImage
                          src={exerciseMap.get(entry.ex.exerciseId)?.imageUrl || entry.ex.imageUrl}
                          alt={entry.ex.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{entry.ex.name}</div>
                          <div className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                            {entry.ex.category} · {entry.ex.sets.length}{' '}
                            {entry.ex.sets.length === 1 ? 'set' : 'sets'}
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveExercise(idx, idx - 1)}
                          aria-label={`Move ${entry.ex.name} up`}
                          title="Move up"
                          className="h-9 w-9 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
                        >
                          <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === total - 1}
                          onClick={() => handleMoveExercise(idx, idx + 1)}
                          aria-label={`Move ${entry.ex.name} down`}
                          title="Move down"
                          className="h-9 w-9 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
                        >
                          <ArrowDown className="w-4 h-4" strokeWidth={1.8} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <SortableExerciseCard
                      ex={entry.ex}
                      exIdx={idx}
                      totalCount={total}
                      isDragging={isDragging}
                      onDragHandlePointerDown={onDragHandlePointerDown}
                      unit={unit}
                      selectedDate={selectedDate}
                      workouts={workouts}
                      exerciseMap={exerciseMap}
                      noteExpanded={Boolean(
                        expandedNotes[entry.ex.exerciseId] || entry.ex.notes
                      )}
                      quickWeights={quickWeights}
                      prPulseSetId={prPulseSetId}
                      copyEntranceIndex={copiedAnimActive ? idx : null}
                      onExpandNote={(exerciseId) =>
                        setExpandedNotes((prev) => ({ ...prev, [exerciseId]: true }))
                      }
                      onMove={handleMoveExercise}
                      onResetSets={resetExerciseSets}
                      onRemoveExercise={removeExerciseFromSession}
                      onAddSet={addSetToExercise}
                      onRepEnter={handleRepEnter}
                      onUpdateSet={updateSet}
                      onDeleteSet={deleteSet}
                      onUpdateNotes={updateExerciseNotes}
                      onStartRest={() => triggerRestTimer('manual')}
                    />
                  )
                }
              />

              <div className="grid grid-cols-2 max-w-sm gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Dumbbell className="w-4 h-4 text-[var(--muted)]" strokeWidth={1.7} />
                  <span>Add exercise</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateExerciseModal('', true)}
                  className="h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[var(--muted)]" strokeWidth={1.7} />
                  <span>New exercise</span>
                </button>
              </div>
            </div>
          )}

          {/* Session actions footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => markStatus('rest')}
                className="h-9 px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)] transition-colors cursor-pointer"
              >
                Mark as Rest
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => markStatus('skipped')}
                className="h-9 px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)] transition-colors cursor-pointer"
              >
                Mark as Skipped
              </motion.button>
            </div>
            {activeExercises.length > 0 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setSummaryModalOpen(true)}
                className="h-9 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <ClipboardList className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.8} />
                <span>Workout summary</span>
              </motion.button>
            )}
          </div>
        </motion.div>
      )}
      </DayTransitionStage>

      {/* Exercise Picker Modal */}
      <ModalPortal>
        <AnimatePresence>
          {pickerOpen && (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={() => setPickerOpen(false)}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                className="w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
              >
                <InteractiveTiltCard
                  size="medium"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Add exercise to workout"
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 max-h-[85vh] flex flex-col shadow-xl"
                >
                  <div className="relative z-10 flex flex-col min-h-0 flex-1 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">Add exercise</h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openCreateExerciseModal(pickerQuery.trim(), true)}
                  className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--accent-ink)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                  <span>New custom</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  aria-label="Close picker"
                  className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.6}
              />
              <input
                type="search"
                aria-label="Search exercises to add"
                placeholder="Search exercises..."
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl">
              {filteredPickerExercises.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm font-medium">No exercises match &ldquo;{pickerQuery.trim()}&rdquo;</p>
                  <button
                    type="button"
                    onClick={() => openCreateExerciseModal(pickerQuery.trim(), true)}
                    className="h-9 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                    <span>
                      Create &ldquo;{pickerQuery.trim() || 'custom exercise'}&rdquo;
                    </span>
                  </button>
                </div>
              ) : (
                filteredPickerExercises.map((ex) => {
                  const mode = getExerciseLogMode(ex);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => addExerciseToSession(ex)}
                      className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-[var(--bg)] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{ex.name}</div>
                        <div className="text-xs text-[var(--muted)] truncate">
                          {ex.category} ·{' '}
                          {mode === 'timed' ? 'Timed' : mode === 'reps' ? 'Reps-focused' : ex.type}
                          {ex.machineName ? ` · ${ex.machineName}` : ''}
                        </div>
                      </div>
                      <Plus className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.6} />
                    </button>
                  );
                })
              )}
            </div>
                  </div>
                </InteractiveTiltCard>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Create Custom Exercise Modal */}
      <ModalPortal>
        <AnimatePresence>
          {createExOpen && (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={() => setCreateExOpen(false)}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                className="w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
              >
                <InteractiveTiltCard
                  as="form"
                  size="medium"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Create custom exercise"
                  onSubmit={handleSaveCustomExercise}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] max-h-[90vh] flex flex-col shadow-xl"
                >
                  <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">Create custom exercise</h3>
                <button
                  type="button"
                  onClick={() => setCreateExOpen(false)}
                  aria-label="Close custom exercise form"
                  className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="custom-ex-name" className="block text-xs font-medium mb-1">
                    Name
                  </label>
                  <input
                    id="custom-ex-name"
                    type="text"
                    required
                    autoFocus
                    value={newExName}
                    onChange={(e) => setNewExName(e.target.value)}
                    placeholder="e.g. Chest Fly Machine"
                    className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="custom-ex-cat" className="block text-xs font-medium mb-1">
                      Category
                    </label>
                    <select
                      id="custom-ex-cat"
                      value={newExCategory}
                      onChange={(e) => setNewExCategory(e.target.value as ExerciseCategory)}
                      className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    >
                      {EXERCISE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="custom-ex-type" className="block text-xs font-medium mb-1">
                      Type
                    </label>
                    <select
                      id="custom-ex-type"
                      value={newExType}
                      onChange={(e) => setNewExType(e.target.value as ExerciseType)}
                      className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                    >
                      {EXERCISE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="custom-ex-machine" className="block text-xs font-medium mb-1">
                    Machine name (optional)
                  </label>
                  <input
                    id="custom-ex-machine"
                    type="text"
                    value={newExMachineName}
                    onChange={(e) => setNewExMachineName(e.target.value)}
                    placeholder="e.g. Life Fitness Pec Deck"
                    className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="custom-ex-img" className="text-xs font-medium">
                      Image link (optional URL)
                    </label>
                    <a
                      href={findImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-ink)] hover:underline"
                    >
                      <span>Find image</span>
                      <ExternalLink className="w-3 h-3" strokeWidth={1.6} />
                    </a>
                  </div>
                  <input
                    id="custom-ex-img"
                    type="url"
                    value={newExImageUrl}
                    onChange={(e) => setNewExImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="custom-ex-notes" className="block text-xs font-medium mb-1">
                    Notes (optional)
                  </label>
                  <textarea
                    id="custom-ex-notes"
                    rows={2}
                    value={newExNotes}
                    onChange={(e) => setNewExNotes(e.target.value)}
                    placeholder="Seat height, cues..."
                    className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                </div>

                <label className="flex items-center gap-2.5 pt-1 text-xs font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={addCreatedToWorkout}
                    onChange={(e) => setAddCreatedToWorkout(e.target.checked)}
                    className="h-4 w-4 rounded accent-[var(--accent-ink)] cursor-pointer"
                  />
                  <span>Also add to this day&apos;s workout</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateExOpen(false)}
                  className="h-11 px-4 rounded-xl border border-[var(--border)] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium cursor-pointer"
                >
                  Save exercise
                </button>
              </div>
                  </div>
                </InteractiveTiltCard>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Add Another Workout Session Modal */}
      <ModalPortal>
        <AnimatePresence>
          {addSessionModalOpen && (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={() => setAddSessionModalOpen(false)}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                className="w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
              >
                <InteractiveTiltCard
                  size="medium"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Add another workout session"
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] max-h-[88vh] flex flex-col shadow-xl"
                >
                  <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold">
                    Add Session {daySessions.length + 1}
                  </h3>
                  <p className="text-xs text-[var(--muted)]">
                    Log another workout on this same day (up to {MAX_SESSIONS_PER_DAY}/day).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddSessionModalOpen(false)}
                  aria-label="Close add session dialog"
                  className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-session-name"
                  className="block text-xs font-medium text-[var(--muted)]"
                >
                  Session name (optional)
                </label>
                <input
                  id="new-session-name"
                  type="text"
                  autoFocus
                  maxLength={120}
                  value={newSessionName}
                  onChange={(e) => setNewSessionName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCreateExtraSession({
                        label: newSessionName.trim() || undefined,
                        exercises: [],
                        openPicker: true,
                      });
                    }
                  }}
                  placeholder="e.g. Evening Cardio, Arms, Core"
                  className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  void handleCreateExtraSession({
                    label: newSessionName.trim() || undefined,
                    exercises: [],
                    openPicker: true,
                  })
                }
                className="w-full h-11 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
              >
                <Dumbbell className="w-4 h-4" strokeWidth={1.7} />
                <span>Start empty session</span>
              </button>

              {weeklyPlanTemplates.length > 0 && (
                <div className="pt-3 border-t border-[var(--border)] space-y-2">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    Start from weekly plan
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {weeklyPlanTemplates.map(({ day, template: tpl }) => (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => void handleCreateSessionFromTemplate(day.key)}
                        className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                      >
                        {day.short} · {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {recentPastWorkouts.length > 0 && (
                <div className="pt-3 border-t border-[var(--border)] space-y-2">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    Copy a past workout
                  </div>
                  <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 max-h-48 overflow-y-auto overscroll-contain">
                    {recentPastWorkouts.slice(0, 8).map((past) => {
                      const pastName = getWorkoutDisplayName(past);
                      return (
                        <button
                          key={past.date}
                          type="button"
                          onClick={() => void handleCreateSessionFromPast(past)}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface)] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--text)] truncate">
                              {pastName}
                            </div>
                            <div className="text-[11px] text-[var(--muted)]">
                              {formatPastSessionDate(past.date)}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-ink)] shrink-0">
                            <Copy className="w-3 h-3" strokeWidth={1.7} />
                            <span>Copy</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
                  </div>
                </InteractiveTiltCard>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Workout Summary Modal */}
      {currentWorkout && activeSession && (
        <WorkoutSummaryModal
          open={summaryModalOpen}
          onClose={() => setSummaryModalOpen(false)}
          dateKey={selectedDate}
          workoutTitle={
            isMultiSession
              ? getSessionDisplayName(activeSession, safeSessionIdx)
              : getWorkoutDisplayName(currentWorkout)
          }
          status={activeSession.status}
          exercises={activeExercises}
          unit={unit}
          allSessions={isMultiSession ? daySessions : undefined}
          activeSessionIndex={safeSessionIdx}
        />
      )}
    </div>
  );
};
