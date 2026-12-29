/**
 * @file src/utils/workspaceCache.ts
 * Safe localStorage workspace snapshot cache enabling instant warm starts before Firestore snapshots arrive.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/context/GymDataContext.tsx
 * - Tests: src/utils/workspaceCache.test.ts
 * - Note: Read/written by GymDataContext per signed-in UID.
 */
import type {
  BottlePreset,
  DayKey,
  DayTemplate,
  ExerciseItem,
  FoodDayLog,
  FoodItem,
  NaamJapDayLog,
  SleepLog,
  UserProfile,
  UserSettings,
  WaterDayLog,
  WeightLog,
  WorkoutLog,
} from '../types';

export const WORKSPACE_CACHE_PREFIX = 'winterarc_workspace_cache_v1_';
const LAST_UID_KEY = 'winterarc_last_uid_v1';
const CACHE_VERSION = 1;

export interface CachedWorkspaceSnapshot {
  version: number;
  uid: string;
  savedAtMs: number;
  profile: UserProfile | null;
  settings: UserSettings | null;
  exercises: ExerciseItem[];
  templates: Record<DayKey, DayTemplate>;
  workouts: Record<string, WorkoutLog>;
  foods: FoodItem[];
  foodLogs: Record<string, FoodDayLog>;
  bottles: BottlePreset[];
  waterLogs: Record<string, WaterDayLog>;
  sleepLogs: Record<string, SleepLog>;
  weightLogs: Record<string, WeightLog>;
  naamJapLogs: Record<string, NaamJapDayLog>;
}

// (Removed unused getLastSignedInUid during cleanup.)

export function setLastSignedInUid(storage: Pick<Storage, 'setItem' | 'removeItem'> | null, uid: string | null): void {
  if (!storage) return;
  try {
    if (!uid) {
      storage.removeItem(LAST_UID_KEY);
    } else {
      storage.setItem(LAST_UID_KEY, uid);
    }
  } catch {
    // ignore storage errors
  }
}

export function serializeWorkspaceSnapshot(snapshot: Omit<CachedWorkspaceSnapshot, 'version'>): string {
  const payload: CachedWorkspaceSnapshot = {
    version: CACHE_VERSION,
    ...snapshot,
  };
  return JSON.stringify(payload);
}

export function parseWorkspaceSnapshot(
  raw: string | null,
  expectedUid?: string | null
): CachedWorkspaceSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedWorkspaceSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== CACHE_VERSION) return null;
    if (typeof parsed.uid !== 'string' || !parsed.uid.trim()) return null;
    if (expectedUid && parsed.uid !== expectedUid) return null;
    if (!parsed.settings || typeof parsed.settings !== 'object') return null;
    return {
      version: CACHE_VERSION,
      uid: parsed.uid,
      savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : 0,
      profile: parsed.profile ?? null,
      settings: parsed.settings,
      exercises: Array.isArray(parsed.exercises) ? parsed.exercises : [],
      templates: (parsed.templates ?? {}) as Record<DayKey, DayTemplate>,
      workouts: parsed.workouts && typeof parsed.workouts === 'object' ? parsed.workouts : {},
      foods: Array.isArray(parsed.foods) ? parsed.foods : [],
      foodLogs: parsed.foodLogs && typeof parsed.foodLogs === 'object' ? parsed.foodLogs : {},
      bottles: Array.isArray(parsed.bottles) ? parsed.bottles : [],
      waterLogs: parsed.waterLogs && typeof parsed.waterLogs === 'object' ? parsed.waterLogs : {},
      sleepLogs: parsed.sleepLogs && typeof parsed.sleepLogs === 'object' ? parsed.sleepLogs : {},
      weightLogs: parsed.weightLogs && typeof parsed.weightLogs === 'object' ? parsed.weightLogs : {},
      naamJapLogs: parsed.naamJapLogs && typeof parsed.naamJapLogs === 'object' ? parsed.naamJapLogs : {},
    };
  } catch {
    return null;
  }
}

export function readCachedWorkspace(uid: string): CachedWorkspaceSnapshot | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    return parseWorkspaceSnapshot(
      window.localStorage.getItem(`${WORKSPACE_CACHE_PREFIX}${uid}`),
      uid
    );
  } catch {
    return null;
  }
}

export function writeCachedWorkspace(snapshot: Omit<CachedWorkspaceSnapshot, 'version' | 'savedAtMs'>): void {
  if (typeof window === 'undefined' || !snapshot.uid || !snapshot.settings) return;
  try {
    const serialized = serializeWorkspaceSnapshot({
      ...snapshot,
      savedAtMs: Date.now(),
    });
    window.localStorage.setItem(`${WORKSPACE_CACHE_PREFIX}${snapshot.uid}`, serialized);
    setLastSignedInUid(window.localStorage, snapshot.uid);
  } catch {
    // ignore quota errors gracefully
  }
}

export function clearCachedWorkspace(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.localStorage.removeItem(`${WORKSPACE_CACHE_PREFIX}${uid}`);
    }
    setLastSignedInUid(window.localStorage, null);
  } catch {
    // ignore storage errors
  }
}
