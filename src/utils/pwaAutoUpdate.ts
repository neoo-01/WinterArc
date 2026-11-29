export const PWA_UPDATE_STORAGE_KEY = 'winterarc_pwa_update_handoff_v1';
export const PWA_RELOAD_COOLDOWN_MS = 15_000;
export const PWA_RESUME_CHECK_THROTTLE_MS = 5 * 60 * 1000;
export const PWA_INTRO_RELOAD_WINDOW_MS = 3_400;

export interface PwaUpdateHandoffState {
  reloadedAt: number;
  introConsumed: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore restricted/private-mode storage errors
  }
  return null;
}

export function readUpdateHandoff(storage: StorageLike | null = getDefaultStorage()): PwaUpdateHandoffState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PWA_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PwaUpdateHandoffState>;
    if (typeof parsed.reloadedAt !== 'number' || !Number.isFinite(parsed.reloadedAt)) {
      return null;
    }
    return {
      reloadedAt: parsed.reloadedAt,
      introConsumed: Boolean(parsed.introConsumed),
    };
  } catch {
    return null;
  }
}

export function canReloadForPwaUpdate(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const existing = readUpdateHandoff(storage);
  if (!existing) return true;
  const elapsed = nowMs - existing.reloadedAt;
  return elapsed < 0 || elapsed >= PWA_RELOAD_COOLDOWN_MS;
}

export function markReloadingForPwaUpdate(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const payload: PwaUpdateHandoffState = {
      reloadedAt: nowMs,
      introConsumed: false,
    };
    storage.setItem(PWA_UPDATE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Returns true once right after an automatic intro update reload so the user
 * never sits through the 3-second intro twice back-to-back.
 */
export function consumeSkipIntroAfterPwaUpdate(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const existing = readUpdateHandoff(storage);
  if (!existing || existing.introConsumed) return false;
  const elapsed = nowMs - existing.reloadedAt;
  if (elapsed < 0 || elapsed > PWA_RELOAD_COOLDOWN_MS) {
    try {
      storage?.removeItem(PWA_UPDATE_STORAGE_KEY);
    } catch {
      // ignore
    }
    return false;
  }
  try {
    storage?.setItem(
      PWA_UPDATE_STORAGE_KEY,
      JSON.stringify({ reloadedAt: existing.reloadedAt, introConsumed: true })
    );
  } catch {
    // ignore
  }
  return true;
}

export function hasRecentPwaUpdateHandoff(
  nowMs: number = Date.now(),
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  const existing = readUpdateHandoff(storage);
  if (!existing) return false;
  const elapsed = nowMs - existing.reloadedAt;
  return elapsed >= 0 && elapsed <= PWA_RELOAD_COOLDOWN_MS;
}

export function shouldTriggerIntroUpdateReload(params: {
  hadControllerAtBoot: boolean;
  introWindowOpen: boolean;
  nowMs?: number;
  storage?: StorageLike | null;
}): boolean {
  if (!params.hadControllerAtBoot) return false;
  if (!params.introWindowOpen) return false;
  return canReloadForPwaUpdate(params.nowMs, params.storage);
}

export function shouldCheckUpdateOnResume(
  lastCheckMs: number,
  nowMs: number = Date.now()
): boolean {
  return nowMs - lastCheckMs >= PWA_RESUME_CHECK_THROTTLE_MS;
}

// Runtime intro-window coordination flag between main.tsx and WinterArcIntro
let introWindowOpen = true;

export function isIntroUpdateWindowOpen(): boolean {
  return introWindowOpen;
}

export function closeIntroUpdateWindow(): void {
  introWindowOpen = false;
}
