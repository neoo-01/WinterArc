/**
 * @file src/utils/sessionTimer.ts
 * Persistent wall-clock workout session timer backed by localStorage so restarts/reloads do not reset elapsed duration.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/WorkoutTab.tsx
 * - Tests: src/utils/sessionTimer.test.ts
 * - Note: Used by WorkoutTab; stores startedAt timestamps per session ID.
 * - CLEANUP (internal-only export; keep code, optional un-export): getSessionTimerKey
 */
export interface SessionTimerRecord {
  startMs: number;
  stoppedAtMs?: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = 'winterarc_session_timer_v2_';
const LEGACY_PREFIX = 'winterarc_session_start_v1_';

function normalizeSessionSlot(sessionId: string, sessionIdx: number): string {
  const trimmed = sessionId.trim();
  if (sessionIdx === 0) return 'primary';
  return trimmed || `slot_${sessionIdx}`;
}

export function getSessionTimerKey(dateKey: string, sessionId: string, sessionIdx: number): string {
  return `${KEY_PREFIX}${dateKey}_${normalizeSessionSlot(sessionId, sessionIdx)}`;
}

export function getLegacySessionStartKey(dateKey: string, sessionId: string): string {
  return `${LEGACY_PREFIX}${dateKey}_${sessionId}`;
}

function parseRecord(raw: string | null, nowMs: number): SessionTimerRecord | null {
  if (!raw) return null;
  // Support legacy numeric timestamp strings
  const asNum = Number(raw);
  if (Number.isFinite(asNum) && asNum > 0 && asNum <= nowMs + 60_000) {
    return { startMs: Math.min(asNum, nowMs) };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SessionTimerRecord>;
    if (
      typeof parsed.startMs === 'number' &&
      Number.isFinite(parsed.startMs) &&
      parsed.startMs > 0 &&
      parsed.startMs <= nowMs + 60_000
    ) {
      const startMs = Math.min(parsed.startMs, nowMs);
      const stoppedAtMs =
        typeof parsed.stoppedAtMs === 'number' &&
        Number.isFinite(parsed.stoppedAtMs) &&
        parsed.stoppedAtMs >= startMs
          ? Math.min(parsed.stoppedAtMs, nowMs)
          : undefined;
      return stoppedAtMs !== undefined ? { startMs, stoppedAtMs } : { startMs };
    }
  } catch {
    return null;
  }
  return null;
}

export function readSessionTimerRecord(
  storage: StorageLike,
  dateKey: string,
  sessionId: string,
  sessionIdx: number,
  nowMs: number = Date.now()
): SessionTimerRecord | null {
  const primaryKey = getSessionTimerKey(dateKey, sessionId, sessionIdx);
  const exact = parseRecord(storage.getItem(primaryKey), nowMs);
  if (exact) return exact;

  // Backward compatibility: check legacy v1 keys used before session-id stabilization
  const candidateKeys = [
    getLegacySessionStartKey(dateKey, sessionId),
    ...(sessionIdx === 0
      ? [
          `${KEY_PREFIX}${dateKey}_session_1`,
          getLegacySessionStartKey(dateKey, 'session_1'),
          getLegacySessionStartKey(dateKey, 's_1'),
        ]
      : []),
  ];

  for (const key of candidateKeys) {
    const found = parseRecord(storage.getItem(key), nowMs);
    if (found) {
      return found;
    }
  }
  return null;
}

function writeRecord(storage: StorageLike, key: string, record: SessionTimerRecord): void {
  storage.setItem(key, JSON.stringify(record));
}

/**
 * Ensures an in-progress workout session has a persistent start timestamp.
 * Reopening a previously finished session preserves its original startMs so the timer never resets.
 */
export function ensureSessionTimerStarted(
  storage: StorageLike,
  dateKey: string,
  sessionId: string,
  sessionIdx: number,
  nowMs: number = Date.now()
): SessionTimerRecord {
  const key = getSessionTimerKey(dateKey, sessionId, sessionIdx);
  const existing = readSessionTimerRecord(storage, dateKey, sessionId, sessionIdx, nowMs);
  if (existing) {
    const resumed: SessionTimerRecord = { startMs: existing.startMs };
    writeRecord(storage, key, resumed);
    return resumed;
  }
  const fresh: SessionTimerRecord = { startMs: nowMs };
  writeRecord(storage, key, fresh);
  return fresh;
}

/**
 * Freezes the elapsed duration when a session is marked done without discarding startMs.
 */
export function freezeSessionTimer(
  storage: StorageLike,
  dateKey: string,
  sessionId: string,
  sessionIdx: number,
  nowMs: number = Date.now()
): SessionTimerRecord | null {
  const existing = readSessionTimerRecord(storage, dateKey, sessionId, sessionIdx, nowMs);
  if (!existing) return null;
  const frozen: SessionTimerRecord = {
    startMs: existing.startMs,
    stoppedAtMs: existing.stoppedAtMs ?? Math.max(existing.startMs, nowMs),
  };
  writeRecord(storage, getSessionTimerKey(dateKey, sessionId, sessionIdx), frozen);
  return frozen;
}

export function clearSessionTimer(
  storage: StorageLike,
  dateKey: string,
  sessionId: string,
  sessionIdx: number
): void {
  storage.removeItem(getSessionTimerKey(dateKey, sessionId, sessionIdx));
  storage.removeItem(getLegacySessionStartKey(dateKey, sessionId));
  if (sessionIdx === 0) {
    storage.removeItem(getLegacySessionStartKey(dateKey, 'session_1'));
    storage.removeItem(getLegacySessionStartKey(dateKey, 's_1'));
  }
}

export function computeSessionElapsedMs(
  record: SessionTimerRecord | null,
  status: 'in_progress' | 'done' | 'rest' | 'skipped',
  nowMs: number = Date.now()
): number {
  if (!record) return 0;
  if (status === 'done') {
    const end = record.stoppedAtMs ?? record.startMs;
    return Math.max(0, end - record.startMs);
  }
  if (status === 'in_progress') {
    return Math.max(0, nowMs - record.startMs);
  }
  return 0;
}

export function formatElapsedDuration(ms: number): string {
  const totalMin = Math.floor(Math.max(0, ms) / 60_000);
  if (totalMin < 1) return '<1m';
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${totalMin}m`;
}
