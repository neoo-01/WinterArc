/**
 * @file src/utils/touchPointer.ts
 * Single-finger touch state reducer and synthetic pointer helpers used for smooth mobile drag/tilt interactions.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/AuthAndOnboarding.tsx, src/components/InteractiveTiltCard.tsx, src/components/WelcomeAmbientCanvas.tsx, src/components/WelcomeFeatureShowcase.tsx, src/main.tsx, src/utils/touchHintPath.ts
 * - Tests: src/utils/touchHintPath.test.ts, src/utils/touchPointer.test.ts
 * - Note: Shared across InteractiveTiltCard, ExerciseReorderList, WorkoutRestTimer, and SignInTouchHint.
 */
export interface TouchPointInput {
  id: number;
  x: number;
  y: number;
}

export interface SingleFingerPointerState {
  active: boolean;
  x: number;
  y: number;
  primaryTouchId: number | null;
  suppressedByMultiTouch: boolean;
}

export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export const INITIAL_SINGLE_FINGER_STATE: SingleFingerPointerState = {
  active: false,
  x: 0,
  y: 0,
  primaryTouchId: null,
  suppressedByMultiTouch: false,
};

/**
 * Pure single-finger touch pointer state machine.
 *
 * Guarantees:
 * - Tracks ONLY when strictly 1 finger is touching the screen.
 * - Immediately cancels hover/pointer state if a 2nd finger touches (pinch/zoom/multi-touch).
 * - Remains suppressed after multi-touch until ALL fingers lift (`touches.length === 0`),
 *   preventing accidental snaps when releasing one finger from a pinch gesture.
 */
export function reduceSingleFingerTouch(
  prev: SingleFingerPointerState,
  eventType: 'start' | 'move' | 'end' | 'cancel',
  activeTouches: readonly TouchPointInput[]
): SingleFingerPointerState {
  if (eventType === 'cancel') {
    return {
      active: false,
      x: prev.x,
      y: prev.y,
      primaryTouchId: null,
      suppressedByMultiTouch: false,
    };
  }

  // All fingers lifted -> cleanly reset to idle
  if (activeTouches.length === 0) {
    return {
      active: false,
      x: prev.x,
      y: prev.y,
      primaryTouchId: null,
      suppressedByMultiTouch: false,
    };
  }

  // More than 1 finger on screen -> immediately cancel and lock suppression until all lift
  if (activeTouches.length > 1) {
    return {
      active: false,
      x: prev.x,
      y: prev.y,
      primaryTouchId: null,
      suppressedByMultiTouch: true,
    };
  }

  // Strictly 1 finger on screen:
  // If we were suppressed by a multi-touch gesture, stay inactive until all fingers lift.
  if (prev.suppressedByMultiTouch) {
    return {
      active: false,
      x: prev.x,
      y: prev.y,
      primaryTouchId: null,
      suppressedByMultiTouch: true,
    };
  }

  const onlyTouch = activeTouches[0];

  if (eventType === 'start') {
    return {
      active: true,
      x: onlyTouch.x,
      y: onlyTouch.y,
      primaryTouchId: onlyTouch.id,
      suppressedByMultiTouch: false,
    };
  }

  if (eventType === 'move') {
    // Only follow the originally locked primary finger
    if (prev.primaryTouchId !== null && onlyTouch.id !== prev.primaryTouchId) {
      return {
        active: false,
        x: prev.x,
        y: prev.y,
        primaryTouchId: null,
        suppressedByMultiTouch: true,
      };
    }
    return {
      active: true,
      x: onlyTouch.x,
      y: onlyTouch.y,
      primaryTouchId: onlyTouch.id,
      suppressedByMultiTouch: false,
    };
  }

  // eventType === 'end' with 1 remaining touch (meaning there were >=2 touches before)
  return {
    active: false,
    x: prev.x,
    y: prev.y,
    primaryTouchId: null,
    suppressedByMultiTouch: true,
  };
}

/**
 * Checks whether viewport coordinates `(x, y)` fall inside a bounding rect.
 */
export function isPointInsideRect(x: number, y: number, rect: RectLike): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

// ---------------------------------------------------------------------------
// Global Single-Finger Touch Hover Bridge (DOM runtime, passive & RAF-batched)
// ---------------------------------------------------------------------------

export interface VirtualTouchPointerEvent {
  active: boolean;
  x: number;
  y: number;
}

type TouchPointerListener = (ev: VirtualTouchPointerEvent) => void;

const TOUCH_HOVER_SELECTOR = [
  '.interactive-card',
  '.nav-tab-btn',
  '.glow-btn',
  '.glow-btn-primary',
  '.glow-tile',
  '.glow-btn-subtle',
  '.wa-cta-shine',
].join(', ');

let currentState: SingleFingerPointerState = INITIAL_SINGLE_FINGER_STATE;
const listeners = new Set<TouchPointerListener>();
let bridgeInitialized = false;
let currentHoverEl: Element | null = null;
let rafScheduled = false;

function readTouchList(list: TouchList): TouchPointInput[] {
  const result: TouchPointInput[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const t = list.item(i);
    if (t) {
      result.push({ id: t.identifier, x: t.clientX, y: t.clientY });
    }
  }
  return result;
}

function clearHoveredElement() {
  if (currentHoverEl) {
    currentHoverEl.removeAttribute('data-touch-hover');
    currentHoverEl = null;
  }
}

function syncHoveredElement(state: Pick<VirtualTouchPointerEvent, 'active' | 'x' | 'y'>) {
  if (typeof document === 'undefined') return;
  if (!state.active) {
    clearHoveredElement();
    return;
  }
  const hit = document.elementFromPoint(state.x, state.y);
  const target = hit ? hit.closest(TOUCH_HOVER_SELECTOR) : null;
  if (target === currentHoverEl) return;
  clearHoveredElement();
  if (target) {
    target.setAttribute('data-touch-hover', 'true');
    currentHoverEl = target;
  }
}

function flushPointerBroadcast() {
  rafScheduled = false;
  // Low-GPU mode: skip per-touch elementFromPoint layout hit-tests and hover-tilt broadcasts.
  // Drag-and-drop (ExerciseReorderList) and rest-timer dragging use native PointerEvents directly.
  if (typeof document !== 'undefined' && document.documentElement.dataset.ambientMotion === 'off') {
    clearHoveredElement();
    return;
  }
  syncHoveredElement(currentState);
  const payload: VirtualTouchPointerEvent = {
    active: currentState.active,
    x: currentState.x,
    y: currentState.y,
  };
  listeners.forEach((fn) => fn(payload));
}

function scheduleBroadcast(immediate = false) {
  if (immediate || typeof window === 'undefined') {
    if (rafScheduled && typeof window !== 'undefined') {
      rafScheduled = false;
    }
    flushPointerBroadcast();
    return;
  }
  if (!rafScheduled) {
    rafScheduled = true;
    window.requestAnimationFrame(flushPointerBroadcast);
  }
}

// (Removed unused emitSyntheticTouchPointer / syntheticActive state during cleanup.)

export function initTouchHoverBridge(): void {
  if (bridgeInitialized || typeof window === 'undefined') return;
  bridgeInitialized = true;

  const onTouchStart = (e: TouchEvent) => {
    const next = reduceSingleFingerTouch(currentState, 'start', readTouchList(e.touches));
    const becameInactive = currentState.active && !next.active;
    currentState = next;
    // Flush immediately on start or multi-touch cancel so feedback feels instantaneous
    scheduleBroadcast(becameInactive || next.active);
  };

  const onTouchMove = (e: TouchEvent) => {
    const next = reduceSingleFingerTouch(currentState, 'move', readTouchList(e.touches));
    const becameInactive = currentState.active && !next.active;
    currentState = next;
    if (becameInactive) {
      scheduleBroadcast(true);
    } else if (next.active) {
      scheduleBroadcast(false);
    }
  };

  const onTouchEnd = (e: TouchEvent) => {
    const next = reduceSingleFingerTouch(currentState, 'end', readTouchList(e.touches));
    const changed = currentState.active !== next.active;
    currentState = next;
    if (changed || !next.active) {
      scheduleBroadcast(true);
    }
  };

  const onTouchCancel = () => {
    currentState = reduceSingleFingerTouch(currentState, 'cancel', []);
    scheduleBroadcast(true);
  };

  // All touch listeners are strictly passive so native scrolling, taps, and pinch-zoom never stall
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchCancel, { passive: true });
  window.addEventListener('blur', onTouchCancel, { passive: true });
}

export function subscribeTouchPointer(listener: TouchPointerListener): () => void {
  initTouchHoverBridge();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
