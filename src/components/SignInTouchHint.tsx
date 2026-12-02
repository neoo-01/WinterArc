import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pointer } from 'lucide-react';
import {
  canLaunchMobileTouchHint,
  TOUCH_HINT_SESSION_KEY,
} from '../utils/touchHintPath';

interface SignInTouchHintProps {
  /** Must be true only after the 3-second WinterArc startup splash has completely finished */
  ready: boolean;
}

const POST_LOAD_DELAY_MS = 650;
const AUTO_DISMISS_MS = 5600;
const EXIT_FADE_MS = 280;

function isLocalPreviewForceEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('touchhint') !== '1') return false;
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || import.meta.env.DEV;
  } catch {
    return false;
  }
}

/**
 * Post-load centered dimmed touch-hover intro for the mobile Sign-In screen.
 *
 * - Waits strictly until `ready === true` (startup splash is 100% finished) plus a calm settle beat.
 * - Softly dims the entire screen edge-to-edge and presents a clean, centered gliding pointer
 *   animation with clear text explaining that you can slide a finger to hover.
 * - Dismisses immediately on any touch/tap (switching to pointer-events-none right away so
 *   continuous sliding immediately lights up the frosted cards beneath), or auto-fades after ~5.6s.
 * - Mobile/touch-only (never shown on desktop mice or with prefers-reduced-motion).
 */
export const SignInTouchHint: React.FC<SignInTouchHintProps> = ({ ready }) => {
  const [phase, setPhase] = useState<'idle' | 'entering' | 'visible' | 'exiting' | 'done'>('idle');
  const launchedRef = useRef(false);
  const dismissedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number>(0);

  const clearScheduled = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const triggerDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    clearScheduled();
    setPhase('exiting');
    const unmountId = window.setTimeout(() => {
      setPhase('done');
    }, EXIT_FADE_MS);
    timersRef.current.push(unmountId);
  }, [clearScheduled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!ready || launchedRef.current || dismissedRef.current) return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(hover: none)').matches);
    const hasTouchPoints =
      'ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    const forcePreview = isLocalPreviewForceEnabled();

    let alreadyShownInSession = false;
    try {
      alreadyShownInSession = window.sessionStorage.getItem(TOUCH_HINT_SESSION_KEY) === '1';
    } catch {
      alreadyShownInSession = false;
    }

    const canLaunch = canLaunchMobileTouchHint(ready, {
      isCoarsePointer,
      hasTouchPoints,
      viewportWidth: window.innerWidth,
      prefersReducedMotion,
      alreadyShownInSession,
      forcePreview,
    });

    if (!canLaunch) return;

    launchedRef.current = true;

    const markSeen = () => {
      if (forcePreview) return;
      try {
        window.sessionStorage.setItem(TOUCH_HINT_SESSION_KEY, '1');
      } catch {
        // ignore storage errors
      }
    };

    // If user starts interacting during the settle delay before overlay appears, skip showing it
    let waitingToShow = true;
    const onEarlyInteraction = () => {
      if (!waitingToShow || dismissedRef.current) return;
      waitingToShow = false;
      dismissedRef.current = true;
      markSeen();
      clearScheduled();
      setPhase('done');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        markSeen();
        triggerDismiss();
      }
    };

    window.addEventListener('touchstart', onEarlyInteraction, { passive: true, capture: true });
    window.addEventListener('pointerdown', onEarlyInteraction, { passive: true, capture: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });

    const showId = window.setTimeout(() => {
      waitingToShow = false;
      window.removeEventListener('touchstart', onEarlyInteraction, true);
      window.removeEventListener('pointerdown', onEarlyInteraction, true);
      if (dismissedRef.current) return;

      markSeen();
      setPhase('entering');
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        if (dismissedRef.current) return;
        setPhase('visible');
      });

      const autoHideId = window.setTimeout(() => {
        triggerDismiss();
      }, AUTO_DISMISS_MS);
      timersRef.current.push(autoHideId);
    }, POST_LOAD_DELAY_MS);
    timersRef.current.push(showId);

    return () => {
      window.removeEventListener('touchstart', onEarlyInteraction, true);
      window.removeEventListener('pointerdown', onEarlyInteraction, true);
      window.removeEventListener('keydown', onKeyDown);
      clearScheduled();
    };
  }, [ready, clearScheduled, triggerDismiss]);

  if (phase === 'idle' || phase === 'done') return null;

  const isVisible = phase === 'visible';
  const isExiting = phase === 'exiting';

  const handleDismiss = (e: React.SyntheticEvent) => {
    if (isExiting) return;
    // Prevent accidental click-through onto buttons underneath on the dismiss tap
    e.stopPropagation();
    triggerDismiss();
  };

  return (
    <div
      data-signin-touch-hint="true"
      role="dialog"
      aria-modal="false"
      aria-label="Touch hover hint"
      onTouchStart={handleDismiss}
      onPointerDown={handleDismiss}
      style={{
        transition: `opacity ${isExiting ? EXIT_FADE_MS : 420}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-8 text-center select-none bg-black/62 backdrop-blur-[3.5px] ${
        isVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        style={{
          transition: `transform ${isExiting ? EXIT_FADE_MS : 460}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${isExiting ? EXIT_FADE_MS : 420}ms ease`,
        }}
        className={`flex flex-col items-center max-w-xs ${
          isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-2.5 scale-[0.97] opacity-0'
        }`}
      >
        {/* Sleek Centered Gliding Finger Stage */}
        <div
          aria-hidden="true"
          className="relative mb-6 flex h-20 w-48 items-center justify-center"
        >
          {/* Subtle frosted glide track */}
          <div className="relative h-[2px] w-32 rounded-full bg-white/18 overflow-hidden">
            <div
              className="wa-center-track-glow absolute inset-y-0 left-0 w-16 rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(184, 220, 245, 0.9) 50%, transparent 100%)',
              }}
            />
          </div>

          {/* Gliding frosted glass touch orb + thin-stroke Pointer icon */}
          <div className="wa-center-finger-glide absolute left-1/2 top-1/2 -ml-5 -mt-5">
            {/* Soft icy halo ripple */}
            <div
              className="wa-touch-contact-ripple absolute left-1/2 top-1/2 h-10 w-10 rounded-full border border-sky-200/60"
              style={{ willChange: 'transform, opacity' }}
            />
            <div
              className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-white/16 backdrop-blur-md shadow-[0_10px_28px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.45)]"
            >
              <Pointer className="h-5 w-5 text-white -rotate-12" strokeWidth={1.85} />
            </div>
          </div>
        </div>

        {/* Clean Centered Hover Typography */}
        <h2 className="text-lg font-semibold tracking-[-0.02em] text-white text-balance">
          Slide your finger to hover
        </h2>
        <p className="mt-2 text-sm text-white/75 leading-relaxed text-pretty">
          Glide across the screen to feel the frost and snowfall react.
        </p>

        {/* Quiet Unboxed Dismissal Cue */}
        <span className="mt-7 text-xs font-medium tracking-wide text-white/55">
          Touch anywhere to try
        </span>
      </div>
    </div>
  );
};
