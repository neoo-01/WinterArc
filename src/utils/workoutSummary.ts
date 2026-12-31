/**
 * @file src/utils/workoutSummary.ts
 * Builds structured single- and multi-session summaries for WorkoutSummaryModal and ShareCardModal.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts, src/utils/workoutSessions.ts
 * - Imported by: src/components/WorkoutSummaryModal.tsx, src/utils/shareCard.ts
 * - Tests: src/utils/workoutSummary.test.ts
 * - Note: Pure formatter/aggregator over WorkoutLog/WorkoutSession data.
 */
import type { Unit, WorkoutExercise, WorkoutSession, WorkoutSet } from '../types';
import {
  calculateWorkoutSummary,
  displayWeightNumber,
  formatCardioSetSummary,
  formatDurationSeconds,
  formatWeight,
  getExerciseLogMode,
  parseLocalDateKey,
  type ExerciseLogMode,
} from './calculations';
import { getSessionDisplayName } from './workoutSessions';

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface SummarySetLine {
  setNumber: number;
  weightLabel: string;
  repsLabel: string;
  formatted: string;
  isEmpty: boolean;
  isDropSet: boolean;
  dropCount: number;
}

export interface SummaryExerciseItem {
  order: number;
  exerciseId: string;
  name: string;
  category: string;
  type: string;
  logMode: ExerciseLogMode;
  sets: SummarySetLine[];
  loggedSetCount: number;
  volumeKg: number;
  formattedVolume: string;
  notes: string;
}

export interface SummarySessionSection {
  sessionIndex: number;
  sessionLabel: string;
  status: 'in_progress' | 'done';
  exercises: SummaryExerciseItem[];
  exerciseCount: number;
  totalSets: number;
  totalVolumeKg: number;
  formattedTotalVolume: string;
}

export interface WorkoutSummaryData {
  dateKey: string;
  formattedDate: string;
  title: string;
  status: 'in_progress' | 'done';
  unit: Unit;
  isMultiSession: boolean;
  sessions: SummarySessionSection[];
  exerciseCount: number;
  totalSets: number;
  totalVolumeKg: number;
  formattedTotalVolume: string;
}

export interface BuildSingleSessionSummaryInput {
  dateKey: string;
  title: string;
  status: 'in_progress' | 'done';
  exercises: WorkoutExercise[];
  unit: Unit;
}

export interface BuildMultiSessionSummaryInput {
  dateKey: string;
  sessions: WorkoutSession[];
  unit: Unit;
}

/**
 * Formats YYYY-MM-DD deterministically as "Mon, Nov 30, 2026" regardless of runtime locale.
 */
export function formatSummaryDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const dt = parseLocalDateKey(dateKey);
  const weekday = WEEKDAYS_SHORT[dt.getDay()];
  const month = MONTHS_SHORT[dt.getMonth()];
  const day = dt.getDate();
  const year = dt.getFullYear();
  return `${weekday}, ${month} ${day}, ${year}`;
}

/**
 * Formats a total volume figure cleanly with thousands separators and unit (e.g., "4,820 kg").
 * Guards non-finite and negative inputs cleanly to "0 <unit>".
 */
export function formatSummaryVolume(volumeKg: number, unit: Unit): string {
  const safeKg = Number.isFinite(volumeKg) && volumeKg > 0 ? volumeKg : 0;
  const val = displayWeightNumber(safeKg, unit);
  const rounded = Math.round(val * 10) / 10;
  const parts = String(rounded).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${parts.join('.')} ${unit}`;
}

function formatStageForSummary(
  stage: { weightType: WorkoutSet['weightType']; weightKg: number; reps: number },
  unit: Unit,
  logMode: ExerciseLogMode
): { weightLabel: string; repsLabel: string; formatted: string } {
  const reps = Math.max(0, Number(stage.reps) || 0);
  const weightKg = Math.max(0, Number(stage.weightKg) || 0);

  if (logMode === 'timed') {
    const duration = formatDurationSeconds(reps);
    if (weightKg > 0) {
      const added = `+${formatWeight(weightKg, unit)}`;
      return {
        weightLabel: added,
        repsLabel: duration,
        formatted: `${duration} (${added})`,
      };
    }
    return {
      weightLabel: 'Timed',
      repsLabel: duration,
      formatted: duration,
    };
  }

  const repsLabel = `${reps} ${reps === 1 ? 'rep' : 'reps'}`;

  if (stage.weightType === 'bodyweight' || (logMode === 'reps' && weightKg <= 0)) {
    const weightLabel = weightKg > 0 ? `BW + ${formatWeight(weightKg, unit)}` : 'Bodyweight';
    return {
      weightLabel,
      repsLabel,
      formatted: `${weightLabel} × ${repsLabel}`,
    };
  }

  if (weightKg <= 0) {
    const weightLabel = 'No plates';
    return {
      weightLabel,
      repsLabel,
      formatted: `${weightLabel} × ${repsLabel}`,
    };
  }

  const weightLabel = formatWeight(weightKg, unit);
  return {
    weightLabel,
    repsLabel,
    formatted: `${weightLabel} × ${repsLabel}`,
  };
}

/**
 * Formats an individual set (including any drop-set stages) cleanly for both visual display
 * and AI-ready plain text.
 */
export function formatSetForSummary(
  set: Pick<
    WorkoutSet,
    'weightType' | 'weightKg' | 'reps' | 'drops' | 'durationMinutes' | 'distanceKm' | 'incline' | 'calories'
  >,
  setNumber: number,
  unit: Unit,
  logMode: ExerciseLogMode
): SummarySetLine {
  if (logMode === 'cardio') {
    const cardioText = formatCardioSetSummary(set, unit);
    const isEmpty =
      (Number(set.durationMinutes) || 0) <= 0 &&
      (Number(set.distanceKm) || 0) <= 0 &&
      (Number(set.calories) || 0) <= 0 &&
      (Number(set.reps) || 0) <= 0;
    return {
      setNumber,
      weightLabel: 'Cardio',
      repsLabel: cardioText,
      formatted: cardioText,
      isEmpty,
      isDropSet: false,
      dropCount: 0,
    };
  }

  const reps = Math.max(0, Number(set.reps) || 0);
  const drops = Array.isArray(set.drops) ? set.drops : [];
  const isEmpty = reps <= 0 && drops.every((d) => (Number(d.reps) || 0) <= 0);
  const base = formatStageForSummary(set, unit, logMode);

  if (drops.length === 0) {
    return {
      setNumber,
      weightLabel: base.weightLabel,
      repsLabel: base.repsLabel,
      formatted: base.formatted,
      isEmpty,
      isDropSet: false,
      dropCount: 0,
    };
  }

  const dropFormatted = drops.map((d) => formatStageForSummary(d, unit, logMode).formatted);
  return {
    setNumber,
    weightLabel: base.weightLabel,
    repsLabel: base.repsLabel,
    formatted: `${base.formatted} → ${dropFormatted.join(' → ')}`,
    isEmpty,
    isDropSet: true,
    dropCount: drops.length,
  };
}

function buildExerciseItems(
  exercises: WorkoutExercise[],
  unit: Unit
): SummaryExerciseItem[] {
  return exercises.map((ex, index) => {
    const logMode = getExerciseLogMode(ex);
    const sets = (ex.sets || []).map((s, setIdx) =>
      formatSetForSummary(s, setIdx + 1, unit, logMode)
    );
    const { totalSets: loggedSetCount, totalVolumeKg: volumeKg } = calculateWorkoutSummary([ex]);
    return {
      order: index + 1,
      exerciseId: ex.exerciseId,
      name: ex.name,
      category: ex.category,
      type: ex.type,
      logMode,
      sets,
      loggedSetCount,
      volumeKg,
      formattedVolume: formatSummaryVolume(volumeKg, unit),
      notes: (ex.notes || '').trim(),
    };
  });
}

/**
 * Builds structured workout summary data for a single workout/session,
 * preserving the exact order of exercises and sets.
 */
export function buildWorkoutSummary(input: BuildSingleSessionSummaryInput): WorkoutSummaryData {
  const items = buildExerciseItems(input.exercises, input.unit);
  const totals = calculateWorkoutSummary(input.exercises);
  const formattedTotalVolume = formatSummaryVolume(totals.totalVolumeKg, input.unit);
  const cleanTitle = input.title.trim() || 'Workout';

  const section: SummarySessionSection = {
    sessionIndex: 0,
    sessionLabel: cleanTitle,
    status: input.status,
    exercises: items,
    exerciseCount: items.length,
    totalSets: totals.totalSets,
    totalVolumeKg: totals.totalVolumeKg,
    formattedTotalVolume,
  };

  return {
    dateKey: input.dateKey,
    formattedDate: formatSummaryDate(input.dateKey),
    title: cleanTitle,
    status: input.status,
    unit: input.unit,
    isMultiSession: false,
    sessions: [section],
    exerciseCount: items.length,
    totalSets: totals.totalSets,
    totalVolumeKg: totals.totalVolumeKg,
    formattedTotalVolume,
  };
}

/**
 * Builds structured workout summary data across multiple sessions on the same day,
 * preserving exact session order and exercise order within each session.
 */
export function buildMultiSessionWorkoutSummary(
  input: BuildMultiSessionSummaryInput
): WorkoutSummaryData {
  const sections: SummarySessionSection[] = input.sessions.map((sess, idx) => {
    const items = buildExerciseItems(sess.exercises || [], input.unit);
    const totals = calculateWorkoutSummary(sess.exercises || []);
    return {
      sessionIndex: idx,
      sessionLabel: getSessionDisplayName(sess, idx),
      status: sess.status === 'done' ? 'done' : 'in_progress',
      exercises: items,
      exerciseCount: items.length,
      totalSets: totals.totalSets,
      totalVolumeKg: totals.totalVolumeKg,
      formattedTotalVolume: formatSummaryVolume(totals.totalVolumeKg, input.unit),
    };
  });

  const exerciseCount = sections.reduce((sum, s) => sum + s.exerciseCount, 0);
  const totalSets = sections.reduce((sum, s) => sum + s.totalSets, 0);
  // Keep 2-decimal precision across summed sessions so 1.25 kg plate loads never drift.
  const totalVolumeKg =
    Math.round(sections.reduce((sum, s) => sum + s.totalVolumeKg, 0) * 100) / 100;
  const anyDone = sections.some((s) => s.status === 'done');
  const allDone = sections.length > 0 && sections.every((s) => s.status === 'done');
  const title =
    sections.length === 1
      ? sections[0].sessionLabel
      : sections.map((s) => s.sessionLabel).join(' + ') || 'Workout';

  return {
    dateKey: input.dateKey,
    formattedDate: formatSummaryDate(input.dateKey),
    title,
    status: allDone || (sections.length === 1 && anyDone) ? 'done' : 'in_progress',
    unit: input.unit,
    isMultiSession: sections.length > 1,
    sessions: sections,
    exerciseCount,
    totalSets,
    totalVolumeKg,
    formattedTotalVolume: formatSummaryVolume(totalVolumeKg, input.unit),
  };
}

/**
 * Renders a clean, structured plain-text summary suitable for pasting into an AI chat
 * to review exercise order, volume, progression, or routine adjustments.
 */
export function formatWorkoutSummaryText(summary: WorkoutSummaryData): string {
  const lines: string[] = [];

  lines.push(`Workout Summary: ${summary.title}`);
  lines.push(`Date: ${summary.formattedDate}`);
  lines.push(`Status: ${summary.status === 'done' ? 'Completed' : 'In progress'}`);

  const totalParts: string[] = [
    `${summary.exerciseCount} ${summary.exerciseCount === 1 ? 'exercise' : 'exercises'}`,
    `${summary.totalSets} ${summary.totalSets === 1 ? 'set' : 'sets'}`,
  ];
  if (summary.totalVolumeKg > 0) {
    totalParts.push(`Total volume: ${summary.formattedTotalVolume}`);
  }
  lines.push(`Totals: ${totalParts.join(' | ')}`);

  const appendExerciseLines = (exercises: SummaryExerciseItem[]) => {
    if (exercises.length === 0) {
      lines.push('No exercises logged.');
      return;
    }

    exercises.forEach((ex, idx) => {
      const meta = ex.type ? `${ex.category} · ${ex.type}` : ex.category;
      lines.push(`${ex.order}. ${ex.name} (${meta})`);

      if (ex.sets.length === 0) {
        lines.push('   - No sets logged');
      } else {
        for (const set of ex.sets) {
          const dropTag = set.isDropSet ? ' (Drop set)' : '';
          lines.push(`   - Set ${set.setNumber}${dropTag}: ${set.formatted}`);
        }
      }

      if (ex.notes) {
        lines.push(`   Notes: ${ex.notes}`);
      }

      if (idx < exercises.length - 1) {
        lines.push('');
      }
    });
  };

  if (summary.isMultiSession) {
    for (const section of summary.sessions) {
      lines.push('');
      lines.push(
        `Session ${section.sessionIndex + 1}: ${section.sessionLabel} (${
          section.status === 'done' ? 'Completed' : 'In progress'
        })`
      );
      appendExerciseLines(section.exercises);
    }
  } else {
    lines.push('');
    appendExerciseLines(summary.sessions[0]?.exercises ?? []);
  }

  return lines.join('\n');
}

/**
 * Copies text to clipboard with an automatic textarea fallback for iframes and mobile WebViews.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document === 'undefined') return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}
