/**
 * @file src/components/MilestonesInsightsSection.tsx
 * Sub-section of MilestonesTab rendering Strength standards and 2-column Muscle-group volume cards (with period selector & formula explanation).
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts, src/utils/trainingInsights.ts
 * - Imported by: src/components/MilestonesTab.tsx
 * - Note: PR timeline and Workout history were intentionally removed from this component during the Milestones rework; keep computeMuscleGroupVolume logic comment aligned with trainingInsights.ts.
 */
import React, { useMemo, useState } from 'react';
import { Award, BarChart3, ChevronDown } from 'lucide-react';
import type { ExerciseCategory, Sex, Unit, WorkoutLog } from '../types';
import { formatWeight, type DetailedPRRecord } from '../utils/calculations';
import { formatSummaryVolume } from '../utils/workoutSummary';
import {
  computeMuscleGroupVolume,
  computeStrengthStandards,
  type VolumePeriod,
} from '../utils/trainingInsights';

/**
 * MilestonesInsightsSection renders the secondary analytical panels below the main
 * Personal Records list on the Milestones tab:
 *   1. Strength standards (estimated 1RM relative to body weight)
 *   2. Muscle-group volume (working sets vs weekly target ranges, cardio separated)
 *
 * NOTE: The old "PR timeline" and "Workout history" sections were intentionally removed
 * during the Milestones rework because PR timeline duplicated the expandable Personal Records
 * ladder (and Latest PR / per-lift Share buttons), and Workout history was unnecessary clutter.
 *
 * Linked to:
 * - src/components/MilestonesTab.tsx (passes computed records, workouts, bodyWeightKg, sex, unit)
 * - src/utils/trainingInsights.ts (computeStrengthStandards, computeMuscleGroupVolume, WEEKLY_SET_TARGETS)
 */
interface MilestonesInsightsSectionProps {
  records: DetailedPRRecord[];
  workouts: Record<string, WorkoutLog>;
  todayKey: string;
  bodyWeightKg: number;
  sex: Sex;
  unit: Unit;
}

// Period selector buttons mapped directly to computeMuscleGroupVolume()'s supported windows.
const VOLUME_TABS: Array<{ id: VolumePeriod; label: string }> = [
  { id: 'this_week', label: 'This wk' },
  { id: 'last_week', label: 'Last wk' },
  { id: 'avg_4w', label: '4-wk avg' },
];

export const MilestonesInsightsSection: React.FC<MilestonesInsightsSectionProps> = ({
  records,
  workouts,
  todayKey,
  bodyWeightKg,
  sex,
  unit,
}) => {
  // Controls which week window is fed into computeMuscleGroupVolume() ('this_week' | 'last_week' | 'avg_4w').
  const [volumePeriod, setVolumePeriod] = useState<VolumePeriod>('this_week');
  // Tracks which muscle-group accordion row is currently expanded to show its exercise breakdown.
  const [expandedMuscle, setExpandedMuscle] = useState<ExerciseCategory | null>(null);

  // Computes Beginner..Elite strength tiers from logged Bench, Squat, Deadlift, and OHP records.
  // Re-runs only when records, body weight, or sex changes.
  const standards = useMemo(
    () => computeStrengthStandards(records, bodyWeightKg, sex),
    [records, bodyWeightKg, sex]
  );

  // Aggregates primary-category working sets and lifting tonnage for the chosen window.
  // Cardio is kept in report.cardio so it never inflates lifting set counts or tonnage.
  const volumeReport = useMemo(
    () => computeMuscleGroupVolume(workouts, todayKey, volumePeriod),
    [workouts, todayKey, volumePeriod]
  );

  return (
    <div className="space-y-6">
      {/*
        Strength Standards Panel:
        Hidden automatically if the user has not logged any of the 4 reference barbell lifts yet
        (see STANDARD_DEFS regex patterns in src/utils/trainingInsights.ts).
      */}
      {standards.length > 0 && (
        <section
          aria-label="Strength standards"
          className="surface-card border border-[var(--border)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[var(--accent-ink)]" strokeWidth={1.8} />
              <div>
                <h2 className="text-sm font-semibold">Strength standards</h2>
                {/* Shortened bodyweight reference subtitle. */}
                <p className="text-xs text-[var(--muted)] tabular-nums">
                  vs. {formatWeight(bodyWeightKg, unit)} body weight
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {standards.map((std) => (
              <div
                key={std.key}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 p-3.5 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text)] truncate">
                      {std.label}
                    </div>
                    <div className="text-[11px] text-[var(--muted)] tabular-nums">
                      e1RM {formatWeight(std.bestEst1RmKg, unit)} · {std.ratio}× BW
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--accent-ink)] shrink-0">
                    {std.tier}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--border)]/45 overflow-hidden">
                  <div
                    className="h-full rounded-full accent-fill transition-[width] duration-300"
                    style={{ width: `${std.progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--muted)] tabular-nums">
                  <span>{std.tier}</span>
                  <span>
                    {std.nextTier
                      ? `${std.progressPct}% toward ${std.nextTier}`
                      : 'Top tier reached'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/*
        Weekly Muscle-Group Volume Panel:
        Counts every logged non-empty working set (plus drop sets) under each exercise's primary
        muscle category inside a Monday–Sunday week (or 4-week rolling average).
        Bar color reflects WEEKLY_SET_TARGETS status:
        - accent fill: below min target ('low' / 'none')
        - olive green: inside target range ('optimal')
        - warm terracotta: above max target ('high')
      */}
      <section
        aria-label="Muscle-group volume"
        className="surface-card border border-[var(--border)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--accent-ink)]" strokeWidth={1.8} />
            <div>
              <h2 className="text-sm font-semibold">Muscle-group volume</h2>
              {/* Shortened weekly volume range summary. */}
              <p className="text-xs text-[var(--muted)] tabular-nums">
                {volumeReport.rangeLabel} · {volumeReport.totalLiftingSets} sets
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Volume period"
            className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs"
          >
            {VOLUME_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={volumePeriod === tab.id}
                onClick={() => setVolumePeriod(tab.id)}
                className={`h-7 px-2.5 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  volumePeriod === tab.id
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2-column grid on desktop keeps the list compact rather than a tall single-column stack. */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {volumeReport.groups.map((grp) => {
            const pct = Math.min(100, Math.round((grp.sets / Math.max(1, grp.targetMax)) * 100));
            const isExpanded = expandedMuscle === grp.category;
            const barColor =
              grp.status === 'optimal'
                ? 'bg-[#6B7F4E]'
                : grp.status === 'high'
                ? 'bg-[#B5523B]'
                : 'accent-fill';

            return (
              <div
                key={grp.category}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/35 overflow-hidden self-start"
              >
                <button
                  type="button"
                  onClick={() => setExpandedMuscle(isExpanded ? null : grp.category)}
                  aria-expanded={isExpanded}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text)]">{grp.category}</span>
                      <span className="tabular-nums text-[var(--muted)]">
                        <strong className="text-[var(--text)] font-semibold">{grp.sets}</strong> /{' '}
                        {grp.targetMin}–{grp.targetMax}
                        {grp.volumeKg > 0 ? ` · ${formatSummaryVolume(grp.volumeKg, unit)}` : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--border)]/45 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                        style={{ width: `${grp.sets > 0 ? Math.max(6, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--muted)] transition-transform shrink-0 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Exercise-level breakdown showing exactly which lifts contributed to this muscle group. */}
                {isExpanded && (
                  <div className="px-3.5 pb-3 pt-1.5 border-t border-[var(--border)]/70 space-y-1.5">
                    {grp.exercises.length === 0 ? (
                      <p className="text-xs text-[var(--muted)]">No sets logged in this period.</p>
                    ) : (
                      grp.exercises.map((ex) => (
                        <div
                          key={ex.exerciseId}
                          className="flex items-center justify-between text-xs tabular-nums"
                        >
                          <span className="text-[var(--text)] truncate pr-2">{ex.name}</span>
                          <span className="text-[var(--muted)] shrink-0">
                            {ex.sets} {ex.sets === 1 ? 'set' : 'sets'}
                            {ex.volumeKg > 0 ? ` · ${formatSummaryVolume(ex.volumeKg, unit)}` : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Cardio summary is displayed separately so cardio work never distorts lifting set totals. */}
        {(volumeReport.cardio.sessions > 0 || volumeReport.cardio.durationMinutes > 0) && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="font-semibold text-[var(--text)]">Cardio (tracked separately)</span>
            <span className="text-[var(--muted)]">
              {volumeReport.cardio.sessions} sessions · {volumeReport.cardio.durationMinutes} min
              {volumeReport.cardio.distanceKm > 0
                ? ` · ${volumeReport.cardio.distanceKm} km`
                : ''}
              {volumeReport.cardio.calories > 0 ? ` · ${volumeReport.cardio.calories} kcal` : ''}
            </span>
          </div>
        )}
      </section>
    </div>
  );
};
