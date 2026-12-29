/**
 * @file src/utils/brahmaMuhurat.ts
 * Pure time/timer helpers and streak stats for the optional Brahma Muhurat practice inside Naam Jap.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/calculations.ts
 * - Imported by: src/components/ConsistencyTab.tsx, src/components/NaamJapTab.tsx, src/context/GymDataContext.tsx
 * - Tests: src/utils/brahmaMuhurat.test.ts
 * - Note: Persisted field shape matches UserSettings.brahmaMuhurat* and NaamJapDayLog.brahmaMuhurat in firestore.rules.
 * - CLEANUP (internal-only export; keep code, optional un-export): MIN_BRAHMA_MINUTES, MAX_BRAHMA_MINUTES
 */
import type { BrahmaMuhuratStatus, NaamJapDayLog, UserSettings } from '../types';
import { addDaysToKey, toLocalDateKey } from './calculations';

export const BRAHMA_DURATION_PRESETS = [30, 45, 60] as const;
export const DEFAULT_BRAHMA_MINUTES = 60;
export const MIN_BRAHMA_MINUTES = 15;
export const MAX_BRAHMA_MINUTES = 120;

export type BrahmaTimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface BrahmaTimerSnapshot {
  status: BrahmaTimerStatus;
  durationMs: number;
  endTimeMs: number | null;
  pausedRemainingMs: number;
}

export interface BrahmaMuhuratStats {
  currentStreak: number;
  bestStreak: number;
  totalYesDays: number;
}

/**
 * Brahma Muhurat tracking is strictly gated behind Naam Jap.
 * Users who have not enabled Naam Jap never see Brahma Muhurat controls.
 */
export function isBrahmaMuhuratFeatureActive(
  settings?: Pick<UserSettings, 'naamJapEnabled' | 'brahmaMuhuratEnabled'> | null
): boolean {
  return Boolean(settings?.naamJapEnabled && settings?.brahmaMuhuratEnabled);
}

export function normalizeBrahmaMuhuratMinutes(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < MIN_BRAHMA_MINUTES) return DEFAULT_BRAHMA_MINUTES;
  return Math.min(MAX_BRAHMA_MINUTES, n);
}

export function normalizeBrahmaMuhuratStatus(value: unknown): BrahmaMuhuratStatus | undefined {
  return value === 'yes' || value === 'no' ? value : undefined;
}

/**
 * Sets or clears (undefined) the daily Brahma Muhurat check-in status on a NaamJapDayLog
 * without altering completed malas, beads, or entries.
 */
export function setBrahmaMuhuratStatus(
  log: NaamJapDayLog,
  status: BrahmaMuhuratStatus | undefined,
  nowIso = new Date().toISOString()
): NaamJapDayLog {
  const next: NaamJapDayLog = {
    date: log.date,
    uid: log.uid,
    completedMalas: log.completedMalas,
    currentBeads: log.currentBeads,
    totalBeads: log.totalBeads,
    entries: log.entries,
    updatedAt: nowIso,
  };
  if (status === 'yes' || status === 'no') {
    next.brahmaMuhurat = status;
  }
  return next;
}

/**
 * Computes Brahma Muhurat wake-up streaks strictly from logs where brahmaMuhurat === 'yes'.
 * If today is explicitly marked 'no', currentStreak resets to 0.
 * If today is not yet answered, an active streak through yesterday is preserved.
 */
export function computeBrahmaMuhuratStats(
  logsByDate: Record<string, NaamJapDayLog>,
  todayKey = toLocalDateKey()
): BrahmaMuhuratStats {
  const yesDates: string[] = [];
  for (const log of Object.values(logsByDate)) {
    if (log?.brahmaMuhurat === 'yes' && /^\d{4}-\d{2}-\d{2}$/.test(log.date)) {
      yesDates.push(log.date);
    }
  }
  yesDates.sort();
  const yesSet = new Set(yesDates);

  let currentStreak = 0;
  const todayStatus = logsByDate[todayKey]?.brahmaMuhurat;
  if (todayStatus !== 'no') {
    let cursor = yesSet.has(todayKey) ? todayKey : addDaysToKey(todayKey, -1);
    while (yesSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToKey(cursor, -1);
    }
  }

  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of yesDates) {
    if (prev && addDaysToKey(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = d;
  }

  return {
    currentStreak,
    bestStreak,
    totalYesDays: yesDates.length,
  };
}

export function createIdleBrahmaTimer(minutes = DEFAULT_BRAHMA_MINUTES): BrahmaTimerSnapshot {
  const ms = normalizeBrahmaMuhuratMinutes(minutes) * 60 * 1000;
  return {
    status: 'idle',
    durationMs: ms,
    endTimeMs: null,
    pausedRemainingMs: ms,
  };
}

export function startBrahmaTimer(minutes: number, nowMs: number): BrahmaTimerSnapshot {
  const ms = normalizeBrahmaMuhuratMinutes(minutes) * 60 * 1000;
  return {
    status: 'running',
    durationMs: ms,
    endTimeMs: nowMs + ms,
    pausedRemainingMs: ms,
  };
}

export function computeBrahmaRemainingMs(snap: BrahmaTimerSnapshot, nowMs: number): number {
  if (snap.status === 'completed') return 0;
  if (snap.status === 'running' && snap.endTimeMs !== null) {
    return Math.max(0, snap.endTimeMs - nowMs);
  }
  return Math.max(0, snap.pausedRemainingMs);
}

export function reconcileBrahmaTimer(
  snap: BrahmaTimerSnapshot,
  nowMs: number
): BrahmaTimerSnapshot {
  if (snap.status === 'running' && snap.endTimeMs !== null && nowMs >= snap.endTimeMs) {
    return {
      status: 'completed',
      durationMs: snap.durationMs,
      endTimeMs: null,
      pausedRemainingMs: 0,
    };
  }
  return snap;
}

export function pauseBrahmaTimer(snap: BrahmaTimerSnapshot, nowMs: number): BrahmaTimerSnapshot {
  if (snap.status !== 'running') return snap;
  const remaining = computeBrahmaRemainingMs(snap, nowMs);
  if (remaining <= 0) {
    return {
      status: 'completed',
      durationMs: snap.durationMs,
      endTimeMs: null,
      pausedRemainingMs: 0,
    };
  }
  return {
    status: 'paused',
    durationMs: snap.durationMs,
    endTimeMs: null,
    pausedRemainingMs: remaining,
  };
}

export function resumeBrahmaTimer(snap: BrahmaTimerSnapshot, nowMs: number): BrahmaTimerSnapshot {
  if (snap.status !== 'paused' || snap.pausedRemainingMs <= 0) return snap;
  return {
    status: 'running',
    durationMs: snap.durationMs,
    endTimeMs: nowMs + snap.pausedRemainingMs,
    pausedRemainingMs: snap.pausedRemainingMs,
  };
}

export function computeBrahmaProgress(snap: BrahmaTimerSnapshot, nowMs: number): number {
  if (snap.durationMs <= 0) return 0;
  if (snap.status === 'idle') return 0;
  if (snap.status === 'completed') return 1;
  const remaining = computeBrahmaRemainingMs(snap, nowMs);
  return Math.min(1, Math.max(0, (snap.durationMs - remaining) / snap.durationMs));
}

export function formatBrahmaClock(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
