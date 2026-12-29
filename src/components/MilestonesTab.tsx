/**
 * @file src/components/MilestonesTab.tsx
 * Lazy-loaded Milestones tab featuring compact 4-stat strip, Standout lifts, Personal records with animated hover/touch ProgressionSparkline, Share PR actions, Strength standards, and Muscle-group volume.
 *
 * Links:
 * - Imports: src/components/HighlightText.tsx, src/components/MilestonesInsightsSection.tsx, src/components/ShareCardModal.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/calculations.ts, src/utils/milestones.ts, src/utils/shareCard.ts
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Loaded dynamically by AuthGateAndShell. Duplicate Recent breakthroughs strip was intentionally removed.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  Dumbbell,
  Search,
  Share2,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { ExerciseCategory, Unit } from '../types';
import {
  displayWeightNumber,
  formatDurationSeconds,
  formatWeight,
  getLatestWeight,
  parseLocalDateKey,
  toLocalDateKey,
  type DetailedPRRecord,
} from '../utils/calculations';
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
import { MilestonesInsightsSection } from './MilestonesInsightsSection';
import { ShareCardModal } from './ShareCardModal';
import type { ShareCardPayload } from '../utils/shareCard';

/**
 * MilestonesTab presents personal records, interactive progression curves, standout lifts,
 * strength standards, and weekly muscle-group volume in one focused view.
 *
 * Rework notes (important for future code cleaning):
 * - Removed the bloated "PR timeline" and "Workout history" sections from MilestonesInsightsSection
 *   and removed the redundant "Recent breakthroughs" strip here so Personal Records is the clear
 *   primary centerpiece.
 * - Added Share PR buttons directly on the Hero Latest PR card and inside each expanded lift
 *   ladder so users can still export PR PNG cards without needing the removed PR timeline.
 * - Upgraded ProgressionSparkline to an animated SVG chart with pointer/touch hover crosshair
 *   and a dynamic floating tooltip showing exact date, logged set, metric value, and PR badge.
 *
 * Linked to:
 * - src/utils/milestones.ts (buildTrophyWallData, buildSparklineSeries, filterAndSortMilestones)
 * - src/components/MilestonesInsightsSection.tsx (Strength standards + Muscle-group volume)
 * - src/components/ShareCardModal.tsx (exports PR PNG cards)
 */
interface MilestonesTabProps {
  onOpenWorkoutDate: (dateKey: string) => void;
  onStartWorkout: () => void;
}

// Formats YYYY-MM-DD as "Dec 28" for compact inline labels.
function formatShortDate(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Formats YYYY-MM-DD as "Dec 28, 2026" for tooltips, ladders, and share cards.
function formatDateWithYear(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Formats a single numeric Y-axis tick (duration, reps, or converted weight) cleanly.
function formatMetricTick(
  rawValue: number,
  isTimed: boolean,
  isRepsOnly: boolean,
  unit: Unit
): string {
  if (isTimed) return formatDurationSeconds(Math.round(rawValue));
  if (isRepsOnly) return `${Math.round(rawValue)}r`;
  return `${Math.round(displayWeightNumber(rawValue, unit))}`;
}

/**
 * Compact gradient-shaded inline trend curve used on Standout Lifts and collapsed Personal
 * Record rows. Kept intentionally non-interactive so rows remain single-click accordions.
 */
const MiniSparkline: React.FC<{
  record: DetailedPRRecord;
  unit: Unit;
  width?: number;
  height?: number;
  className?: string;
}> = ({ record, unit, width = 88, height = 28, className = 'w-[88px] h-[28px]' }) => {
  const gradId = useId();
  const series = useMemo(() => buildSparklineSeries(record, unit), [record, unit]);

  if (series.length < 2) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)] tabular-nums whitespace-nowrap">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--border)]" />
        <span>First mark</span>
      </div>
    );
  }

  const padX = 4;
  const padY = 4;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const coords = series.map((pt) => ({
    ...pt,
    x: padX + pt.normX * plotW,
    y: padY + (1 - pt.normY) * plotH,
  }));

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(height - 2).toFixed(
    1
  )} L ${coords[0].x.toFixed(1)} ${(height - 2).toFixed(1)} Z`;

  const last = coords[coords.length - 1];
  const isUpward = coords[coords.length - 1].rawValue > coords[0].rawValue;
  const strokeColor = isUpward ? 'var(--ontrack)' : 'var(--accent-ink)';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`${className} overflow-visible shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.8" fill={strokeColor} />
    </svg>
  );
};

/**
 * Interactive, animated progression graph rendered inside each expanded Personal Record card.
 *
 * Key design choices (keep intact during future code cleaning):
 * - Uses Framer Motion pathLength drawing on mount + staggered node pop-in so opening a lift
 *   feels crisp and alive without causing layout shifts.
 * - Pointer move/down snaps to the nearest horizontal data point across the full SVG plot area,
 *   so users never need to pixel-hunt small circles on desktop mouse or mobile touch.
 * - Clamps the floating HTML tooltip horizontally inside the card container (leftPct between
 *   14% and 86%) so edge points never clip outside the viewport on 390px screens.
 * - Displays subtle min/mid/max Y-axis ticks so the curve always has clear numeric scale.
 */
const ProgressionSparkline: React.FC<{
  record: DetailedPRRecord;
  unit: Unit;
}> = ({ record, unit }) => {
  const gradId = useId();
  const series = useMemo(() => buildSparklineSeries(record, unit), [record, unit]);
  // Index of the currently hovered/tapped/focused session point; null hides crosshair + tooltip.
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Reset hover selection if the user switches/re-renders with a different exercise record.
  useEffect(() => {
    setActiveIdx(null);
  }, [record.exerciseId]);

  if (series.length < 2) return null;

  const width = 840;
  const height = 168;
  const padX = 48; // Leaves room on the left for Y-axis min/mid/max tick labels.
  const padRight = 22;
  const padTop = 20;
  const padBottom = 30;
  const plotW = width - padX - padRight;
  const plotH = height - padTop - padBottom;

  const rawValues = series.map((p) => p.rawValue);
  const minVal = Math.min(...rawValues);
  const maxVal = Math.max(...rawValues);
  const midVal = (minVal + maxVal) / 2;

  const coords = series.map((pt) => ({
    ...pt,
    x: padX + pt.normX * plotW,
    y: padTop + (1 - pt.normY) * plotH,
  }));

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    height - padBottom
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`;

  const metricLabel = record.isTimed
    ? 'Duration progression'
    : record.isRepsOnly
    ? 'Top-set reps progression'
    : 'Estimated 1RM progression';

  const activePoint =
    activeIdx !== null && activeIdx >= 0 && activeIdx < coords.length ? coords[activeIdx] : null;

  // Snaps pointer X coordinate inside the SVG viewBox to the nearest session data point.
  const handlePointerUpdate = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const viewX = ((clientX - rect.left) / rect.width) * width;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - viewX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    setActiveIdx(bestIdx);
  };

  // Clamp tooltip horizontal anchor so leftmost and rightmost points stay completely visible.
  const tooltipLeftPct = activePoint
    ? Math.min(84, Math.max(16, (activePoint.x / width) * 100))
    : 50;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
        <span className="font-medium text-[var(--text)]/85">{metricLabel}</span>
        <span>
          {activePoint
            ? `${formatDateWithYear(activePoint.date)} · ${activePoint.label}`
            : `Hover or tap curve · ${formatShortDate(coords[0].date)} – ${formatShortDate(
                coords[coords.length - 1].date
              )}`}
        </span>
      </div>

      <div
        className="relative w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 select-none"
        onMouseLeave={() => setActiveIdx(null)}
      >
        {/* Dynamic floating tooltip anchored cleanly to the active hovered/tapped point */}
        <AnimatePresence>
          {activePoint && (
            <motion.div
              key={`tip-${activePoint.date}-${activeIdx}`}
              initial={{ opacity: 0, y: 4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 2, scale: 0.96 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              style={{ left: `${tooltipLeftPct}%` }}
              className="pointer-events-none absolute top-2 -translate-x-1/2 z-10 rounded-lg border border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-xs shadow-lg px-2.5 py-1.5 text-center whitespace-nowrap tabular-nums"
              role="status"
            >
              <div className="flex items-center justify-center gap-1.5 text-[10px] text-[var(--muted)]">
                <span>{formatDateWithYear(activePoint.date)}</span>
                {activePoint.isPR && (
                  <span className="font-bold text-[#6B7F4E] uppercase tracking-wider">PR</span>
                )}
              </div>
              <div className="text-xs font-semibold text-[var(--text)]">{activePoint.label}</div>
              {!record.isTimed && !record.isRepsOnly && (
                <div className="text-[10px] text-[var(--accent-ink)] font-medium">
                  e1RM {formatWeight(activePoint.rawValue, unit)}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[148px] sm:h-[168px] overflow-visible touch-pan-y cursor-crosshair"
          role="img"
          aria-label={`${record.name} ${metricLabel.toLowerCase()} across ${series.length} sessions`}
          onMouseMove={(e) => handlePointerUpdate(e.clientX)}
          onClick={(e) => handlePointerUpdate(e.clientX)}
          onTouchStart={(e) => {
            if (e.touches[0]) handlePointerUpdate(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointerUpdate(e.touches[0].clientX);
          }}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-ink)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal gridlines + Y-axis reference labels for min, mid, and max */}
          {[
            { y: padTop, val: maxVal },
            { y: padTop + plotH / 2, val: midVal },
            { y: height - padBottom, val: minVal },
          ].map((tick, idx) => (
            <g key={`tick-${idx}`}>
              <line
                x1={padX}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="var(--border)"
                strokeDasharray={idx === 2 ? undefined : '4 5'}
                strokeWidth="1"
              />
              <text
                x={padX - 10}
                y={tick.y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--muted)"
                className="tabular-nums"
              >
                {formatMetricTick(tick.val, record.isTimed, record.isRepsOnly, unit)}
              </text>
            </g>
          ))}

          {/* X-axis start and end date labels */}
          <text
            x={padX}
            y={height - 8}
            textAnchor="start"
            fontSize="11"
            fill="var(--muted)"
            className="tabular-nums"
          >
            {formatShortDate(coords[0].date)}
          </text>
          <text
            x={width - padRight}
            y={height - 8}
            textAnchor="end"
            fontSize="11"
            fill="var(--muted)"
            className="tabular-nums"
          >
            {formatShortDate(coords[coords.length - 1].date)}
          </text>

          {/* Fading gradient fill beneath the progression line */}
          <motion.path
            d={areaPath}
            fill={`url(#${gradId})`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.55, delay: 0.12, ease: 'easeOut' }}
          />

          {/* Main progression curve draws smoothly from left to right when a lift opens */}
          <motion.path
            d={linePath}
            fill="none"
            stroke="var(--accent-ink)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          />

          {/* Vertical dashed crosshair snapped to the hovered/tapped session point */}
          {activePoint && (
            <line
              x1={activePoint.x}
              y1={padTop}
              x2={activePoint.x}
              y2={height - padBottom}
              stroke="var(--accent-ink)"
              strokeOpacity="0.45"
              strokeWidth="1.4"
              strokeDasharray="3 4"
            />
          )}

          {/* Staggered animated data nodes; hovered node scales up with a subtle outer ring */}
          {coords.map((pt, idx) => {
            const isHovered = activeIdx === idx;
            return (
              <g key={`${pt.date}-${idx}`}>
                {isHovered && (
                  <motion.circle
                    cx={pt.x}
                    cy={pt.y}
                    r="11"
                    fill="var(--accent-ink)"
                    fillOpacity="0.16"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.15 }}
                  />
                )}
                <motion.circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 6 : pt.isPR ? 4.8 : 3.2}
                  fill={pt.isPR || isHovered ? 'var(--accent-ink)' : 'var(--surface)'}
                  stroke="var(--accent-ink)"
                  strokeWidth={isHovered ? 2.2 : 1.8}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{
                    duration: 0.24,
                    delay: Math.min(0.45, 0.12 + idx * 0.04),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface MilestoneLadderProps {
  record: DetailedPRRecord;
  unit: Unit;
  onOpenWorkoutDate: (dateKey: string) => void;
  onSharePR: (payload: ShareCardPayload) => void;
}

/**
 * Expanded detail panel inside each Personal Record card:
 * - 4 compact summary tiles (Started, Current PR, Total climb, Est. 1RM / session total)
 * - Animated & interactive ProgressionSparkline
 * - Vertical PR history ladder with direct Share PR & View workout actions
 */
const MilestoneLadder: React.FC<MilestoneLadderProps> = ({
  record,
  unit,
  onOpenWorkoutDate,
  onSharePR,
}) => {
  // Display newest PR at top, stepping down chronologically to the starting benchmark.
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
        previousText: prev
          ? formatMilestoneMark(prev, record.isTimed, record.isRepsOnly, unit)
          : null,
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
    <div className="px-4 sm:px-5 pb-5 pt-4 space-y-5 border-t border-[var(--border)]/80 bg-[var(--bg)]/55">
      {/* 4 Mini Summary Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
        <div className="rounded-xl border border-[var(--border)]/85 bg-[var(--surface)] px-3.5 py-2.5 space-y-0.5">
          <div className="text-[11px] text-[var(--muted)]">Started</div>
          <div className="text-xs sm:text-sm font-semibold text-[var(--text)] truncate">
            {startValue}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)]/85 bg-[var(--surface)] px-3.5 py-2.5 space-y-0.5">
          <div className="text-[11px] text-[var(--muted)]">Current PR</div>
          <div className="text-xs sm:text-sm font-semibold text-[var(--accent-ink)] truncate">
            {bestValue}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)]/85 bg-[var(--surface)] px-3.5 py-2.5 space-y-0.5">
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
        <div className="rounded-xl border border-[var(--border)]/85 bg-[var(--surface)] px-3.5 py-2.5 space-y-0.5">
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

      {/* Animated & Interactive Progression Curve */}
      <ProgressionSparkline record={record} unit={unit} />

      {/* Vertical PR History Ladder with per-PR Share button (replaces old PR timeline sharing) */}
      <div className="relative pl-7 pt-1">
        {rungs.length > 1 && (
          <span
            aria-hidden="true"
            className="absolute left-[9px] top-4 bottom-6 w-[2px] bg-[var(--border)]"
          />
        )}

        <ol className="space-y-2.5" aria-label={`${record.name} PR history`}>
          {rungs.map((rung) => (
            <li
              key={rung.key}
              className="relative flex flex-wrap items-center justify-between gap-3 py-1"
            >
              {/* Timeline node aligned precisely on x = 10px */}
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
                    <span className="text-xs font-semibold tabular-nums text-[#4E6036] dark:text-[#A4BA82]">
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

              <div className="flex items-center gap-2 shrink-0">
                {rung.isCurrentBest && (
                  <button
                    type="button"
                    onClick={() =>
                      onSharePR({
                        kind: 'pr',
                        exerciseName: record.name,
                        category: record.category,
                        valueLabel: rung.valueText,
                        previousLabel: rung.previousText,
                        deltaLabel: rung.deltaText,
                        dateLabel: formatDateWithYear(rung.milestone.date),
                      })
                    }
                    aria-label={`Share PR card for ${record.name}`}
                    title="Share PR image"
                    className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--accent-ink)] hover:border-[var(--accent-ink)] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenWorkoutDate(rung.milestone.date)}
                  className="glow-btn h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>View workout</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
                </button>
              </div>
            </li>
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
  const { settings, profile, workouts, weightLogs } = useGymData();
  const latestWeight = useMemo(() => getLatestWeight(weightLogs), [weightLogs]);
  const bodyWeightKg = latestWeight?.weightKg ?? profile?.weightKg ?? 75;
  const userSex = profile?.sex ?? 'male';
  const unit: Unit = settings?.unit ?? 'kg';

  const [selectedCategory, setSelectedCategory] = useState<ExerciseCategory | 'All'>('All');
  const [sortBy, setSortBy] = useState<MilestoneSortMode>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [closingId, setClosingId] = useState<string | null>(null);
  // Controls ShareCardModal for exporting PR PNG cards directly from the hero or lift ladders.
  const [sharePayload, setSharePayload] = useState<ShareCardPayload | null>(null);

  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keeps the closing accordion mounted for 250ms so its CSS collapse animation finishes cleanly.
  const toggleExpandedId = (nextId: string | null) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (expandedId && expandedId !== nextId) {
      const prev = expandedId;
      setClosingId(prev);
      closeTimerRef.current = window.setTimeout(() => {
        setClosingId((cur) => (cur === prev ? null : cur));
        closeTimerRef.current = null;
      }, 250);
    } else if (nextId === closingId) {
      setClosingId(null);
    }
    setExpandedId(nextId);
  };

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
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const visibleRecords = useMemo(
    () => filterAndSortMilestones(wall.records, selectedCategory, sortBy, searchQuery),
    [wall.records, selectedCategory, sortBy, searchQuery]
  );

  // Clears filters, opens the targeted lift's interactive progression card, and scrolls it into view.
  const focusLiftRecord = (exerciseId: string) => {
    setSelectedCategory('All');
    setSearchQuery('');
    toggleExpandedId(exerciseId);
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      const node = rowRefs.current[exerciseId];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      scrollTimerRef.current = null;
    }, 140);
  };

  if (wall.records.length === 0) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Milestones</h1>
          <p className="text-sm text-[var(--muted)]">
            Track your personal records, progression curves, and weekly muscle-group volume.
          </p>
        </div>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="surface-card border border-[var(--border)] p-8 sm:p-12 flex flex-col items-center text-center space-y-4"
        >
          <div className="h-14 w-14 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-ink)]">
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
      {/* 1. Calm Hero Header + Latest PR Spotlight with quick Share action */}
      <section
        aria-label="Milestones overview"
        className="relative overflow-hidden surface-card border border-[var(--border)] p-5 sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-25 dark:opacity-20"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--accent) 70%, transparent) 0%, transparent 70%)',
          }}
        />

        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent-ink)]">
              <Trophy className="w-3.5 h-3.5" strokeWidth={1.9} />
              <span>Personal Records & Progression</span>
            </div>
            <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight leading-tight">
              Milestones
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)] tabular-nums max-w-xl">
              {wall.summary.totalPRsBroken > 0
                ? `${wall.summary.totalPRsBroken} personal ${
                    wall.summary.totalPRsBroken === 1 ? 'record' : 'records'
                  } broken across ${wall.summary.totalLiftsTracked} lifts and ${
                    wall.summary.totalSessionsTracked
                  } logged entries.`
                : `Starting benchmarks recorded across ${wall.summary.totalLiftsTracked} lifts. Beat any mark to light up your climb.`}
            </p>
          </div>

          {latest && (
            <div className="flex items-stretch gap-2 shrink-0">
              <button
                type="button"
                onClick={() => focusLiftRecord(latest.exerciseId)}
                className="interactive-card group text-left rounded-2xl border border-[var(--border)] bg-[var(--bg)]/85 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer flex-1 md:min-w-[240px]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--muted)] tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--ontrack)] shrink-0" />
                    <span>
                      {latest.isImprovement ? 'Latest PR' : 'Latest mark'} ·{' '}
                      {formatShortDate(latest.date)}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[var(--text)] truncate">
                    {latest.exerciseName}
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-lg font-semibold tracking-tight text-[var(--accent-ink)] whitespace-nowrap">
                      {latest.valueLabel}
                    </span>
                    {latest.isImprovement && (
                      <span className="text-xs font-semibold text-[#4E6036] dark:text-[#A4BA82] whitespace-nowrap">
                        {latest.deltaLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-9 w-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--muted)] group-hover:text-[var(--accent-ink)] group-hover:border-[var(--accent-ink)]/50 transition-colors shrink-0">
                  <ArrowRight
                    className="w-4 h-4 group-hover:translate-x-0.5 transition-transform"
                    strokeWidth={1.75}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSharePayload({
                    kind: 'pr',
                    exerciseName: latest.exerciseName,
                    category: latest.category,
                    valueLabel: latest.valueLabel,
                    previousLabel: latest.previousLabel,
                    deltaLabel: latest.deltaLabel,
                    dateLabel: formatDateWithYear(latest.date),
                  })
                }
                aria-label={`Share latest PR card for ${latest.exerciseName}`}
                title="Share latest PR card"
                className="w-11 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/85 flex items-center justify-center text-[var(--muted)] hover:text-[var(--accent-ink)] hover:border-[var(--accent-ink)]/60 cursor-pointer shrink-0 transition-colors"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Compact 4-Metric Hairline Strip (lighter than 4 separate boxed cards) */}
      <section
        aria-label="Strength metrics"
        className="surface-card border border-[var(--border)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]/80 overflow-hidden tabular-nums"
      >
        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-[11px] font-medium text-[var(--muted)]">PRs broken</div>
          <div className="text-2xl font-semibold tracking-tight text-[var(--text)]">
            {wall.summary.totalPRsBroken}
          </div>
          <div className="text-xs text-[var(--muted)] truncate">
            {wall.summary.totalSessionsTracked} logged entries
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1 border-l border-[var(--border)]/80 lg:border-l-0">
          <div className="text-[11px] font-medium text-[var(--muted)]">Lifts tracked</div>
          <div className="text-2xl font-semibold tracking-tight text-[var(--text)]">
            {wall.summary.totalLiftsTracked}
          </div>
          <div className="text-xs text-[var(--muted)] truncate">
            {wall.availableCategories.length}{' '}
            {wall.availableCategories.length === 1 ? 'muscle group' : 'muscle groups'}
          </div>
        </div>

        {heaviestLift ? (
          <button
            type="button"
            onClick={() => focusLiftRecord(heaviestLift.exerciseId)}
            className="text-left p-4 sm:p-5 space-y-1 hover:bg-[var(--bg)]/55 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--muted)]">
              <span>Heaviest lift</span>
              <Dumbbell className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.7} />
            </div>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text)] truncate">
              {formatMilestoneMark(heaviestLift, false, false, unit)}
            </div>
            <div className="text-xs text-[var(--muted)] truncate">{heaviestLift.name}</div>
          </button>
        ) : (
          <div className="p-4 sm:p-5 space-y-1">
            <div className="text-[11px] font-medium text-[var(--muted)]">Milestones logged</div>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text)]">
              {wall.summary.totalMilestonesLogged}
            </div>
            <div className="text-xs text-[var(--muted)] truncate">Bodyweight & timed</div>
          </div>
        )}

        {biggestClimber ? (
          <button
            type="button"
            onClick={() => focusLiftRecord(biggestClimber.exerciseId)}
            className="text-left p-4 sm:p-5 space-y-1 border-l border-[var(--border)]/80 lg:border-l-0 hover:bg-[var(--bg)]/55 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--muted)]">
              <span>Biggest climb</span>
              <TrendingUp className="w-3.5 h-3.5 text-[#4E6036] dark:text-[#A4BA82]" strokeWidth={1.8} />
            </div>
            <div className="text-2xl font-semibold tracking-tight text-[#4E6036] dark:text-[#A4BA82] truncate">
              {formatTotalGainLabel(biggestClimber, unit)}
            </div>
            <div className="text-xs text-[var(--muted)] truncate">{biggestClimber.name}</div>
          </button>
        ) : (
          <div className="p-4 sm:p-5 space-y-1 border-l border-[var(--border)]/80 lg:border-l-0">
            <div className="text-[11px] font-medium text-[var(--muted)]">Latest session</div>
            <div className="text-2xl font-semibold tracking-tight text-[var(--text)] truncate">
              {latest ? formatShortDate(latest.date) : '—'}
            </div>
            <div className="text-xs text-[var(--muted)] truncate">
              {latest ? latest.exerciseName : 'No records yet'}
            </div>
          </div>
        )}
      </section>

      {/* 3. Standout Lifts — Quick Jump Cards with Mini Sparklines */}
      {wall.summary.crownTrophies.length > 0 && (
        <section aria-label="Standout lifts" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <h2 className="text-sm font-semibold">Standout lifts</h2>
            <span className="text-xs text-[var(--muted)]">Tap any lift to inspect curve</span>
          </div>

          <div
            className={`grid grid-cols-1 gap-3.5 ${
              wall.summary.crownTrophies.length === 1
                ? 'md:grid-cols-1'
                : wall.summary.crownTrophies.length === 2
                ? 'md:grid-cols-2'
                : 'md:grid-cols-3'
            }`}
          >
            {wall.summary.crownTrophies.map((crown, idx) => {
              const isSelected = expandedId === crown.record.exerciseId;
              const accentBarClass =
                idx === 0
                  ? 'bg-[var(--accent-ink)]'
                  : idx === 1
                  ? 'bg-[#6B7F4E]'
                  : 'bg-[var(--accent-ink)]/65';

              return (
                <button
                  key={`${crown.role}-${crown.record.exerciseId}`}
                  type="button"
                  onClick={() => focusLiftRecord(crown.record.exerciseId)}
                  className={`interactive-card text-left surface-card border p-4 sm:p-5 flex flex-col justify-between gap-3.5 cursor-pointer ${
                    isSelected ? 'border-[var(--accent-ink)]' : 'border-[var(--border)]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`h-1.5 w-6 rounded-full shrink-0 ${accentBarClass}`} />
                        <span className="text-xs font-medium text-[var(--muted)] truncate tabular-nums">
                          {crown.role}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[var(--muted)] tabular-nums shrink-0">
                        {formatShortDate(crown.record.date)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-sm font-medium text-[var(--muted)] truncate">
                        {crown.record.name}
                      </div>
                      <div className="flex items-end justify-between gap-3">
                        <div className="text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums">
                          {crown.headlineValue}
                        </div>
                        <MiniSparkline
                          record={crown.record}
                          unit={unit}
                          width={72}
                          height={24}
                          className="w-[72px] h-[24px]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border)]/75 flex items-center justify-between gap-2 text-xs tabular-nums">
                    <span className="text-[var(--muted)] truncate">
                      {crown.record.prCount > 1
                        ? `${crown.startValue} → ${crown.headlineValue}`
                        : formatPRCountLabel(crown.record.prCount)}
                    </span>
                    {crown.record.prCount > 1 ? (
                      <span className="font-semibold text-[#4E6036] dark:text-[#A4BA82] shrink-0">
                        {crown.deltaLabel}
                      </span>
                    ) : (
                      <span className="text-[var(--muted)] shrink-0">Benchmark</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Personal Records — Primary Centerpiece with Search, Sort, Filters & Interactive Curve */}
      <section aria-label="Personal records" className="space-y-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <h2 className="text-sm font-semibold">Personal records</h2>
          <span className="text-xs text-[var(--muted)] tabular-nums">
            {visibleRecords.length === wall.records.length
              ? `${wall.records.length} ${wall.records.length === 1 ? 'lift' : 'lifts'} · tap to expand graph`
              : `Showing ${visibleRecords.length} of ${wall.records.length} lifts`}
          </span>
        </div>

        {/* Search + Sort Controls */}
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
              placeholder="Search lifts (e.g. incline press, squats, db press)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (visibleRecords.length > 0) {
                  toggleExpandedId(visibleRecords[0].exerciseId);
                }
              }}
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm focus:outline-none focus:border-[var(--accent-ink)] transition-colors"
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

        {/* Expandable Personal Record Rows */}
        {visibleRecords.length === 0 ? (
          <div className="surface-card border border-[var(--border)] p-8 text-center space-y-3">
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
              className="glow-btn h-9 px-4 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleRecords.map((rec) => {
              const isExpanded = expandedId === rec.exerciseId;
              const shouldRenderLadder = isExpanded || closingId === rec.exerciseId;
              const bestLabel = formatMilestoneMark(rec, rec.isTimed, rec.isRepsOnly, unit);
              const totalGain = formatTotalGainLabel(rec, unit);

              return (
                <div
                  key={rec.exerciseId}
                  ref={(el) => {
                    rowRefs.current[rec.exerciseId] = el;
                  }}
                  className={`surface-card border overflow-hidden transition-colors ${
                    isExpanded
                      ? 'border-[var(--accent-ink)]/70'
                      : 'border-[var(--border)] hover:border-[var(--ui-glow)]/60'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpandedId(isExpanded ? null : rec.exerciseId)}
                    className="w-full px-4 sm:px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-sm sm:text-[15px] font-semibold text-[var(--text)] truncate">
                        <HighlightText text={rec.name} query={searchQuery} />
                      </div>
                      <div className="text-xs text-[var(--muted)] truncate tabular-nums">
                        {rec.category} <span aria-hidden="true">·</span>{' '}
                        {formatPRCountLabel(rec.prCount)} <span aria-hidden="true">·</span>{' '}
                        {rec.sessionsCount} {rec.sessionsCount === 1 ? 'session' : 'sessions'}{' '}
                        <span aria-hidden="true">·</span> {formatShortDate(rec.date)}
                      </div>
                    </div>

                    <div className="hidden md:flex items-center justify-center w-[96px] shrink-0">
                      <MiniSparkline record={rec} unit={unit} />
                    </div>

                    <div className="flex items-center justify-end gap-3.5 sm:gap-5 md:min-w-[228px] shrink-0 tabular-nums">
                      <div className="text-right">
                        <div className="text-sm sm:text-base font-semibold tracking-tight text-[var(--text)] whitespace-nowrap">
                          {bestLabel}
                        </div>
                        <div className="text-xs whitespace-nowrap flex items-center justify-end gap-1.5">
                          {rec.prCount > 1 ? (
                            <span className="font-semibold text-[#4E6036] dark:text-[#A4BA82]">
                              {totalGain}
                            </span>
                          ) : (
                            <span className="text-[var(--muted)]">Benchmark</span>
                          )}
                          {rec.est1RmKg && !rec.isTimed && !rec.isRepsOnly && (
                            <span className="hidden sm:inline text-[var(--muted)]">
                              · 1RM {formatWeight(rec.est1RmKg, unit)}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`h-8 w-8 rounded-xl border border-[var(--border)] bg-[var(--bg)] inline-flex items-center justify-center text-[var(--muted)] transition-transform duration-200 ${
                          isExpanded
                            ? 'rotate-180 text-[var(--accent-ink)] border-[var(--accent-ink)]/50'
                            : ''
                        }`}
                      >
                        <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                      </span>
                    </div>
                  </button>

                  {/* CSS grid-row accordion avoids JS height-measurement jitter when expanding/collapsing */}
                  <div className="wa-accordion" data-open={isExpanded ? 'true' : 'false'}>
                    <div className="wa-accordion-inner">
                      {shouldRenderLadder && (
                        <MilestoneLadder
                          record={rec}
                          unit={unit}
                          onOpenWorkoutDate={onOpenWorkoutDate}
                          onSharePR={(payload) => setSharePayload(payload)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Streamlined Insights: Strength Standards + Weekly Muscle-Group Volume */}
      <MilestonesInsightsSection
        records={wall.records}
        workouts={workouts}
        todayKey={toLocalDateKey()}
        bodyWeightKg={bodyWeightKg}
        sex={userSex}
        unit={unit}
      />

      {/* Shared modal for exporting PR PNG cards from the Hero card or any expanded lift */}
      <ShareCardModal
        open={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
        accentHex={settings?.accentHex}
      />
    </div>
  );
};
