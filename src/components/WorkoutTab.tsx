/**
 * @file src/components/WorkoutTab.tsx
 * Largest feature tab (lazy-loaded): manages active day workouts, multi-session support, persistent workout session timer, template edits, library search, paste-plan import, exercise swap/reorder, rest timer, and summary modal.
 *
 * Links:
 * - Imports: src/components/DateBar.tsx, src/components/DayTransitionStage.tsx, src/components/ExerciseImage.tsx, src/components/ExerciseReorderList.tsx, src/components/HighlightText.tsx, src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/components/PastePlanModal.tsx (+14 more)
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Loaded dynamically by AuthGateAndShell. Writes through GymDataContext debounced saveWorkout.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  Award,
  Check,
  ClipboardList,
  ClipboardPaste,
  Clock,
  Copy,
  Dumbbell,
  Edit2,
  ExternalLink,
  Flame,
  GripVertical,
  Moon,
  Plus,
  RotateCcw,
  Search,
  SkipForward,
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
  WeightInputMode,
  WorkoutDrop,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';
import {
  buildPriorExerciseIndex,
  calculateWorkoutSummary,
  cloneWorkoutExercisesForCopy,
  computeSuggestedDropWeightKg,
  deriveMuscleGroupLabel,
  formatSetSummary,
  getCopyablePastWorkouts,
  getExerciseLogMode,
  getQuickWeightPresets,
  getWeekdayKey,
  getWorkoutDisplayName,
  isGenericWorkoutLabel,
  isSetPRFromIndex,
  MAX_DROPS_PER_SET,
  parseLocalDateKey,
  reorderArray,
  searchExercises,
  toLocalDateKey,
  type PriorExerciseStats,
} from '../utils/calculations';
import { formatSummaryVolume } from '../utils/workoutSummary';
import { calculateGymStreakStats } from '../utils/streakStats';
import {
  clearSessionTimer,
  computeSessionElapsedMs,
  ensureSessionTimerStarted,
  formatElapsedDuration,
  freezeSessionTimer,
  readSessionTimerRecord,
} from '../utils/sessionTimer';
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
import { HighlightText } from './HighlightText';
import { ExerciseReorderList } from './ExerciseReorderList';
import { SortableExerciseCard } from './WorkoutExerciseCard';
import { WorkoutRestTimer, type RestTimerTrigger } from './WorkoutRestTimer';
import { WorkoutSummaryModal } from './WorkoutSummaryModal';
import { PastePlanModal } from './PastePlanModal';
import type { DayDirection } from '../utils/dayTransition';
import {
  DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  INSERT_EXERCISE_AFTER_EVENT,
  type InsertExerciseAfterDetail,
  computeExerciseScrollTop,
  insertExerciseAfterIndex,
} from '../utils/exerciseNavigation';
import { buildSwappedWorkoutExercise, swapExerciseAtIndex } from '../utils/exerciseSwap';
import {
  computeSuggestedDropPerSideKg,
  computeTotalKgFromPerSide,
  convertExerciseWeightInputMode,
  getEffectivePerSideKg,
  getExerciseWeightInputMode,
  setExerciseBarWeightKg,
} from '../utils/weightLoading';

function formatPastSessionDate(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

interface WorkoutTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (d: string) => void;
}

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

function makeDropFromStage(
  stage: Pick<WorkoutSet, 'weightType' | 'weightKg' | 'reps' | 'loadMode' | 'perSideKg' | 'barWeightKg'>,
  unit: 'kg' | 'lbs',
  isTimed: boolean,
  exerciseWeightMode: WeightInputMode = 'total'
): WorkoutDrop {
  const isPlates = stage.loadMode === 'plates' || exerciseWeightMode === 'plates';
  if (isPlates && stage.weightType !== 'bodyweight') {
    const prevSideKg = getEffectivePerSideKg(stage);
    const barKg = stage.barWeightKg || 0;
    const nextSideKg = computeSuggestedDropPerSideKg(prevSideKg, unit);
    return {
      id: `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      weightType: stage.weightType,
      loadMode: 'plates',
      perSideKg: nextSideKg,
      ...(barKg > 0 ? { barWeightKg: barKg } : {}),
      weightKg: computeTotalKgFromPerSide(nextSideKg, barKg),
      reps: stage.reps > 0 ? stage.reps : isTimed ? 45 : 10,
    };
  }
  return {
    id: `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    weightType: stage.weightType,
    weightKg: computeSuggestedDropWeightKg(stage.weightKg, unit),
    reps: stage.reps > 0 ? stage.reps : isTimed ? 45 : 10,
  };
}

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
  const [insertAfterTarget, setInsertAfterTarget] = useState<{
    index: number;
    name: string;
  } | null>(null);
  const [swapTarget, setSwapTarget] = useState<{
    index: number;
    exerciseId: string;
    name: string;
    category: ExerciseCategory;
  } | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerCategory, setPickerCategory] = useState<ExerciseCategory | 'All'>('All');
  const [pickerHighlightIdx, setPickerHighlightIdx] = useState(0);
  const pickerSearchRef = useRef<HTMLInputElement>(null);
  const pickerItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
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
  const [pastePlanOpen, setPastePlanOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [reorderMode, setReorderMode] = useState(false);
  const [copyingSourceDate, setCopyingSourceDate] = useState<string | null>(null);
  const [copiedAnimActive, setCopiedAnimActive] = useState(false);
  const [restTrigger, setRestTrigger] = useState<RestTimerTrigger | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  const prPulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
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
  const restWeekdays = useMemo(
    () =>
      Object.values(templates)
        .filter((t) => t.isRest)
        .map((t) => t.id),
    [templates]
  );
  const weeklyTargetDays = Math.max(1, 7 - restWeekdays.length);

  const streakStats = useMemo(
    () =>
      calculateGymStreakStats(workouts, toLocalDateKey(), {
        restWeekdays,
        weeklyTargetDays,
      }),
    [workouts, restWeekdays, weeklyTargetDays]
  );

  // Persistent local session elapsed stopwatch (survives reloads, reopens, and single -> multi-session upgrades)
  useEffect(() => {
    if (!activeSession) {
      setElapsedMs(0);
      return;
    }
    const sessionId = activeSession.id;
    const status = activeSession.status;

    const getStorage = () => {
      try {
        return window.localStorage;
      } catch {
        return null;
      }
    };

    const syncElapsed = () => {
      const storage = getStorage();
      if (!storage) return;
      const now = Date.now();
      let record = readSessionTimerRecord(storage, selectedDate, sessionId, safeSessionIdx, now);
      if (status === 'in_progress') {
        record = ensureSessionTimerStarted(storage, selectedDate, sessionId, safeSessionIdx, now);
      } else if (status === 'done' && record && record.stoppedAtMs === undefined) {
        record = freezeSessionTimer(storage, selectedDate, sessionId, safeSessionIdx, now);
      }
      setElapsedMs(computeSessionElapsedMs(record, status, now));
    };

    syncElapsed();
    if (status !== 'in_progress') return;

    const intervalId = window.setInterval(syncElapsed, 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncElapsed();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', syncElapsed);
    window.addEventListener('focus', syncElapsed);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', syncElapsed);
      window.removeEventListener('focus', syncElapsed);
    };
  }, [selectedDate, activeSession?.id, activeSession?.status, safeSessionIdx]);

  // Auto-dismiss undo banner after 4 seconds
  useEffect(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (!undoBanner) return;
    undoTimerRef.current = window.setTimeout(() => {
      setUndoBanner(null);
    }, 4000);
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, [undoBanner]);

  // Ref-cached prior-workout index: edits to selectedDate never rebuild the prior index
  const priorIndexCacheRef = useRef<{
    dateKey: string;
    priorEntries: Array<[string, WorkoutLog]>;
    index: Map<string, PriorExerciseStats>;
  } | null>(null);

  const priorExerciseIndex = useMemo(() => {
    const prev = priorIndexCacheRef.current;
    if (prev && prev.dateKey === selectedDate) {
      let priorCount = 0;
      for (const key in workouts) {
        if (key < selectedDate) priorCount += 1;
      }
      if (priorCount === prev.priorEntries.length) {
        let same = true;
        for (const [k, w] of prev.priorEntries) {
          if (workouts[k] !== w) {
            same = false;
            break;
          }
        }
        if (same) return prev.index;
      }
    }

    const priorEntries: Array<[string, WorkoutLog]> = [];
    for (const key in workouts) {
      if (key < selectedDate) {
        priorEntries.push([key, workouts[key]]);
      }
    }
    const index = buildPriorExerciseIndex(workouts, selectedDate);
    priorIndexCacheRef.current = { dateKey: selectedDate, priorEntries, index };
    return index;
  }, [workouts, selectedDate]);

  // Keep latest values in refs so memoized exercise card callbacks stay referentially stable
  const currentWorkoutRef = useRef(currentWorkout);
  currentWorkoutRef.current = currentWorkout;
  const daySessionsRef = useRef(daySessions);
  daySessionsRef.current = daySessions;
  const safeSessionIdxRef = useRef(safeSessionIdx);
  safeSessionIdxRef.current = safeSessionIdx;
  const activeSessionRef = useRef(activeSession);
  activeSessionRef.current = activeSession;
  const activeExercisesRef = useRef(activeExercises);
  activeExercisesRef.current = activeExercises;
  const unitRef = useRef(unit);
  unitRef.current = unit;
  const priorExerciseIndexRef = useRef(priorExerciseIndex);
  priorExerciseIndexRef.current = priorExerciseIndex;

  useEffect(() => {
    if (reorderMode && activeExercises.length <= 1) {
      setReorderMode(false);
    }
  }, [reorderMode, activeExercises.length]);

  const triggerRestTimer = useCallback((mode: 'auto' | 'manual', seconds?: number) => {
    setRestTrigger({
      id: nextRestTriggerIdRef.current++,
      mode,
      seconds,
    });
  }, []);

  useEffect(() => {
    return () => {
      if (prPulseTimerRef.current !== null) window.clearTimeout(prPulseTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      if (copyAnimTimerRef.current !== null) window.clearTimeout(copyAnimTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setExpandedNotes({});
    setUndoBanner(null);
    setPickerOpen(false);
    setInsertAfterTarget(null);
    setSwapTarget(null);
    setPickerQuery('');
    setCreateExOpen(false);
    setAddSessionModalOpen(false);
    setSummaryModalOpen(false);
    setPastePlanOpen(false);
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
    setRestTrigger(null);
  }, [selectedDate]);

  useEffect(() => {
    if (
      !pickerOpen &&
      !createExOpen &&
      !addSessionModalOpen &&
      !summaryModalOpen &&
      !pastePlanOpen
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPickerOpen(false);
        setInsertAfterTarget(null);
        setSwapTarget(null);
        setCreateExOpen(false);
        setAddSessionModalOpen(false);
        setSummaryModalOpen(false);
        setPastePlanOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickerOpen, createExOpen, addSessionModalOpen, summaryModalOpen, pastePlanOpen]);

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

  const triggerPrPulse = useCallback((setId: string) => {
    if (prPulseTimerRef.current !== null) window.clearTimeout(prPulseTimerRef.current);
    setPrPulseSetId(setId);
    prPulseTimerRef.current = window.setTimeout(() => {
      setPrPulseSetId(null);
    }, 1600);
  }, []);

  const showSessionToast = useCallback((message: string, isPr = false) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setSessionToast({ message, isPr });
    toastTimerRef.current = window.setTimeout(() => {
      setSessionToast(null);
    }, 4500);
  }, []);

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

  const todayTemplateExercises = useMemo(() => {
    if (!template || template.isRest || !Array.isArray(template.exerciseIds)) return [];
    return template.exerciseIds
      .map((id) => exerciseMap.get(id))
      .filter((ex): ex is ExerciseItem => Boolean(ex && !ex.hidden));
  }, [template, exerciseMap]);

  const activePrCount = useMemo(() => {
    if (!currentWorkout || currentWorkout.status === 'rest' || currentWorkout.status === 'skipped') {
      return 0;
    }
    return activeExercises.filter((ex) => {
      const priorStats = priorExerciseIndex.get(ex.exerciseId);
      const isTimed = getExerciseLogMode(ex) === 'timed';
      return ex.sets.some((s) => isSetPRFromIndex(s, priorStats, currentWorkout.status, isTimed));
    }).length;
  }, [activeExercises, priorExerciseIndex, currentWorkout]);

  const selectSession = (idx: number) => {
    setActiveSessionIdx(idx);
    setReorderMode(false);
    setEditingName(false);
    setNameDraft('');
    setPendingRepFocus(null);
    setSwapTarget(null);
    setInsertAfterTarget(null);
  };

  const persistWorkout = useCallback(
    async (
      nextExercises: WorkoutExercise[],
      nextStatus: WorkoutLog['status'],
      label: string
    ) => {
      const summary = calculateWorkoutSummary(nextExercises);
      await saveWorkout({
        date: selectedDateRef.current,
        status: nextStatus,
        templateLabel: label,
        exercises: nextExercises,
        totalSets: summary.totalSets,
        totalVolumeKg: summary.totalVolumeKg,
      });
    },
    [saveWorkout]
  );

  const persistActiveSession = useCallback(
    async (
      nextExercises: WorkoutExercise[],
      nextStatus: 'in_progress' | 'done',
      label: string
    ) => {
      const sessions = daySessionsRef.current;
      if (sessions.length <= 1) {
        await persistWorkout(nextExercises, nextStatus, label);
        return;
      }
      const updatedSessions = updateSessionAtIndex(sessions, safeSessionIdxRef.current, (sess) => ({
        ...sess,
        label,
        status: nextStatus,
        exercises: nextExercises,
      }));
      const payload = buildWorkoutLogFromSessions(selectedDateRef.current, updatedSessions);
      await saveWorkout(payload);
    },
    [persistWorkout, saveWorkout]
  );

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
    setSwapTarget(null);
    setInsertAfterTarget(null);
    setPickerCategory('All');
    setPickerOpen(true);
  };

  const startTodaySplit = async () => {
    if (!template || template.isRest || todayTemplateExercises.length === 0) {
      await startEmpty();
      return;
    }
    const mapped: WorkoutExercise[] = todayTemplateExercises.map((ex) =>
      buildSwappedWorkoutExercise(ex, priorExerciseIndexRef.current.get(ex.id))
    );
    setActiveSessionIdx(0);
    setConfirmClearDay(false);
    await persistWorkout(mapped, 'in_progress', template.label || deriveMuscleGroupLabel(mapped));
    showSessionToast(
      `Loaded ${template.label} · ${mapped.length} ${mapped.length === 1 ? 'exercise' : 'exercises'}`,
      false
    );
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
      setSwapTarget(null);
      setInsertAfterTarget(null);
      setPickerCategory('All');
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
    try {
      clearSessionTimer(window.localStorage, selectedDate, activeSession.id, safeSessionIdx);
    } catch {
      // ignore storage errors
    }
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

  const focusExerciseCardAtIndex = useCallback(
    (targetIndex: number, scrollIntoView: boolean) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-exercise-card]'));
          const targetEl = cards[targetIndex];
          if (!targetEl) return;
          const rect = targetEl.getBoundingClientRect();
          const outOfView = rect.top < 64 || rect.top > window.innerHeight - 160;
          if (scrollIntoView || outOfView) {
            const prefersReduced =
              typeof window !== 'undefined' &&
              window.matchMedia &&
              window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const top = computeExerciseScrollTop(
              window.scrollY,
              rect.top,
              DEFAULT_EXERCISE_SCROLL_OFFSET_PX
            );
            window.scrollTo({ top, behavior: prefersReduced ? 'auto' : 'smooth' });
          }
          targetEl.classList.remove('wa-exercise-focus-pulse');
          window.requestAnimationFrame(() => {
            targetEl.classList.add('wa-exercise-focus-pulse');
            window.setTimeout(() => {
              targetEl.classList.remove('wa-exercise-focus-pulse');
            }, 820);
          });
        });
      });
    },
    []
  );

  const closePicker = useCallback(() => {
    setPickerOpen(false);
    setInsertAfterTarget(null);
    setSwapTarget(null);
  }, []);

  const openAddPicker = useCallback(() => {
    setSwapTarget(null);
    setInsertAfterTarget(null);
    setPickerCategory('All');
    setPickerOpen(true);
  }, []);

  const openSwapPicker = useCallback((exIdx: number) => {
    const target = activeExercisesRef.current[exIdx];
    if (!target) return;
    setInsertAfterTarget(null);
    setSwapTarget({
      index: exIdx,
      exerciseId: target.exerciseId,
      name: target.name,
      category: target.category,
    });
    setPickerQuery('');
    setPickerCategory(target.category);
    setPickerOpen(true);
  }, []);

  useEffect(() => {
    const onInsertAfter = (evt: Event) => {
      const customEvt = evt as CustomEvent<InsertExerciseAfterDetail>;
      const detail = customEvt.detail;
      const list = activeExercisesRef.current;
      setSwapTarget(null);
      setPickerCategory('All');
      if (
        detail &&
        typeof detail.afterIndex === 'number' &&
        detail.afterIndex >= 0 &&
        detail.afterIndex < list.length
      ) {
        const matchedName = list[detail.afterIndex]?.name || detail.afterName || `Exercise ${detail.afterIndex + 1}`;
        setInsertAfterTarget({ index: detail.afterIndex, name: matchedName });
      } else {
        setInsertAfterTarget(null);
      }
      setPickerOpen(true);
    };
    window.addEventListener(INSERT_EXERCISE_AFTER_EVENT, onInsertAfter);
    return () => window.removeEventListener(INSERT_EXERCISE_AFTER_EVENT, onInsertAfter);
  }, []);

  const addExerciseToSession = async (ex: Omit<ExerciseItem, 'uid'>) => {
    const newEntry: WorkoutExercise = buildSwappedWorkoutExercise(
      ex,
      priorExerciseIndexRef.current.get(ex.id)
    );
    const afterIdx = insertAfterTarget?.index ?? null;
    const { items: next, insertedIndex } = insertExerciseAfterIndex(
      activeExercisesRef.current,
      newEntry,
      afterIdx
    );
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
    setInsertAfterTarget(null);
    setSwapTarget(null);
    if (afterIdx !== null) {
      focusExerciseCardAtIndex(insertedIndex, true);
    }
  };

  const swapExerciseInSession = async (
    swapIndex: number,
    replacement: Omit<ExerciseItem, 'uid'>
  ) => {
    const workoutSnap = currentWorkoutRef.current;
    const sess = activeSessionRef.current;
    const list = activeExercisesRef.current;
    if (!workoutSnap || !sess) {
      closePicker();
      return;
    }

    const existing = list[swapIndex];
    if (!existing || existing.exerciseId === replacement.id) {
      closePicker();
      return;
    }

    const replacementEntry = buildSwappedWorkoutExercise(
      replacement,
      priorExerciseIndexRef.current.get(replacement.id)
    );
    const { items: next, swapped, previous } = swapExerciseAtIndex(
      list,
      swapIndex,
      replacementEntry
    );
    if (!swapped || !previous) {
      closePicker();
      return;
    }

    const currentLabel = sess.label || workoutSnap.templateLabel || '';
    const isAutoLabel =
      !currentLabel ||
      isGenericWorkoutLabel(currentLabel) ||
      /^session\s*\d+$/i.test(currentLabel.trim());
    const resolvedLabel = !isAutoLabel ? currentLabel : deriveMuscleGroupLabel(next);

    setUndoBanner({
      label: `Swapped ${previous.name} → ${replacement.name}`,
      snapshot: workoutSnap,
    });
    await persistActiveSession(
      next,
      sess.status === 'done' ? 'done' : 'in_progress',
      resolvedLabel
    );
    setPickerOpen(false);
    setPickerQuery('');
    setInsertAfterTarget(null);
    setSwapTarget(null);
    focusExerciseCardAtIndex(swapIndex, false);
  };

  const commitPickedExercise = async (ex: Omit<ExerciseItem, 'uid'>) => {
    if (swapTarget) {
      await swapExerciseInSession(swapTarget.index, ex);
      return;
    }
    await addExerciseToSession(ex);
  };

  const openCreateExerciseModal = (prefillName = '', defaultAddToWorkout?: boolean) => {
    const hasActiveWorkout = Boolean(
      currentWorkout && currentWorkout.status !== 'rest' && currentWorkout.status !== 'skipped'
    );
    setNewExName(prefillName);
    setNewExCategory(swapTarget?.category ?? 'Chest');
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
      if (swapTarget) {
        await swapExerciseInSession(swapTarget.index, createdExercise);
      } else {
        await addExerciseToSession(createdExercise);
        showSessionToast(`Created "${trimmedName}" and added to workout`, false);
      }
    } else {
      setSwapTarget(null);
      setInsertAfterTarget(null);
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

  const handleExpandNote = useCallback((exerciseId: string) => {
    setExpandedNotes((prev) => ({ ...prev, [exerciseId]: true }));
  }, []);

  const handleStartManualRest = useCallback(() => {
    triggerRestTimer('manual');
  }, [triggerRestTimer]);

  const handleMoveExercise = useCallback(
    async (fromIdx: number, toIdx: number) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const nextExercises = reorderArray(activeExercisesRef.current, fromIdx, toIdx);
      await persistActiveSession(nextExercises, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const removeExerciseFromSession = useCallback(
    async (index: number) => {
      const workoutSnap = currentWorkoutRef.current;
      const sess = activeSessionRef.current;
      if (!workoutSnap || !sess) return;
      const exercisesList = activeExercisesRef.current;
      const removed = exercisesList[index];
      setUndoBanner({
        label: `Removed ${removed?.name || 'exercise'}`,
        snapshot: workoutSnap,
      });
      const next = exercisesList.filter((_, i) => i !== index);
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const resetExerciseSets = useCallback(
    async (exIdx: number) => {
      const workoutSnap = currentWorkoutRef.current;
      const sess = activeSessionRef.current;
      if (!workoutSnap || !sess) return;
      const exercisesList = activeExercisesRef.current;
      const target = exercisesList[exIdx];
      setUndoBanner({
        label: `Reset sets for ${target?.name || 'exercise'}`,
        snapshot: workoutSnap,
      });
      const next = exercisesList.map((ex, i) => {
        if (i !== exIdx) return ex;
        const base = makeSet(ex);
        const mode = getExerciseWeightInputMode(ex);
        if (mode === 'plates' && base.weightType !== 'bodyweight') {
          return {
            ...ex,
            weightInputMode: 'plates' as const,
            sets: [{ ...base, loadMode: 'plates' as const, perSideKg: 5, weightKg: 10 }],
          };
        }
        return { ...ex, sets: [base] };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const handleChangeWeightMode = useCallback(
    async (exIdx: number, nextMode: WeightInputMode) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const next = activeExercisesRef.current.map((ex, i) =>
        i === exIdx ? convertExerciseWeightInputMode(ex, nextMode) : ex
      );
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const handleChangeBarWeight = useCallback(
    async (exIdx: number, barWeightKg: number) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const next = activeExercisesRef.current.map((ex, i) =>
        i === exIdx ? setExerciseBarWeightKg(ex, barWeightKg) : ex
      );
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const addSetToExercise = useCallback(
    async (exIdx: number) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const next = activeExercisesRef.current.map((ex, i) => {
        if (i !== exIdx) return ex;
        const prev = ex.sets[ex.sets.length - 1];
        const mode = getExerciseWeightInputMode(ex);
        const newSet: WorkoutSet = prev
          ? {
              id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              weightType: prev.weightType,
              weightKg: prev.weightKg,
              reps: prev.reps,
              ...(prev.loadMode
                ? { loadMode: prev.loadMode }
                : mode === 'plates' && prev.weightType !== 'bodyweight'
                ? { loadMode: 'plates' as const }
                : {}),
              ...(prev.perSideKg !== undefined ? { perSideKg: prev.perSideKg } : {}),
              ...(prev.barWeightKg !== undefined && prev.barWeightKg > 0
                ? { barWeightKg: prev.barWeightKg }
                : {}),
            }
          : mode === 'plates'
          ? {
              ...makeSet(ex),
              loadMode: 'plates' as const,
              perSideKg: 5,
              weightKg: 10,
            }
          : makeSet(ex);
        return { ...ex, sets: [...ex.sets, newSet] };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const addDropSetToExercise = useCallback(
    async (exIdx: number) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const currentUnit = unitRef.current;
      const next = activeExercisesRef.current.map((ex, i) => {
        if (i !== exIdx) return ex;
        const isTimed = getExerciseLogMode(ex) === 'timed';
        const mode = getExerciseWeightInputMode(ex);
        const prev = ex.sets[ex.sets.length - 1];
        const baseSet: WorkoutSet = prev
          ? {
              id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
              weightType: prev.weightType,
              weightKg: prev.weightKg,
              reps: prev.reps,
              ...(prev.loadMode
                ? { loadMode: prev.loadMode }
                : mode === 'plates' && prev.weightType !== 'bodyweight'
                ? { loadMode: 'plates' as const }
                : {}),
              ...(prev.perSideKg !== undefined ? { perSideKg: prev.perSideKg } : {}),
              ...(prev.barWeightKg !== undefined && prev.barWeightKg > 0
                ? { barWeightKg: prev.barWeightKg }
                : {}),
            }
          : makeSet(ex);
        const dropSet: WorkoutSet = {
          ...baseSet,
          drops: [makeDropFromStage(baseSet, currentUnit, isTimed, mode)],
        };
        return { ...ex, sets: [...ex.sets, dropSet] };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const handleRepEnter = useCallback(
    async (exIdx: number, setIdx: number) => {
      const ex = activeExercisesRef.current[exIdx];
      if (!ex) return;
      if (setIdx + 1 < ex.sets.length) {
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
    },
    [addSetToExercise]
  );

  const updateSet = useCallback(
    async (exIdx: number, setIdx: number, patch: Partial<WorkoutSet>) => {
      const workoutSnap = currentWorkoutRef.current;
      const sess = activeSessionRef.current;
      if (!workoutSnap || !sess) return;
      const exercisesList = activeExercisesRef.current;
      const targetEx = exercisesList[exIdx];
      const oldSet = targetEx?.sets[setIdx];
      const nextSet = oldSet ? { ...oldSet, ...patch } : null;
      if (targetEx && oldSet && nextSet) {
        const priorStats = priorExerciseIndexRef.current.get(targetEx.exerciseId);
        const logMode = getExerciseLogMode(targetEx);
        const isTimed = logMode === 'timed';
        const wasPr = isSetPRFromIndex(oldSet, priorStats, workoutSnap.status, isTimed);
        const nowPr = isSetPRFromIndex(nextSet, priorStats, workoutSnap.status, isTimed);
        if (!wasPr && nowPr) {
          triggerPrPulse(nextSet.id);
          showSessionToast(
            `New PR on ${targetEx.name} · ${formatSetSummary(
              nextSet,
              unitRef.current,
              logMode
            )}`,
            true
          );
        }
      }
      const next = exercisesList.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, ...patch } : s)),
        };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession, showSessionToast, triggerPrPulse]
  );

  const deleteSet = useCallback(
    async (exIdx: number, setIdx: number) => {
      const workoutSnap = currentWorkoutRef.current;
      const sess = activeSessionRef.current;
      if (!workoutSnap || !sess) return;
      const exercisesList = activeExercisesRef.current;
      const targetEx = exercisesList[exIdx];
      setUndoBanner({
        label: `Deleted set ${setIdx + 1} of ${targetEx?.name || 'exercise'}`,
        snapshot: workoutSnap,
      });
      const next = exercisesList.map((ex, i) => {
        if (i !== exIdx) return ex;
        return { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const addDropToSet = useCallback(
    async (exIdx: number, setIdx: number) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const currentUnit = unitRef.current;
      const next = activeExercisesRef.current.map((ex, i) => {
        if (i !== exIdx) return ex;
        const isTimed = getExerciseLogMode(ex) === 'timed';
        const mode = getExerciseWeightInputMode(ex);
        return {
          ...ex,
          sets: ex.sets.map((s, j) => {
            if (j !== setIdx) return s;
            const existingDrops = Array.isArray(s.drops) ? s.drops : [];
            if (existingDrops.length >= MAX_DROPS_PER_SET) return s;
            const prevStage =
              existingDrops.length > 0 ? existingDrops[existingDrops.length - 1] : s;
            const newDrop = makeDropFromStage(prevStage, currentUnit, isTimed, mode);
            return { ...s, drops: [...existingDrops, newDrop] };
          }),
        };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const updateDropInSet = useCallback(
    async (exIdx: number, setIdx: number, dropIdx: number, patch: Partial<WorkoutDrop>) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const next = activeExercisesRef.current.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => {
            if (j !== setIdx || !Array.isArray(s.drops)) return s;
            return {
              ...s,
              drops: s.drops.map((d, k) => (k === dropIdx ? { ...d, ...patch } : d)),
            };
          }),
        };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const deleteDropFromSet = useCallback(
    async (exIdx: number, setIdx: number, dropIdx: number) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const next = activeExercisesRef.current.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => {
            if (j !== setIdx || !Array.isArray(s.drops)) return s;
            const remaining = s.drops.filter((_, k) => k !== dropIdx);
            if (remaining.length === 0) {
              const { drops: _removed, ...rest } = s;
              return rest;
            }
            return { ...s, drops: remaining };
          }),
        };
      });
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const handleDeleteWorkout = async () => {
    if (!currentWorkout) return;
    setConfirmClearDay(false);
    setEditingName(false);
    setActiveSessionIdx(0);
    setUndoBanner({
      label: 'Cleared all workouts for this day',
      snapshot: currentWorkout,
    });
    try {
      daySessions.forEach((s, idx) => {
        clearSessionTimer(window.localStorage, selectedDate, s.id, idx);
      });
    } catch {
      // ignore storage errors
    }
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

  const updateExerciseNotes = useCallback(
    async (exIdx: number, notes: string) => {
      const sess = activeSessionRef.current;
      if (!currentWorkoutRef.current || !sess) return;
      const next = activeExercisesRef.current.map((ex, i) =>
        i === exIdx ? { ...ex, notes: notes.slice(0, 500) } : ex
      );
      await persistActiveSession(next, sess.status, sess.label);
    },
    [persistActiveSession]
  );

  const handleImportParsedPlan = useCallback(
    async (imported: WorkoutExercise[], mode: 'replace' | 'append') => {
      if (imported.length === 0) return;

      // Promote newly parsed custom exercises (plan_*) into the user's Exercise Library
      const existingIds = new Set(exercises.map((e) => e.id));
      const existingNames = new Set(exercises.map((e) => e.name.trim().toLowerCase()));
      const seenNew = new Set<string>();
      for (const ex of imported) {
        const lowerName = ex.name.trim().toLowerCase();
        if (
          ex.exerciseId.startsWith('plan_') &&
          !existingIds.has(ex.exerciseId) &&
          !existingNames.has(lowerName) &&
          !seenNew.has(ex.exerciseId)
        ) {
          seenNew.add(ex.exerciseId);
          existingIds.add(ex.exerciseId);
          existingNames.add(lowerName);
          await saveExercise({
            id: ex.exerciseId,
            name: ex.name.trim().slice(0, 120),
            category: ex.category,
            type: ex.type,
            ...(ex.weightInputMode ? { weightInputMode: ex.weightInputMode } : {}),
            isCustom: true,
            hidden: false,
          });
        }
      }

      const cur = currentWorkoutRef.current;
      const sess = activeSessionRef.current;
      if (!cur || cur.status === 'rest' || cur.status === 'skipped' || !sess) {
        setActiveSessionIdx(0);
        await persistWorkout(imported, 'in_progress', 'Planned Workout');
      } else {
        const nextExercises =
          mode === 'replace' ? imported : [...activeExercisesRef.current, ...imported];
        await persistActiveSession(nextExercises, sess.status, sess.label);
      }
      setConfirmClearDay(false);
      setPastePlanOpen(false);
      showSessionToast(
        `Imported ${imported.length} ${imported.length === 1 ? 'exercise' : 'exercises'} from plan`,
        false
      );
    },
    [exercises, persistActiveSession, persistWorkout, saveExercise, showSessionToast]
  );

  const finishWorkout = async () => {
    if (!currentWorkout || !activeSession) return;
    try {
      freezeSessionTimer(window.localStorage, selectedDate, activeSession.id, safeSessionIdx, Date.now());
    } catch {
      // ignore storage errors
    }
    const prCount = activeExercises.filter((ex) => {
      const priorStats = priorExerciseIndex.get(ex.exerciseId);
      const isTimed = getExerciseLogMode(ex) === 'timed';
      return ex.sets.some((s) => isSetPRFromIndex(s, priorStats, currentWorkout.status, isTimed));
    }).length;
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

  useEffect(() => {
    if (pickerOpen) {
      const raf = window.requestAnimationFrame(() => {
        pickerSearchRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setPickerQuery('');
    setPickerCategory('All');
    setPickerHighlightIdx(0);
  }, [pickerOpen]);

  const visiblePickerExercises = useMemo(
    () => exercises.filter((e) => !e.hidden),
    [exercises]
  );

  const pickerCategories = useMemo(() => {
    const order: ExerciseCategory[] = [
      'Chest',
      'Back',
      'Shoulders',
      'Legs',
      'Biceps',
      'Triceps',
      'Forearms',
      'Core',
      'Cardio',
    ];
    const present = new Set(visiblePickerExercises.map((e) => e.category));
    return order.filter((c) => present.has(c));
  }, [visiblePickerExercises]);

  const filteredPickerExercises = useMemo(() => {
    const scoped =
      pickerCategory === 'All'
        ? visiblePickerExercises
        : visiblePickerExercises.filter((e) => e.category === pickerCategory);
    return searchExercises(scoped, pickerQuery);
  }, [visiblePickerExercises, pickerCategory, pickerQuery]);

  const activeSessionExerciseIds = useMemo(
    () => new Set(activeExercises.map((e) => e.exerciseId)),
    [activeExercises]
  );

  useEffect(() => {
    if (swapTarget) {
      const firstSwapIdx = filteredPickerExercises.findIndex(
        (ex) => ex.id !== swapTarget.exerciseId
      );
      setPickerHighlightIdx(firstSwapIdx >= 0 ? firstSwapIdx : 0);
    } else {
      setPickerHighlightIdx(0);
    }
  }, [pickerQuery, pickerCategory, swapTarget, filteredPickerExercises]);

  useEffect(() => {
    if (!pickerOpen) return;
    const el = pickerItemRefs.current[pickerHighlightIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [pickerHighlightIdx, pickerOpen]);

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
          className="space-y-6"
        >
          {/* Focal Start Card */}
          <section className="surface-card border border-[var(--border)] p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--muted)]">
                {currentWorkout?.status === 'rest'
                  ? 'Marked as Rest'
                  : currentWorkout?.status === 'skipped'
                  ? 'Marked as Skipped'
                  : template?.isRest
                  ? 'Scheduled rest day'
                  : 'Ready to train'}
              </div>
              <h1 className="text-2xl font-semibold tracking-tight">
                {currentWorkout?.status === 'rest'
                  ? 'Rest Day'
                  : currentWorkout?.status === 'skipped'
                  ? 'Workout Skipped'
                  : todayTemplateExercises.length > 0
                  ? template?.label || 'Today’s Workout'
                  : 'Start a workout'}
              </h1>
              {todayTemplateExercises.length > 0 &&
                currentWorkout?.status !== 'rest' &&
                currentWorkout?.status !== 'skipped' && (
                  <p className="text-xs text-[var(--muted)] tabular-nums">
                    {todayTemplateExercises.length}{' '}
                    {todayTemplateExercises.length === 1 ? 'exercise' : 'exercises'} in your
                    scheduled split ·{' '}
                    {todayTemplateExercises
                      .slice(0, 3)
                      .map((e) => e.name)
                      .join(', ')}
                    {todayTemplateExercises.length > 3
                      ? ` +${todayTemplateExercises.length - 3} more`
                      : ''}
                  </p>
                )}
            </div>

            {/* Primary CTA row */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              {todayTemplateExercises.length > 0 &&
              currentWorkout?.status !== 'rest' &&
              currentWorkout?.status !== 'skipped' ? (
                <>
                  <button
                    type="button"
                    onClick={startTodaySplit}
                    className="h-12 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-semibold hover:opacity-92 active:scale-[0.99] inline-flex items-center justify-center gap-2 transition-[opacity,transform] cursor-pointer"
                  >
                    <Dumbbell className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                    <span>Start today’s split</span>
                  </button>
                  <button
                    type="button"
                    onClick={startEmpty}
                    className="h-12 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent-ink)] hover:bg-[var(--surface)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0 text-[var(--muted)]" strokeWidth={1.8} />
                    <span>Empty workout</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startEmpty}
                  className="h-12 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-semibold hover:opacity-92 active:scale-[0.99] inline-flex items-center justify-center gap-2 transition-[opacity,transform] cursor-pointer"
                >
                  <Dumbbell className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                  <span>Start empty workout</span>
                </button>
              )}
            </div>

            {/* Secondary Quiet Day Actions */}
            <div className="pt-4 border-t border-[var(--border)]/75 flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-paste-plan-btn="true"
                onClick={() => setPastePlanOpen(true)}
                className="h-9 px-3 rounded-lg border border-[var(--accent-ink)]/45 bg-[var(--accent-ink)]/8 text-xs font-semibold text-[var(--accent-ink)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>Paste plan</span>
              </button>
              <button
                type="button"
                onClick={() => openCreateExerciseModal('', false)}
                className="h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.8} />
                <span>New exercise</span>
              </button>
              <button
                type="button"
                onClick={() => markStatus('rest')}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  currentWorkout?.status === 'rest'
                    ? 'border-[var(--accent-ink)] bg-[var(--accent-ink)]/10 text-[var(--accent-ink)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" strokeWidth={1.7} />
                <span>Mark rest</span>
              </button>
              <button
                type="button"
                onClick={() => markStatus('skipped')}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  currentWorkout?.status === 'skipped'
                    ? 'border-[var(--accent-ink)] bg-[var(--accent-ink)]/10 text-[var(--accent-ink)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]'
                }`}
              >
                <SkipForward className="w-3.5 h-3.5" strokeWidth={1.7} />
                <span>Mark skipped</span>
              </button>
              {currentWorkout && (
                <button
                  type="button"
                  onClick={handleDeleteWorkout}
                  className="h-9 px-3 rounded-lg border border-[#B5523B]/35 bg-[var(--bg)] text-xs font-medium text-[#B5523B] hover:bg-[#B5523B]/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer sm:ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  <span>Clear day</span>
                </button>
              )}
            </div>
          </section>

          {/* Copy from any recent past workout */}
          {recentPastWorkouts.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 px-0.5">
                <h2 className="text-sm font-semibold tracking-tight">Copy a past workout</h2>
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  {recentPastWorkouts.length} recent
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {recentPastWorkouts.slice(0, 8).map((past) => {
                  const pastName = getWorkoutDisplayName(past);
                  // Recompute live so legacy/stale stored totals or timed holds never show on copy cards.
                  const pastSummary = calculateWorkoutSummary(past.exercises || []);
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
                      className={`surface-card border px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        isCopyingThis
                          ? 'border-[var(--accent-ink)] ring-1 ring-inset ring-[var(--accent-ink)]'
                          : 'border-[var(--border)] hover:border-[var(--accent-ink)]/65'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-semibold text-[var(--text)] truncate">
                          {pastName}
                        </div>
                        <div className="text-xs text-[var(--muted)] tabular-nums truncate">
                          {formatPastSessionDate(past.date)} · {past.exercises.length} ex ·{' '}
                          {pastSummary.totalSets} {pastSummary.totalSets === 1 ? 'set' : 'sets'}
                          {pastSummary.totalVolumeKg > 0
                            ? ` · ${formatSummaryVolume(pastSummary.totalVolumeKg, unit)}`
                            : ''}
                        </div>
                      </div>
                      <motion.span
                        animate={isCopyingThis ? { scale: [0.88, 1.06, 1] } : { scale: 1 }}
                        transition={{ duration: 0.22 }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-ink)] shrink-0"
                      >
                        {isCopyingThis ? (
                          <>
                            <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                            <span>Copying</span>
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
            </section>
          )}
        </motion.div>
      ) : (
        /* Active / Done Workout */
        <motion.div
          key="workout-active"
          data-workout-active-session="true"
          initial={copiedAnimActive ? { opacity: 0, y: 12 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-5"
        >
          {/* Active Session Command Header */}
          <section className="surface-card border border-[var(--border)] p-4 sm:p-5 space-y-4">
            {/* Multi-Session Segmented Switcher (integrated inside command header when 2+ sessions exist) */}
            {isMultiSession && (
              <div className="pb-3.5 border-b border-[var(--border)]/75 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Workout sessions for this day"
                    className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1"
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
                          className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 max-w-full transition-colors cursor-pointer ${
                            isSelected
                              ? 'accent-fill text-[var(--accent-fg)]'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          <span className="shrink-0">{defaultLabel}</span>
                          {showSubtitle && (
                            <span
                              className={`truncate max-w-[130px] ${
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
                    {daySessions.length < MAX_SESSIONS_PER_DAY && (
                      <button
                        type="button"
                        onClick={openAddSessionModal}
                        aria-label="Add another workout session"
                        className="h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                        <span>Add</span>
                      </button>
                    )}
                  </div>

                  {(() => {
                    // Sum live session summaries rather than reading stale stored currentWorkout totals.
                    const multiSets = daySessions.reduce((sum, s) => sum + s.totalSets, 0);
                    const multiVolumeKg =
                      Math.round(daySessions.reduce((sum, s) => sum + s.totalVolumeKg, 0) * 100) /
                      100;
                    return (
                      <div className="text-[11px] text-[var(--muted)] tabular-nums">
                        Day total: {multiSets} {multiSets === 1 ? 'set' : 'sets'}
                        {multiVolumeKg > 0
                          ? ` · ${formatSummaryVolume(multiVolumeKg, unit)}`
                          : ''}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Header Title + Primary Action Row */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3.5">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
                  {isMultiSession && (
                    <>
                      <span className="font-semibold text-[var(--accent-ink)]">
                        Session {safeSessionIdx + 1} of {daySessions.length}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span
                    className={
                      activeSession?.status === 'done'
                        ? 'font-semibold text-[#6B7F4E]'
                        : 'font-medium text-[var(--accent-ink)]'
                    }
                  >
                    {activeSession?.status === 'done' ? 'Completed' : 'In progress'}
                  </span>
                  {(activeSession?.status === 'in_progress' || elapsedMs > 0) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        data-session-stopwatch="true"
                        className="inline-flex items-center gap-1 tabular-nums text-[var(--muted)]"
                      >
                        <Clock className="w-3 h-3" strokeWidth={1.8} />
                        {formatElapsedDuration(elapsedMs)}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span
                    data-workout-streak-pill="true"
                    className="inline-flex items-center gap-1 tabular-nums font-medium text-[var(--text)]"
                  >
                    <Flame className="w-3 h-3 text-[var(--accent-ink)]" strokeWidth={1.8} />
                    {streakStats.dailyStreak}d · {streakStats.thisWeekWorkoutDays}/
                    {streakStats.weeklyTargetDays} wk
                  </span>
                </div>

                {editingName ? (
                  <form
                    onSubmit={handleSaveWorkoutName}
                    className="pt-1 flex flex-wrap items-center gap-2 max-w-md"
                  >
                    <input
                      type="text"
                      aria-label={isMultiSession ? 'Session name' : 'Workout name'}
                      autoFocus
                      maxLength={120}
                      placeholder="e.g. Chest & Arms, Push Day"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setEditingName(false);
                        }
                      }}
                      className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-[var(--accent-ink)] bg-[var(--bg)] text-sm font-semibold"
                    />
                    <button
                      type="submit"
                      className="h-10 px-3.5 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight truncate">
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
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer shrink-0 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                  </div>
                )}
              </div>

              {/* Action Controls: 1 dominant primary CTA + quiet secondary actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeSession?.status !== 'done' ? (
                  <button
                    type="button"
                    onClick={finishWorkout}
                    className="h-10 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-92 active:scale-[0.98] transition-[opacity,transform] cursor-pointer"
                  >
                    <Check className="w-4 h-4" strokeWidth={2} />
                    <span>{isMultiSession ? 'Finish session' : 'Finish workout'}</span>
                  </button>
                ) : (
                  <>
                    {activeExercises.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSummaryModalOpen(true)}
                        aria-label="View workout summary"
                        className="h-10 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-92 cursor-pointer"
                      >
                        <ClipboardList className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                        <span>Summary</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        activeSession &&
                        persistActiveSession(activeExercises, 'in_progress', activeSession.label)
                      }
                      className="h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium whitespace-nowrap hover:border-[var(--accent-ink)] transition-colors cursor-pointer"
                    >
                      Reopen
                    </button>
                  </>
                )}

                {activeSession?.status !== 'done' && activeExercises.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSummaryModalOpen(true)}
                    aria-label="View workout summary"
                    className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <ClipboardList
                      className="w-3.5 h-3.5 shrink-0 text-[var(--accent-ink)]"
                      strokeWidth={1.8}
                    />
                    <span>Summary</span>
                  </button>
                )}

                <button
                  type="button"
                  data-paste-plan-btn="true"
                  onClick={() => setPastePlanOpen(true)}
                  aria-label="Paste workout plan"
                  className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <ClipboardPaste
                    className="w-3.5 h-3.5 shrink-0 text-[var(--accent-ink)]"
                    strokeWidth={1.8}
                  />
                  <span>Paste plan</span>
                </button>

                {!isMultiSession ? (
                  <button
                    type="button"
                    onClick={openAddSessionModal}
                    aria-label="Add 2nd session"
                    className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--muted)]" strokeWidth={1.8} />
                    <span>2nd session</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRemoveActiveSession}
                    aria-label={`Remove Session ${safeSessionIdx + 1}`}
                    className="h-10 px-3 rounded-xl border border-[#B5523B]/35 bg-[var(--bg)] text-xs font-medium text-[#B5523B] hover:bg-[#B5523B]/10 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                    <span>Remove</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmClearDay((v) => !v)}
                  aria-label="Clear all workouts for this day"
                  title="Clear day"
                  className="h-10 w-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[#B5523B] hover:border-[#B5523B]/45 inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.7} />
                </button>
              </div>
            </div>

            {/* 3-Column Session KPI Strip */}
            <div className="pt-3.5 border-t border-[var(--border)]/75 grid grid-cols-3 gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[11px] font-medium text-[var(--muted)]">Sets logged</div>
                <div className="text-lg sm:text-xl font-semibold tabular-nums tracking-tight">
                  {activeSession?.totalSets ?? 0}
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-[11px] font-medium text-[var(--muted)]">Volume</div>
                <div className="text-lg sm:text-xl font-semibold tabular-nums tracking-tight">
                  {formatSummaryVolume(activeSession?.totalVolumeKg ?? 0, unit)}
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-[11px] font-medium text-[var(--muted)]">PRs today</div>
                <div
                  className={`text-lg sm:text-xl font-semibold tabular-nums tracking-tight ${
                    activePrCount > 0 ? 'text-[#6B7F4E]' : 'text-[var(--muted)]'
                  }`}
                >
                  {activePrCount}
                </div>
              </div>
            </div>
          </section>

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
                  onClick={openAddPicker}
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
                <div className="flex items-center justify-between gap-2 px-1 pr-14 sm:pr-1">
                  {/* Shortened drag/reorder hint. */}
                  <p className="text-[11px] text-[var(--muted)]">
                    {reorderMode ? 'Drag or use arrows to reorder' : 'Drag handle to reorder'}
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
                      workoutStatus={currentWorkout.status}
                      priorStats={priorExerciseIndex.get(entry.ex.exerciseId)}
                      exerciseImageUrl={exerciseMap.get(entry.ex.exerciseId)?.imageUrl}
                      noteExpanded={Boolean(
                        expandedNotes[entry.ex.exerciseId] || entry.ex.notes
                      )}
                      quickWeights={quickWeights}
                      prPulseSetId={prPulseSetId}
                      copyEntranceIndex={copiedAnimActive ? idx : null}
                      onExpandNote={handleExpandNote}
                      onMove={handleMoveExercise}
                      onSwapExercise={openSwapPicker}
                      onResetSets={resetExerciseSets}
                      onRemoveExercise={removeExerciseFromSession}
                      onChangeWeightMode={handleChangeWeightMode}
                      onChangeBarWeight={handleChangeBarWeight}
                      onAddSet={addSetToExercise}
                      onAddDropSet={addDropSetToExercise}
                      onRepEnter={handleRepEnter}
                      onUpdateSet={updateSet}
                      onDeleteSet={deleteSet}
                      onAddDrop={addDropToSet}
                      onUpdateDrop={updateDropInSet}
                      onDeleteDrop={deleteDropFromSet}
                      onUpdateNotes={updateExerciseNotes}
                      onStartRest={handleStartManualRest}
                    />
                  )
                }
              />

              <div className="grid grid-cols-2 max-w-sm gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={openAddPicker}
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
              onClick={closePicker}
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
                  aria-label={swapTarget ? `Swap ${swapTarget.name}` : 'Add exercise to workout'}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 max-h-[85vh] flex flex-col shadow-xl"
                >
                  <div className="relative z-10 flex flex-col min-h-0 flex-1 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-semibold">
                  {swapTarget ? 'Swap exercise' : 'Add exercise'}
                </h3>
                {swapTarget && (
                  <div
                    data-swap-target-banner="true"
                    className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--accent-ink)]"
                  >
                    <ArrowLeftRight className="w-3 h-3 shrink-0" strokeWidth={1.8} />
                    <span className="truncate">
                      Replacing <strong className="font-semibold">{swapTarget.name}</strong>
                    </span>
                  </div>
                )}
                {!swapTarget && insertAfterTarget && (
                  <div
                    data-insert-after-banner="true"
                    className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--accent-ink)]"
                  >
                    <span className="truncate">After {insertAfterTarget.name}</span>
                    <button
                      type="button"
                      onClick={() => setInsertAfterTarget(null)}
                      className="shrink-0 text-[11px] text-[var(--muted)] hover:text-[var(--text)] underline cursor-pointer"
                    >
                      Add at end
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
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
                  onClick={closePicker}
                  aria-label="Close picker"
                  className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.6}
                />
                <input
                  ref={pickerSearchRef}
                  type="text"
                  inputMode="search"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={
                    swapTarget ? `Search replacement for ${swapTarget.name}` : 'Search exercises to add'
                  }
                  placeholder={
                    swapTarget
                      ? 'Search replacement exercise...'
                      : 'Search exercises (e.g. db bench, quads, rdl)...'
                  }
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      if (filteredPickerExercises.length === 0) return;
                      e.preventDefault();
                      setPickerHighlightIdx((prev) => (prev + 1) % filteredPickerExercises.length);
                      return;
                    }
                    if (e.key === 'ArrowUp') {
                      if (filteredPickerExercises.length === 0) return;
                      e.preventDefault();
                      setPickerHighlightIdx(
                        (prev) =>
                          (prev - 1 + filteredPickerExercises.length) % filteredPickerExercises.length
                      );
                      return;
                    }
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    const candidate =
                      filteredPickerExercises[pickerHighlightIdx] ?? filteredPickerExercises[0];
                    const picked =
                      swapTarget && candidate?.id === swapTarget.exerciseId
                        ? filteredPickerExercises.find((item) => item.id !== swapTarget.exerciseId)
                        : candidate;
                    if (picked) {
                      void commitPickedExercise(picked);
                    } else if (pickerQuery.trim()) {
                      openCreateExerciseModal(pickerQuery.trim(), true);
                    }
                  }}
                  className="w-full h-10 pl-9 pr-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
                {pickerQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerQuery('');
                      pickerSearchRef.current?.focus();
                    }}
                    aria-label="Clear exercise search"
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Filter exercise picker by muscle group"
                className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5"
              >
                {(['All', ...pickerCategories] as const).map((cat) => {
                  const active = pickerCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPickerCategory(cat);
                        pickerSearchRef.current?.focus();
                      }}
                      className={`h-8 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'accent-fill text-[var(--accent-fg)]'
                          : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {(pickerQuery.trim() || pickerCategory !== 'All') && (
                <div className="flex items-center justify-between text-[11px] text-[var(--muted)] px-0.5 tabular-nums">
                  <span>
                    {filteredPickerExercises.length}{' '}
                    {filteredPickerExercises.length === 1 ? 'exercise' : 'exercises'}
                    {pickerCategory !== 'All' ? ` in ${pickerCategory}` : ''}
                  </span>
                  {pickerCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setPickerCategory('All')}
                      className="text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      Show all groups
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[var(--border)] border border-[var(--border)] rounded-xl">
              {filteredPickerExercises.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm font-medium">
                    No exercises match &ldquo;{pickerQuery.trim()}&rdquo;
                    {pickerCategory !== 'All' ? ` in ${pickerCategory}` : ''}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {pickerCategory !== 'All' && (
                      <button
                        type="button"
                        onClick={() => setPickerCategory('All')}
                        className="h-9 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer"
                      >
                        Search all muscle groups
                      </button>
                    )}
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
                </div>
              ) : (
                filteredPickerExercises.map((ex, idx) => {
                  const mode = getExerciseLogMode(ex);
                  const isHighlighted = idx === pickerHighlightIdx;
                  const isCurrentSwapExercise = Boolean(swapTarget && ex.id === swapTarget.exerciseId);
                  const alreadyAdded = !isCurrentSwapExercise && activeSessionExerciseIds.has(ex.id);
                  return (
                    <button
                      key={ex.id}
                      ref={(el) => {
                        pickerItemRefs.current[idx] = el;
                      }}
                      type="button"
                      disabled={isCurrentSwapExercise}
                      onMouseEnter={() => {
                        if (!isCurrentSwapExercise) setPickerHighlightIdx(idx);
                      }}
                      onClick={() => {
                        if (!isCurrentSwapExercise) {
                          void commitPickedExercise(ex);
                        }
                      }}
                      className={`w-full flex items-center justify-between gap-3 p-3 text-left transition-colors ${
                        isCurrentSwapExercise
                          ? 'opacity-50 cursor-default bg-[var(--bg)]/50'
                          : isHighlighted
                          ? 'bg-[var(--bg)] cursor-pointer'
                          : 'hover:bg-[var(--bg)] cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">
                          <HighlightText text={ex.name} query={pickerQuery} />
                        </div>
                        <div className="text-xs text-[var(--muted)] truncate">
                          {ex.category} ·{' '}
                          {mode === 'timed' ? 'Timed' : mode === 'reps' ? 'Reps-focused' : ex.type}
                          {ex.machineName ? (
                            <>
                              {' '}
                              · <HighlightText text={ex.machineName} query={pickerQuery} />
                            </>
                          ) : null}
                          {isCurrentSwapExercise ? (
                            <>
                              {' '}
                              · <span className="font-medium text-[var(--muted)]">Current</span>
                            </>
                          ) : alreadyAdded ? (
                            <>
                              {' '}
                              · <span className="text-[var(--accent-ink)] font-medium">In session</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                      {isCurrentSwapExercise ? (
                        <span className="text-[11px] font-medium text-[var(--muted)] shrink-0">
                          Current
                        </span>
                      ) : swapTarget ? (
                        <ArrowLeftRight
                          className="w-4 h-4 text-[var(--accent-ink)] shrink-0"
                          strokeWidth={1.7}
                        />
                      ) : (
                        <Plus className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.6} />
                      )}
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
              onClick={() => {
                setCreateExOpen(false);
                setSwapTarget(null);
                setInsertAfterTarget(null);
              }}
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
                  onClick={() => {
                    setCreateExOpen(false);
                    setSwapTarget(null);
                    setInsertAfterTarget(null);
                  }}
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
                  <span>
                    {swapTarget
                      ? `Replace ${swapTarget.name} with this exercise`
                      : "Also add to this day's workout"}
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreateExOpen(false);
                    setSwapTarget(null);
                    setInsertAfterTarget(null);
                  }}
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
          workoutsByDate={workouts}
          durationLabel={elapsedMs > 0 ? formatElapsedDuration(elapsedMs) : null}
          accentHex={settings?.accentHex}
        />
      )}

      {/* Paste a Plan Modal */}
      <PastePlanModal
        open={pastePlanOpen}
        onClose={() => setPastePlanOpen(false)}
        exercises={exercises}
        unit={unit}
        onImport={handleImportParsedPlan}
        hasExistingExercises={
          Boolean(currentWorkout) &&
          currentWorkout.status !== 'rest' &&
          currentWorkout.status !== 'skipped' &&
          activeExercises.length > 0
        }
      />
    </div>
  );
};
