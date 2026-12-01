import React, { useEffect, useRef, useState } from 'react';
import {
  buildTouchHintWaypoints,
  sampleTouchHintFrame,
  shouldShowMobileTouchHint,
  TOUCH_HINT_SESSION_KEY,
  type Point2D,
} from '../utils/touchHintPath';
import { emitSyntheticTouchPointer } from '../utils/touchPointer';

const START_DELAY_MS = 850;
const GLIDE_DURATION_MS = 2750;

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

function readTileWaypoints(): Point2D[] {
  if (typeof document === 'undefined') return [];
  const rectOf = (id: string) => {
    const el = document.querySelector(`[data-magnetic-tile="${id}"]`);
    return el ? el.getBoundingClientRect() : null;
  };
  return buildTouchHintWaypoints({
    workouts: rectOf('workouts'),
    hydration: rectOf('hydration'),
    nutrition: rectOf('nutrition'),
    naamJap: rectOf('naam-jap'),
  });
}

/**
 * Sleek, one-shot mobile touch-hover glide cue for the Sign-In screen.
 *
 * - Runs strictly on touch/mobile devices (never desktop mice) and honors prefers-reduced-motion.
 * - Glides a minimal translucent pointing hand + icy contact halo once across the 4 feature tiles,
 *   driving the real frost condensation, icy rim, magnetic lift, and snow wake beneath the fingertip.
 * - Strictly pointer-events-none and vanishes the instant the user touches or scrolls.
 */
export const SignInTouchHint: React.FC = () => {
  const [mounted, setMounted] = useState(false);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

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

    const eligible = shouldShowMobileTouchHint({
      isCoarsePointer,
      hasTouchPoints,
      viewportWidth: window.innerWidth,
      prefersReducedMotion,
      alreadyShownInSession,
      forcePreview,
    });

    if (!eligible) return;

    let cancelled = false;
    let rafId = 0;
    let startTimer = 0;
    let started = false;

    const markSeen = () => {
      if (forcePreview) return;
      try {
        window.sessionStorage.setItem(TOUCH_HINT_SESSION_KEY, '1');
      } catch {
        // ignore storage errors
      }
    };

    const stopAndClean = (releaseSynthetic = true) => {
      if (cancelled) return;
      cancelled = true;
      if (startTimer) window.clearTimeout(startTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (releaseSynthetic) {
        emitSyntheticTouchPointer({ active: false, x: 0, y: 0 });
      }
      setMounted(false);
    };

    const onUserInterrupt = (e: Event) => {
      markSeen();
      // If a physical touch is starting, let touchPointer handle its own state without fighting it
      const isPhysicalTouch = e.type === 'touchstart';
      stopAndClean(!isPhysicalTouch);
    };

    window.addEventListener('touchstart', onUserInterrupt, { passive: true, capture: true });
    window.addEventListener('pointerdown', onUserInterrupt, { passive: true, capture: true });
    window.addEventListener('wheel', onUserInterrupt, { passive: true });
    window.addEventListener('keydown', onUserInterrupt, { passive: true });
    window.addEventListener('resize', onUserInterrupt, { passive: true });

    startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const waypoints = readTileWaypoints();
      if (waypoints.length < 2) {
        stopAndClean(false);
        return;
      }

      started = true;
      markSeen();
      setMounted(true);

      const startTime = performance.now();

      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, (now - startTime) / GLIDE_DURATION_MS);
        const frame = sampleTouchHintFrame(waypoints, progress);

        const cursorEl = cursorRef.current;
        const haloEl = haloRef.current;
        if (cursorEl) {
          cursorEl.style.opacity = String(frame.opacity);
          cursorEl.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0) scale(${frame.scale}) rotate(${frame.tiltDeg}deg)`;
        }
        if (haloEl) {
          const haloScale = 0.78 + frame.contactStrength * 0.28;
          haloEl.style.opacity = String((frame.contactStrength * 0.92).toFixed(3));
          haloEl.style.transform = `translate3d(-50%, -50%, 0) scale(${haloScale.toFixed(3)})`;
        }

        emitSyntheticTouchPointer({
          active: frame.pointerActive,
          x: frame.x,
          y: frame.y,
        });

        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          stopAndClean(true);
        }
      };

      // Kick off on next animation frame so the mounted cursorRef is attached in the DOM
      rafId = window.requestAnimationFrame(tick);
    }, START_DELAY_MS);

    return () => {
      window.removeEventListener('touchstart', onUserInterrupt, true);
      window.removeEventListener('pointerdown', onUserInterrupt, true);
      window.removeEventListener('wheel', onUserInterrupt);
      window.removeEventListener('keydown', onUserInterrupt);
      window.removeEventListener('resize', onUserInterrupt);
      if (startTimer) window.clearTimeout(startTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (started && !cancelled) {
        emitSyntheticTouchPointer({ active: false, x: 0, y: 0 });
      }
    };
  }, []);

  if (!mounted) return null;

  return (
    <div
      data-signin-touch-hint="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <div
        ref={cursorRef}
        style={{
          opacity: 0,
          willChange: 'transform, opacity',
          transformOrigin: '0px 0px',
        }}
        className="fixed left-0 top-0"
      >
        {/* Soft icy frost fingertip contact halo + GPU-composited expanding ripple at (0, 0) */}
        <div
          style={{
            willChange: 'transform, opacity',
            borderColor: 'color-mix(in srgb, var(--accent-ink) 45%, white 35%)',
          }}
          className="wa-touch-contact-ripple absolute left-0 top-0 h-8 w-8 rounded-full border"
        />
        <div
          ref={haloRef}
          style={{
            opacity: 0,
            willChange: 'transform, opacity',
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--accent) 52%, white 32%) 0%, color-mix(in srgb, var(--accent) 18%, transparent) 58%, transparent 74%)',
            borderColor: 'color-mix(in srgb, var(--accent-ink) 42%, white 38%)',
          }}
          className="absolute left-0 top-0 h-8 w-8 rounded-full border"
        />

        {/* Sleek minimalist frosted pointing hand anchored with index fingertip right at (0, 0) */}
        <svg
          viewBox="0 0 36 38"
          width="34"
          height="36"
          fill="none"
          style={{
            transform: 'translate3d(-14px, -2px, 0)',
            filter:
              'drop-shadow(0 6px 14px rgba(16, 24, 36, 0.22)) drop-shadow(0 1px 2px rgba(16, 24, 36, 0.14))',
          }}
          className="block"
        >
          <path
            d="M12.2 4.2C12.2 2.75 13.38 1.6 14.8 1.6C16.22 1.6 17.4 2.75 17.4 4.2V14.35C18.02 13.68 18.88 13.25 19.85 13.25C21.08 13.25 22.14 13.94 22.66 14.95C23.28 14.42 24.08 14.1 24.95 14.1C26.25 14.1 27.36 14.86 27.86 15.96C28.4 15.62 29.04 15.42 29.72 15.42C31.54 15.42 33 16.88 33 18.7V24.1C33 30.18 28.08 35.1 22 35.1H17.9C13.85 35.1 10.22 32.85 8.42 29.22L4.9 22.15C4.24 20.82 4.78 19.2 6.1 18.52C7.34 17.88 8.86 18.3 9.62 19.46L12.2 23.38V4.2Z"
            fill="var(--surface)"
            fillOpacity="0.92"
            stroke="var(--text)"
            strokeOpacity="0.78"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Subtle inner fingernail & knuckle contour lines for refined minimal polish */}
          <path
            d="M13.85 5.2C14.15 4.85 15.45 4.85 15.75 5.2"
            stroke="var(--accent-ink)"
            strokeOpacity="0.55"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <path
            d="M17.4 14.4V18.8M22.65 15V19.1M27.85 16V19.6"
            stroke="var(--text)"
            strokeOpacity="0.28"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
};
