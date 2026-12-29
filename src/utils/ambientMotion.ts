/**
 * @file src/utils/ambientMotion.ts
 * Per-user localStorage persistence and custom DOM event bus for ambient particle/motion preference.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/AuthGateAndShell.tsx, src/components/InteractiveTiltCard.tsx, src/components/SettingsModal.tsx, src/components/WaterTab.tsx, src/components/WelcomeAmbientCanvas.tsx, src/context/GymDataContext.tsx
 * - Tests: src/utils/ambientMotion.test.ts
 * - Note: Listened to by AuthGateAndShell and AmbientMotionOptInModal.
 * - CLEANUP (internal-only export; keep code, optional un-export): AMBIENT_MOTION_STORAGE_KEY, AMBIENT_MOTION_USER_KEY_PREFIX
 */
export const AMBIENT_MOTION_STORAGE_KEY = 'winterarc_ambient_motion_v1';
export const AMBIENT_MOTION_USER_KEY_PREFIX = 'winterarc_ambient_motion_v2:';
export const AMBIENT_MOTION_EVENT = 'winterarc:ambient-motion-change';

export function getAmbientMotionUserStorageKey(uid: string): string {
  return `${AMBIENT_MOTION_USER_KEY_PREFIX}${uid}`;
}

/**
 * Parses stored ambient-motion preference. Defaults to `true` (ON) so the full
 * luminous experience stays intact until the user toggles low-GPU mode ON.
 */
export function parseAmbientMotionPreference(stored: string | null | undefined): boolean {
  return stored !== 'off';
}

/**
 * Returns true once the user has explicitly selected an animation mode on this
 * device (either from the startup prompt, top bar toggle, or Settings).
 */
export function hasChosenAmbientMotion(stored: string | null | undefined): boolean {
  return stored === 'on' || stored === 'off';
}

export function hasAmbientMotionChoice(uid?: string | null): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (uid) {
      return hasChosenAmbientMotion(
        window.localStorage.getItem(getAmbientMotionUserStorageKey(uid))
      );
    }
    return hasChosenAmbientMotion(window.localStorage.getItem(AMBIENT_MOTION_STORAGE_KEY));
  } catch {
    return true;
  }
}

export function getAmbientMotionEnabled(uid?: string | null): boolean {
  if (typeof window !== 'undefined' && uid) {
    try {
      const userStored = window.localStorage.getItem(getAmbientMotionUserStorageKey(uid));
      if (hasChosenAmbientMotion(userStored)) {
        return parseAmbientMotionPreference(userStored);
      }
    } catch {
      // fall through
    }
  }
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.ambientMotion;
    if (attr === 'off') return false;
    if (attr === 'on') return true;
  }
  if (typeof window !== 'undefined') {
    try {
      return parseAmbientMotionPreference(window.localStorage.getItem(AMBIENT_MOTION_STORAGE_KEY));
    } catch {
      return true;
    }
  }
  return true;
}

export function applyAmbientMotionToDom(
  enabled: boolean,
  persist = true,
  uid?: string | null
): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.ambientMotion = enabled ? 'on' : 'off';
  }
  if (persist && typeof window !== 'undefined') {
    try {
      const val = enabled ? 'on' : 'off';
      window.localStorage.setItem(AMBIENT_MOTION_STORAGE_KEY, val);
      if (uid) {
        window.localStorage.setItem(getAmbientMotionUserStorageKey(uid), val);
      }
    } catch {
      // ignore storage errors
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AMBIENT_MOTION_EVENT, { detail: { enabled, uid } }));
  }
}

export function clearAmbientMotionPreference(uid?: string | null): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(AMBIENT_MOTION_STORAGE_KEY);
      if (uid) {
        window.localStorage.removeItem(getAmbientMotionUserStorageKey(uid));
      }
    } catch {
      // ignore storage errors
    }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.ambientMotion = 'off';
  }
}

/**
 * Validates the safety confirmation phrase required before permanently
 * deleting an account and all of its stored data.
 */
export function isDeleteConfirmationValid(input: string): boolean {
  return input.trim().toUpperCase() === 'DELETE';
}

export interface WaterLoopIdleInput {
  ambientMotionEnabled: boolean;
  pos: number;
  targetRatio: number;
  vel: number;
  slosh: number;
  displayMl: number;
  targetMl: number;
  activeBubbles: number;
}

/**
 * Determines whether the Water bottle canvas requestAnimationFrame loop can
 * safely stop to reach 0% idle GPU.
 *
 * - When ambient motion is ON: stays continuously alive for gentle living waves
 *   (identical to original behavior) unless the bottle is completely empty.
 * - When ambient motion is OFF: animates smoothly while filling/draining/sloshing,
 *   then automatically halts once the liquid settles.
 */
export function shouldStopIdleWaterLoop(input: WaterLoopIdleInput): boolean {
  const isEmptySettled =
    input.pos <= 0.0005 &&
    input.targetRatio <= 0.0005 &&
    input.slosh <= 0.003 &&
    input.activeBubbles === 0;

  if (isEmptySettled) {
    return true;
  }

  if (input.ambientMotionEnabled) {
    return false;
  }

  const levelSettled = Math.abs(input.pos - input.targetRatio) <= 0.0008;
  const velocitySettled = Math.abs(input.vel) <= 0.0008;
  const sloshSettled = input.slosh <= 0.008;
  const readoutSettled = Math.abs(input.displayMl - input.targetMl) < 1;

  return levelSettled && velocitySettled && sloshSettled && readoutSettled && input.activeBubbles === 0;
}
