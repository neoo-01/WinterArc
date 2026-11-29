import type { MotionProps } from 'motion/react';

export const THEME_ONBOARDING_USER_KEY_PREFIX = 'winterarc_theme_onboarding_v1:';
export const THEME_ONBOARDING_FALLBACK_KEY = 'winterarc_theme_onboarding_v1';

export type OnboardingStep = 'none' | 'naam_jap' | 'theme' | 'ambient_motion';
export type WelcomeRevealPhase = 'idle' | 'preparing' | 'assembling' | 'ready';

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
 *   Step 4: Visual Experience / GPU choice (followed immediately by Step 5 3-beat reveal)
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

/**
 * Keeps the main WinterArc workspace completely hidden behind a sealed thematic canvas
 * during onboarding Steps 2–4 so the Dashboard is NEVER spoiled before the grand reveal.
 */
export function shouldSealWorkspaceBehindOnboarding(activeStep: OnboardingStep): boolean {
  return activeStep !== 'none';
}

export const WELCOME_REVEAL_DELAYS = {
  sidebar: 0.06,
  navItemBase: 0.14,
  navItemStep: 0.048,
  header: 0.12,
  dateBar: 0.24,
  hero: 0.36,
  kpiBase: 0.5,
  kpiStep: 0.1,
  weekStrip: 0.96,
  weekDayBase: 1.06,
  weekDayStep: 0.042,
  naamJapCard: 1.1,
  footer: 1.24,
} as const;

export function getNavItemRevealDelay(index: number): number {
  return WELCOME_REVEAL_DELAYS.navItemBase + Math.max(0, index) * WELCOME_REVEAL_DELAYS.navItemStep;
}

export function getKpiRevealDelay(index: number): number {
  return WELCOME_REVEAL_DELAYS.kpiBase + Math.max(0, index) * WELCOME_REVEAL_DELAYS.kpiStep;
}

export function getWeekDayRevealDelay(index: number): number {
  return WELCOME_REVEAL_DELAYS.weekDayBase + Math.max(0, index) * WELCOME_REVEAL_DELAYS.weekDayStep;
}

export function getRevealTimelineMs(naamJapEnabled: boolean, lowGpu: boolean): {
  curtainLiftMs: number;
  readyMorphMs: number;
  finishClearMs: number;
} {
  const curtainLiftMs = lowGpu ? 850 : 1080;
  const cascadeMs = naamJapEnabled ? 1560 : 1400;
  const readyHoldMs = 1480;
  return {
    curtainLiftMs,
    readyMorphMs: curtainLiftMs + cascadeMs,
    finishClearMs: curtainLiftMs + cascadeMs + readyHoldMs,
  };
}

/**
 * GPU-composited (`opacity` + `transform` only) tile reveal animation.
 * Uses bold, unmistakable vertical travel and spring settle so each tile feels
 * genuinely constructed onto the canvas as the curtain lifts.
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
      initial: { opacity: 0, y: 24, scale: 0.97 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: {
        duration: 0.42,
        delay: delaySec,
        ease: [0.22, 1, 0.36, 1],
      },
    };
  }
  return {
    initial: { opacity: 0, y: 40, scale: 0.92 },
    animate: { opacity: 1, y: 0, scale: 1 },
    transition: {
      type: 'spring',
      stiffness: 270,
      damping: 24,
      mass: 0.92,
      delay: delaySec,
    },
  };
}

export function getShellChromeRevealMotion(
  active: boolean,
  axis: 'x' | 'y',
  offsetPx: number,
  lowGpu: boolean,
  delaySec: number = WELCOME_REVEAL_DELAYS.sidebar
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
      ? { duration: 0.38, delay: delaySec, ease: [0.22, 1, 0.36, 1] }
      : {
          type: 'spring',
          stiffness: 260,
          damping: 26,
          mass: 0.9,
          delay: delaySec,
        },
  };
}

export function getSubItemRevealMotion(
  active: boolean,
  delaySec: number,
  lowGpu: boolean,
  axis: 'x' | 'y' = 'y',
  offsetPx = 14
): Pick<MotionProps, 'initial' | 'animate' | 'transition'> {
  if (!active) {
    return {
      initial: false,
      animate: axis === 'x' ? { opacity: 1, x: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }
  const initialPos =
    axis === 'x'
      ? { opacity: 0, x: offsetPx, scale: 0.95 }
      : { opacity: 0, y: offsetPx, scale: 0.93 };
  const targetPos = axis === 'x' ? { opacity: 1, x: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1 };
  return {
    initial: initialPos,
    animate: targetPos,
    transition: lowGpu
      ? { duration: 0.28, delay: delaySec, ease: [0.22, 1, 0.36, 1] }
      : {
          type: 'spring',
          stiffness: 340,
          damping: 25,
          mass: 0.78,
          delay: delaySec,
        },
  };
}
