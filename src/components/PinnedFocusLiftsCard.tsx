/**
 * @file src/components/PinnedFocusLiftsCard.tsx
 * Dashboard card displaying user-pinned focus lifts with mini trendlines and jump-to-PR affordance.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts, src/utils/milestones.ts, src/utils/trainingInsights.ts
 * - Imported by: src/components/DashboardTab.tsx
 * - Note: Reads pinned exercise IDs saved in localStorage and computes progression from trainingInsights.ts / milestones.ts.
 */
import React, { useEffect, useId, useMemo, useState } from 'react';
import { Pin, Plus, X } from 'lucide-react';
import type { Unit, WorkoutLog } from '../types';
import {
  formatWeight,
  getDetailedPRRecords,
  type DetailedPRRecord,
} from '../utils/calculations';
import { buildSparklineSeries, formatMilestoneMark } from '../utils/milestones';
import {
  MAX_PINNED_FOCUS_LIFTS,
  readPinnedFocusLifts,
  writePinnedFocusLifts,
} from '../utils/trainingInsights';

interface PinnedFocusLiftsCardProps {
  uid: string;
  workoutsByDate: Record<string, WorkoutLog>;
  unit: Unit;
  onOpenMilestones: () => void;
}

const TinySparkline: React.FC<{ record: DetailedPRRecord; unit: Unit }> = ({ record, unit }) => {
  const gradId = useId();
  const series = useMemo(() => buildSparklineSeries(record, unit), [record, unit]);
  if (series.length < 2) {
    return <span className="text-[10px] text-[var(--muted)]">1 session</span>;
  }
  const w = 68;
  const h = 22;
  const coords = series.map((pt) => ({
    x: 3 + pt.normX * (w - 6),
    y: 3 + (1 - pt.normY) * (h - 6),
  }));
  const d = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  const color = series[series.length - 1].rawValue >= series[0].rawValue ? '#6B7F4E' : 'var(--accent-ink)';
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-[68px] h-[22px] overflow-visible shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L ${last.x.toFixed(1)} ${h} L ${coords[0].x.toFixed(1)} ${h} Z`} fill={`url(#${gradId})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="2.2" fill={color} />
    </svg>
  );
};

export const PinnedFocusLiftsCard: React.FC<PinnedFocusLiftsCardProps> = ({
  uid,
  workoutsByDate,
  unit,
  onOpenMilestones,
}) => {
  const records = useMemo(() => getDetailedPRRecords(workoutsByDate), [workoutsByDate]);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => readPinnedFocusLifts(uid));
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setPinnedIds(readPinnedFocusLifts(uid));
  }, [uid]);

  const updatePinned = (next: string[]) => {
    const clean = Array.from(new Set(next)).slice(0, MAX_PINNED_FOCUS_LIFTS);
    setPinnedIds(clean);
    writePinnedFocusLifts(uid, clean);
  };

  const toggleLift = (exerciseId: string) => {
    if (pinnedIds.includes(exerciseId)) {
      updatePinned(pinnedIds.filter((id) => id !== exerciseId));
    } else if (pinnedIds.length < MAX_PINNED_FOCUS_LIFTS) {
      updatePinned([...pinnedIds, exerciseId]);
    }
  };

  const pinnedRecords = useMemo(() => {
    const map = new Map(records.map((r) => [r.exerciseId, r]));
    return pinnedIds.map((id) => map.get(id)).filter((r): r is DetailedPRRecord => Boolean(r));
  }, [records, pinnedIds]);

  if (records.length === 0) return null;

  return (
    <section
      aria-label="Pinned focus lifts"
      className="surface-card border border-[var(--border)] p-5 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Pin className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.8} />
          <h3 className="text-sm font-medium">Focus lifts</h3>
          {pinnedRecords.length > 0 && (
            <span className="text-xs text-[var(--muted)] tabular-nums">
              {pinnedRecords.length}/{MAX_PINNED_FOCUS_LIFTS}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="h-7 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer"
        >
          {pickerOpen ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
          <span>{pickerOpen ? 'Done' : pinnedRecords.length > 0 ? 'Edit pins' : 'Pin lifts'}</span>
        </button>
      </div>

      {pickerOpen && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3 space-y-2">
          <p className="text-[11px] text-[var(--muted)]">
            Choose up to {MAX_PINNED_FOCUS_LIFTS} priority lifts to keep on your Dashboard.
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
            {records.slice(0, 24).map((rec) => {
              const selected = pinnedIds.includes(rec.exerciseId);
              const disabled = !selected && pinnedIds.length >= MAX_PINNED_FOCUS_LIFTS;
              return (
                <button
                  key={rec.exerciseId}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleLift(rec.exerciseId)}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    selected
                      ? 'border-[var(--accent-ink)] bg-[var(--accent-ink)]/12 text-[var(--accent-ink)]'
                      : disabled
                      ? 'border-[var(--border)] text-[var(--muted)] opacity-45 cursor-not-allowed'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                  }`}
                >
                  {rec.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {pinnedRecords.length === 0 ? (
        <p className="text-xs text-[var(--muted)]">
          Pin lifts like Bench Press, Squat, or Pull Ups to track your latest top set and trend right here.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {pinnedRecords.map((rec) => (
            <button
              key={rec.exerciseId}
              type="button"
              onClick={onOpenMilestones}
              className="text-left rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 hover:border-[var(--accent-ink)]/60 p-3 space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text)] truncate">{rec.name}</div>
                  <div className="text-[10px] text-[var(--muted)]">{rec.category}</div>
                </div>
                <TinySparkline record={rec} unit={unit} />
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-sm font-semibold text-[var(--text)]">
                  {formatMilestoneMark(rec, rec.isTimed, rec.isRepsOnly, unit)}
                </span>
                {rec.est1RmKg && !rec.isTimed && !rec.isRepsOnly && (
                  <span className="text-[10px] text-[var(--muted)]">
                    e1RM {formatWeight(rec.est1RmKg, unit)}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
