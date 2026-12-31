/**
 * @file src/components/BodyTab.tsx
 * Lazy-loaded Body tab for daily bodyweight and sleep logging with a zero-dependency interactive SVG trend chart.
 *
 * Links:
 * - Imports: src/components/DateBar.tsx, src/components/DayTransitionStage.tsx, src/context/GymDataContext.tsx, src/utils/calculations.ts, src/utils/dayTransition.ts
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Replaced Recharts (868.5 KB bundle + ~857 permanently retained event listeners + extra RAM)
 *   with a lightweight interactive SVG WeightTrendChart matching MilestonesTab's ProgressionSparkline style.
 *   Writes sleepLogs/weightLogs matching firestore.rules schemas.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import {
  calculateSleepGuidance,
  displayWeightNumber,
  formatWeight,
  getLatestWeight,
  lbsToKg,
} from '../utils/calculations';
import { DateBar } from './DateBar';
import { DayTransitionStage } from './DayTransitionStage';
import type { DayDirection } from '../utils/dayTransition';

interface BodyTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (d: string) => void;
}

interface WeightPoint {
  date: string;
  fullDate: string;
  weight: number;
}

/**
 * Lightweight, zero-dependency interactive SVG bodyweight trend chart.
 * Replaces Recharts to save ~868 KB JS, ~2+ MB heap, and ~857 retained DOM event listeners
 * while supporting crisp hover/touch tooltips and low-GPU flat rendering automatically.
 */
const WeightTrendChart: React.FC<{
  data: WeightPoint[];
  domain: [number, number];
  ticks: number[];
  unit: 'kg' | 'lbs';
}> = ({ data, domain, ticks, unit }) => {
  const gradId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveIdx(null);
  }, [data.length, unit]);

  const width = 760;
  const height = 224;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const [minY, maxY] = domain;
  const spanY = Math.max(0.01, maxY - minY);

  const coords = useMemo(
    () =>
      data.map((pt, i) => ({
        ...pt,
        x: padLeft + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW),
        y: padTop + (1 - (pt.weight - minY) / spanY) * plotH,
      })),
    [data, minY, spanY, plotW, plotH]
  );

  const linePath = useMemo(
    () => coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '),
    [coords]
  );
  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const bottomY = (height - padBottom).toFixed(1);
    return `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${bottomY} L ${coords[0].x.toFixed(1)} ${bottomY} Z`;
  }, [coords, linePath]);

  // Show at most ~6 evenly spaced X-axis date labels so narrow mobile screens never crowd.
  const xTickIndices = useMemo(() => {
    const maxLabels = 6;
    if (coords.length <= maxLabels) return coords.map((_, i) => i);
    const out: number[] = [];
    for (let i = 0; i < maxLabels; i++) {
      const idx = Math.round((i / (maxLabels - 1)) * (coords.length - 1));
      if (out[out.length - 1] !== idx) out.push(idx);
    }
    return out;
  }, [coords]);

  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || coords.length === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const viewX = ((clientX - rect.left) / rect.width) * width;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const d = Math.abs(coords[i].x - viewX);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    setActiveIdx(best);
  };

  const activePoint =
    activeIdx !== null && activeIdx >= 0 && activeIdx < coords.length ? coords[activeIdx] : null;
  const tooltipLeftPct = activePoint
    ? Math.min(84, Math.max(16, (activePoint.x / width) * 100))
    : 50;

  return (
    <div
      className="relative w-full h-56 select-none"
      onMouseLeave={() => setActiveIdx(null)}
    >
      {activePoint && (
        <div
          style={{ left: `${tooltipLeftPct}%` }}
          className="pointer-events-none absolute top-1 -translate-x-1/2 z-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-center whitespace-nowrap tabular-nums shadow-md"
          role="status"
        >
          <div className="text-[10px] text-[var(--muted)]">{activePoint.fullDate}</div>
          <div className="text-xs font-semibold text-[var(--text)]">
            {Math.round(activePoint.weight * 10) / 10} {unit}
          </div>
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full overflow-visible touch-pan-y cursor-crosshair"
        role="img"
        aria-label={`Bodyweight trend across ${data.length} logged days in ${unit}`}
        onMouseMove={(e) => handlePointer(e.clientX)}
        onClick={(e) => handlePointer(e.clientX)}
        onTouchStart={(e) => {
          if (e.touches[0]) handlePointer(e.touches[0].clientX);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) handlePointer(e.touches[0].clientX);
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-ink)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y-axis labels */}
        {ticks.map((tick) => {
          const y = padTop + (1 - (tick - minY) / spanY) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--muted)"
              >
                {Math.round(tick * 10) / 10}
              </text>
            </g>
          );
        })}

        {/* Baseline axis */}
        <line
          x1={padLeft}
          y1={height - padBottom}
          x2={width - padRight}
          y2={height - padBottom}
          stroke="var(--border)"
        />

        {/* X-axis date labels */}
        {xTickIndices.map((idx) => (
          <text
            key={coords[idx].fullDate}
            x={coords[idx].x}
            y={height - 8}
            textAnchor="middle"
            fontSize="11"
            fill="var(--muted)"
          >
            {coords[idx].date}
          </text>
        ))}

        {/* Soft area fill beneath curve */}
        <path d={areaPath} fill={`url(#${gradId})`} />

        {/* Trend line (auto-respects MotionConfig reducedMotion="always" in low-GPU mode) */}
        <motion.path
          d={linePath}
          fill="none"
          stroke="var(--accent-ink)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Active hover/touch vertical crosshair */}
        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padTop}
            x2={activePoint.x}
            y2={height - padBottom}
            stroke="var(--accent-ink)"
            strokeOpacity="0.35"
            strokeDasharray="3 3"
          />
        )}

        {/* Data point dots */}
        {coords.map((pt, i) => {
          const isActive = i === activeIdx;
          return (
            <circle
              key={pt.fullDate}
              cx={pt.x}
              cy={pt.y}
              r={isActive ? 5 : 3}
              fill="var(--accent-ink)"
              stroke={isActive ? 'var(--surface)' : 'none'}
              strokeWidth={isActive ? 2 : 0}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const BodyTab: React.FC<BodyTabProps> = ({
  selectedDate,
  dateDirection = 0,
  onChangeDate,
}) => {
  const {
    settings,
    sleepLogs,
    weightLogs,
    workouts,
    saveSleepLog,
    deleteSleepLog,
    saveWeightLog,
    deleteWeightLog,
  } = useGymData();

  const unit = settings?.unit ?? 'kg';
  const currentSleep = sleepLogs[selectedDate]?.hours;
  const currentWeight = weightLogs[selectedDate]?.weightKg;

  const [sleepInput, setSleepInput] = useState<string>(
    currentSleep !== undefined ? String(currentSleep) : ''
  );
  const [weightInput, setWeightInput] = useState<string>(
    currentWeight !== undefined ? String(displayWeightNumber(currentWeight, unit)) : ''
  );

  useEffect(() => {
    setSleepInput(currentSleep !== undefined ? String(currentSleep) : '');
  }, [selectedDate, currentSleep]);

  useEffect(() => {
    setWeightInput(
      currentWeight !== undefined ? String(displayWeightNumber(currentWeight, unit)) : ''
    );
  }, [selectedDate, currentWeight, unit]);

  const sleepGuidance = useMemo(
    () => calculateSleepGuidance(selectedDate, sleepLogs, workouts),
    [selectedDate, sleepLogs, workouts]
  );

  const latestWeight = useMemo(() => getLatestWeight(weightLogs), [weightLogs]);

  const weightChartData = useMemo<WeightPoint[]>(() => {
    return Object.values(weightLogs)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((w) => ({
        date: w.date.slice(5),
        fullDate: w.date,
        weight: displayWeightNumber(w.weightKg, unit),
      }));
  }, [weightLogs, unit]);

  const weightYAxis = useMemo<{ domain: [number, number]; ticks: number[] }>(() => {
    if (weightChartData.length === 0) return { domain: [0, 100], ticks: [0, 50, 100] };
    const vals = weightChartData.map((d) => d.weight);
    const min = Math.floor((Math.min(...vals) - 0.5) * 2) / 2;
    const max = Math.ceil((Math.max(...vals) + 0.5) * 2) / 2;
    const span = Math.max(1, max - min);
    const step = span <= 3 ? 0.5 : span <= 6 ? 1 : span <= 15 ? 2 : 5;
    const roundedMin = Math.floor(min / step) * step;
    const roundedMax = Math.ceil(max / step) * step;
    const ticks: number[] = [];
    for (let v = roundedMin; v <= roundedMax + 0.001; v += step) {
      ticks.push(Math.round(v * 10) / 10);
    }
    return { domain: [roundedMin, roundedMax], ticks };
  }, [weightChartData]);

  const stepSleep = async (delta: number) => {
    const base = currentSleep ?? 8;
    const next = Math.min(14, Math.max(0, Math.round((base + delta) * 2) / 2));
    setSleepInput(String(next));
    await saveSleepLog(selectedDate, next);
  };

  const commitSleepInput = async (raw: string) => {
    if (raw.trim() === '') {
      setSleepInput(currentSleep !== undefined ? String(currentSleep) : '');
      return;
    }
    const n = parseFloat(raw);
    if (Number.isNaN(n) || n < 0 || n > 14) {
      setSleepInput(currentSleep !== undefined ? String(currentSleep) : '');
      return;
    }
    const clamped = Math.min(14, Math.max(0, Math.round(n * 2) / 2));
    setSleepInput(String(clamped));
    if (clamped !== currentSleep) {
      await saveSleepLog(selectedDate, clamped);
    }
  };

  const handleWeightSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseFloat(weightInput);
    if (Number.isNaN(n) || n <= 0) return;
    const rawKg = unit === 'lbs' ? lbsToKg(n) : n;
    const clampedKg = Math.min(400, Math.max(20, Math.round(rawKg * 100) / 100));
    setWeightInput(String(displayWeightNumber(clampedKg, unit)));
    await saveWeightLog(selectedDate, clampedKg);
  };

  return (
    <div className="space-y-6">
      <DateBar selectedDate={selectedDate} onChangeDate={onChangeDate} />

      <DayTransitionStage dateKey={selectedDate} direction={dateDirection} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Sleep section */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="surface-card border border-[var(--border)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Sleep</h2>
                {/* Removed redundant range/step hint ("Hours slept (0 to 14, steps of 0.5)"). */}
              </div>
              {currentSleep !== undefined && (
                <button
                  type="button"
                  onClick={() => deleteSleepLog(selectedDate)}
                  className="text-xs text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepSleep(-0.5)}
                aria-label="Decrease sleep by 0.5 hours"
                className="h-11 w-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
              >
                <Minus className="w-4 h-4" strokeWidth={1.6} />
              </button>
              <input
                type="number"
                step="0.5"
                min={0}
                max={14}
                aria-label="Sleep hours"
                placeholder="e.g. 7.5"
                value={sleepInput}
                onChange={(e) => setSleepInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void commitSleepInput(sleepInput);
                  }
                }}
                onBlur={() => {
                  void commitSleepInput(sleepInput);
                }}
                className="flex-1 h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-center text-base font-medium tabular-nums"
              />
              <button
                type="button"
                onClick={() => stepSleep(0.5)}
                aria-label="Increase sleep by 0.5 hours"
                className="h-11 w-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center hover:border-[var(--accent)] cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </div>

            {/* Tiny sleep guidance card */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-medium text-[var(--text)]">
                  Aim for {sleepGuidance.aimHours} h tonight
                </span>
                {(sleepGuidance.avg3Nights !== null && sleepGuidance.avg3Nights < 7) ||
                sleepGuidance.didLegsToday ? (
                  <div className="text-[var(--muted)] mt-0.5">
                    {[
                      sleepGuidance.avg3Nights !== null && sleepGuidance.avg3Nights < 7
                        ? '+0.5h low 3-night avg'
                        : null,
                      sleepGuidance.didLegsToday ? '+0.5h Legs day' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                ) : null}
              </div>
              <div className="text-right tabular-nums text-[var(--muted)] shrink-0">
                7-day debt: <strong className="text-[var(--text)]">{sleepGuidance.debt7d} h</strong>
              </div>
            </div>
          </motion.section>

          {/* Body Weight input */}
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: 0.06 }}
            className="surface-card border border-[var(--border)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">Body weight</h2>
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  Latest:{' '}
                  {latestWeight
                    ? `${formatWeight(latestWeight.weightKg, unit)} (${latestWeight.date})`
                    : 'Not logged yet'}
                </p>
              </div>
              {currentWeight !== undefined && (
                <button
                  type="button"
                  onClick={() => deleteWeightLog(selectedDate)}
                  className="text-xs text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <form onSubmit={handleWeightSave} className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                min={unit === 'lbs' ? 44 : 20}
                max={unit === 'lbs' ? 880 : 400}
                aria-label={`Body weight in ${unit}`}
                placeholder={`Weight (${unit})`}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="flex-1 h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
              />
              <span className="text-xs text-[var(--muted)]">{unit}</span>
              <button
                type="submit"
                className="h-11 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium cursor-pointer"
              >
                Save
              </button>
            </form>
          </motion.section>
        </div>

        {/* Weight Trend Line Chart (zero-dependency SVG replacing Recharts) */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.1 }}
          className="surface-card border border-[var(--border)] p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold">Weight trend ({unit})</h2>
          {weightChartData.length < 2 ? (
            /* Shortened empty-state message for weight trend chart. */
            <p className="text-xs text-[var(--muted)] py-6 text-center">
              Log 2+ entries to show trend.
            </p>
          ) : (
            <WeightTrendChart
              data={weightChartData}
              domain={weightYAxis.domain}
              ticks={weightYAxis.ticks}
              unit={unit}
            />
          )}
        </motion.section>
      </DayTransitionStage>
    </div>
  );
};
