/**
 * @file src/components/SignInTouchHint.tsx
 * Subtle animated touch-glide hint overlaid on mobile SignInScreen to invite users to explore feature tiles.
 *
 * Links:
 * - Imports: src/utils/ambientMotion.ts, src/utils/touchHintPath.ts
 * - Imported by: src/components/AuthAndOnboarding.tsx
 * - Note: Uses path sampling helpers from src/utils/touchHintPath.ts and respects low-GPU / reduced motion.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pointer } from 'lucide-react';
import { AMBIENT_MOTION_EVENT, getAmbientMotionEnabled } from '../utils/ambientMotion';
import {
  canLaunchMobileTouchHint,
  sampleCenteredGlideMotion,
  TOUCH_HINT_SESSION_KEY,
} from '../utils/touchHintPath';

interface SignInTouchHintProps {
  /** Must be true only after the 3-second WinterArc startup splash has completely finished */
  ready: boolean;
}

const POST_LOAD_DELAY_MS = 650;
const AUTO_DISMISS_MS = 5600;
const EXIT_FADE_MS = 260;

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
 * - Softly dims the entire screen edge-to-edge with a zero-blur radial dark veil so the live snowfall
 *   canvas stays silky smooth on mobile GPUs (zero per-frame full-screen backdrop-filter readback).
 * - Drives the centered pointer orb and rail highlight via a continuous C∞ harmonic requestAnimationFrame
 *   figure-8 curve (direct DOM transforms, zero mid-arc braking, zero React re-renders).
 * - Dismisses immediately on any touch/tap (or auto-fades after ~5.6s).
 * - Mobile/touch-only (never shown on desktop mice or with prefers-reduced-motion).
 */
export const SignInTouchHint: React.FC<SignInTouchHintProps> = ({ ready }) => {
  const [phase, setPhase] = useState<'idle' | 'entering' | 'visible' | 'exiting' | 'done'>('idle');
  const launchedRef = useRef(false);
  const dismissedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const enterRafRef = useRef<number>(0);
  const enterRaf2Ref = useRef<number>(0);

  // Direct DOM refs for 60-120Hz harmonic pointer glide (zero React re-renders)
  const orbRef = useRef<HTMLDivElement | null>(null);
  const trackGlowRef = useRef<HTMLDivElement | null>(null);

  const clearScheduled = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (enterRafRef.current) {
      window.cancelAnimationFrame(enterRafRef.current);
      enterRafRef.current = 0;
    }
    if (enterRaf2Ref.current) {
      window.cancelAnimationFrame(enterRaf2Ref.current);
      enterRaf2Ref.current = 0;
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
    // Low-GPU mode: skip listeners and launch timer completely (also stops RAF loop below).
    if (!getAmbientMotionEnabled()) return;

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
      // Double-RAF guarantees initial opacity:0 paint commits before transitioning to opacity:1
      enterRafRef.current = window.requestAnimationFrame(() => {
        enterRafRef.current = 0;
        if (dismissedRef.current) return;
        enterRaf2Ref.current = window.requestAnimationFrame(() => {
          enterRaf2Ref.current = 0;
          if (dismissedRef.current) return;
          setPhase('visible');
        });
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

  // Continuous 60-120Hz GPU-composited harmonic figure-8 glide (zero keyframe stops, zero backdrop blur).
  // Link: halts immediately in low-GPU mode (AMBIENT_MOTION_EVENT / ambientMotion.ts) or reduced motion.
  const isMotionActive = phase === 'entering' || phase === 'visible' || phase === 'exiting';
  useEffect(() => {
    if (!isMotionActive) return;
    const isBlocked = () =>
      !getAmbientMotionEnabled() ||
      (typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches));
    if (isBlocked()) {
      triggerDismiss();
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const applyFrame = (now: number) => {
      if (isBlocked()) {
        rafId = 0;
        triggerDismiss();
        return;
      }
      if (!document.hidden) {
        const frame = sampleCenteredGlideMotion(now - startTs);
        const orb = orbRef.current;
        if (orb) {
          orb.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0) rotate(${frame.tiltDeg}deg) scale(${frame.scale})`;
        }
        const glow = trackGlowRef.current;
        if (glow) {
          glow.style.transform = `translate3d(${frame.trackGlowX}px, 0, 0)`;
          glow.style.opacity = String(frame.trackGlowOpacity);
        }
      }
      rafId = window.requestAnimationFrame(applyFrame);
    };

    const onAmbientChange = () => {
      if (isBlocked()) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        triggerDismiss();
      }
    };

    window.addEventListener(AMBIENT_MOTION_EVENT, onAmbientChange);
    applyFrame(startTs);

    return () => {
      window.removeEventListener(AMBIENT_MOTION_EVENT, onAmbientChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isMotionActive, triggerDismiss]);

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
        background:
          'radial-gradient(circle at 50% 48%, rgba(8, 12, 18, 0.78) 0%, rgba(5, 8, 13, 0.86) 100%)',
        willChange: 'opacity',
        transition: `opacity ${isExiting ? EXIT_FADE_MS : 360}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-8 text-center select-none ${
        isVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        style={{
          willChange: 'transform, opacity',
          transition: `transform ${isExiting ? EXIT_FADE_MS : 400}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${isExiting ? EXIT_FADE_MS : 360}ms ease`,
        }}
        className={`flex flex-col items-center max-w-xs ${
          isVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-2 scale-[0.975] opacity-0'
        }`}
      >
        {/* Sleek Centered Gliding Finger Stage */}
        <div
          aria-hidden="true"
          className="relative mb-6 flex h-20 w-48 items-center justify-center"
        >
          {/* Subtle glide rail with synced moving icy sheen */}
          <div className="relative h-[2px] w-32 rounded-full bg-white/18 overflow-hidden">
            <div
              ref={trackGlowRef}
              className="absolute inset-y-0 left-0 w-16 rounded-full"
              style={{
                willChange: 'transform, opacity',
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(190, 226, 250, 0.95) 50%, transparent 100%)',
              }}
            />
          </div>

          {/* Gliding crystal-rimmed touch orb + thin-stroke Pointer icon (zero backdrop-blur for 120fps) */}
          <div
            ref={orbRef}
            data-touch-hint-orb="true"
            style={{ willChange: 'transform' }}
            className="absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px]"
          >
            {/* Soft icy halo ripple */}
            <div
              className="wa-touch-contact-ripple absolute left-1/2 top-1/2 h-10 w-10 rounded-full border border-sky-200/60"
              style={{ willChange: 'transform, opacity' }}
            />
            <div
              className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/45 shadow-[0_10px_26px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.52)]"
              style={{
                background:
                  'radial-gradient(circle at 32% 28%, rgba(255, 255, 255, 0.32) 0%, rgba(184, 220, 245, 0.16) 62%, rgba(255, 255, 255, 0.08) 100%)',
              }}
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
