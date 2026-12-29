/**
 * @file src/utils/modalMotion.ts
 * Centralized Motion/Framer spring & easing presets for modals, popovers, backdrops, and tab reveals.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/AmbientMotionOptInModal.tsx, src/components/FoodTab.tsx, src/components/NaamSelectionModal.tsx, src/components/PastePlanModal.tsx, src/components/PWAInstallButton.tsx, src/components/SettingsModal.tsx, src/components/ShareCardModal.tsx (+6 more)
 * - Tests: src/utils/modalMotion.test.ts
 * - Note: High fan-in shared motion tokens (14 prod importers).
 * - CLEANUP (internal-only export; keep code, optional un-export): MODAL_EASE_OUT, MODAL_EASE_EXIT, MODAL_BACKDROP_TRANSITION_IN, MODAL_BACKDROP_TRANSITION_OUT, MODAL_CARD_EXIT_TRANSITION, POPOVER_SPRING, INLINE_ALERT_SPRING
 */
import type { MotionProps, Transition } from 'motion/react';

/**
 * Shared GPU-composited modal & popover animation presets.
 *
 * Strictly animates `opacity` and `transform` (`scale`, `y`) only — never
 * `backdrop-filter`, `width`, `height`, or layout properties — so modals glide
 * smoothly at 60-120fps on phones and low-end PCs alike.
 */

export const MODAL_EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const MODAL_EASE_EXIT: [number, number, number, number] = [0.4, 0, 1, 1];

export const MODAL_BACKDROP_TRANSITION_IN: Transition = {
  duration: 0.24,
  ease: MODAL_EASE_OUT,
};

export const MODAL_BACKDROP_TRANSITION_OUT: Transition = {
  duration: 0.18,
  ease: MODAL_EASE_EXIT,
};

export const MODAL_CARD_SPRING: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 28,
  mass: 0.85,
};

export const SACRED_MODAL_CARD_SPRING: Transition = {
  type: 'spring',
  stiffness: 270,
  damping: 27,
  mass: 0.95,
};

export const MODAL_CARD_EXIT_TRANSITION: Transition = {
  duration: 0.17,
  ease: MODAL_EASE_EXIT,
};

export const POPOVER_SPRING: Transition = {
  type: 'spring',
  stiffness: 400,
  damping: 28,
  mass: 0.75,
};

export const INLINE_ALERT_SPRING: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 28,
  mass: 0.8,
};

/** Gentle beat after a tab transition mounts so the sanctuary settles before the modal glides in. */
export const TAB_SETTLE_REVEAL_DELAY_MS = 140;

/** Delay input focus until the entrance spring has settled so focusing never causes a mid-glide jerk. */
export const MODAL_FOCUS_AFTER_SPRING_MS = 380;

export const MODAL_BACKDROP_MOTION: Pick<MotionProps, 'initial' | 'animate' | 'exit'> = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: MODAL_BACKDROP_TRANSITION_IN },
  exit: { opacity: 0, transition: MODAL_BACKDROP_TRANSITION_OUT },
};

export const MODAL_CARD_MOTION: Pick<MotionProps, 'initial' | 'animate' | 'exit'> = {
  initial: { opacity: 0, scale: 0.92, y: 20 },
  animate: { opacity: 1, scale: 1, y: 0, transition: MODAL_CARD_SPRING },
  exit: { opacity: 0, scale: 0.95, y: 12, transition: MODAL_CARD_EXIT_TRANSITION },
};

export const SACRED_MODAL_CARD_MOTION: Pick<MotionProps, 'initial' | 'animate' | 'exit'> = {
  initial: { opacity: 0, scale: 0.93, y: 22 },
  animate: { opacity: 1, scale: 1, y: 0, transition: SACRED_MODAL_CARD_SPRING },
  exit: { opacity: 0, scale: 0.96, y: 12, transition: { duration: 0.2, ease: MODAL_EASE_EXIT } },
};

export const POPOVER_MOTION: Pick<MotionProps, 'initial' | 'animate' | 'exit'> = {
  initial: { opacity: 0, scale: 0.92, y: 12 },
  animate: { opacity: 1, scale: 1, y: 0, transition: POPOVER_SPRING },
  exit: { opacity: 0, scale: 0.95, y: 8, transition: { duration: 0.14, ease: MODAL_EASE_EXIT } },
};

export const INLINE_ALERT_MOTION: Pick<MotionProps, 'initial' | 'animate' | 'exit'> = {
  initial: { opacity: 0, scale: 0.97, y: -8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: INLINE_ALERT_SPRING },
  exit: { opacity: 0, scale: 0.98, y: -6, transition: { duration: 0.14, ease: MODAL_EASE_EXIT } },
};

export const MODAL_BACKDROP_STYLE = { willChange: 'opacity' } as const;
export const MODAL_CARD_STYLE = { willChange: 'transform, opacity' } as const;

export function resolveModalRevealDelayMs(open: boolean, settleAfterTabSwitch: boolean): number {
  if (!open) return 0;
  return settleAfterTabSwitch ? TAB_SETTLE_REVEAL_DELAY_MS : 0;
}
