/**
 * @file src/utils/exerciseMigration.ts
 * Idempotent migration mapping legacy Chest Press exercise entries/templates/workouts to Incline Chest Press.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/context/GymDataContext.tsx
 * - Tests: src/utils/exerciseMigration.test.ts
 * - Note: Executed once per signed-in user by GymDataContext on initial sync.
 * - CLEANUP (internal-only export; keep code, optional un-export): INCLINE_CHEST_PRESS_MACHINE_NAME, INCLINE_CHEST_PRESS_NOTES, migrateWorkoutExerciseList
 */
import type {
  DayKey,
  DayTemplate,
  ExerciseItem,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSession,
} from '../types';

export const LEGACY_CHEST_PRESS_ID = 'chest_press_machine';
export const INCLINE_CHEST_PRESS_ID = 'incline_chest_press';
export const INCLINE_CHEST_PRESS_NAME = 'Incline Chest Press';
export const INCLINE_CHEST_PRESS_MACHINE_NAME = 'Incline Plate-Loaded / Seated Chest Press';
export const INCLINE_CHEST_PRESS_NOTES =
  'Set seat height so handles align with upper chest; press smoothly and control the stretch.';

function normalizeName(name?: string | null): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Checks whether an account's exercise catalog still needs the one-time
 * Chest Press Machine -> Incline Chest Press migration.
 *
 * Once `incline_chest_press` exists in the user's exercise collection, the
 * migration has already run and future flat Chest Press Machine logs remain untouched.
 */
export function needsChestPressToInclineMigration(
  exercises: readonly Pick<ExerciseItem, 'id'>[]
): boolean {
  if (exercises.length === 0) return false;
  return !exercises.some((ex) => ex.id === INCLINE_CHEST_PRESS_ID);
}

/**
 * Finds any pre-existing custom exercise already named "Incline Chest Press"
 * (with a non-canonical ID) so its logs/photo can be consolidated without duplicates.
 */
export function findDuplicateCustomInclineExercise(
  exercises: readonly ExerciseItem[]
): ExerciseItem | null {
  return (
    exercises.find(
      (ex) =>
        ex.id !== INCLINE_CHEST_PRESS_ID &&
        !ex.hidden &&
        normalizeName(ex.name) === normalizeName(INCLINE_CHEST_PRESS_NAME)
    ) ?? null
  );
}

export interface MigrateExerciseListResult {
  exercises: WorkoutExercise[];
  changed: boolean;
}

/**
 * Migrates any `chest_press_machine` (and optional duplicate custom incline ID)
 * entries inside a single workout exercise array to `incline_chest_press`,
 * keeping all sets, weights, reps, drops, notes, and load modes intact.
 * If both legacy and target appear in the same session, their sets are merged cleanly.
 */
export function migrateWorkoutExerciseList(
  exercises: readonly WorkoutExercise[],
  extraSourceIds: readonly string[] = []
): MigrateExerciseListResult {
  const sourceIds = new Set<string>([LEGACY_CHEST_PRESS_ID, ...extraSourceIds]);
  let changed = false;
  const result: WorkoutExercise[] = [];

  for (const ex of exercises) {
    if (!sourceIds.has(ex.exerciseId)) {
      result.push(ex);
      continue;
    }

    changed = true;
    const existingTargetIdx = result.findIndex(
      (item) => item.exerciseId === INCLINE_CHEST_PRESS_ID
    );

    if (existingTargetIdx >= 0) {
      const existing = result[existingTargetIdx];
      const mergedNotes = [existing.notes, ex.notes].filter(Boolean).join(' · ') || undefined;
      result[existingTargetIdx] = {
        ...existing,
        ...(mergedNotes ? { notes: mergedNotes } : {}),
        ...(existing.weightInputMode || ex.weightInputMode
          ? { weightInputMode: existing.weightInputMode ?? ex.weightInputMode }
          : {}),
        sets: [...existing.sets, ...ex.sets],
      };
    } else {
      result.push({
        ...ex,
        exerciseId: INCLINE_CHEST_PRESS_ID,
        name: INCLINE_CHEST_PRESS_NAME,
        category: 'Chest',
        type: 'Machine',
      });
    }
  }

  return {
    exercises: changed ? result : [...exercises],
    changed,
  };
}

export interface MigrateWorkoutsResult {
  workouts: Record<string, WorkoutLog>;
  changedDates: string[];
}

/**
 * Migrates `chest_press_machine` entries across all workout logs (both top-level
 * `exercises` and multi-session `sessions[*].exercises`) while preserving exact
 * weights, reps, totals, and timestamps.
 */
export function migrateWorkoutsChestPressToIncline(
  workoutsByDate: Record<string, WorkoutLog>,
  extraSourceIds: readonly string[] = []
): MigrateWorkoutsResult {
  const nextWorkouts: Record<string, WorkoutLog> = { ...workoutsByDate };
  const changedDates: string[] = [];

  for (const [dateKey, workout] of Object.entries(workoutsByDate)) {
    if (!workout) continue;

    const topRes = migrateWorkoutExerciseList(workout.exercises || [], extraSourceIds);
    let sessionsChanged = false;
    let nextSessions: WorkoutSession[] | undefined = workout.sessions;

    if (Array.isArray(workout.sessions) && workout.sessions.length > 0) {
      nextSessions = workout.sessions.map((sess) => {
        const sessRes = migrateWorkoutExerciseList(sess.exercises || [], extraSourceIds);
        if (sessRes.changed) {
          sessionsChanged = true;
          return {
            ...sess,
            exercises: sessRes.exercises,
          };
        }
        return sess;
      });
    }

    if (topRes.changed || sessionsChanged) {
      changedDates.push(dateKey);
      nextWorkouts[dateKey] = {
        ...workout,
        exercises: topRes.exercises,
        ...(nextSessions ? { sessions: nextSessions } : {}),
      };
    }
  }

  return {
    workouts: changedDates.length > 0 ? nextWorkouts : workoutsByDate,
    changedDates,
  };
}

export interface MigrateTemplatesResult {
  templates: Record<DayKey, DayTemplate>;
  changedDayKeys: DayKey[];
}

/**
 * Replaces `chest_press_machine` (and any duplicate custom incline ID) inside
 * weekly day templates with `incline_chest_press`, deduplicating if already present.
 */
export function migrateTemplatesChestPressToIncline(
  templates: Record<DayKey, DayTemplate>,
  extraSourceIds: readonly string[] = []
): MigrateTemplatesResult {
  const sourceIds = new Set<string>([LEGACY_CHEST_PRESS_ID, ...extraSourceIds]);
  const nextTemplates: Record<DayKey, DayTemplate> = { ...templates };
  const changedDayKeys: DayKey[] = [];

  for (const dayKey of Object.keys(templates) as DayKey[]) {
    const tpl = templates[dayKey];
    if (!tpl || !Array.isArray(tpl.exerciseIds)) continue;

    let changed = false;
    const seen = new Set<string>();
    const nextIds: string[] = [];

    for (const id of tpl.exerciseIds) {
      const mapped = sourceIds.has(id) ? INCLINE_CHEST_PRESS_ID : id;
      if (mapped !== id) changed = true;
      if (!seen.has(mapped)) {
        seen.add(mapped);
        nextIds.push(mapped);
      } else if (mapped === INCLINE_CHEST_PRESS_ID) {
        changed = true;
      }
    }

    if (changed) {
      changedDayKeys.push(dayKey);
      nextTemplates[dayKey] = {
        ...tpl,
        exerciseIds: nextIds,
      };
    }
  }

  return {
    templates: changedDayKeys.length > 0 ? nextTemplates : templates,
    changedDayKeys,
  };
}

export function buildInclineChestPressExercise(
  uid: string,
  legacyCustom?: ExerciseItem | null
): ExerciseItem {
  return {
    id: INCLINE_CHEST_PRESS_ID,
    uid,
    name: INCLINE_CHEST_PRESS_NAME,
    category: 'Chest',
    type: 'Machine',
    machineName: legacyCustom?.machineName || INCLINE_CHEST_PRESS_MACHINE_NAME,
    imageUrl: legacyCustom?.imageUrl || '',
    notes: legacyCustom?.notes || INCLINE_CHEST_PRESS_NOTES,
    isCustom: false,
    hidden: false,
  };
}
