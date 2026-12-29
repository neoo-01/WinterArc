/**
 * @file src/utils/sessionKeepAlive.ts
 * Persists last active tab/date across reloads and manages Screen Wake Lock keep-alive during active workouts.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/AuthGateAndShell.tsx, src/components/WinterArcIntro.tsx
 * - Tests: src/utils/sessionKeepAlive.test.ts
 * - Note: Used by AuthGateAndShell.
 */
import type { TabId } from '../types';

export const RESUME_SESSION_STORAGE_KEY = 'winterarc_resume_session_v1';
export const RESUME_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours

const VALID_TAB_IDS: ReadonlySet<string> = new Set<TabId>([
  'dashboard',
  'workout',
  'food',
  'water',
  'body',
  'milestones',
  'consistency',
  'naamjap',
  'customize',
]);

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface ResumeSessionState {
  activeTab: TabId;
  selectedDate: string;
  scrollY: number;
  updatedAtMs: number;
}

export function isValidTabId(value: unknown): value is TabId {
  return typeof value === 'string' && VALID_TAB_IDS.has(value);
}

export function isValidDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_PATTERN.test(value);
}

/**
 * Pure parser for stored resume session state. Returns `null` if the payload is
 * missing, malformed, or older than `maxAgeMs`.
 */
export function parseResumeSessionState(
  raw: string | null,
  nowMs: number,
  maxAgeMs: number = RESUME_SESSION_MAX_AGE_MS
): ResumeSessionState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ResumeSessionState>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!isValidTabId(parsed.activeTab)) return null;
    if (!isValidDateKey(parsed.selectedDate)) return null;
    const updatedAtMs = Number(parsed.updatedAtMs);
    if (!Number.isFinite(updatedAtMs) || updatedAtMs <= 0) return null;
    if (nowMs - updatedAtMs > maxAgeMs || updatedAtMs - nowMs > 60_000) {
      return null;
    }
    const rawScrollY = Number(parsed.scrollY);
    const scrollY = Number.isFinite(rawScrollY) ? Math.max(0, Math.round(rawScrollY)) : 0;
    return {
      activeTab: parsed.activeTab,
      selectedDate: parsed.selectedDate,
      scrollY,
      updatedAtMs,
    };
  } catch {
    return null;
  }
}

export function serializeResumeSessionState(state: ResumeSessionState): string {
  return JSON.stringify({
    activeTab: state.activeTab,
    selectedDate: state.selectedDate,
    scrollY: Math.max(0, Math.round(Number.isFinite(state.scrollY) ? state.scrollY : 0)),
    updatedAtMs: Math.round(state.updatedAtMs),
  });
}

export function readStoredResumeSession(nowMs: number = Date.now()): ResumeSessionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('reset') === '1') {
      window.localStorage.removeItem(RESUME_SESSION_STORAGE_KEY);
      return null;
    }
    return parseResumeSessionState(
      window.localStorage.getItem(RESUME_SESSION_STORAGE_KEY),
      nowMs
    );
  } catch {
    return null;
  }
}

export function writeStoredResumeSession(state: ResumeSessionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      RESUME_SESSION_STORAGE_KEY,
      serializeResumeSessionState(state)
    );
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

// (Removed unused clearStoredResumeSession during cleanup.)

/**
 * Returns true if the user was actively in the app recently (e.g., mobile OS discarded
 * and reloaded a backgrounded PWA tab), so the 3-second splash intro is skipped cleanly.
 */
export function hasFreshResumeSession(nowMs: number = Date.now()): boolean {
  return readStoredResumeSession(nowMs) !== null;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Acquires and maintains a Screen Wake Lock whenever the document is visible so
 * mobile phones do not sleep, dim out, or aggressively suspend/discard the PWA
 * during active workout sets or Naam Jap sessions.
 *
 * Returns a cleanup function that releases the lock and unbinds listeners.
 */
export function startScreenWakeLockKeepAlive(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  const nav = navigator as unknown as NavigatorWithWakeLock;
  if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
    return () => {};
  }

  let disposed = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let requesting = false;

  const handleRelease = () => {
    sentinel = null;
  };

  const requestLock = async () => {
    if (disposed || requesting || document.visibilityState !== 'visible') return;
    if (sentinel && !sentinel.released) return;
    requesting = true;
    try {
      const next = await nav.wakeLock!.request('screen');
      if (disposed) {
        void next.release().catch(() => {});
        return;
      }
      sentinel = next;
      sentinel.addEventListener?.('release', handleRelease);
    } catch {
      // Browsers may reject before first gesture or in low-power mode; retry on next gesture/resume
    } finally {
      requesting = false;
    }
  };

  const releaseLock = () => {
    if (!sentinel) return;
    const current = sentinel;
    sentinel = null;
    current.removeEventListener?.('release', handleRelease);
    void current.release().catch(() => {});
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void requestLock();
    } else {
      releaseLock();
    }
  };

  const onUserGesture = () => {
    if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
      void requestLock();
    }
  };

  const onPageShow = () => {
    if (document.visibilityState === 'visible') {
      void requestLock();
    }
  };

  const onPageHide = () => {
    releaseLock();
  };

  void requestLock();
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pointerdown', onUserGesture, { passive: true });
  window.addEventListener('keydown', onUserGesture, { passive: true });

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pointerdown', onUserGesture);
    window.removeEventListener('keydown', onUserGesture);
    releaseLock();
  };
}
