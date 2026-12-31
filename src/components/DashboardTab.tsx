/**
 * @file src/components/DashboardTab.tsx
 * Primary eager-loaded Dashboard tab showing today overview, weekly strip, Wrapped trigger button, quick stats, and pinned focus lifts.
 *
 * Links:
 * - Imports: src/components/DateBar.tsx, src/components/DayTransitionStage.tsx, src/components/PinnedFocusLiftsCard.tsx, src/components/SacredMalaOrb.tsx, src/components/WrappedModal.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/calculations.ts (+6 more)
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Hosts the Wrapped button in DateBar rightSlot (aligned on the same row as Today on mobile & desktop) opening WrappedModal.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ArrowRight, Flame, CalendarRange, Sparkles } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { TabId } from '../types';
import {
  calculateDayPace,
  formatWeight,
  getLatestWeight,
  getWeekdayKey,
  getWeekDates,
  parseLocalDateKey,
  sumFoodTotals,
  sumWaterMl,
  toLocalDateKey,
} from '../utils/calculations';
import {
  formatDaySessionsHeadline,
  getCompletedSessionCount,
  getDaySessions,
  getTotalSessionCount,
} from '../utils/workoutSessions';
import { formatSummaryVolume } from '../utils/workoutSummary';
import { calculateGymStreakStats } from '../utils/streakStats';
import {
  BEADS_PER_MALA,
  addCompletedMalas,
  computeDayProgress,
  computeNaamJapStats,
  createEmptyNaamJapDayLog,
  hasChosenMantra,
  normalizeMantra,
  normalizeTargetMalas,
} from '../utils/naamJap';
import { DateBar } from './DateBar';
import { DayTransitionStage } from './DayTransitionStage';
import { SacredMalaOrb, type TapCeremony } from './SacredMalaOrb';
import type { DayDirection } from '../utils/dayTransition';
import {
  WELCOME_REVEAL_DELAYS,
  getKpiRevealDelay,
  getSubItemRevealMotion,
  getTileRevealMotion,
  getWeekDayRevealDelay,
} from '../utils/welcomeFlow';
import { getDashboardKpiGridColsClass, isTabVisible } from '../utils/tabPreferences';
import { PinnedFocusLiftsCard } from './PinnedFocusLiftsCard';
import { WrappedModal } from './WrappedModal';
import { getWrappedTriggerLabel, isNewYearSeason } from '../utils/wrappedStory';

interface DashboardTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (d: string) => void;
  onNavigate: (tab: TabId) => void;
  welcomeRevealKey?: number;
  welcomeRevealActive?: boolean;
  lowGpuMotion?: boolean;
}

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Subtle drifting embers framing the miniature Dashboard sanctuary orb (100% GPU CSS) */
const MINI_EMBERS = [
  { id: 'me1', left: '10%', top: '76%', size: 3.5, dx: '5px', dy: '-30px', dur: '5.4s', delay: '0s' },
  { id: 'me2', left: '43%', top: '32%', size: 3, dx: '-5px', dy: '-26px', dur: '5.9s', delay: '1.4s' },
] as const;

export const DashboardTab: React.FC<DashboardTabProps> = ({
  selectedDate,
  dateDirection = 0,
  onChangeDate,
  onNavigate,
  welcomeRevealKey = 0,
  welcomeRevealActive = false,
  lowGpuMotion = false,
}) => {
  const {
    user,
    settings,
    templates,
    workouts,
    foodLogs,
    waterLogs,
    sleepLogs,
    weightLogs,
    naamJapLogs,
    saveNaamJapDayLog,
    saveWorkout,
    deleteWorkout,
  } = useGymData();

  const todayKey = toLocalDateKey();
  const [wrappedOpen, setWrappedOpen] = useState(false);
  // Subtle champagne-gold highlight on Dashboard Wrapped button during Dec/Jan (calm monochrome in low-GPU mode).
  const isFestiveTrigger = isNewYearSeason() && !lowGpuMotion;
  const wrappedTriggerLabel = getWrappedTriggerLabel();
  const unit = settings?.unit ?? 'kg';
  const calTarget = settings?.calorieTarget ?? 2700;
  const protTarget = settings?.proteinTarget ?? 104;
  const waterTarget = settings?.waterTargetMl ?? 3000;
  const foodEnabled = isTabVisible(settings, 'food');
  const waterEnabled = isTabVisible(settings, 'water');
  const bodyEnabled = isTabVisible(settings, 'body');
  const naamJapEnabled = isTabVisible(settings, 'naamjap');
  const naamJapTarget = normalizeTargetMalas(settings?.naamJapTargetMalas);
  const hasNaamJapMantra = hasChosenMantra(settings?.naamJapMantra);
  const naamJapMantra = normalizeMantra(settings?.naamJapMantra);

  const naamJapDayLog = useMemo(
    () => naamJapLogs[selectedDate] ?? createEmptyNaamJapDayLog(selectedDate, user?.uid || 'guest'),
    [naamJapLogs, selectedDate, user?.uid]
  );
  const latestNaamJapLogRef = useRef(naamJapDayLog);
  latestNaamJapLogRef.current = naamJapDayLog;

  const naamJapProgress = useMemo(
    () =>
      computeDayProgress(
        { completedMalas: naamJapDayLog.completedMalas, currentBeads: 0 },
        naamJapTarget
      ),
    [naamJapDayLog.completedMalas, naamJapTarget]
  );
  const naamJapStats = useMemo(
    () => computeNaamJapStats(naamJapLogs, naamJapTarget, todayKey),
    [naamJapLogs, naamJapTarget, todayKey]
  );

  const [miniBursts, setMiniBursts] = useState<TapCeremony[]>([]);
  const [miniPulseCount, setMiniPulseCount] = useState(0);
  const nextMiniBurstId = useRef(1);
  const miniTimers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      miniTimers.current.forEach((id) => window.clearTimeout(id));
      miniTimers.current = [];
    };
  }, []);

  const handleDashboardTapMala = useCallback(() => {
    const nextLog = addCompletedMalas(latestNaamJapLogRef.current, 1, naamJapMantra);
    latestNaamJapLogRef.current = nextLog;
    const id = nextMiniBurstId.current++;
    const driftPattern = [0, -12, 12, -8, 10, -5];
    const driftX = driftPattern[id % driftPattern.length];
    const tilt = driftX * 0.14;

    setMiniPulseCount((c) => c + 1);
    setMiniBursts((prev) => [...prev.slice(-3), { id, mantra: naamJapMantra, driftX, tilt }]);
    const timer = window.setTimeout(() => {
      setMiniBursts((prev) => prev.filter((item) => item.id !== id));
    }, 1300);
    miniTimers.current.push(timer);

    saveNaamJapDayLog({
      date: nextLog.date,
      completedMalas: nextLog.completedMalas,
      currentBeads: 0,
      totalBeads: nextLog.completedMalas * BEADS_PER_MALA,
      entries: nextLog.entries,
      ...(nextLog.brahmaMuhurat ? { brahmaMuhurat: nextLog.brahmaMuhurat } : {}),
    });
  }, [naamJapMantra, saveNaamJapDayLog]);

  const weekdayKey = getWeekdayKey(selectedDate);
  const template = templates[weekdayKey];
  const workout = workouts[selectedDate];
  const dayTotalSessions = getTotalSessionCount(workout);
  const dayCompletedSessions = getCompletedSessionCount(workout);
  const hasMultipleSessions = dayTotalSessions > 1;
  const allDaySessionsDone = dayTotalSessions > 0 && dayCompletedSessions === dayTotalSessions;
  // Recompute displayed sets & lifting volume live via getDaySessions() (which runs
  // calculateWorkoutSummary()) so legacy/stale stored totals never appear on the Dashboard hero.
  const heroSummary = useMemo(() => {
    if (!workout || workout.status === 'rest' || workout.status === 'skipped') return null;
    const sessions = getDaySessions(workout);
    const exerciseCount = sessions.reduce((sum, s) => sum + (s.exercises?.length ?? 0), 0);
    if (exerciseCount === 0) return null;
    const totalSets = sessions.reduce((sum, s) => sum + s.totalSets, 0);
    const totalVolumeKg =
      Math.round(sessions.reduce((sum, s) => sum + s.totalVolumeKg, 0) * 100) / 100;
    return { exerciseCount, totalSets, totalVolumeKg };
  }, [workout]);

  let workoutStatusLabel = 'Not started';
  if (workout) {
    if (hasMultipleSessions) {
      workoutStatusLabel = allDaySessionsDone
        ? `${dayCompletedSessions} of ${dayTotalSessions} sessions done`
        : dayCompletedSessions > 0
        ? `${dayCompletedSessions} of ${dayTotalSessions} sessions done · In progress`
        : `${dayTotalSessions} sessions · In progress`;
    } else if (workout.status === 'done') {
      workoutStatusLabel = 'Done';
    } else if (workout.status === 'in_progress') {
      workoutStatusLabel = 'In progress';
    } else if (workout.status === 'rest') {
      workoutStatusLabel = 'Rest';
    } else if (workout.status === 'skipped') {
      workoutStatusLabel = 'Skipped';
    }
  } else if (template?.isRest) {
    workoutStatusLabel = 'Rest';
  }

  const foodTotals = sumFoodTotals(foodLogs[selectedDate]);
  const waterMl = sumWaterMl(waterLogs[selectedDate]);
  const sleepHours = sleepLogs[selectedDate]?.hours ?? null;

  const calPct = Math.min(100, Math.round((foodTotals.calories / Math.max(1, calTarget)) * 100));
  const protPct = Math.min(100, Math.round((foodTotals.protein / Math.max(1, protTarget)) * 100));
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterTarget)) * 100));
  const sleepPct = sleepHours !== null ? Math.min(100, Math.round((sleepHours / 8) * 100)) : 0;

  const calPace = calculateDayPace({
    actual: foodTotals.calories,
    target: calTarget,
    dateKey: selectedDate,
    todayKey,
    unitLabel: 'kcal',
  });
  const protPace = calculateDayPace({
    actual: foodTotals.protein,
    target: protTarget,
    dateKey: selectedDate,
    todayKey,
    unitLabel: 'g',
  });
  const waterPace = calculateDayPace({
    actual: waterMl,
    target: waterTarget,
    dateKey: selectedDate,
    todayKey,
    unitLabel: 'ml',
  });

  const weekDates = getWeekDates(selectedDate);
  const plannedDaysCount = Object.values(templates).filter((t) => !t.isRest).length || 6;
  const completedWeekCount = weekDates.reduce(
    (sum, d) => sum + getCompletedSessionCount(workouts[d]),
    0
  );

  const restWeekdays = useMemo(
    () =>
      Object.values(templates)
        .filter((t) => t.isRest)
        .map((t) => t.id),
    [templates]
  );

  const streakStats = useMemo(
    () =>
      calculateGymStreakStats(workouts, todayKey, {
        restWeekdays,
        weeklyTargetDays: plannedDaysCount,
      }),
    [workouts, todayKey, restWeekdays, plannedDaysCount]
  );

  const [restUndo, setRestUndo] = useState<{
    dates: string[];
    previous: Record<string, (typeof workouts)[string] | undefined>;
    label: string;
  } | null>(null);
  const restUndoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (restUndoTimerRef.current !== null) window.clearTimeout(restUndoTimerRef.current);
    };
  }, []);

  const formatShortDateList = (dates: string[]) => {
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const fmt = (d: string) => {
      const [, m, day] = d.split('-').map(Number);
      return `${names[(m || 1) - 1]} ${day}`;
    };
    if (dates.length === 1) return fmt(dates[0]);
    if (dates.length === 2) return `${fmt(dates[0])}, ${fmt(dates[1])}`;
    return `${fmt(dates[0])}–${fmt(dates[dates.length - 1])}`;
  };

  const handleMarkMissedAsRest = useCallback(
    async (dates: string[]) => {
      if (dates.length === 0) return;
      const previous: Record<string, (typeof workouts)[string] | undefined> = {};
      for (const d of dates) {
        previous[d] = workouts[d];
        await saveWorkout({
          date: d,
          status: 'rest',
          templateLabel: 'Rest',
          exercises: [],
          totalSets: 0,
          totalVolumeKg: 0,
        });
      }
      if (restUndoTimerRef.current !== null) window.clearTimeout(restUndoTimerRef.current);
      setRestUndo({
        dates,
        previous,
        label: `Marked ${formatShortDateList(dates)} as rest`,
      });
      restUndoTimerRef.current = window.setTimeout(() => setRestUndo(null), 6000);
    },
    [saveWorkout, workouts]
  );

  const handleUndoRestMark = useCallback(async () => {
    if (!restUndo) return;
    const snap = restUndo;
    setRestUndo(null);
    if (restUndoTimerRef.current !== null) window.clearTimeout(restUndoTimerRef.current);
    for (const d of snap.dates) {
      const prev = snap.previous[d];
      if (prev) {
        await saveWorkout(prev);
      } else {
        await deleteWorkout(d);
      }
    }
  }, [deleteWorkout, restUndo, saveWorkout]);

  const latestWeight = getLatestWeight(weightLogs, selectedDate);
  const sleepEntries = Object.values(sleepLogs)
    .filter((s) => s.date <= selectedDate)
    .sort((a, b) => b.date.localeCompare(a.date));
  const lastNightSleep = sleepEntries[0] ?? null;

  const tileWillChange = welcomeRevealActive
    ? ({ willChange: 'transform, opacity' } as React.CSSProperties)
    : undefined;

  const visibleKpiKeys: Array<'calories' | 'protein' | 'water' | 'sleep'> = [];
  if (foodEnabled) {
    visibleKpiKeys.push('calories', 'protein');
  }
  if (waterEnabled) {
    visibleKpiKeys.push('water');
  }
  if (bodyEnabled) {
    visibleKpiKeys.push('sleep');
  }
  const kpiIndexOf = (key: 'calories' | 'protein' | 'water' | 'sleep') =>
    Math.max(0, visibleKpiKeys.indexOf(key));

  return (
    <div key={welcomeRevealKey} className="space-y-6">
      <motion.div
        {...getTileRevealMotion(welcomeRevealActive, WELCOME_REVEAL_DELAYS.dateBar, lowGpuMotion)}
        style={tileWillChange}
      >
        <DateBar
          selectedDate={selectedDate}
          onChangeDate={onChangeDate}
          rightSlot={
            <button
              type="button"
              onClick={() => setWrappedOpen(true)}
              onPointerMove={(e) => {
                if (!isFestiveTrigger || e.pointerType === 'touch') return;
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                e.currentTarget.style.setProperty('--gx', `${e.clientX - rect.left}px`);
                e.currentTarget.style.setProperty('--gy', `${e.clientY - rect.top}px`);
                e.currentTarget.style.setProperty('--gs-opacity', '1');
              }}
              onPointerLeave={(e) => {
                e.currentTarget.style.setProperty('--gs-opacity', '0');
              }}
              aria-label={`Open ${wrappedTriggerLabel}`}
              className={`glow-btn h-10 sm:h-11 px-3 sm:px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 ${
                isFestiveTrigger
                  ? 'wa-wrapped-trigger-festive text-[#7B5A18] dark:text-[#F5E4B8] focus-visible:ring-[#D4A64E]/60'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent-ink)] focus-visible:ring-[var(--accent-ink)]/50'
              }`}
            >
              {/* Pointer-follow champagne-gold sheen (hidden automatically in low-GPU & reduced-motion modes) */}
              {isFestiveTrigger && (
                <span aria-hidden="true" className="wa-wrapped-trigger-sheen" />
              )}
              {isFestiveTrigger ? (
                <Sparkles className="relative w-4 h-4 text-[#C69535] dark:text-[#E6C67A]" strokeWidth={1.8} />
              ) : (
                <CalendarRange className="w-4 h-4 text-[var(--accent-ink)]" strokeWidth={1.7} />
              )}
              {/* Keep compact "Wrapped" label below sm: so Today + Wrapped stay on one row on 390px phones */}
              <span className="relative sm:hidden">Wrapped</span>
              <span className="relative hidden sm:inline">{wrappedTriggerLabel}</span>
            </button>
          }
        />
      </motion.div>

      <DayTransitionStage dateKey={selectedDate} direction={dateDirection} className="space-y-6">
        {/* Planned Session Header Card */}
        <motion.section
          {...getTileRevealMotion(welcomeRevealActive, WELCOME_REVEAL_DELAYS.hero, lowGpuMotion)}
          style={tileWillChange}
          className="relative overflow-hidden surface-card border border-[var(--border)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          {welcomeRevealActive && !lowGpuMotion && (
            <span aria-hidden="true" className="wa-reveal-sheen" />
          )}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <span>{hasMultipleSessions ? `${dayTotalSessions} sessions` : 'Planned session'}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  allDaySessionsDone
                    ? 'text-[#6B7F4E] font-medium'
                    : workoutStatusLabel === 'Skipped'
                    ? 'text-[#B5523B] font-medium'
                    : 'text-[var(--text)] font-medium'
                }
              >
                {workoutStatusLabel}
              </span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              {workout ? formatDaySessionsHeadline(workout) : template?.label || 'Rest'}
            </h2>
            {workout && (workout.status === 'done' || hasMultipleSessions) && heroSummary && (
              <p className="text-xs text-[var(--muted)] tabular-nums">
                {hasMultipleSessions ? `${dayTotalSessions} sessions · ` : ''}
                {heroSummary.exerciseCount}{' '}
                {heroSummary.exerciseCount === 1 ? 'exercise' : 'exercises'} · {heroSummary.totalSets}{' '}
                {heroSummary.totalSets === 1 ? 'set' : 'sets'}
                {heroSummary.totalVolumeKg > 0
                  ? ` · ${formatSummaryVolume(heroSummary.totalVolumeKg, unit)} volume`
                  : ''}
              </p>
            )}
            <div className="pt-1.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('consistency')}
                aria-label={`Workout streak: ${streakStats.dailyStreak} ${streakStats.dailyStreak === 1 ? 'day' : 'days'}`}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                  streakStats.inGrace
                    ? 'border-[#C88A2E]/55 bg-[#C88A2E]/10 text-[#C88A2E]'
                    : streakStats.dailyStreak > 0
                    ? 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                }`}
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    streakStats.inGrace
                      ? 'text-[#C88A2E]'
                      : streakStats.dailyStreak > 0
                      ? 'text-[var(--accent-ink)]'
                      : 'text-[var(--muted)]'
                  }`}
                  strokeWidth={1.9}
                />
                <span>
                  {streakStats.dailyStreak} {streakStats.dailyStreak === 1 ? 'day' : 'days'}
                </span>
              </button>

              {((streakStats.inGrace && streakStats.graceMissingDates.length > 0) ||
                streakStats.brokenByDates.length > 0) && (
                <button
                  type="button"
                  onClick={() =>
                    void handleMarkMissedAsRest(
                      streakStats.inGrace
                        ? streakStats.graceMissingDates
                        : streakStats.brokenByDates
                    )
                  }
                  className="h-7 px-2.5 rounded-lg border border-[var(--accent-ink)]/45 bg-[var(--bg)] text-[11px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--surface)] cursor-pointer whitespace-nowrap"
                >
                  {streakStats.inGrace
                    ? `Mark ${formatShortDateList(streakStats.graceMissingDates)} rest`
                    : `Restore (${formatShortDateList(streakStats.brokenByDates)})`}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('workout')}
            className="glow-btn-primary h-11 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>
              {allDaySessionsDone
                ? hasMultipleSessions
                  ? 'View workouts'
                  : 'View workout'
                : workoutStatusLabel.includes('In progress')
                ? 'Continue workout'
                : 'Open workout'}
            </span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </motion.section>

        <AnimatePresence>
          {restUndo && (
            <motion.div
              key="rest-undo-banner"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              role="status"
              className="surface-card border border-[var(--accent-ink)]/40 px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <span className="text-[var(--text)] font-medium">{restUndo.label}</span>
              <button
                type="button"
                onClick={() => void handleUndoRestMark()}
                className="h-7 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-semibold text-[var(--accent-ink)] hover:border-[var(--accent-ink)] cursor-pointer"
              >
                Undo
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact KPI Cards: only shown for enabled trackers */}
        {visibleKpiKeys.length > 0 && (
          <section className={`grid ${getDashboardKpiGridColsClass(visibleKpiKeys.length)} gap-4`}>
            {/* Calories */}
            {foodEnabled && (
              <motion.button
                {...getTileRevealMotion(
                  welcomeRevealActive,
                  getKpiRevealDelay(kpiIndexOf('calories')),
                  lowGpuMotion
                )}
                style={tileWillChange}
                type="button"
                onClick={() => onNavigate('food')}
                className="interactive-card text-left surface-card border border-[var(--border)] p-5 space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Calories</span>
                  <span className="tabular-nums">{calPct}%</span>
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {foodTotals.calories}{' '}
                  <span className="text-sm font-normal text-[var(--muted)]">/ {calTarget}</span>
                </div>
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {Math.max(0, calTarget - foodTotals.calories)} kcal remaining
                </div>
                <div
                  className={`text-xs font-medium tabular-nums ${
                    calPace.status === 'ahead'
                      ? 'text-[#6B7F4E]'
                      : calPace.status === 'behind'
                      ? 'text-[#B5523B]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {calPace.text}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden pt-0">
                  <motion.div
                    initial={welcomeRevealActive ? { scaleX: 0 } : false}
                    animate={{ scaleX: calPct / 100 }}
                    transition={
                      welcomeRevealActive
                        ? {
                            duration: 0.65,
                            delay: getKpiRevealDelay(kpiIndexOf('calories')) + 0.16,
                            ease: [0.16, 1, 0.3, 1],
                          }
                        : { duration: 0.3, ease: 'easeOut' }
                    }
                    className="h-full w-full accent-fill rounded-full origin-left"
                  />
                </div>
              </motion.button>
            )}

            {/* Protein */}
            {foodEnabled && (
              <motion.button
                {...getTileRevealMotion(
                  welcomeRevealActive,
                  getKpiRevealDelay(kpiIndexOf('protein')),
                  lowGpuMotion
                )}
                style={tileWillChange}
                type="button"
                onClick={() => onNavigate('food')}
                className="interactive-card text-left surface-card border border-[var(--border)] p-5 space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Protein</span>
                  <span className="tabular-nums">{protPct}%</span>
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {foodTotals.protein} g{' '}
                  <span className="text-sm font-normal text-[var(--muted)]">/ {protTarget} g</span>
                </div>
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {Math.max(0, Math.round((protTarget - foodTotals.protein) * 10) / 10)} g remaining
                </div>
                <div
                  className={`text-xs font-medium tabular-nums ${
                    protPace.status === 'ahead'
                      ? 'text-[#6B7F4E]'
                      : protPace.status === 'behind'
                      ? 'text-[#B5523B]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {protPace.text}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
                  <motion.div
                    initial={welcomeRevealActive ? { scaleX: 0 } : false}
                    animate={{ scaleX: protPct / 100 }}
                    transition={
                      welcomeRevealActive
                        ? {
                            duration: 0.65,
                            delay: getKpiRevealDelay(kpiIndexOf('protein')) + 0.16,
                            ease: [0.16, 1, 0.3, 1],
                          }
                        : { duration: 0.3, ease: 'easeOut' }
                    }
                    className="h-full w-full bg-[#6B7F4E] rounded-full origin-left"
                  />
                </div>
              </motion.button>
            )}

            {/* Water */}
            {waterEnabled && (
              <motion.button
                {...getTileRevealMotion(
                  welcomeRevealActive,
                  getKpiRevealDelay(kpiIndexOf('water')),
                  lowGpuMotion
                )}
                style={tileWillChange}
                type="button"
                onClick={() => onNavigate('water')}
                className="interactive-card text-left surface-card border border-[var(--border)] p-5 space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Water</span>
                  <span className="tabular-nums">{waterPct}%</span>
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {(waterMl / 1000).toFixed(2)} L{' '}
                  <span className="text-sm font-normal text-[var(--muted)]">
                    / {(waterTarget / 1000).toFixed(1)} L
                  </span>
                </div>
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {Math.max(0, waterTarget - waterMl)} ml remaining
                </div>
                <div
                  className={`text-xs font-medium tabular-nums ${
                    waterPace.status === 'ahead'
                      ? 'text-[#6B7F4E]'
                      : waterPace.status === 'behind'
                      ? 'text-[#B5523B]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {waterPace.text}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
                  <motion.div
                    initial={welcomeRevealActive ? { scaleX: 0 } : false}
                    animate={{ scaleX: waterPct / 100 }}
                    transition={
                      welcomeRevealActive
                        ? {
                            duration: 0.65,
                            delay: getKpiRevealDelay(kpiIndexOf('water')) + 0.16,
                            ease: [0.16, 1, 0.3, 1],
                          }
                        : { duration: 0.3, ease: 'easeOut' }
                    }
                    className="h-full w-full bg-[var(--accent-ink)] rounded-full origin-left"
                  />
                </div>
              </motion.button>
            )}

            {/* Sleep */}
            {bodyEnabled && (
              <motion.button
                {...getTileRevealMotion(
                  welcomeRevealActive,
                  getKpiRevealDelay(kpiIndexOf('sleep')),
                  lowGpuMotion
                )}
                style={tileWillChange}
                type="button"
                onClick={() => onNavigate('body')}
                className="interactive-card text-left surface-card border border-[var(--border)] p-5 space-y-2 cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span>Sleep</span>
                  <span className="tabular-nums">{sleepHours !== null ? `${sleepPct}%` : '—'}</span>
                </div>
                <div className="text-2xl font-semibold tabular-nums">
                  {sleepHours !== null ? `${sleepHours} h` : '—'}{' '}
                  <span className="text-sm font-normal text-[var(--muted)]">/ 8 h</span>
                </div>
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {sleepHours !== null
                    ? sleepHours >= 8
                      ? 'Target met'
                      : `${(8 - sleepHours).toFixed(1)} h under 8 h`
                    : 'Not logged for this date'}
                </div>
                <div className="text-xs text-[var(--muted)]">
                  {sleepHours !== null ? 'Tap to edit sleep' : 'Tap to log sleep'}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
                  <motion.div
                    initial={welcomeRevealActive ? { scaleX: 0 } : false}
                    animate={{ scaleX: sleepPct / 100 }}
                    transition={
                      welcomeRevealActive
                        ? {
                            duration: 0.65,
                            delay: getKpiRevealDelay(kpiIndexOf('sleep')) + 0.16,
                            ease: [0.16, 1, 0.3, 1],
                          }
                        : { duration: 0.3, ease: 'easeOut' }
                    }
                    className="h-full w-full bg-[#6B7F4E] rounded-full origin-left"
                  />
                </div>
              </motion.button>
            )}
          </section>
        )}

        {/* Week Strip + Conditional Naam Jap Mini-Sanctuary (only for opted-in users) */}
        <div className={naamJapEnabled ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start' : ''}>
          <motion.section
            {...getTileRevealMotion(welcomeRevealActive, WELCOME_REVEAL_DELAYS.weekStrip, lowGpuMotion)}
            style={tileWillChange}
            className={`surface-card border border-[var(--border)] p-5 space-y-4 ${
              naamJapEnabled ? 'lg:col-span-7' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">This week</h3>
              <span className="text-sm text-[var(--muted)] tabular-nums">
                Sessions this week:{' '}
                <strong className="font-semibold text-[var(--text)]">{completedWeekCount}</strong> of{' '}
                {plannedDaysCount}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {weekDates.map((dateKey, idx) => {
                const w = workouts[dateKey];
                const completedCount = getCompletedSessionCount(w);
                const isDone = completedCount > 0;
                const isRest = w?.status === 'rest' || (!w && templates[getWeekdayKey(dateKey)]?.isRest);
                const isSelected = dateKey === selectedDate;
                const dayNum = parseLocalDateKey(dateKey).getDate();

                return (
                  <motion.button
                    key={dateKey}
                    {...getSubItemRevealMotion(
                      welcomeRevealActive,
                      getWeekDayRevealDelay(idx),
                      lowGpuMotion,
                      'y',
                      16
                    )}
                    type="button"
                    onClick={() => onChangeDate(dateKey)}
                    aria-label={`${WEEKDAY_SHORT[idx]} ${dateKey}${
                      completedCount > 1
                        ? `, ${completedCount} sessions completed`
                        : isDone
                        ? ', completed'
                        : ''
                    }`}
                    className={`glow-tile flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border cursor-pointer ${
                      isSelected
                        ? 'border-[var(--ui-glow)] bg-[var(--bg)]'
                        : 'border-[var(--border)] bg-[var(--surface)]'
                    }`}
                  >
                    <span className="text-xs text-[var(--muted)]">{WEEKDAY_SHORT[idx]}</span>
                    <span className="mt-1 text-xs tabular-nums font-medium">{dayNum}</span>
                    <div
                      className={`mt-1.5 h-6 w-6 rounded-full flex items-center justify-center border ${
                        isDone
                          ? 'bg-[#6B7F4E] border-[#6B7F4E] text-white'
                          : isRest
                          ? 'border-[var(--border)] text-[var(--muted)]'
                          : 'border-[var(--border)]'
                      }`}
                    >
                      {completedCount > 1 ? (
                        <span className="text-[10px] font-bold tabular-nums leading-none">
                          {completedCount}×
                        </span>
                      ) : isDone ? (
                        <span className="inline-flex items-center justify-center">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                        </span>
                      ) : isRest ? (
                        <span className="text-[10px]">R</span>
                      ) : null}
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.section>

        {naamJapEnabled && (
          <motion.section
            {...getTileRevealMotion(welcomeRevealActive, WELCOME_REVEAL_DELAYS.naamJapCard, lowGpuMotion)}
            style={tileWillChange}
            aria-label="Naam Jap quick sanctuary"
            className="nj-stage-contain lg:col-span-5 surface-card border border-[var(--border)] p-5 flex flex-col justify-between gap-3 relative overflow-hidden"
          >
            {/* Calm opacity-only sanctuary aura (zero scale shift so card glow never shrinks/expands) */}
            <div
              aria-hidden="true"
              className="nj-aura-soft pointer-events-none absolute inset-0"
              style={{
                background:
                  'var(--nj-mini-aura-bg, radial-gradient(circle at 24% 62%, rgba(227,154,66,0.16) 0%, transparent 64%))',
              }}
            />

            {/* Tap Sanctuary Illumination Flare (pure opacity glow, zero rectangular scale clipping) */}
            <AnimatePresence>
              {miniPulseCount > 0 && (
                <motion.div
                  key={`dash-flare-${miniPulseCount}`}
                  aria-hidden="true"
                  initial={{ opacity: 0.52 }}
                  animate={{ opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'var(--nj-flare-bg, radial-gradient(circle at 28% 58%, rgba(246,201,121,0.3) 0%, transparent 64%))',
                  }}
                />
              )}
            </AnimatePresence>

            {/* Subtle GPU Rising Embers framing the miniature sanctuary */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {MINI_EMBERS.map((ember) => (
                <span
                  key={ember.id}
                  className="nj-ember absolute rounded-full"
                  style={
                    {
                      left: ember.left,
                      top: ember.top,
                      width: ember.size,
                      height: ember.size,
                      backgroundColor: 'var(--nj-ember-bg, #D98B32)',
                      '--ember-dx': ember.dx,
                      '--ember-dy': ember.dy,
                      '--ember-dur': ember.dur,
                      '--ember-delay': ember.delay,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-medium whitespace-nowrap">Naam Jap</h3>
                {hasNaamJapMantra && (
                  <>
                    <span aria-hidden="true" className="text-xs text-[var(--muted)]">
                      ·
                    </span>
                    <span
                      style={{ color: 'var(--nj-ink, #A95F1D)' }}
                      className="text-xs font-medium truncate"
                    >
                      {naamJapMantra}
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('naamjap')}
                className="glow-btn-subtle px-2.5 py-1 rounded-lg border border-transparent text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>

            <div className="relative z-10 flex items-center gap-4 sm:gap-5 py-1">
              {/* Exact Miniature Twin of the Naam Jap Luminous Sacred Orb */}
              <SacredMalaOrb
                variant="mini"
                completedMalas={naamJapProgress.completedMalas}
                targetMalas={naamJapTarget}
                mantra={naamJapMantra}
                goalReached={naamJapProgress.goalReached}
                pulseCount={miniPulseCount}
                ceremonies={miniBursts}
                onTap={handleDashboardTapMala}
                resetKey={`${selectedDate}-${welcomeRevealKey}`}
                ariaLabel={`Log one mala from dashboard, currently ${naamJapProgress.completedMalas} of ${naamJapTarget}`}
              />

              <div className="min-w-0 flex-1 space-y-1.5 tabular-nums">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-semibold tracking-tight">
                    {naamJapProgress.completedMalas}{' '}
                    <span className="text-xs font-normal text-[var(--muted)]">
                      / {naamJapTarget} {naamJapTarget === 1 ? 'mala' : 'malas'}
                    </span>
                  </span>
                  <span
                    style={{ color: 'var(--nj-ink, #A95F1D)' }}
                    className="text-xs font-semibold"
                  >
                    {naamJapProgress.progressPct}%
                  </span>
                </div>
                <div className="text-xs text-[var(--muted)]">
                  {naamJapProgress.goalReached ? (
                    <span style={{ color: 'var(--nj-ink, #A95F1D)' }} className="font-medium">
                      Goal complete
                    </span>
                  ) : (
                    <span>
                      {naamJapProgress.remainingMalas}{' '}
                      {selectedDate === todayKey ? 'remaining today' : 'remaining'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--muted)] pt-0.5">
                  <span>Streak {naamJapStats.currentStreak}d</span>
                  <span aria-hidden="true">·</span>
                  <span>Total {naamJapStats.lifetimeMalas.toLocaleString()}</span>
                </div>
              </div>
            </div>
          </motion.section>
        )}
      </div>

      {/* Pinned Focus Lifts */}
      <PinnedFocusLiftsCard
        uid={user?.uid || 'guest'}
        workoutsByDate={workouts}
        unit={unit}
        onOpenMilestones={() => onNavigate('milestones')}
      />

      {/* Latest Body Weight and Last Night's Sleep (only when Body tracker is enabled) */}
      {bodyEnabled && (
        <motion.section
          {...getTileRevealMotion(welcomeRevealActive, WELCOME_REVEAL_DELAYS.footer, lowGpuMotion)}
          style={tileWillChange}
          className="flex flex-wrap items-center gap-6 px-1 text-sm text-[var(--muted)] tabular-nums"
        >
          <div>
            Latest weight:{' '}
            <span className="font-medium text-[var(--text)]">
              {latestWeight ? formatWeight(latestWeight.weightKg, unit) : '—'}
            </span>
          </div>
          <div>
            Last logged sleep:{' '}
            <span className="font-medium text-[var(--text)]">
              {lastNightSleep ? `${lastNightSleep.hours} h (${lastNightSleep.date})` : '—'}
            </span>
          </div>
        </motion.section>
      )}
      </DayTransitionStage>

      <WrappedModal
        open={wrappedOpen}
        onClose={() => setWrappedOpen(false)}
        workouts={workouts}
        unit={unit}
        accentHex={settings?.accentHex}
        lowGpuMotion={lowGpuMotion}
      />
    </div>
  );
};
