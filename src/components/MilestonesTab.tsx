import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown, Search, Trophy, X } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { ExerciseCategory, Unit } from '../types';
import { formatWeight, parseLocalDateKey, type DetailedPRRecord } from '../utils/calculations';
import {
  buildSparklineSeries,
  buildTrophyWallData,
  filterAndSortMilestones,
  formatMilestoneMark,
  formatPRCountLabel,
  formatStepDelta,
  formatTotalGainLabel,
  type MilestoneSortMode,
} from '../utils/milestones';
import { HighlightText } from './HighlightText';

interface MilestonesTabProps {
  onOpenWorkoutDate: (dateKey: string) => void;
  onStartWorkout: () => void;
}

function formatShortDate(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDateWithYear(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Compact inline trend curve displayed inside Personal Records ledger rows */
const MiniSparkline: React.FC<{
  record: DetailedPRRecord;
  unit: Unit;
}> = ({ record, unit }) => {
  const series = useMemo(() => buildSparklineSeries(record, unit), [record, unit]);

  if (series.length < 2) {
    return (
      <span className="text-[11px] text-[var(--muted)]/80 tabular-nums whitespace-nowrap">
        First mark
      </span>
    );
  }

  const width = 76;
  const height = 22;
  const padX = 4;
  const padY = 4;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const coords = series.map((pt) => ({
    ...pt,
    x: padX + pt.normX * plotW,
    y: padY + (1 - pt.normY) * plotH,
  }));

  const path = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const last = coords[coords.length - 1];
  const isUpward = coords[coords.length - 1].rawValue > coords[0].rawValue;
  const strokeColor = isUpward ? 'var(--ontrack)' : 'var(--accent-ink)';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-[76px] h-[22px] overflow-visible shrink-0"
      aria-hidden="true"
    >
      <path
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.6" fill={strokeColor} />
    </svg>
  );
};

/** Real session progression curve built directly from logged workout sessionPoints */
const ProgressionSparkline: React.FC<{
  record: DetailedPRRecord;
  unit: Unit;
}> = ({ record, unit }) => {
  const gradId = useId();
  const series = useMemo(() => buildSparklineSeries(record, unit), [record, unit]);
  if (series.length < 2) return null;

  const width = 840;
  const height = 92;
  const padX = 16;
  const padTop = 14;
  const padBottom = 16;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const coords = series.map((pt) => ({
    ...pt,
    x: padX + pt.normX * plotW,
    y: padTop + (1 - pt.normY) * plotH,
  }));

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - padBottom).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;

  const metricLabel = record.isTimed
    ? 'Duration progression'
    : record.isRepsOnly
    ? 'Top-set reps progression'
    : 'Estimated 1RM progression';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
        <span>{metricLabel}</span>
        <span>
          {formatShortDate(coords[0].date)} — {formatShortDate(coords[coords.length - 1].date)}
        </span>
      </div>
      <div className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[74px] sm:h-[92px] overflow-visible"
          role="img"
          aria-label={`${record.name} ${metricLabel.toLowerCase()} across ${series.length} sessions`}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-ink)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <line
            x1={padX}
            y1={height - padBottom}
            x2={width - padX}
            y2={height - padBottom}
            stroke="var(--border)"
            strokeWidth="1"
          />
          <path d={areaPath} fill={`url(#${gradId})`} />
          <motion.path
            d={linePath}
            fill="none"
            stroke="var(--accent-ink)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          />
          {coords.map((pt, idx) => (
            <circle
              key={`${pt.date}-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r={pt.isPR ? 4.5 : 3}
              fill={pt.isPR ? 'var(--accent-ink)' : 'var(--surface)'}
              stroke="var(--accent-ink)"
              strokeWidth={1.75}
            >
              <title>{`${formatShortDate(pt.date)}: ${pt.label}${pt.isPR ? ' (PR)' : ''}`}</title>
            </circle>
          ))}
        </svg>
      </div>
    </div>
  );
};

interface MilestoneLadderProps {
  record: DetailedPRRecord;
  unit: Unit;
  onOpenWorkoutDate: (dateKey: string) => void;
}

const MilestoneLadder: React.FC<MilestoneLadderProps> = ({ record, unit, onOpenWorkoutDate }) => {
  // Show newest Current PR at top, stepping down to Starting mark at bottom
  const rungs = useMemo(() => {
    const items = record.history.map((m, idx) => {
      const prev = idx > 0 ? record.history[idx - 1] : null;
      return {
        key: `${record.exerciseId}-${m.date}-${idx}`,
        index: idx,
        isCurrentBest: idx === record.history.length - 1,
        isStartingMark: idx === 0,
        milestone: m,
        valueText: formatMilestoneMark(m, record.isTimed, record.isRepsOnly, unit),
        deltaText: formatStepDelta(prev, m, record.isTimed, record.isRepsOnly, unit),
      };
    });
    return items.reverse();
  }, [record, unit]);

  const startValue = formatMilestoneMark(
    {
      weightKg: record.firstWeightKg,
      weightType: record.history[0]?.weightType ?? record.weightType,
      reps: record.firstReps,
    },
    record.isTimed,
    record.isRepsOnly,
    unit
  );
  const bestValue = formatMilestoneMark(record, record.isTimed, record.isRepsOnly, unit);
  const totalGain = formatTotalGainLabel(record, unit);

  return (
    <div className="px-4 sm:px-5 pb-5 pt-4 space-y-4 border-t border-[var(--border)]/75 bg-[var(--bg)]/45">
      {/* Real Key Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--muted)]">Started</div>
          <div className="text-xs sm:text-sm font-medium text-[var(--text)] truncate">
            {startValue}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--muted)]">Current PR</div>
          <div className="text-xs sm:text-sm font-semibold text-[var(--text)] truncate">
            {bestValue}
          </div>
        </div>
        <div className="space-y-0.5">
          <div className="text-[11px] text-[var(--muted)]">Total climb</div>
          <div
            className={`text-xs sm:text-sm font-semibold truncate ${
              record.prCount > 1
                ? 'text-[#4E6036] dark:text-[#A4BA82]'
                : 'text-[var(--muted)]'
            }`}
          >
            {totalGain}
          </div>
        </div>
        <div className="space-y-0.5">
          {record.est1RmKg && !record.isTimed && !record.isRepsOnly ? (
            <>
              <div className="text-[11px] text-[var(--muted)]">Est. 1RM</div>
              <div className="text-xs sm:text-sm font-semibold text-[var(--text)] truncate">
                {formatWeight(record.est1RmKg, unit)}
              </div>
            </>
          ) : (
            <>
              <div className="text-[11px] text-[var(--muted)]">
                {record.isTimed ? 'Sessions logged' : 'Best session total'}
              </div>
              <div className="text-xs sm:text-sm font-semibold text-[var(--text)] truncate">
                {record.isTimed
                  ? `${record.sessionsCount} ${record.sessionsCount === 1 ? 'session' : 'sessions'}`
                  : `${record.bestSessionTotalReps} reps`}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Real Session Progression Chart */}
      <ProgressionSparkline record={record} unit={unit} />

      {/* Dead-Center Aligned Vertical PR History Timeline */}
      <div className="relative pl-7 pt-1">
        {rungs.length > 1 && (
          <motion.span
            aria-hidden="true"
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-[9px] top-4 bottom-6 w-[2px] origin-top bg-[var(--border)]"
          />
        )}

        <ol className="space-y-2.5" aria-label={`${record.name} PR history`}>
          {rungs.map((rung, visualIdx) => (
            <motion.li
              key={rung.key}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.22,
                delay: Math.min(0.22, visualIdx * 0.045),
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative flex flex-wrap items-center justify-between gap-3 py-1"
            >
              {/* Timeline node aligned precisely on x = 10px (left: -28px for 20px node, -25px for 14px node inside pl-7) */}
              <span
                aria-hidden="true"
                className={
                  rung.isCurrentBest
                    ? 'absolute left-[-27px] top-2 h-4.5 w-4.5 flex items-center justify-center rounded-full bg-[var(--accent-ink)] ring-4 ring-[var(--bg)]'
                    : rung.isStartingMark
                    ? 'absolute left-[-24.5px] top-2.5 h-3 w-3 rounded-full bg-[var(--border)] ring-4 ring-[var(--bg)]'
                    : 'absolute left-[-24.5px] top-2.5 h-3 w-3 rounded-full bg-[var(--accent-ink)]/65 ring-4 ring-[var(--bg)]'
                }
              >
                {rung.isCurrentBest && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--surface)]" />
                )}
              </span>

              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    className={`text-sm tabular-nums ${
                      rung.isCurrentBest
                        ? 'font-semibold text-[var(--text)]'
                        : 'font-medium text-[var(--text)]'
                    }`}
                  >
                    {rung.valueText}
                  </span>
                  {!rung.isStartingMark && (
                    <span className="text-xs font-medium tabular-nums text-[#4E6036] dark:text-[#A4BA82]">
                      {rung.deltaText}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {rung.isCurrentBest && !rung.isStartingMark
                    ? 'Current PR'
                    : rung.isStartingMark
                    ? 'Starting mark'
                    : 'Previous PR'}{' '}
                  <span aria-hidden="true">·</span> {formatDateWithYear(rung.milestone.date)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenWorkoutDate(rung.milestone.date)}
                className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
              >
                <span>View workout</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </motion.li>
          ))}
        </ol>
      </div>
    </div>
  );
};

export const MilestonesTab: React.FC<MilestonesTabProps> = ({
  onOpenWorkoutDate,
  onStartWorkout,
}) => {
  const { settings, workouts } = useGymData();
  const unit: Unit = settings?.unit ?? 'kg';

  const [selectedCategory, setSelectedCategory] = useState<ExerciseCategory | 'All'>('All');
  const [sortBy, setSortBy] = useState<MilestoneSortMode>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const wall = useMemo(() => buildTrophyWallData(workouts, unit), [workouts, unit]);

  useEffect(() => {
    if (
      selectedCategory !== 'All' &&
      !wall.availableCategories.includes(selectedCategory)
    ) {
      setSelectedCategory('All');
    }
  }, [selectedCategory, wall.availableCategories]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const visibleRecords = useMemo(
    () => filterAndSortMilestones(wall.records, selectedCategory, sortBy, searchQuery),
    [wall.records, selectedCategory, sortBy, searchQuery]
  );

  const recentFeed = useMemo(() => {
    const improvements = wall.breakthroughs.filter((b) => b.isImprovement);
    return (improvements.length > 0 ? improvements : wall.breakthroughs).slice(0, 5);
  }, [wall.breakthroughs]);

  const focusLiftRecord = (exerciseId: string) => {
    setSelectedCategory('All');
    setSearchQuery('');
    setExpandedId(exerciseId);
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      const node = rowRefs.current[exerciseId];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      scrollTimerRef.current = null;
    }, 220);
  };

  if (wall.records.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Milestones</h1>
          <p className="text-sm text-[var(--muted)]">
            Track your personal records, progression curves, and every mark climbed past your best.
          </p>
        </div>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card border border-[var(--border)] p-8 sm:p-12 flex flex-col items-center text-center space-y-4"
        >
          <div className="h-14 w-14 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
            <Trophy className="w-6 h-6" strokeWidth={1.6} />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-base font-semibold">No personal records yet</h2>
            <p className="text-sm text-[var(--muted)]">
              Finish your first workout to establish your starting benchmarks. Every heavier set,
              extra rep, or longer hold updates your milestone history automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartWorkout}
            className="glow-btn-primary h-11 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Log your first workout</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
          </button>
        </motion.section>
      </div>
    );
  }

  const heaviestLift = wall.summary.heaviestLift;
  const biggestClimber =
    wall.summary.mostImproved && wall.summary.mostImproved.prCount > 1
      ? wall.summary.mostImproved
      : null;
  const latest = wall.summary.latestBreakthrough;

  return (
    <div className="space-y-6">
      {/* 1. Single-Elevation Hero Strength Overview */}
      <section
        aria-label="Milestones overview"
        className="surface-card border border-[var(--border)] overflow-hidden"
      >
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Milestones</h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] tabular-nums">
              {wall.summary.totalPRsBroken > 0
                ? `${wall.summary.totalPRsBroken} personal ${
                    wall.summary.totalPRsBroken === 1 ? 'record' : 'records'
                  } broken across ${wall.summary.totalLiftsTracked} tracked lifts.`
                : `Starting benchmarks recorded across ${wall.summary.totalLiftsTracked} lifts.`}
            </p>
          </div>

          {latest && (
            <button
              type="button"
              onClick={() => focusLiftRecord(latest.exerciseId)}
              className="group text-left rounded-xl border border-[var(--border)] bg-[var(--bg)]/65 hover:border-[var(--accent-ink)] px-4 py-3 flex items-center justify-between gap-4 cursor-pointer transition-colors shrink-0"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="text-[11px] text-[var(--muted)] tabular-nums">
                  {latest.isImprovement ? 'Latest PR' : 'Latest mark'} ·{' '}
                  {formatShortDate(latest.date)}
                </div>
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-[var(--text)] truncate">
                    {latest.exerciseName}
                  </span>
                  <span className="text-sm font-semibold text-[var(--accent-ink)] tabular-nums whitespace-nowrap">
                    {latest.valueLabel}
                  </span>
                  {latest.isImprovement && (
                    <span className="text-xs font-medium text-[#4E6036] dark:text-[#A4BA82] tabular-nums whitespace-nowrap">
                      {latest.deltaLabel}
                    </span>
                  )}
                </div>
              </div>
              <ArrowRight
                className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--accent-ink)] group-hover:translate-x-0.5 transition-all shrink-0"
                strokeWidth={1.7}
              />
            </button>
          )}
        </div>

        {/* Integrated 4-column Strength KPI Band */}
        <div className="border-t border-[var(--border)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-[var(--border)] bg-[var(--bg)]/35">
          <div className="p-4 sm:px-5 space-y-0.5 tabular-nums">
            <div className="text-xs text-[var(--muted)]">PRs broken</div>
            <div className="text-xl font-semibold tracking-tight text-[var(--text)]">
              {wall.summary.totalPRsBroken}
            </div>
            <div className="text-[11px] text-[var(--muted)] truncate">
              {wall.summary.totalSessionsTracked} logged lift entries
            </div>
          </div>

          <div className="p-4 sm:px-5 space-y-0.5 tabular-nums">
            <div className="text-xs text-[var(--muted)]">Lifts tracked</div>
            <div className="text-xl font-semibold tracking-tight text-[var(--text)]">
              {wall.summary.totalLiftsTracked}
            </div>
            <div className="text-[11px] text-[var(--muted)] truncate">
              {wall.availableCategories.length}{' '}
              {wall.availableCategories.length === 1 ? 'muscle group' : 'muscle groups'}
            </div>
          </div>

          {heaviestLift ? (
            <button
              type="button"
              onClick={() => focusLiftRecord(heaviestLift.exerciseId)}
              className="p-4 sm:px-5 space-y-0.5 text-left tabular-nums hover:bg-[var(--bg)]/70 transition-colors cursor-pointer"
            >
              <div className="text-xs text-[var(--muted)]">Heaviest lift</div>
              <div className="text-xl font-semibold tracking-tight text-[var(--text)] truncate">
                {formatMilestoneMark(heaviestLift, false, false, unit)}
              </div>
              <div className="text-[11px] text-[var(--muted)] truncate">{heaviestLift.name}</div>
            </button>
          ) : (
            <div className="p-4 sm:px-5 space-y-0.5 tabular-nums">
              <div className="text-xs text-[var(--muted)]">Milestones logged</div>
              <div className="text-xl font-semibold tracking-tight text-[var(--text)]">
                {wall.summary.totalMilestonesLogged}
              </div>
              <div className="text-[11px] text-[var(--muted)] truncate">Bodyweight & timed</div>
            </div>
          )}

          {biggestClimber ? (
            <button
              type="button"
              onClick={() => focusLiftRecord(biggestClimber.exerciseId)}
              className="p-4 sm:px-5 space-y-0.5 text-left tabular-nums hover:bg-[var(--bg)]/70 transition-colors cursor-pointer"
            >
              <div className="text-xs text-[var(--muted)]">Biggest climb</div>
              <div className="text-xl font-semibold tracking-tight text-[#4E6036] dark:text-[#A4BA82] truncate">
                {formatTotalGainLabel(biggestClimber, unit)}
              </div>
              <div className="text-[11px] text-[var(--muted)] truncate">{biggestClimber.name}</div>
            </button>
          ) : (
            <div className="p-4 sm:px-5 space-y-0.5 tabular-nums">
              <div className="text-xs text-[var(--muted)]">Latest session</div>
              <div className="text-xl font-semibold tracking-tight text-[var(--text)] truncate">
                {latest ? formatShortDate(latest.date) : '—'}
              </div>
              <div className="text-[11px] text-[var(--muted)] truncate">
                {latest ? latest.exerciseName : 'No records yet'}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Two-Column Editorial Highlights: Standout Lifts + Chronological Recent Breakthroughs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Standout Lifts */}
        <section
          aria-label="Standout lifts"
          className="lg:col-span-5 surface-card border border-[var(--border)] overflow-hidden flex flex-col"
        >
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Standout lifts</h2>
            <span className="text-xs text-[var(--muted)]">Highlights</span>
          </div>

          <div className="divide-y divide-[var(--border)] flex-1 flex flex-col">
            {wall.summary.crownTrophies.map((crown) => {
              const isSelected = expandedId === crown.record.exerciseId;
              return (
                <button
                  key={`${crown.role}-${crown.record.exerciseId}`}
                  type="button"
                  onClick={() => focusLiftRecord(crown.record.exerciseId)}
                  className={`flex-1 w-full px-5 py-4 text-left flex flex-col justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected ? 'bg-[var(--bg)]/75' : 'hover:bg-[var(--bg)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
                    <span className={isSelected ? 'text-[var(--accent-ink)] font-medium' : ''}>
                      {crown.role} · {formatShortDate(crown.record.date)}
                    </span>
                    <span className="shrink-0">{formatPRCountLabel(crown.record.prCount)}</span>
                  </div>

                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm sm:text-base font-semibold text-[var(--text)] truncate">
                      {crown.record.name}
                    </span>
                    <span className="text-base sm:text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums shrink-0">
                      {crown.headlineValue}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-[var(--muted)] truncate">
                      {crown.record.prCount > 1
                        ? `${crown.startValue} → ${crown.headlineValue}`
                        : crown.journeyText}
                    </span>
                    {crown.record.prCount > 1 && (
                      <span className="font-medium text-[#4E6036] dark:text-[#A4BA82] shrink-0">
                        {crown.deltaLabel}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Chronological Recent Breakthroughs (anchored by date, zero duplicate #2 rank numbers) */}
        <section
          aria-label="Recent PR breakthroughs"
          className="lg:col-span-7 surface-card border border-[var(--border)] overflow-hidden flex flex-col"
        >
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Recent breakthroughs</h2>
            <span className="text-xs text-[var(--muted)]">Newest first</span>
          </div>

          <div className="divide-y divide-[var(--border)] flex-1 flex flex-col">
            {recentFeed.map((item) => {
              const isSelected = expandedId === item.exerciseId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => focusLiftRecord(item.exerciseId)}
                  className={`flex-1 w-full min-h-[60px] px-5 py-3 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[var(--bg)]/75' : 'hover:bg-[var(--bg)]/50'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-4">
                    <span className="w-12 text-xs font-medium text-[var(--muted)] tabular-nums shrink-0 whitespace-nowrap">
                      {formatShortDate(item.date)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">
                        {item.exerciseName}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate tabular-nums">
                        {item.category}
                        {item.previousLabel ? (
                          <>
                            {' '}
                            <span aria-hidden="true">·</span> Beat {item.previousLabel}
                          </>
                        ) : (
                          <>
                            {' '}
                            <span aria-hidden="true">·</span> Starting benchmark
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-sm font-semibold text-[var(--text)]">
                      {item.valueLabel}
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        item.isImprovement
                          ? 'text-[#4E6036] dark:text-[#A4BA82]'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {item.deltaLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* 3. Personal Records Ledger with Search, Sort, Muscle Filters & Expandable Curves */}
      <section aria-label="Personal records" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-sm font-semibold">Personal records</h2>
          <span className="text-xs text-[var(--muted)] tabular-nums">
            {visibleRecords.length === wall.records.length
              ? `${wall.records.length} ${wall.records.length === 1 ? 'lift' : 'lifts'}`
              : `Showing ${visibleRecords.length} of ${wall.records.length} lifts`}
          </span>
        </div>

        {/* Search + Sort Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.6}
            />
            <input
              ref={searchInputRef}
              type="text"
              inputMode="search"
              autoComplete="off"
              spellCheck={false}
              aria-label="Search milestones"
              placeholder="Search lifts (e.g. bench, squats, db press)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (visibleRecords.length > 0) {
                  setExpandedId(visibleRecords[0].exerciseId);
                }
              }}
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear milestone search"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.8} />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Sort personal records"
            className="inline-flex items-center p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] gap-1 self-start sm:self-auto shrink-0 overflow-x-auto no-scrollbar max-w-full"
          >
            {(
              [
                { id: 'recent', label: 'Recent' },
                { id: 'gain', label: 'Biggest gain' },
                { id: 'count', label: 'Most PRs' },
                { id: 'heaviest', label: 'Heaviest' },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.id && !searchQuery.trim();
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSortBy(opt.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--bg)] border border-[var(--border)] text-[var(--text)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Muscle Group Filter Bar */}
        <div
          role="group"
          aria-label="Filter personal records by muscle group"
          className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto no-scrollbar max-w-full"
        >
          {(['All', ...wall.availableCategories] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'accent-fill text-[var(--accent-fg)]'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Personal Records Table / Ledger */}
        <div className="surface-card border border-[var(--border)] overflow-hidden divide-y divide-[var(--border)]">
          {visibleRecords.length > 0 && (
            <div
              aria-hidden="true"
              className="hidden sm:grid sm:grid-cols-[minmax(0,1.6fr)_96px_minmax(130px,0.85fr)_minmax(92px,0.55fr)_20px] items-center gap-4 px-5 py-2.5 bg-[var(--bg)]/50 text-[11px] font-medium text-[var(--muted)]"
            >
              <span>Exercise</span>
              <span>Trend</span>
              <span className="text-right">Best set</span>
              <span className="text-right">Climb</span>
              <span />
            </div>
          )}

          {visibleRecords.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium">
                No milestones match
                {searchQuery.trim() ? ` "${searchQuery.trim()}"` : ''}
                {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="h-9 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : (
            visibleRecords.map((rec) => {
              const isExpanded = expandedId === rec.exerciseId;
              const bestLabel = formatMilestoneMark(rec, rec.isTimed, rec.isRepsOnly, unit);
              const totalGain = formatTotalGainLabel(rec, unit);

              return (
                <div
                  key={rec.exerciseId}
                  ref={(el) => {
                    rowRefs.current[rec.exerciseId] = el;
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedId(isExpanded ? null : rec.exerciseId)}
                    className={`w-full min-h-[64px] px-4 sm:px-5 py-3.5 text-left flex sm:grid sm:grid-cols-[minmax(0,1.6fr)_96px_minmax(130px,0.85fr)_minmax(92px,0.55fr)_20px] items-center justify-between gap-3 sm:gap-4 transition-colors cursor-pointer ${
                      isExpanded ? 'bg-[var(--bg)]/60' : 'hover:bg-[var(--bg)]/45'
                    }`}
                  >
                    {/* Col 1: Lift name + quiet metadata */}
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">
                        <HighlightText text={rec.name} query={searchQuery} />
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate tabular-nums">
                        {rec.category} <span aria-hidden="true">·</span>{' '}
                        {formatPRCountLabel(rec.prCount)} <span aria-hidden="true">·</span>{' '}
                        {rec.sessionsCount} {rec.sessionsCount === 1 ? 'session' : 'sessions'}{' '}
                        <span aria-hidden="true">·</span> {formatShortDate(rec.date)}
                      </div>
                    </div>

                    {/* Col 2: Inline Mini Sparkline (desktop) */}
                    <div className="hidden sm:flex items-center">
                      <MiniSparkline record={rec} unit={unit} />
                    </div>

                    {/* Col 3: Best set + Est. 1RM (desktop) / combined right summary (mobile) */}
                    <div className="flex items-center gap-2.5 sm:block text-right shrink-0 tabular-nums">
                      <div>
                        <div className="text-sm font-semibold text-[var(--text)] whitespace-nowrap">
                          {bestLabel}
                        </div>
                        <div className="text-[11px] text-[var(--muted)] whitespace-nowrap">
                          <span className="sm:hidden">
                            {rec.prCount > 1 ? (
                              <span className="font-medium text-[#4E6036] dark:text-[#A4BA82]">
                                {totalGain}
                              </span>
                            ) : (
                              'Benchmark'
                            )}
                          </span>
                          <span className="hidden sm:inline">
                            {rec.est1RmKg && !rec.isTimed && !rec.isRepsOnly
                              ? `1RM ${formatWeight(rec.est1RmKg, unit)}`
                              : `${rec.bestSessionTotalReps} ${
                                  rec.isTimed ? 'sec' : 'reps'
                                } best day`}
                          </span>
                        </div>
                      </div>

                      <motion.span
                        animate={{ rotate: isExpanded ? 180 : 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="sm:hidden text-[var(--muted)] inline-flex items-center justify-center"
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.7} />
                      </motion.span>
                    </div>

                    {/* Col 4: Climb / Gain (desktop) */}
                    <div className="hidden sm:block text-right tabular-nums">
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          rec.prCount > 1
                            ? 'text-[#4E6036] dark:text-[#A4BA82]'
                            : 'text-[var(--muted)] font-normal'
                        }`}
                      >
                        {rec.prCount > 1 ? totalGain : 'Benchmark'}
                      </span>
                    </div>

                    {/* Col 5: Chevron (desktop) */}
                    <motion.span
                      animate={{ rotate: isExpanded ? 180 : 0 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className="hidden sm:inline-flex items-center justify-center text-[var(--muted)]"
                    >
                      <ChevronDown className="w-4 h-4" strokeWidth={1.7} />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        key={`ladder-${rec.exerciseId}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <MilestoneLadder
                          record={rec}
                          unit={unit}
                          onOpenWorkoutDate={onOpenWorkoutDate}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
