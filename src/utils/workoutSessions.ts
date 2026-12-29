/**
 * @file src/utils/workoutSessions.ts
 * Helpers managing single- or multi-session workouts within a single YYYY-MM-DD log document.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts
 * - Imported by: src/components/ConsistencyTab.tsx, src/components/DashboardTab.tsx, src/components/WorkoutTab.tsx, src/utils/workoutSummary.ts
 * - Tests: src/utils/workoutSessions.test.ts
 * - Note: Keeps top-level WorkoutLog totals synced with sessions[] for firestore.rules compatibility.
 */
import type { WorkoutExercise, WorkoutLog, WorkoutSession } from '../types';
import {
  calculateWorkoutSummary,
  deriveMuscleGroupLabel,
  getWorkoutDisplayName,
  isGenericWorkoutLabel,
} from './calculations';

export const MAX_SESSIONS_PER_DAY = 4;
const MAX_TOTAL_EXERCISES_PER_DAY = 50;

export function makeSessionId(index: number): string {
  return `sess_${index + 1}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
}

export function getSessionDisplayName(session: WorkoutSession, index: number): string {
  const trimmed = (session.label || '').trim();
  if (trimmed && !isGenericWorkoutLabel(trimmed) && !/^session\s*\d+$/i.test(trimmed)) {
    return trimmed;
  }
  if (session.exercises.length > 0) {
    return deriveMuscleGroupLabel(session.exercises);
  }
  return trimmed || `Session ${index + 1}`;
}

// (Removed unused isMultiSessionDay during cleanup.)

/**
 * Extracts normalized workout sessions for any day log.
 * Backward-compatible with all legacy single-session WorkoutLog documents.
 */
export function getDaySessions(workout: WorkoutLog | undefined): WorkoutSession[] {
  if (!workout || workout.status === 'rest' || workout.status === 'skipped') {
    return [];
  }
  if (Array.isArray(workout.sessions) && workout.sessions.length > 0) {
    return workout.sessions.slice(0, MAX_SESSIONS_PER_DAY).map((s, idx) => {
      const exList = Array.isArray(s.exercises) ? s.exercises : [];
      const summary = calculateWorkoutSummary(exList);
      return {
        id: s.id || `session_${idx + 1}`,
        label: (s.label || '').trim() || `Session ${idx + 1}`,
        status: s.status === 'done' ? 'done' : 'in_progress',
        exercises: exList,
        totalSets: summary.totalSets,
        totalVolumeKg: summary.totalVolumeKg,
        updatedAt: s.updatedAt,
      };
    });
  }

  const summary = calculateWorkoutSummary(workout.exercises || []);
  return [
    {
      id: 'session_1',
      label: workout.templateLabel || deriveMuscleGroupLabel(workout.exercises || []),
      status: workout.status === 'done' ? 'done' : 'in_progress',
      exercises: workout.exercises || [],
      totalSets: summary.totalSets,
      totalVolumeKg: summary.totalVolumeKg,
      updatedAt: workout.updatedAt,
    },
  ];
}

export function getTotalSessionCount(workout: WorkoutLog | undefined): number {
  return getDaySessions(workout).length;
}

export function getCompletedSessionCount(workout: WorkoutLog | undefined): number {
  if (!workout || workout.status === 'rest' || workout.status === 'skipped') {
    return 0;
  }
  if (Array.isArray(workout.sessions) && workout.sessions.length > 0) {
    return workout.sessions.filter((s) => s.status === 'done').length;
  }
  return workout.status === 'done' ? 1 : 0;
}

/**
 * Combines 1..MAX_SESSIONS_PER_DAY sessions into a single Firestore WorkoutLog payload.
 * - When only 1 session exists, omits `sessions` to keep single-session docs compact and identical to legacy format.
 * - When 2+ sessions exist, aggregates top-level `exercises`, `totalSets`, `totalVolumeKg`, `templateLabel`, and `status`
 *   so PR detection, Milestones, Last Time lookups, Consistency streaks, and CSV exports all work automatically.
 */
export function buildWorkoutLogFromSessions(
  date: string,
  rawSessions: WorkoutSession[],
  nowIso: string = new Date().toISOString()
): Omit<WorkoutLog, 'uid' | 'updatedAt'> {
  const normalized: WorkoutSession[] = rawSessions
    .slice(0, MAX_SESSIONS_PER_DAY)
    .map((s, idx) => {
      const exList = (s.exercises || []).slice(0, MAX_TOTAL_EXERCISES_PER_DAY);
      const summary = calculateWorkoutSummary(exList);
      const cleanLabel = (s.label || '').trim().slice(0, 120) || `Session ${idx + 1}`;
      return {
        id: s.id || `session_${idx + 1}`,
        label: cleanLabel,
        status: s.status === 'done' ? 'done' : 'in_progress',
        exercises: exList,
        totalSets: summary.totalSets,
        totalVolumeKg: summary.totalVolumeKg,
        updatedAt: s.updatedAt || nowIso,
      };
    });

  if (normalized.length === 0) {
    return {
      date,
      status: 'in_progress',
      templateLabel: 'Workout',
      exercises: [],
      totalSets: 0,
      totalVolumeKg: 0,
    };
  }

  if (normalized.length === 1) {
    const only = normalized[0];
    return {
      date,
      status: only.status,
      templateLabel: only.label.slice(0, 120),
      exercises: only.exercises.slice(0, MAX_TOTAL_EXERCISES_PER_DAY),
      totalSets: only.totalSets,
      totalVolumeKg: only.totalVolumeKg,
    };
  }

  const combinedExercises: WorkoutExercise[] = [];
  let totalSets = 0;
  let totalVolumeKg = 0;
  let doneCount = 0;

  for (const sess of normalized) {
    for (const ex of sess.exercises) {
      if (combinedExercises.length < MAX_TOTAL_EXERCISES_PER_DAY) {
        combinedExercises.push(ex);
      }
    }
    totalSets += sess.totalSets;
    totalVolumeKg += sess.totalVolumeKg;
    if (sess.status === 'done') doneCount += 1;
  }

  const combinedLabel = normalized
    .map((s, idx) => getSessionDisplayName(s, idx))
    .join(' + ')
    .slice(0, 120);

  return {
    date,
    status: doneCount > 0 ? 'done' : 'in_progress',
    templateLabel: combinedLabel || `${normalized.length} sessions`,
    exercises: combinedExercises,
    totalSets,
    totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
    sessions: normalized,
  };
}

export function appendNewSession(
  existing: WorkoutSession[],
  options: { label?: string; exercises?: WorkoutExercise[]; id?: string } = {},
  nowIso: string = new Date().toISOString()
): { sessions: WorkoutSession[]; newIndex: number } {
  if (existing.length >= MAX_SESSIONS_PER_DAY) {
    return { sessions: existing, newIndex: existing.length - 1 };
  }
  const nextIndex = existing.length;
  const exercises = options.exercises ?? [];
  const summary = calculateWorkoutSummary(exercises);
  const trimmedLabel = (options.label || '').trim().slice(0, 120);
  const fallbackLabel =
    exercises.length > 0 ? deriveMuscleGroupLabel(exercises) : `Session ${nextIndex + 1}`;

  const created: WorkoutSession = {
    id: options.id || makeSessionId(nextIndex),
    label: trimmedLabel || fallbackLabel,
    status: 'in_progress',
    exercises,
    totalSets: summary.totalSets,
    totalVolumeKg: summary.totalVolumeKg,
    updatedAt: nowIso,
  };

  return {
    sessions: [...existing, created],
    newIndex: nextIndex,
  };
}

export function updateSessionAtIndex(
  sessions: WorkoutSession[],
  index: number,
  updater: (session: WorkoutSession) => WorkoutSession,
  nowIso: string = new Date().toISOString()
): WorkoutSession[] {
  return sessions.map((sess, i) => {
    if (i !== index) return sess;
    const updated = updater(sess);
    const summary = calculateWorkoutSummary(updated.exercises);
    return {
      ...updated,
      totalSets: summary.totalSets,
      totalVolumeKg: summary.totalVolumeKg,
      updatedAt: nowIso,
    };
  });
}

export function removeSessionAtIndex(
  sessions: WorkoutSession[],
  index: number
): { sessions: WorkoutSession[]; nextActiveIndex: number } {
  const filtered = sessions.filter((_, i) => i !== index);
  const nextActiveIndex = Math.max(0, Math.min(index, filtered.length - 1));
  return { sessions: filtered, nextActiveIndex };
}

export function formatDaySessionsHeadline(workout: WorkoutLog): string {
  const sessions = getDaySessions(workout);
  if (sessions.length <= 1) {
    return getWorkoutDisplayName(workout);
  }
  return sessions.map((s, idx) => getSessionDisplayName(s, idx)).join(' · ');
}
