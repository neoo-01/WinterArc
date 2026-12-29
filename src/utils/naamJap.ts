/**
 * @file src/utils/naamJap.ts
 * Mala/bead conversion math, mantra presets, daily progress, and streak calculations for Naam Jap.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts
 * - Imported by: src/components/AuthAndOnboarding.tsx, src/components/DashboardTab.tsx, src/components/NaamJapTab.tsx, src/components/NaamSelectionModal.tsx
 * - Tests: src/utils/naamJap.test.ts
 * - Note: 1 mala = 108 beads (BEADS_PER_MALA).
 * - CLEANUP (internal-only export; keep code, optional un-export): DEFAULT_MALA_GOAL
 */
import type { BrahmaMuhuratStatus, NaamJapDayLog, NaamJapEntry } from '../types';
import { addDaysToKey, toLocalDateKey } from './calculations';

export const BEADS_PER_MALA = 108;
export const DEFAULT_MALA_GOAL = 16;
export const DEFAULT_MANTRA = 'Naam Jap';

export const MANTRA_PRESETS = [
  'Radha Naam',
  'Ram Naam',
  'Hare Krishna',
  'Om Namah Shivaya',
  'Waheguru',
  'Jai Shri Ram',
] as const;

export interface NaamJapProgress {
  completedMalas: number;
  currentBeads: number;
  totalBeads: number;
  targetMalas: number;
  targetBeads: number;
  remainingMalas: number;
  extraMalas: number;
  goalReached: boolean;
  progressPct: number;
}

export interface NaamJapStats {
  currentStreak: number;
  bestStreak: number;
  goalDaysCount: number;
  activeDaysCount: number;
  lifetimeMalas: number;
  lifetimeBeads: number;
}

export interface NaamJapRecentDay {
  date: string;
  shortLabel: string;
  dayNum: string;
  completedMalas: number;
  totalBeads: number;
  goalReached: boolean;
  isToday: boolean;
  fillRatio: number;
  brahmaMuhurat?: BrahmaMuhuratStatus;
}

export function normalizeTargetMalas(value?: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_MALA_GOAL;
  return Math.min(108, n);
}

export function sanitizeMantraInput(value?: string): string {
  return (value ?? '').trim().slice(0, 60);
}

export function hasChosenMantra(value?: string): boolean {
  return sanitizeMantraInput(value).length > 0;
}

export function normalizeMantra(value?: string): string {
  const cleaned = sanitizeMantraInput(value);
  return cleaned || DEFAULT_MANTRA;
}

export function createEmptyNaamJapDayLog(date: string, uid: string): NaamJapDayLog {
  return {
    date,
    uid,
    completedMalas: 0,
    currentBeads: 0,
    totalBeads: 0,
    entries: [],
    updatedAt: new Date().toISOString(),
  };
}

export function computeDayProgress(
  log: Pick<NaamJapDayLog, 'completedMalas' | 'currentBeads'> | undefined,
  targetMalasInput?: number
): NaamJapProgress {
  const targetMalas = normalizeTargetMalas(targetMalasInput);
  const completedMalas = Math.max(0, Math.floor(log?.completedMalas ?? 0));
  const currentBeads = Math.max(0, Math.min(BEADS_PER_MALA - 1, Math.floor(log?.currentBeads ?? 0)));
  const totalBeads = completedMalas * BEADS_PER_MALA + currentBeads;
  const targetBeads = targetMalas * BEADS_PER_MALA;
  const remainingMalas = Math.max(0, targetMalas - completedMalas);
  const extraMalas = Math.max(0, completedMalas - targetMalas);
  const goalReached = completedMalas >= targetMalas;
  const progressPct = Math.min(100, Math.round((totalBeads / targetBeads) * 100));

  return {
    completedMalas,
    currentBeads,
    totalBeads,
    targetMalas,
    targetBeads,
    remainingMalas,
    extraMalas,
    goalReached,
    progressPct,
  };
}

export function addCompletedMalas(
  log: NaamJapDayLog,
  malasToAdd: number,
  mantra: string,
  nowIso = new Date().toISOString(),
  entryId = `nj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
): NaamJapDayLog {
  const count = Math.floor(malasToAdd);
  if (!Number.isFinite(count) || count <= 0) return log;
  const clampedAdd = Math.min(108, count);
  const completedMalas = Math.min(500, log.completedMalas + clampedAdd);
  const actualAdded = completedMalas - log.completedMalas;
  if (actualAdded <= 0) return log;

  const entry: NaamJapEntry = {
    id: entryId,
    malas: actualAdded,
    beads: actualAdded * BEADS_PER_MALA,
    source: 'quick',
    mantra: normalizeMantra(mantra),
    loggedAt: nowIso,
  };

  return {
    ...log,
    completedMalas,
    totalBeads: completedMalas * BEADS_PER_MALA + log.currentBeads,
    entries: [entry, ...log.entries].slice(0, 200),
    updatedAt: nowIso,
  };
}

export function removeOneMala(
  log: NaamJapDayLog,
  nowIso = new Date().toISOString()
): NaamJapDayLog {
  if (log.completedMalas <= 0) return log;
  const nextEntries = [...log.entries];
  if (nextEntries.length > 0) {
    const first = nextEntries[0];
    if (first.malas > 1) {
      nextEntries[0] = {
        ...first,
        malas: first.malas - 1,
        beads: (first.malas - 1) * BEADS_PER_MALA,
      };
    } else {
      nextEntries.shift();
    }
  }
  const completedMalas = Math.max(0, log.completedMalas - 1);
  return {
    ...log,
    completedMalas,
    currentBeads: 0,
    totalBeads: completedMalas * BEADS_PER_MALA,
    entries: nextEntries,
    updatedAt: nowIso,
  };
}

export function resetDayMalas(
  log: NaamJapDayLog,
  nowIso = new Date().toISOString()
): NaamJapDayLog {
  return {
    ...log,
    completedMalas: 0,
    currentBeads: 0,
    totalBeads: 0,
    entries: [],
    updatedAt: nowIso,
  };
}

export function computeNaamJapStats(
  logsByDate: Record<string, NaamJapDayLog>,
  targetMalasInput?: number,
  todayKey = toLocalDateKey()
): NaamJapStats {
  const targetMalas = normalizeTargetMalas(targetMalasInput);
  const activeDates: string[] = [];
  let goalDaysCount = 0;
  let lifetimeMalas = 0;
  let lifetimeBeads = 0;

  for (const log of Object.values(logsByDate)) {
    const malas = Math.max(0, Math.floor(log.completedMalas || 0));
    const beads = Math.max(0, Math.floor(log.totalBeads || malas * BEADS_PER_MALA + (log.currentBeads || 0)));
    lifetimeMalas += malas;
    lifetimeBeads += beads;
    if (malas > 0) {
      activeDates.push(log.date);
      if (malas >= targetMalas) goalDaysCount += 1;
    }
  }

  activeDates.sort();
  const activeSet = new Set(activeDates);

  // Current streak: count backwards from today (or yesterday if today not yet logged)
  let currentStreak = 0;
  let cursor = activeSet.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
  while (activeSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToKey(cursor, -1);
  }

  // Best streak across sorted active dates
  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const d of activeDates) {
    if (prevDate && addDaysToKey(prevDate, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = d;
  }

  return {
    currentStreak,
    bestStreak,
    goalDaysCount,
    activeDaysCount: activeDates.length,
    lifetimeMalas,
    lifetimeBeads,
  };
}

export function buildRecentNaamJapDays(
  logsByDate: Record<string, NaamJapDayLog>,
  targetMalasInput?: number,
  todayKey = toLocalDateKey(),
  count = 14
): NaamJapRecentDay[] {
  const targetMalas = normalizeTargetMalas(targetMalasInput);
  const days: NaamJapRecentDay[] = [];
  const weekdayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let offset = -(count - 1); offset <= 0; offset++) {
    const date = addDaysToKey(todayKey, offset);
    const [y, m, d] = date.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const log = logsByDate[date];
    const completedMalas = Math.max(0, Math.floor(log?.completedMalas ?? 0));
    const totalBeads = Math.max(0, Math.floor(log?.totalBeads ?? 0));
    days.push({
      date,
      shortLabel: weekdayShort[dt.getDay()],
      dayNum: String(d),
      completedMalas,
      totalBeads,
      goalReached: completedMalas >= targetMalas,
      isToday: date === todayKey,
      fillRatio: Math.min(1, completedMalas / targetMalas),
      ...(log?.brahmaMuhurat === 'yes' || log?.brahmaMuhurat === 'no'
        ? { brahmaMuhurat: log.brahmaMuhurat }
        : {}),
    });
  }
  return days;
}

export interface OnboardingDraft {
  heightMode: 'ftin' | 'cm';
  feet: string;
  inches: string;
  heightCmInput: string;
  weightInput: string;
  weightUnit: 'kg' | 'lbs';
  age: string;
  sex: 'male' | 'female' | null;
  activityDays: string;
  goal: 'muscle_gain' | 'maintain' | 'fat_loss' | null;
}

export interface ValidatedOnboardingValues {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: 'male' | 'female';
  activityDays: number;
  goal: 'muscle_gain' | 'maintain' | 'fat_loss';
}

export function validateOnboardingDraft(draft: OnboardingDraft): ValidatedOnboardingValues | null {
  if (!draft.sex || !draft.goal) return null;

  let heightCm: number;
  if (draft.heightMode === 'cm') {
    if (draft.heightCmInput.trim() === '') return null;
    const cm = Number(draft.heightCmInput);
    if (!Number.isFinite(cm) || cm < 80 || cm > 260) return null;
    heightCm = cm;
  } else {
    if (draft.feet.trim() === '') return null;
    const ft = Number(draft.feet);
    const inc = draft.inches.trim() === '' ? 0 : Number(draft.inches);
    if (!Number.isFinite(ft) || !Number.isFinite(inc) || ft < 3 || ft > 8 || inc < 0 || inc > 11) {
      return null;
    }
    heightCm = Math.round((ft * 12 + inc) * 2.54 * 10) / 10;
    if (heightCm < 80 || heightCm > 260) return null;
  }

  if (draft.weightInput.trim() === '') return null;
  const rawWeight = Number(draft.weightInput);
  if (!Number.isFinite(rawWeight) || rawWeight <= 0) return null;
  const weightKg =
    draft.weightUnit === 'lbs' ? Math.round((rawWeight / 2.2046226218) * 100) / 100 : rawWeight;
  if (weightKg < 20 || weightKg > 400) return null;

  if (draft.age.trim() === '') return null;
  const age = Math.round(Number(draft.age));
  if (!Number.isFinite(age) || age < 10 || age > 120) return null;

  if (draft.activityDays.trim() === '') return null;
  const activityDays = Math.round(Number(draft.activityDays));
  if (!Number.isFinite(activityDays) || activityDays < 0 || activityDays > 7) return null;

  return {
    heightCm,
    weightKg,
    age,
    sex: draft.sex,
    activityDays,
    goal: draft.goal,
  };
}
