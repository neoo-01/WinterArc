import type { MotionProps } from 'motion/react';

export const THEME_ONBOARDING_USER_KEY_PREFIX = 'winterarc_theme_onboarding_v1:';
export const THEME_ONBOARDING_FALLBACK_KEY = 'winterarc_theme_onboarding_v1';

export type OnboardingStep = 'none' | 'naam_jap' | 'theme' | 'ambient_motion';
export type WelcomeRevealPhase = 'idle' | 'assembling' | 'ready';

export interface OnboardingStepInput {
  isShellEligible: boolean;
  naamJapPrompted: boolean;
  themeOnboardingDone: boolean;
  ambientMotionPrompted: boolean;
}

export function getThemeOnboardingUserStorageKey(uid: string): string {
  return `${THEME_ONBOARDING_USER_KEY_PREFIX}${uid}`;
}

export function hasCompletedThemeOnboarding(uid?: string | null): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const key = uid ? getThemeOnboardingUserStorageKey(uid) : THEME_ONBOARDING_FALLBACK_KEY;
    return window.localStorage.getItem(key) === 'done';
  } catch {
    return true;
  }
}

export function markThemeOnboardingDone(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = uid ? getThemeOnboardingUserStorageKey(uid) : THEME_ONBOARDING_FALLBACK_KEY;
    window.localStorage.setItem(key, 'done');
  } catch {
    // Ignore storage errors in private browsing modes
  }
}

export function clearThemeOnboardingDone(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(THEME_ONBOARDING_FALLBACK_KEY);
    if (uid) {
      window.localStorage.removeItem(getThemeOnboardingUserStorageKey(uid));
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Resolves the exact sequential post-profile onboarding pop-up:
 *   Step 2: Naam Jap opt-in
 *   Step 3: Theme & Style customization (shows Naam Jap orb glow only if Step 2 was Yes)
 *   Step 4: Visual Experience / GPU choice (followed immediately by Step 5 live reveal)
 *
 * Returning users who already completed onboarding (`naamJapPrompted && ambientMotionPrompted`)
 * are never interrupted by the new Theme modal.
 */
export function resolveActiveOnboardingStep(input: OnboardingStepInput): OnboardingStep {
  if (!input.isShellEligible) return 'none';
  if (!input.naamJapPrompted) return 'naam_jap';
  if (!input.themeOnboardingDone && !input.ambientMotionPrompted) return 'theme';
  if (!input.ambientMotionPrompted) return 'ambient_motion';
  return 'none';
}

export const WELCOME_REVEAL_DELAYS = {
  shell: 0.06,
  dateBar: 0.18,
  hero: 0.3,
  kpiBase: 0.42,
  kpiStep: 0.085,
  weekStrip: 0.8,
  naamJapCard: 0.92,
  footer: 1.04,
} as const;

export function getKpiRevealDelay(index: number): number {
  return WELCOME_REVEAL_DELAYS.kpiBase + Math.max(0, index) * WELCOME_REVEAL_DELAYS.kpiStep;
}

export function getRevealDurationMs(naamJapEnabled: boolean): {
  readyMorphMs: number;
  finishClearMs: number;
} {
  if (naamJapEnabled) {
    return { readyMorphMs: 1320, finishClearMs: 2800 };
  }
  return { readyMorphMs: 1180, finishClearMs: 2650 };
}

/**
 * GPU-composited (`opacity` + `transform` only) tile reveal animation.
 * Honors low-GPU / reduced ambient motion by switching from a spring bounce
 * to an ultra-lightweight crisp glide.
 */
export function getTileRevealMotion(
  active: boolean,
  delaySec: number,
  lowGpu: boolean
): Pick<MotionProps, 'initial' | 'animate' | 'transition'> {
  if (!active) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }
  if (lowGpu) {
    return {
      initial: { opacity: 0, y: 12, scale: 1 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: {
        duration: 0.34,
        delay: delaySec,
        ease: [0.22, 1, 0.36, 1],
      },
    };
  }
  return {
    initial: { opacity: 0, y: 20, scale: 0.96 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: {
      type: 'spring',
      stiffness: 320,
      damping: 27,
      mass: 0.85,
      delay: delaySec,
    },
  };
}

export function getShellChromeRevealMotion(
  active: boolean,
  axis: 'x' | 'y',
  offsetPx: number,
  lowGpu: boolean
): Pick<MotionProps, 'initial' | 'animate' | 'transition'> {
  if (!active) {
    return {
      initial: false,
      animate: axis === 'x' ? { opacity: 1, x: 0 } : { opacity: 1, y: 0 },
      transition: { duration: 0 },
    };
  }
  const initialPos = axis === 'x' ? { opacity: 0, x: offsetPx } : { opacity: 0, y: offsetPx };
  const targetPos = axis === 'x' ? { opacity: 1, x: 0 } : { opacity: 1, y: 0 };
  return {
    initial: initialPos,
    animate: targetPos,
    transition: lowGpu
      ? { duration: 0.3, delay: WELCOME_REVEAL_DELAYS.shell, ease: [0.22, 1, 0.36, 1] }
      : {
          type: 'spring',
          stiffness: 300,
          damping: 28,
          mass: 0.85,
          delay: WELCOME_REVEAL_DELAYS.shell,
        },
  };
}
