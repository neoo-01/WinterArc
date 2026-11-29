import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown, Trophy } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { ExerciseCategory, Unit } from '../types';
import { formatWeight, parseLocalDateKey, type DetailedPRRecord } from '../utils/calculations';
import {
  buildTrophyWallData,
  filterAndSortMilestones,
  formatMilestoneMark,
  formatStepDelta,
  formatTotalGainLabel,
  getTrophyTier,
  type MilestoneSortMode,
  type TrophyTier,
} from '../utils/milestones';

interface MilestonesTabProps {
  onOpenWorkoutDate: (dateKey: string) => void;
  onStartWorkout: () => void;
}

const TIER_STYLES: Record<
  TrophyTier,
  {
    label: string;
    stroke: string;
    fillSoft: string;
    textClass: string;
    barClass: string;
    dotClass: string;
    medallionBg: string;
  }
> = {
  gold: {
    label: 'Gold',
    stroke: '#B8862D',
    fillSoft: 'rgba(184, 134, 45, 0.14)',
    textClass: 'text-[#9A6B19] dark:text-[#E2B55A]',
    barClass: 'bg-[#B8862D] dark:bg-[#E2B55A]',
    dotClass: 'bg-[#B8862D] dark:bg-[#E2B55A]',
    medallionBg: 'bg-[#B8862D]/12 border-[#B8862D]/30 text-[#9A6B19] dark:text-[#E2B55A]',
  },
  silver: {
    label: 'Silver',
    stroke: 'var(--accent-ink)',
    fillSoft: 'rgba(37, 95, 144, 0.12)',
    textClass: 'text-[var(--accent-ink)]',
    barClass: 'bg-[var(--accent-ink)]',
    dotClass: 'bg-[var(--accent-ink)]',
    medallionBg: 'bg-[var(--accent)]/25 border-[var(--accent-ink)]/25 text-[var(--accent-ink)]',
  },
  bronze: {
    label: 'Bronze',
    stroke: '#9A6B49',
    fillSoft: 'rgba(154, 107, 73, 0.13)',
    textClass: 'text-[#845939] dark:text-[#CFA17D]',
    barClass: 'bg-[#9A6B49] dark:bg-[#CFA17D]',
    dotClass: 'bg-[#9A6B49] dark:bg-[#CFA17D]',
    medallionBg: 'bg-[#9A6B49]/12 border-[#9A6B49]/28 text-[#845939] dark:text-[#CFA17D]',
  },
};

function formatShortDate(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatDateWithYear(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Custom minimalist architectural Trophy Crest SVG for the Top Shelf pedestals */
const TrophyCrestSvg: React.FC<{ tier: TrophyTier; prCount: number }> = ({ tier, prCount }) => {
  const style = TIER_STYLES[tier];
  return (
    <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 56 56" className="h-12 w-12 overflow-visible" fill="none" aria-hidden="true">
        {/* Subtle outer emblem ring */}
        <circle cx="28" cy="28" r="25" fill={style.fillSoft} stroke={style.stroke} strokeOpacity="0.32" strokeWidth="1.25" />
        {/* Minimalist cup silhouette */}
        <motion.path
          d="M20 17H36V24C36 28.4 32.4 32 28 32C23.6 32 20 28.4 20 24V17Z"
          stroke={style.stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0.3 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Handles */}
        <path
          d="M20 19H16.5C16.5 23 17.8 25.5 20.5 26M36 19H39.5C39.5 23 38.2 25.5 35.5 26"
          stroke={style.stroke}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Stem & pedestal base */}
        <path
          d="M28 32V38M22.5 38H33.5"
          stroke={style.stroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {prCount > 1 && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 text-[10px] font-semibold tabular-nums leading-none ${style.textClass}`}
          title={`${prCount} milestones`}
        >
          ×{prCount}
        </span>
      )}
    </div>
  );
};

interface MilestoneLadderProps {
  record: DetailedPRRecord;
  unit: Unit;
  onOpenWorkoutDate: (dateKey: string) => void;
}

const MilestoneLadder: React.FC<MilestoneLadderProps> = ({ record, unit, onOpenWorkoutDate }) => {
  const tier = getTrophyTier(record);
  const tierStyle = TIER_STYLES[tier];

  // Show newest Crown PR at top, climbing down to Starting mark at bottom
  const rungs = useMemo(() => {
    const items = record.history.map((m, idx) => {
      const prev = idx > 0 ? record.history[idx - 1] : null;
      return {
        key: `${record.exerciseId}-${m.date}-${idx}`,
        index: idx,
        isCurrentCrown: idx === record.history.length - 1,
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
    <div className="px-4 sm:px-5 pb-5 pt-1 space-y-4">
      {/* Total Climb Overview Strip */}
      <div className="rounded-xl bg-[var(--bg)]/85 border border-[var(--border)] px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span className="text-[var(--muted)]">Started {startValue}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">→</span>
            <span className="font-semibold text-[var(--text)]">Best {bestValue}</span>
          </div>
          <div className="flex items-center gap-2 tabular-nums">
            <span className={`font-semibold ${record.prCount > 1 ? 'text-[#4E6036] dark:text-[#A4BA82]' : 'text-[var(--muted)]'}`}>
              {totalGain}
            </span>
            {record.est1RmKg && !record.isTimed && !record.isRepsOnly && (
              <>
                <span aria-hidden="true" className="text-[var(--muted)]">·</span>
                <span className="text-[var(--muted)]">
                  Est. 1RM {formatWeight(record.est1RmKg, unit)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Progressive climb bar */}
        <div className="h-1.5 w-full rounded-full bg-[var(--border)]/65 overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className={`h-full origin-left rounded-full ${tierStyle.barClass}`}
            style={{
              width: `${Math.min(100, Math.max(22, record.prCount * 25))}%`,
            }}
          />
        </div>
      </div>

      {/* Animated Vertical Milestone Ladder */}
      <div className="relative pl-6">
        {/* Vertical Spine Drawing Smoothly */}
        {rungs.length > 1 && (
          <motion.span
            aria-hidden="true"
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-[9px] top-3 bottom-6 w-[2px] origin-top bg-[var(--border)]"
          />
        )}

        <ol className="space-y-3" aria-label={`${record.name} milestone ladder`}>
          {rungs.map((rung, visualIdx) => (
            <motion.li
              key={rung.key}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.28,
                delay: Math.min(0.32, visualIdx * 0.065),
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative flex flex-wrap items-center justify-between gap-3 py-1"
            >
              {/* Ladder Node */}
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{
                  type: 'spring',
                  stiffness: 420,
                  damping: 22,
                  delay: Math.min(0.32, visualIdx * 0.065 + 0.04),
                }}
                className={`absolute -left-6 top-2 flex items-center justify-center rounded-full ${
                  rung.isCurrentCrown
                    ? `h-5 w-5 ${tierStyle.dotClass} ring-4 ring-[var(--surface)]`
                    : rung.isStartingMark
                    ? 'h-3.5 w-3.5 left-[-21px] top-2.5 bg-[var(--border)] ring-4 ring-[var(--surface)]'
                    : 'h-3.5 w-3.5 left-[-21px] top-2.5 bg-[var(--accent-ink)]/75 ring-4 ring-[var(--surface)]'
                }`}
              >
                {rung.isCurrentCrown && (
                  <Trophy className="w-2.5 h-2.5 text-white" strokeWidth={2.4} />
                )}
              </motion.span>

              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    className={`text-sm tabular-nums ${
                      rung.isCurrentCrown ? 'font-semibold text-[var(--text)]' : 'font-medium text-[var(--text)]'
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
                  {rung.isCurrentCrown && !rung.isStartingMark
                    ? 'Current PR'
                    : rung.isStartingMark
                    ? 'Starting mark'
                    : `Milestone #${rung.index + 1}`}{' '}
                  <span aria-hidden="true">·</span> {formatDateWithYear(rung.milestone.date)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenWorkoutDate(rung.milestone.date)}
                className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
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
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const wall = useMemo(() => buildTrophyWallData(workouts, unit), [workouts, unit]);

  const visibleRecords = useMemo(
    () => filterAndSortMilestones(wall.records, selectedCategory, sortBy),
    [wall.records, selectedCategory, sortBy]
  );

  const recentFeed = useMemo(() => {
    const improvements = wall.breakthroughs.filter((b) => b.isImprovement);
    return (improvements.length > 0 ? improvements : wall.breakthroughs).slice(0, 6);
  }, [wall.breakthroughs]);

  const focusTrophyLadder = (exerciseId: string) => {
    setSelectedCategory('All');
    setExpandedId(exerciseId);
    window.setTimeout(() => {
      const node = rowRefs.current[exerciseId];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);
  };

  if (wall.records.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Milestones</h1>
          <p className="text-sm text-[var(--muted)]">
            Every personal record you beat earns its place on your shelf.
          </p>
        </div>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card border border-[var(--border)] p-8 sm:p-12 flex flex-col items-center text-center space-y-4"
        >
          <div className="h-16 w-16 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
            <Trophy className="w-7 h-7" strokeWidth={1.5} />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-base font-semibold">Your trophy shelf is waiting</h2>
            <p className="text-sm text-[var(--muted)]">
              Finish your first workout to set your starting benchmarks. Every heavier set, extra rep, or longer hold builds your milestone ladder automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartWorkout}
            className="h-11 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer hover:opacity-95 transition-opacity"
          >
            <span>Log your first workout</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.8} />
          </button>
        </motion.section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Clean Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Milestones</h1>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            Your personal records and every step you climbed past your previous best.
          </p>
        </div>
        <div className="text-xs text-[var(--muted)] tabular-nums">
          {wall.summary.totalPRsBroken > 0
            ? `${wall.summary.totalPRsBroken} ${wall.summary.totalPRsBroken === 1 ? 'record' : 'records'} broken · ${wall.summary.totalLiftsTracked} lifts tracked`
            : `${wall.summary.totalLiftsTracked} ${wall.summary.totalLiftsTracked === 1 ? 'lift' : 'lifts'} benchmarked`}
        </div>
      </div>

      {/* 2. Hero Focal Anchor: Top Trophy Shelf (Crown Trophies) */}
      <section aria-label="Top shelf trophies" className="space-y-3">
        <div
          className={`grid grid-cols-1 gap-4 ${
            wall.summary.crownTrophies.length >= 3
              ? 'md:grid-cols-3'
              : wall.summary.crownTrophies.length === 2
              ? 'md:grid-cols-2'
              : ''
          }`}
        >
          {wall.summary.crownTrophies.map((crown, idx) => {
            const tierStyle = TIER_STYLES[crown.tier];
            const isSelected = expandedId === crown.record.exerciseId;
            return (
              <motion.button
                key={`${crown.role}-${crown.record.exerciseId}`}
                type="button"
                onClick={() => focusTrophyLadder(crown.record.exerciseId)}
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.985 }}
                transition={{
                  duration: 0.34,
                  delay: idx * 0.075,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={`group relative surface-card border p-5 text-left flex flex-col justify-between gap-4 overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ink)] ${
                  isSelected
                    ? 'border-[var(--accent-ink)]'
                    : 'border-[var(--border)] hover:border-[var(--accent-ink)]/70'
                }`}
              >
                {/* Subtle one-shot metallic light sheen sweep across the trophy pedestal on arrival */}
                <motion.span
                  aria-hidden="true"
                  initial={{ x: '-120%', opacity: 0 }}
                  animate={{ x: '220%', opacity: [0, 0.35, 0] }}
                  transition={{
                    duration: 0.9,
                    delay: 0.25 + idx * 0.14,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/45 dark:via-white/10 to-transparent"
                />

                <div className="flex items-start justify-between gap-3 w-full relative z-10">
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs text-[var(--muted)] truncate">
                      <span>{crown.role}</span>{' '}
                      <span aria-hidden="true">·</span>{' '}
                      <span className="tabular-nums">{formatShortDate(crown.record.date)}</span>
                    </div>
                    <div className="text-base font-semibold tracking-tight text-[var(--text)] truncate">
                      {crown.record.name}
                    </div>
                  </div>
                  <TrophyCrestSvg tier={crown.tier} prCount={crown.record.prCount} />
                </div>

                <div className="space-y-2 w-full">
                  <div className="text-2xl sm:text-[26px] font-semibold tracking-tight tabular-nums leading-none">
                    {crown.headlineValue}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--muted)] truncate tabular-nums">
                      {crown.journeyText}
                    </span>
                    <span className={`font-medium shrink-0 ${tierStyle.textClass}`}>
                      {tierStyle.label}
                    </span>
                  </div>
                </div>

                {/* Architectural shelf base line drawing progressively */}
                <div className="h-[3px] w-full rounded-full bg-[var(--border)]/50 overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{
                      duration: 0.65,
                      delay: 0.16 + idx * 0.09,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`h-full origin-left rounded-full ${tierStyle.barClass}`}
                    style={{
                      width: `${Math.min(100, Math.max(32, crown.record.prCount * 26))}%`,
                    }}
                  />
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* 3. Recent Breakthroughs Timeline */}
      {recentFeed.length > 0 && (
        <section
          aria-label="Recent PR breakthroughs"
          className="surface-card border border-[var(--border)] overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Recent breakthroughs</h2>
            <span className="text-xs text-[var(--muted)]">Tap any record to inspect ladder</span>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {recentFeed.map((item, idx) => {
              const tierStyle = TIER_STYLES[item.tier];
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  onClick={() => focusTrophyLadder(item.exerciseId)}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.24,
                    delay: 0.06 + idx * 0.04,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="w-full min-h-[56px] px-5 py-3 text-left flex items-center justify-between gap-4 hover:bg-[var(--bg)]/65 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-3.5">
                    <span
                      className={`w-7 text-xs font-semibold tabular-nums shrink-0 ${tierStyle.textClass}`}
                    >
                      #{item.stepNumber}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text)] truncate">
                        {item.exerciseName}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate tabular-nums">
                        {formatShortDate(item.date)} <span aria-hidden="true">·</span> {item.category}
                        {item.previousLabel ? (
                          <>
                            {' '}
                            <span aria-hidden="true">·</span> beat {item.previousLabel}
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-sm font-semibold text-[var(--text)]">{item.valueLabel}</div>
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
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Full Trophy Collection & Expandable Milestone Ladders */}
      <section aria-label="All exercise trophies" className="space-y-3">
        {/* Filter & Sort Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          {/* Muscle Group Segmented Filter */}
          <div
            role="group"
            aria-label="Filter trophies by muscle group"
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
                  className={`relative h-9 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[var(--accent-fg)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="milestone-cat-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-lg accent-fill"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>

          {/* Sort Mode Selector */}
          <div
            role="group"
            aria-label="Sort trophies"
            className="inline-flex items-center p-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] gap-1 self-start sm:self-auto shrink-0"
          >
            {(
              [
                { id: 'recent', label: 'Recent' },
                { id: 'gain', label: 'Biggest gain' },
                { id: 'count', label: 'Most PRs' },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSortBy(opt.id)}
                  className={`relative h-9 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[var(--text)]'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="milestone-sort-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[var(--bg)] border border-[var(--border)]"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Trophy Wall Rows */}
        <div className="surface-card border border-[var(--border)] overflow-hidden divide-y divide-[var(--border)]">
          {visibleRecords.map((rec, idx) => {
            const isExpanded = expandedId === rec.exerciseId;
            const tier = getTrophyTier(rec);
            const tierStyle = TIER_STYLES[tier];
            const bestLabel = formatMilestoneMark(rec, rec.isTimed, rec.isRepsOnly, unit);
            const startLabel = formatMilestoneMark(
              {
                weightKg: rec.firstWeightKg,
                weightType: rec.history[0]?.weightType ?? rec.weightType,
                reps: rec.firstReps,
              },
              rec.isTimed,
              rec.isRepsOnly,
              unit
            );
            const totalGain = formatTotalGainLabel(rec, unit);

            return (
              <motion.div
                key={rec.exerciseId}
                ref={(el) => {
                  rowRefs.current[rec.exerciseId] = el;
                }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.22,
                  delay: Math.min(0.28, idx * 0.03),
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? null : rec.exerciseId)}
                  className={`w-full min-h-[70px] px-4 sm:px-5 py-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isExpanded ? 'bg-[var(--bg)]/55' : 'hover:bg-[var(--bg)]/45'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Tactile Brushed Medallion */}
                    <div
                      className={`h-10 w-10 rounded-xl border flex flex-col items-center justify-center shrink-0 ${tierStyle.medallionBg}`}
                      aria-hidden="true"
                    >
                      <Trophy className="w-4 h-4" strokeWidth={1.8} />
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-[var(--text)] truncate">
                        {rec.name}
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate tabular-nums">
                        {rec.category} <span aria-hidden="true">·</span> {rec.prCount}{' '}
                        {rec.prCount === 1 ? 'mark' : 'PRs'} <span aria-hidden="true">·</span>{' '}
                        {formatShortDate(rec.date)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-semibold text-[var(--text)]">{bestLabel}</div>
                      <div className="text-xs flex items-center justify-end gap-1.5">
                        {rec.prCount > 1 && (
                          <span className="hidden sm:inline text-[var(--muted)]">
                            from {startLabel} ·
                          </span>
                        )}
                        <span
                          className={`font-medium ${
                            rec.prCount > 1
                              ? 'text-[#4E6036] dark:text-[#A4BA82]'
                              : 'text-[var(--muted)]'
                          }`}
                        >
                          {totalGain}
                        </span>
                      </div>
                    </div>

                    <motion.span
                      animate={{ rotate: isExpanded ? 180 : 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="text-[var(--muted)] inline-flex items-center justify-center"
                    >
                      <ChevronDown className="w-4 h-4" strokeWidth={1.7} />
                    </motion.span>
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      key={`ladder-${rec.exerciseId}`}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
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
              </motion.div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
