export const DEFAULT_REST_SECONDS = 90;
export const MIN_REST_SECONDS = 10;
export const MAX_REST_SECONDS = 600;
export const REST_PRESET_SECONDS = [90, 120, 180] as const;

export interface RestTimerSnapshot {
  running: boolean;
  endTimeMs: number | null;
  pausedRemainingMs: number;
  totalDurationMs: number;
}

export function clampRestSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_REST_SECONDS;
  return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(seconds)));
}

export function formatRestClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatPresetLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe >= 60 && safe % 60 === 0) {
    return `${safe / 60}m`;
  }
  return `${safe}s`;
}

export function formatTimerOptionLabel(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Maps a horizontal pointer drag offset (px relative to hold start) to one of the 3 preset indices:
 * left (< -36px) -> 0, center (-36..36px) -> 1, right (> 36px) -> 2.
 * Returns null if dragged too far away vertically or horizontally to cancel safely.
 */
export function resolveDragPresetIndex(
  deltaX: number,
  deltaY: number,
  presetCount = 3
): number | null {
  if (presetCount <= 0) return null;
  // Dragging far down/up cancels selection intentionally
  if (deltaY > 64 || deltaY < -140 || Math.abs(deltaX) > 220) {
    return null;
  }
  if (deltaX < -36) return 0;
  if (deltaX > 36) return Math.min(presetCount - 1, 2);
  return Math.min(presetCount - 1, 1);
}

/**
 * Maps an upward vertical pointer drag offset (px relative to hold start) to a preset index:
 * index 0 (bottom, shortest, e.g. 1:30) -> index 1 (middle, 2:00) -> index 2 (top, longest, 3:00).
 * Returns null near the trigger or when dragged far horizontally/downward to cancel safely.
 */
export function resolveVerticalDragPresetIndex(
  deltaX: number,
  deltaY: number,
  presetCount = 3
): number | null {
  if (presetCount <= 0) return null;
  if (Math.abs(deltaX) > 130 || deltaY > 36 || deltaY < -260) {
    return null;
  }
  if (deltaY > -20) {
    return null;
  }
  const slotHeight = 46;
  const rawIdx = Math.floor((Math.abs(deltaY) - 20) / slotHeight);
  return Math.min(presetCount - 1, Math.max(0, rawIdx));
}

export function computeRemainingMs(snapshot: RestTimerSnapshot, nowMs: number): number {
  if (snapshot.running && snapshot.endTimeMs !== null) {
    return Math.max(0, snapshot.endTimeMs - nowMs);
  }
  return Math.max(0, snapshot.pausedRemainingMs);
}

export function startRestTimerState(durationSeconds: number, nowMs: number): RestTimerSnapshot {
  const clampedMs = clampRestSeconds(durationSeconds) * 1000;
  return {
    running: true,
    endTimeMs: nowMs + clampedMs,
    pausedRemainingMs: clampedMs,
    totalDurationMs: clampedMs,
  };
}

export function pauseRestTimerState(snapshot: RestTimerSnapshot, nowMs: number): RestTimerSnapshot {
  if (!snapshot.running) return snapshot;
  const remaining = computeRemainingMs(snapshot, nowMs);
  return {
    ...snapshot,
    running: false,
    endTimeMs: null,
    pausedRemainingMs: remaining,
  };
}

export function resumeRestTimerState(snapshot: RestTimerSnapshot, nowMs: number): RestTimerSnapshot {
  if (snapshot.running || snapshot.pausedRemainingMs <= 0) return snapshot;
  return {
    ...snapshot,
    running: true,
    endTimeMs: nowMs + snapshot.pausedRemainingMs,
  };
}

export function adjustRestTimerState(
  snapshot: RestTimerSnapshot,
  deltaSeconds: number,
  nowMs: number
): RestTimerSnapshot {
  const currentRemaining = computeRemainingMs(snapshot, nowMs);
  const nextRemaining = Math.min(
    MAX_REST_SECONDS * 1000,
    Math.max(0, currentRemaining + deltaSeconds * 1000)
  );
  const nextTotal = Math.max(snapshot.totalDurationMs, nextRemaining);

  if (snapshot.running) {
    return {
      running: nextRemaining > 0,
      endTimeMs: nextRemaining > 0 ? nowMs + nextRemaining : null,
      pausedRemainingMs: nextRemaining,
      totalDurationMs: nextTotal,
    };
  }

  return {
    running: false,
    endTimeMs: null,
    pausedRemainingMs: nextRemaining,
    totalDurationMs: nextTotal,
  };
}

export function computeRestProgress(remainingMs: number, totalDurationMs: number): number {
  if (totalDurationMs <= 0) return 0;
  const clamped = Math.min(totalDurationMs, Math.max(0, remainingMs));
  return Math.min(1, Math.max(0, (totalDurationMs - clamped) / totalDurationMs));
}

const COMPLETED_GRACE_MS = 5 * 60 * 1000;
const PAUSED_MAX_AGE_MS = 6 * 60 * 60 * 1000;

interface StoredRestTimerPayload extends RestTimerSnapshot {
  savedAtMs?: number;
}

export function serializeRestTimerSnapshot(
  snapshot: RestTimerSnapshot | null,
  nowMs: number
): string | null {
  if (!snapshot) return null;
  const payload: StoredRestTimerPayload = {
    ...snapshot,
    savedAtMs: nowMs,
  };
  return JSON.stringify(payload);
}

export function parseStoredRestTimerSnapshot(
  raw: string | null,
  nowMs: number
): { snapshot: RestTimerSnapshot; completed: boolean } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredRestTimerPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    const totalDurationMs = Number(parsed.totalDurationMs);
    if (!Number.isFinite(totalDurationMs) || totalDurationMs <= 0) return null;

    if (parsed.running === true && typeof parsed.endTimeMs === 'number' && Number.isFinite(parsed.endTimeMs)) {
      const remaining = parsed.endTimeMs - nowMs;
      if (remaining > 0) {
        return {
          snapshot: {
            running: true,
            endTimeMs: parsed.endTimeMs,
            pausedRemainingMs: remaining,
            totalDurationMs: Math.max(totalDurationMs, remaining),
          },
          completed: false,
        };
      }
      // If it finished recently while user checked another tab, show "Rest done"; discard stale old sessions
      if (nowMs - parsed.endTimeMs <= COMPLETED_GRACE_MS) {
        return {
          snapshot: {
            running: false,
            endTimeMs: null,
            pausedRemainingMs: 0,
            totalDurationMs,
          },
          completed: true,
        };
      }
      return null;
    }

    const pausedRemainingMs = Number(parsed.pausedRemainingMs);
    const savedAtMs = typeof parsed.savedAtMs === 'number' && Number.isFinite(parsed.savedAtMs)
      ? parsed.savedAtMs
      : nowMs;

    if (Number.isFinite(pausedRemainingMs) && pausedRemainingMs > 0) {
      if (nowMs - savedAtMs > PAUSED_MAX_AGE_MS) return null;
      return {
        snapshot: {
          running: false,
          endTimeMs: null,
          pausedRemainingMs,
          totalDurationMs: Math.max(totalDurationMs, pausedRemainingMs),
        },
        completed: false,
      };
    }

    if (pausedRemainingMs === 0 && nowMs - savedAtMs <= COMPLETED_GRACE_MS) {
      return {
        snapshot: {
          running: false,
          endTimeMs: null,
          pausedRemainingMs: 0,
          totalDurationMs,
        },
        completed: true,
      };
    }

    return null;
  } catch {
    return null;
  }
}
