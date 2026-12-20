import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import {
  buildMonthConsistencyCalendar,
  buildYearConsistencyLines,
  calculateConsistencyStats,
  calculateDietConsistencyStats,
  formatWeight,
  getDietDaySummary,
  getMonthDietSummary,
  getWeekDates,
  getWorkoutDisplayName,
  parseLocalDateKey,
  toLocalDateKey,
  type ConsistencyCell,
} from '../utils/calculations';
import { isBrahmaMuhuratFeatureActive } from '../utils/brahmaMuhurat';
import { BrahmaSunIcon } from './BrahmaSunIcon';
import {
  formatDaySessionsHeadline,
  getCompletedSessionCount,
  getDaySessions,
  getSessionDisplayName,
} from '../utils/workoutSessions';
import { calculateGymStreakStats } from '../utils/streakStats';

interface ConsistencyTabProps {
  onOpenWorkoutDate: (dateKey: string) => void;
  onOpenFoodDate?: (dateKey: string) => void;
  onOpenNaamJapDate?: (dateKey: string) => void;
}

type CalendarLayer = 'all' | 'workout' | 'diet';

const MONTH_OPTIONS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function formatFullDateLabel(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const ConsistencyTab: React.FC<ConsistencyTabProps> = ({
  onOpenWorkoutDate,
  onOpenFoodDate,
  onOpenNaamJapDate,
}) => {
  const { settings, templates, workouts, foodLogs, naamJapLogs } = useGymData();

  const unit = settings?.unit ?? 'kg';
  const calorieTarget = settings?.calorieTarget ?? 2700;
  const proteinTarget = settings?.proteinTarget ?? 104;
  const brahmaActive = isBrahmaMuhuratFeatureActive(settings);

  const todayKey = toLocalDateKey();
  const [todayYear, todayMonth] = todayKey.split('-').map(Number);
  const currentMonthIndex = Math.max(0, Math.min(11, (todayMonth || 1) - 1));

  const [calYear, setCalYear] = useState<number>(todayYear || 2026);
  const [calMonth, setCalMonth] = useState<number>(currentMonthIndex);
  const [layer, setLayer] = useState<CalendarLayer>('workout');
  const [inspectedDate, setInspectedDate] = useState<string>(todayKey);

  const calendarYearOptions = useMemo(() => {
    const years = new Set<number>([2026, 2027, todayYear || 2026]);
    for (const key of Object.keys(workouts)) {
      const y = Number(key.slice(0, 4));
      if (y >= 2024 && y <= 2035) years.add(y);
    }
    for (const key of Object.keys(foodLogs)) {
      const y = Number(key.slice(0, 4));
      if (y >= 2024 && y <= 2035) years.add(y);
    }
    for (const key of Object.keys(naamJapLogs)) {
      const y = Number(key.slice(0, 4));
      if (y >= 2024 && y <= 2035) years.add(y);
    }
    return Array.from(years).sort((a, b) => a - b);
  }, [workouts, foodLogs, naamJapLogs, todayYear]);

  const minYear = calendarYearOptions[0];
  const maxYear = calendarYearOptions[calendarYearOptions.length - 1];

  const canStepPrevMonth = calYear * 12 + calMonth > minYear * 12;
  const canStepNextMonth = calYear * 12 + calMonth < maxYear * 12 + 11;
  const isViewingCurrentMonth = calYear === todayYear && calMonth === currentMonthIndex;

  const stepCalendarMonth = (delta: number) => {
    const nextTotal = calYear * 12 + calMonth + delta;
    const minTotal = minYear * 12;
    const maxTotal = maxYear * 12 + 11;
    const clamped = Math.max(minTotal, Math.min(maxTotal, nextTotal));
    setCalYear(Math.floor(clamped / 12));
    setCalMonth(clamped % 12);
  };

  const monthCalendar = useMemo(
    () => buildMonthConsistencyCalendar(calYear, calMonth, todayKey, workouts),
    [calYear, calMonth, todayKey, workouts]
  );

  const plannedPerWeek = useMemo(
    () => Object.values(templates).filter((t) => !t.isRest).length || 6,
    [templates]
  );

  const workoutStats = useMemo(
    () => calculateConsistencyStats(workouts, todayKey),
    [workouts, todayKey]
  );

  const restWeekdays = useMemo(
    () =>
      Object.values(templates)
        .filter((t) => t.isRest)
        .map((t) => t.id),
    [templates]
  );

  const gymStreak = useMemo(
    () => calculateGymStreakStats(workouts, todayKey, { restWeekdays }),
    [workouts, todayKey, restWeekdays]
  );

  const dietStats = useMemo(
    () => calculateDietConsistencyStats(foodLogs, calorieTarget, proteinTarget, todayKey),
    [foodLogs, calorieTarget, proteinTarget, todayKey]
  );

  const monthDietSummary = useMemo(
    () => getMonthDietSummary(calYear, calMonth, foodLogs, calorieTarget, proteinTarget),
    [calYear, calMonth, foodLogs, calorieTarget, proteinTarget]
  );

  const yearLines = useMemo(
    () =>
      buildYearConsistencyLines(
        calYear,
        workouts,
        foodLogs,
        calorieTarget,
        proteinTarget,
        plannedPerWeek,
        todayKey
      ),
    [calYear, workouts, foodLogs, calorieTarget, proteinTarget, plannedPerWeek, todayKey]
  );

  const yearTotals = useMemo(() => {
    let totalWorkouts = 0;
    let totalDietHit = 0;
    let totalDietLogged = 0;
    for (const row of yearLines) {
      totalWorkouts += row.workoutDoneCount;
      totalDietHit += row.dietHitCount;
      totalDietLogged += row.dietLoggedCount;
    }
    return { totalWorkouts, totalDietHit, totalDietLogged };
  }, [yearLines]);

  // Slice month cells into horizontal Mon-Sun week rows and tally across all 7 real Mon-Sun days
  // (including adjacent-month dates like Nov 30 inside the Nov 30 – Dec 6 row!)
  const weekRows = useMemo(() => {
    const padded: Array<ConsistencyCell | null> = [
      ...Array.from({ length: monthCalendar.leadingBlanks }, () => null),
      ...monthCalendar.cells,
    ];
    while (padded.length % 7 !== 0) padded.push(null);

    const rows: Array<{
      index: number;
      cells: Array<ConsistencyCell | null>;
      gymDone: number;
      dietHit: number;
      dietLogged: number;
      rangeLabel: string;
    }> = [];

    const fmtShort = (key: string) =>
      parseLocalDateKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

    for (let i = 0; i < padded.length; i += 7) {
      const slice = padded.slice(i, i + 7);
      const anchor = slice.find((c): c is ConsistencyCell => c !== null);
      const fullWeekDates = anchor ? getWeekDates(anchor.date) : [];
      let gymDone = 0;
      let dietHit = 0;
      let dietLogged = 0;
      for (const dateKey of fullWeekDates) {
        const doneSessions = getCompletedSessionCount(workouts[dateKey]);
        if (doneSessions > 0) gymDone += doneSessions;
        const ds = getDietDaySummary(foodLogs[dateKey], calorieTarget, proteinTarget);
        if (ds.status === 'hit') dietHit += 1;
        if (ds.status !== 'none') dietLogged += 1;
      }
      const rangeLabel =
        fullWeekDates.length === 7
          ? `${fmtShort(fullWeekDates[0])} – ${fmtShort(fullWeekDates[6])}`
          : '';
      rows.push({ index: i / 7, cells: slice, gymDone, dietHit, dietLogged, rangeLabel });
    }
    return rows;
  }, [monthCalendar, workouts, foodLogs, calorieTarget, proteinTarget]);

  const inspectedWorkout = workouts[inspectedDate];
  const inspectedBrahma = brahmaActive ? naamJapLogs[inspectedDate]?.brahmaMuhurat : undefined;
  const inspectedDiet = useMemo(
    () => getDietDaySummary(foodLogs[inspectedDate], calorieTarget, proteinTarget),
    [foodLogs, inspectedDate, calorieTarget, proteinTarget]
  );

  const monthWorkoutTarget = Math.max(
    1,
    Math.round((monthCalendar.daysInMonth / 7) * plannedPerWeek)
  );
  const monthWorkoutPct = Math.min(
    100,
    Math.round((monthCalendar.doneCount / monthWorkoutTarget) * 100)
  );
  const monthDietPct = Math.min(
    100,
    Math.round((monthDietSummary.hitDays / monthCalendar.daysInMonth) * 100)
  );

  const showWorkout = layer === 'all' || layer === 'workout';
  const showDiet = layer === 'all' || layer === 'diet';

  return (
    <div className="space-y-6">
      {/* 1. Slim Above-The-Fold Header Bar: Month Navigation + Habit Layer Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight mr-1">
            {monthCalendar.monthLabel}
          </h1>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canStepPrevMonth}
              onClick={() => stepCalendarMonth(-1)}
              aria-label="Previous month"
              title="Previous month"
              className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default shrink-0"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.8} />
            </button>

            <select
              aria-label="Select calendar month"
              value={calMonth}
              onChange={(e) => setCalMonth(Number(e.target.value))}
              className="h-9 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] cursor-pointer"
            >
              {MONTH_OPTIONS.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>

            <select
              aria-label="Select calendar year"
              value={calYear}
              onChange={(e) => setCalYear(Number(e.target.value))}
              className="h-9 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium tabular-nums text-[var(--text)] cursor-pointer"
            >
              {calendarYearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canStepNextMonth}
              onClick={() => stepCalendarMonth(1)}
              aria-label="Next month"
              title="Next month"
              className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default shrink-0"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.8} />
            </button>

            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={() => {
                  setCalYear(todayYear);
                  setCalMonth(currentMonthIndex);
                  setInspectedDate(todayKey);
                }}
                className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--accent-ink)] hover:border-[var(--accent-ink)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Interactive Habit Layer Switch: Workouts (default) -> Diet -> Both */}
        <div
          role="group"
          aria-label="Consistency view filter"
          className="inline-flex items-center p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] gap-1 overflow-x-auto no-scrollbar max-w-full"
        >
          {(
            [
              { id: 'workout', label: 'Workouts' },
              { id: 'diet', label: 'Diet' },
              { id: 'all', label: 'Both' },
            ] as const
          ).map((item) => {
            const active = layer === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setLayer(item.id)}
                className={`relative h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-[var(--accent-fg)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="consistency-layer-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-lg accent-fill"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Hero Focal Anchor: Full-Width Horizontal-Line Calendar (100% Above the Fold) */}
      <section
        aria-label={`Workout and diet consistency calendar for ${monthCalendar.monthLabel}`}
        className="surface-card border border-[var(--border)] overflow-hidden"
      >
        {/* Mon–Sun Weekday Header Line */}
        <div className="grid grid-cols-7 sm:grid-cols-[repeat(7,minmax(0,1fr))_88px] border-b border-[var(--border)] bg-[var(--bg)]/55">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2.5 px-2 text-center sm:text-left sm:px-3 text-[11px] font-semibold text-[var(--muted)] tracking-wide"
            >
              {day}
            </div>
          ))}
          <div className="hidden sm:flex items-center justify-end px-3 py-2.5 text-[11px] font-semibold text-[var(--muted)]">
            Week
          </div>
        </div>

        {/* Horizontal Week Lines */}
        <div className="divide-y divide-[var(--border)]" role="list">
          {weekRows.map((row) => (
            <div
              key={`week-${calYear}-${calMonth}-${row.index}`}
              className="grid grid-cols-7 sm:grid-cols-[repeat(7,minmax(0,1fr))_88px] divide-x divide-[var(--border)]/50"
            >
              {row.cells.map((cell, colIdx) => {
                if (!cell) {
                  return (
                    <div
                      key={`blank-${calYear}-${calMonth}-${row.index}-${colIdx}`}
                      aria-hidden="true"
                      className="min-h-[66px] sm:min-h-[78px] bg-[var(--bg)]/25"
                    />
                  );
                }

                const workoutForCell = workouts[cell.date];
                const completedSessionsForCell = getCompletedSessionCount(workoutForCell);
                const diet = getDietDaySummary(foodLogs[cell.date], calorieTarget, proteinTarget);
                const brahmaDoneForCell =
                  brahmaActive && naamJapLogs[cell.date]?.brahmaMuhurat === 'yes';
                const isSelected = inspectedDate === cell.date;
                const workoutName =
                  cell.status === 'done' && workoutForCell
                    ? formatDaySessionsHeadline(workoutForCell)
                    : cell.status === 'rest'
                    ? 'Rest'
                    : cell.status === 'skipped'
                    ? 'Skipped'
                    : '';

                const dietFillPct = Math.min(100, Math.max(0, diet.caloriePct));
                const dietAria =
                  diet.status === 'hit'
                    ? `Diet on target (${diet.calories} kcal, ${diet.protein}g protein)`
                    : diet.status === 'partial'
                    ? `Diet logged (${diet.calories} kcal, ${diet.protein}g protein)`
                    : 'No diet logged';

                const cellWashClass =
                  layer === 'workout' && cell.status === 'done'
                    ? 'bg-[#6B7F4E]/14'
                    : layer === 'diet' && diet.status === 'hit'
                    ? 'bg-[#2D7E76]/14'
                    : layer === 'diet' && diet.status === 'partial'
                    ? 'bg-[#C6862A]/10'
                    : '';

                const cellSurface = isSelected
                  ? 'bg-[var(--bg)]'
                  : 'bg-transparent hover:bg-[var(--bg)]/65';

                return (
                  <button
                    key={cell.date}
                    type="button"
                    role="listitem"
                    aria-label={`${cell.label} · ${dietAria}${brahmaDoneForCell ? ' · Brahma Muhurat' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => setInspectedDate(cell.date)}
                    className={`relative min-h-[66px] sm:min-h-[78px] p-1.5 sm:p-2.5 text-left flex flex-col justify-between gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-ink)] ${cellSurface} ${
                      cell.isFuture && cell.status !== 'done' && diet.status === 'none'
                        ? 'opacity-50'
                        : ''
                    }`}
                  >
                    {/* Cell Wash Overlay */}
                    {cellWashClass && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ${cellWashClass}`}
                      />
                    )}

                    {/* Crisp Top Indicator Bar for Today or Active Selection */}
                    {(cell.isToday || isSelected) && (
                      <span
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-[3px] z-10 ${
                          cell.isToday ? 'bg-[var(--accent-ink)]' : 'bg-[var(--text)]/45'
                        }`}
                      />
                    )}

                    {/* Top Row: Day Number + Green Tick / Today Label */}
                    <div className="relative z-10 flex items-center justify-between gap-0.5 sm:gap-1 w-full">
                      <span
                        className={`text-xs sm:text-sm font-semibold tabular-nums leading-none ${
                          cell.isToday
                            ? 'text-[var(--accent-ink)]'
                            : cell.status === 'done' && showWorkout
                            ? 'text-[#4E6036] dark:text-[#A4BA82]'
                            : 'text-[var(--text)]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      <div className="inline-flex items-center gap-0.5 sm:gap-1 shrink-0">
                        {brahmaDoneForCell && (
                          <BrahmaSunIcon size="sm" title="Woke up at Brahma Muhurat" />
                        )}
                        {showWorkout && completedSessionsForCell > 1 && (
                          <span className="px-0.5 sm:px-1 py-0.5 rounded bg-[#6B7F4E] text-white text-[8px] sm:text-[9px] font-bold tabular-nums leading-none">
                            {completedSessionsForCell}×
                          </span>
                        )}
                        {cell.isToday ? (
                          <span className="hidden sm:inline text-[10px] font-medium text-[var(--accent-ink)]">
                            Today
                          </span>
                        ) : showWorkout && cell.status === 'done' && completedSessionsForCell <= 1 ? (
                          <span
                            className={`${
                              brahmaDoneForCell ? 'hidden sm:inline-flex' : 'inline-flex'
                            } items-center justify-center shrink-0`}
                          >
                            <Check
                              className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#6B7F4E]"
                              strokeWidth={2.5}
                            />
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Horizontal Habit Lines Stack */}
                    <div className="relative z-10 w-full space-y-1.5">
                      {/* Workout Horizontal Line */}
                      {showWorkout && (
                        <div className="w-full">
                          {cell.status === 'done' ? (
                            <div className="w-full rounded-[5px] bg-[#6B7F4E] text-white px-1.5 py-0.5 text-[9px] sm:text-[10px] font-medium leading-tight truncate">
                              {workoutName}
                            </div>
                          ) : cell.status === 'rest' ? (
                            <div className="w-full rounded-[5px] border border-[var(--accent-ink)]/30 bg-[var(--accent-ink)]/14 text-[var(--accent-ink)] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-medium leading-tight truncate">
                              Rest
                            </div>
                          ) : cell.status === 'skipped' ? (
                            <div className="w-full rounded-[5px] bg-[#B5523B]/15 text-[#B5523B] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-medium leading-tight truncate">
                              Skipped
                            </div>
                          ) : (
                            <div
                              aria-hidden="true"
                              className="h-1 w-full rounded-full bg-[var(--border)]/45"
                            />
                          )}
                        </div>
                      )}

                      {/* Diet Horizontal Progress Line */}
                      {showDiet && (
                        <div className="w-full space-y-0.5">
                          {layer === 'diet' && diet.status !== 'none' && (
                            <div className="text-[9px] sm:text-[10px] font-medium tabular-nums truncate text-[var(--text)]">
                              <span className="hidden sm:inline">
                                {diet.calories} kcal · {diet.protein}g
                              </span>
                              <span className="sm:hidden">{diet.caloriePct}%</span>
                            </div>
                          )}
                          <div
                            className="h-1.5 w-full rounded-full bg-[var(--border)]/50 overflow-hidden"
                            title={dietAria}
                          >
                            {diet.status !== 'none' && (
                              <div
                                className={`h-full rounded-full transition-[width] duration-200 ${
                                  diet.status === 'hit' ? 'bg-[#2D7E76]' : 'bg-[#C6862A]'
                                }`}
                                style={{ width: `${Math.max(14, dietFillPct)}%` }}
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Weekly Row Tally Line (Desktop) */}
              <div
                title={row.rangeLabel ? `Week of ${row.rangeLabel} (all 7 days)` : undefined}
                aria-label={
                  row.rangeLabel
                    ? `Week ${row.rangeLabel}: ${row.gymDone} of ${plannedPerWeek} workouts, ${row.dietHit} of 7 diet days on target`
                    : undefined
                }
                className="hidden sm:flex flex-col justify-center gap-1.5 px-3 py-2 bg-[var(--bg)]/35"
              >
                {showWorkout && (
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] tabular-nums text-[var(--muted)]">
                      <span>Gym</span>
                      <span className="font-semibold text-[var(--text)]">
                        {row.gymDone}/{plannedPerWeek}
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[var(--border)]/60 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6B7F4E] transition-[width] duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((row.gymDone / plannedPerWeek) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {showDiet && (
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] tabular-nums text-[var(--muted)]">
                      <span>Diet</span>
                      <span className="font-semibold text-[var(--text)]">
                        {row.dietHit}/7
                      </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[var(--border)]/60 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2D7E76] transition-[width] duration-300"
                        style={{ width: `${Math.min(100, Math.round((row.dietHit / 7) * 100))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Clean Single-Line Footer Legend (Matching Horizontal Line Motif) */}
        <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--bg)]/45 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] text-[var(--muted)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {showWorkout && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-5 rounded-full bg-[#6B7F4E]" />
                  <span>Workout done</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-5 rounded-full bg-[var(--accent-ink)]/30 border border-[var(--accent-ink)]/50" />
                  <span>Rest</span>
                </span>
              </>
            )}
            {showDiet && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-5 rounded-full bg-[#2D7E76]" />
                  <span>Diet on target</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-5 rounded-full bg-[#C6862A]" />
                  <span>Diet logged</span>
                </span>
              </>
            )}
            {brahmaActive && (
              <span className="inline-flex items-center gap-1.5">
                <BrahmaSunIcon size="xs" />
                <span>Brahma Muhurat</span>
              </span>
            )}
          </div>
          <span className="tabular-nums">
            Tap any day to inspect · scroll down for streaks
          </span>
        </div>
      </section>

      {/* 3. Selected Day Breakdown (Scoped to Workouts, Diet, or Both) */}
      <section
        aria-label="Selected day details"
        className="surface-card border border-[var(--border)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold">{formatFullDateLabel(inspectedDate)}</h2>
          <span className="text-xs text-[var(--muted)] tabular-nums">
            {inspectedDate === todayKey ? 'Today' : inspectedDate}
          </span>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 ${
            showWorkout && showDiet ? 'md:grid-cols-2 md:gap-6' : ''
          }`}
        >
          {/* Workout Side */}
          {showWorkout && (
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-xs text-[var(--muted)]">Workout</div>
                {inspectedWorkout && (inspectedWorkout.status === 'done' || inspectedWorkout.status === 'in_progress') ? (
                  (() => {
                    const daySessions = getDaySessions(inspectedWorkout);
                    if (daySessions.length > 1) {
                      return (
                        <div className="space-y-1.5">
                          <div className="text-sm font-semibold">
                            {daySessions.length} sessions · {inspectedWorkout.totalSets}{' '}
                            {inspectedWorkout.totalSets === 1 ? 'set' : 'sets'} ·{' '}
                            {formatWeight(inspectedWorkout.totalVolumeKg, unit)}
                          </div>
                          <div className="space-y-1">
                            {daySessions.map((sess, idx) => (
                              <div
                                key={sess.id}
                                className="text-xs text-[var(--muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums"
                              >
                                <span className="font-medium text-[var(--text)]">
                                  Session {idx + 1}: {getSessionDisplayName(sess, idx)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    sess.status === 'done'
                                      ? 'text-[#6B7F4E] font-medium'
                                      : 'text-[var(--muted)]'
                                  }
                                >
                                  {sess.status === 'done' ? 'Done' : 'In progress'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {sess.exercises.length}{' '}
                                  {sess.exercises.length === 1 ? 'exercise' : 'exercises'},{' '}
                                  {sess.totalSets} {sess.totalSets === 1 ? 'set' : 'sets'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    if (inspectedWorkout.status === 'done') {
                      return (
                        <>
                          <div className="text-sm font-semibold truncate">
                            {getWorkoutDisplayName(inspectedWorkout)}
                          </div>
                          <div className="text-xs text-[var(--muted)] tabular-nums">
                            {inspectedWorkout.exercises.length}{' '}
                            {inspectedWorkout.exercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
                            {inspectedWorkout.totalSets}{' '}
                            {inspectedWorkout.totalSets === 1 ? 'set' : 'sets'} ·{' '}
                            {formatWeight(inspectedWorkout.totalVolumeKg, unit)}
                          </div>
                          {!showDiet && inspectedWorkout.exercises.length > 0 && (
                            <p className="text-xs text-[var(--muted)] truncate pt-0.5">
                              {inspectedWorkout.exercises.map((e) => e.name).join(' → ')}
                            </p>
                          )}
                        </>
                      );
                    }

                    return (
                      <div className="text-sm font-semibold truncate">
                        {getWorkoutDisplayName(inspectedWorkout)} · In progress
                      </div>
                    );
                  })()
                ) : inspectedWorkout?.status === 'rest' ? (
                  <div className="text-sm font-medium">Marked as Rest day</div>
                ) : inspectedWorkout?.status === 'skipped' ? (
                  <div className="text-sm font-medium text-[#B5523B]">Marked as Skipped</div>
                ) : (
                  <div className="text-sm text-[var(--muted)]">No workout logged</div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenWorkoutDate(inspectedDate)}
                className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Workout</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>
          )}

          {/* Diet Side */}
          {showDiet && (
            <div
              className={`flex items-start justify-between gap-3 ${
                showWorkout
                  ? 'pt-3 border-t border-[var(--border)] md:pt-0 md:border-t-0 md:border-l md:pl-6'
                  : ''
              }`}
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span>Diet</span>
                  <span className="tabular-nums">
                    {inspectedDiet.status === 'hit'
                      ? 'On target'
                      : inspectedDiet.status === 'partial'
                      ? 'Logged'
                      : 'Not logged'}
                  </span>
                </div>
                {inspectedDiet.status !== 'none' ? (
                  <>
                    <div className="text-sm font-semibold tabular-nums">
                      {inspectedDiet.calories} / {calorieTarget} kcal{' '}
                      <span className="font-normal text-[var(--muted)]">
                        · {inspectedDiet.protein}g / {proteinTarget}g protein
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border)]/60 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          inspectedDiet.status === 'hit' ? 'bg-[#2D7E76]' : 'bg-[#C6862A]'
                        }`}
                        style={{ width: `${Math.min(100, inspectedDiet.caloriePct)}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-[var(--muted)]">No meals logged for this date</div>
                )}
              </div>

              {onOpenFoodDate && (
                <button
                  type="button"
                  onClick={() => onOpenFoodDate(inspectedDate)}
                  className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>Food</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
                </button>
              )}
            </div>
          )}
        </div>

        {brahmaActive && (
          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5 min-w-0">
              <BrahmaSunIcon size="md" lit={inspectedBrahma === 'yes'} />
              <div className="min-w-0">
                <div className="text-xs text-[var(--muted)]">Brahma Muhurat</div>
                <div className="text-sm font-medium truncate">
                  {inspectedBrahma === 'yes'
                    ? 'Woke up (5–6 AM)'
                    : inspectedBrahma === 'no'
                    ? 'Not today'
                    : 'Not logged'}
                </div>
              </div>
            </div>
            {onOpenNaamJapDate && (
              <button
                type="button"
                onClick={() => onOpenNaamJapDate(inspectedDate)}
                className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Naam Jap</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            )}
          </div>
        )}
      </section>

      {/* 4. Below-the-Fold Streaks & Totals (Scroll Down to See Everything Else) */}
      <section
        aria-label="Workout and diet streaks"
        className={`grid grid-cols-1 gap-4 ${showWorkout && showDiet ? 'md:grid-cols-2' : ''}`}
      >
        {/* Workout Streaks Card */}
        {showWorkout && (
          <div className="surface-card border border-[var(--border)] p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">Workout streaks</h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                Total logged: {workoutStats.totalCompleted}{' '}
                {workoutStats.totalCompleted === 1 ? 'session' : 'sessions'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-[var(--border)]">
              <div>
                <div className="text-xs text-[var(--muted)]">Overall streak</div>
                <div className="text-2xl font-semibold tabular-nums mt-0.5">
                  {gymStreak.dailyStreak}{' '}
                  <span className="text-xs font-normal text-[var(--muted)]">
                    {gymStreak.dailyStreak === 1 ? 'day' : 'days'}
                  </span>
                </div>
                {gymStreak.inGrace && (
                  <div className="text-[11px] font-medium text-[#C88A2E] mt-0.5 tabular-nums">
                    Grace · {gymStreak.graceDaysLeft}d left
                  </div>
                )}
              </div>
              <div>
                <div className="text-xs text-[var(--muted)]">5+/wk streak</div>
                <div className="text-2xl font-semibold tabular-nums mt-0.5">
                  {gymStreak.weeklyStreak}{' '}
                  <span className="text-xs font-normal text-[var(--muted)]">
                    {gymStreak.weeklyStreak === 1 ? 'wk' : 'wks'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">
                  {gymStreak.thisWeekWorkoutDays}/5 this week
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--muted)]">Best streak</div>
                <div className="text-2xl font-semibold tabular-nums mt-0.5">
                  {Math.max(workoutStats.bestStreak, gymStreak.bestDailyStreak)}{' '}
                  <span className="text-xs font-normal text-[var(--muted)]">
                    {Math.max(workoutStats.bestStreak, gymStreak.bestDailyStreak) === 1 ? 'day' : 'days'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--muted)]">{monthCalendar.monthLabel}</span>
                  <span className="font-medium">
                    {monthCalendar.doneCount} / {monthWorkoutTarget} workouts
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--border)]/55 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#6B7F4E] transition-[width] duration-300"
                    style={{ width: `${monthWorkoutPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--muted)]">This week</span>
                  <span className="font-medium">
                    {workoutStats.thisWeekCompleted} of {plannedPerWeek} planned
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--border)]/55 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#6B7F4E] transition-[width] duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((workoutStats.thisWeekCompleted / plannedPerWeek) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text)]">Recent weeks (5+/wk)</span>
                <span className="text-[11px] text-[var(--muted)] tabular-nums">
                  Best: {gymStreak.bestWeeklyStreak} {gymStreak.bestWeeklyStreak === 1 ? 'wk' : 'wks'}
                </span>
              </div>
              <ul aria-label="Recent weekly streak list" className="space-y-1.5">
                {gymStreak.recentWeeks.map((week) => {
                  const pct = Math.min(100, Math.round((week.workoutDays / week.targetDays) * 100));
                  return (
                    <li
                      key={week.mondayKey}
                      className="flex items-center gap-2.5 text-xs tabular-nums"
                    >
                      <span
                        className={`w-[104px] shrink-0 truncate ${
                          week.isCurrent ? 'font-medium text-[var(--text)]' : 'text-[var(--muted)]'
                        }`}
                      >
                        {week.label}
                      </span>
                      <div className="h-1.5 flex-1 rounded-full bg-[var(--border)]/55 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${
                            week.qualified ? 'bg-[#6B7F4E]' : 'accent-fill'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-[34px] text-right font-medium text-[var(--text)] shrink-0">
                        {week.workoutDays}/{week.targetDays}
                      </span>
                      <span className="w-4 flex items-center justify-center shrink-0">
                        {week.qualified ? (
                          <Check className="w-3.5 h-3.5 text-[#6B7F4E]" strokeWidth={2.4} aria-label="Goal met" />
                        ) : week.isCurrent ? (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-[var(--accent-ink)]"
                            aria-label="In progress"
                          />
                        ) : (
                          <span className="h-1 w-2 rounded-full bg-[var(--border)]" aria-label="Missed goal" />
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {/* Diet Streaks Card */}
        {showDiet && (
          <div className="surface-card border border-[var(--border)] p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">Diet streaks</h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {dietStats.totalHitDays} on target · {dietStats.totalLoggedDays} logged
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-[var(--border)]">
              <div>
                <div className="text-xs text-[var(--muted)]">Target streak</div>
                <div className="text-2xl font-semibold tabular-nums mt-0.5">
                  {dietStats.currentHitStreak}{' '}
                  <span className="text-xs font-normal text-[var(--muted)]">
                    {dietStats.currentHitStreak === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
                  Best: {dietStats.bestHitStreak} · Logged streak: {dietStats.currentLoggedStreak}d
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--muted)]">This week</div>
                <div className="text-2xl font-semibold tabular-nums mt-0.5">
                  {dietStats.thisWeekHit}{' '}
                  <span className="text-xs font-normal text-[var(--muted)]">of 7</span>
                </div>
                <div className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
                  {dietStats.thisWeekLogged} {dietStats.thisWeekLogged === 1 ? 'day' : 'days'} logged
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--muted)]">{monthCalendar.monthLabel} on target</span>
                  <span className="font-medium">
                    {monthDietSummary.hitDays} / {monthCalendar.daysInMonth} days
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--border)]/55 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2D7E76] transition-[width] duration-300"
                    style={{ width: `${monthDietPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums pt-0.5">
                <span>Monthly logged avg</span>
                <span className="font-medium text-[var(--text)]">
                  {monthDietSummary.loggedDays > 0
                    ? `${monthDietSummary.avgCalories} kcal · ${monthDietSummary.avgProtein}g protein`
                    : 'No meals logged this month'}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 5. Year-at-a-Glance Horizontal Month Lines (Jan – Dec for Selected Year) */}
      <section
        aria-label={`${calYear} monthly consistency lines`}
        className="surface-card border border-[var(--border)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">{calYear} monthly lines</h2>
          <div className="text-xs text-[var(--muted)] tabular-nums">
            {showWorkout && showDiet
              ? `${yearTotals.totalWorkouts} workouts · ${yearTotals.totalDietHit} diet days on target`
              : showWorkout
              ? `${yearTotals.totalWorkouts} workouts logged`
              : `${yearTotals.totalDietHit} diet days on target · ${yearTotals.totalDietLogged} logged`}
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {yearLines.map((row) => {
            const active = row.monthIndex === calMonth;
            const gymPct = Math.min(
              100,
              Math.round((row.workoutDoneCount / row.workoutTargetCount) * 100)
            );
            const dietPct = Math.min(
              100,
              Math.round((row.dietHitCount / row.daysInMonth) * 100)
            );

            return (
              <button
                key={`${calYear}-${row.monthIndex}`}
                type="button"
                onClick={() => {
                  setCalMonth(row.monthIndex);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className={`w-full px-5 py-3 grid items-center gap-3 sm:gap-6 text-left transition-colors cursor-pointer ${
                  showWorkout && showDiet
                    ? 'grid-cols-[52px_1fr] sm:grid-cols-[72px_1fr_1fr]'
                    : 'grid-cols-[64px_1fr]'
                } ${active ? 'bg-[var(--bg)]' : 'hover:bg-[var(--bg)]/60'}`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-semibold ${
                      active ? 'text-[var(--accent-ink)]' : 'text-[var(--text)]'
                    }`}
                  >
                    {row.monthShort}
                  </span>
                  {row.isCurrentMonth && (
                    <span className="text-[10px] text-[var(--muted)]">Now</span>
                  )}
                </div>

                {/* Workout Horizontal Line */}
                {showWorkout && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[var(--muted)]">Workouts</span>
                      <span className="font-medium text-[var(--text)]">
                        {row.workoutDoneCount}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border)]/50 overflow-hidden">
                      {row.workoutDoneCount > 0 && (
                        <div
                          className="h-full rounded-full bg-[#6B7F4E] transition-[width] duration-300"
                          style={{ width: `${Math.max(4, gymPct)}%` }}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Diet Horizontal Line */}
                {showDiet && (
                  <div
                    className={`${
                      showWorkout ? 'col-start-2 sm:col-start-auto' : ''
                    } space-y-1`}
                  >
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[var(--muted)]">Diet on target</span>
                      <span className="font-medium text-[var(--text)]">
                        {row.dietHitCount}
                        {row.dietLoggedCount > row.dietHitCount ? (
                          <span className="text-[var(--muted)] font-normal">
                            {' '}
                            / {row.dietLoggedCount} logged
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border)]/50 overflow-hidden">
                      {row.dietHitCount > 0 && (
                        <div
                          className="h-full rounded-full bg-[#2D7E76] transition-[width] duration-300"
                          style={{ width: `${Math.max(4, dietPct)}%` }}
                        />
                      )}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
