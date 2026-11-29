import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

  const weightChartData = useMemo(() => {
    return Object.values(weightLogs)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((w) => ({
        date: w.date.slice(5),
        fullDate: w.date,
        weight: displayWeightNumber(w.weightKg, unit),
      }));
  }, [weightLogs, unit]);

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
              <p className="text-xs text-[var(--muted)]">Hours slept (0 to 14, steps of 0.5)</p>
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
                Latest: {latestWeight ? `${formatWeight(latestWeight.weightKg, unit)} (${latestWeight.date})` : 'Not logged yet'}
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

      {/* Weight Trend Line Chart */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, delay: 0.1 }}
        className="surface-card border border-[var(--border)] p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">Weight trend ({unit})</h2>
        {weightChartData.length < 2 ? (
          <p className="text-xs text-[var(--muted)] py-6 text-center">
            Log at least 2 body weight entries to see your trend line.
          </p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weightChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tick={{ fill: 'var(--muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="weight"
                  name={`Weight (${unit})`}
                  stroke="var(--accent-ink)"
                  strokeWidth={2}
                  isAnimationActive
                  animationDuration={550}
                  animationEasing="ease-out"
                  dot={{ r: 3, fill: 'var(--accent-ink)' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </motion.section>
      </DayTransitionStage>
    </div>
  );
};
