import React, { useEffect, useRef, useState } from 'react';
import { Pointer } from 'lucide-react';
import {
  buildTouchHintWaypoints,
  buildTrailSvgPath,
  sampleTouchHintFrame,
  sampleTouchHintTrail,
  shouldShowMobileTouchHint,
  TOUCH_HINT_SESSION_KEY,
  type Point2D,
} from '../utils/touchHintPath';
import { emitSyntheticTouchPointer } from '../utils/touchPointer';

const START_DELAY_MS = 750;
const GLIDE_DURATION_MS = 3100;
const PASS_GAP_MS = 650;
const TOTAL_PASSES = 2;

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
 * Sleek mobile-only Sign-In touch-hover cue:
 * 1. Displays a quiet, unboxed inline caption beneath the 4 feature tiles
 *    ("Slide your finger across the cards to hover") with a gently gliding Pointer icon.
 * 2. Glides a translucent frosted-glass fingertip indicator + fading icy wake ribbon
 *    across all 4 tiles, driving the real frost condensation, icy rim, magnetic lift,
 *    and snowfall wake directly beneath the fingertip.
 * 3. Strictly non-blocking (pointer-events-none) and vanishes immediately on first touch.
 */
export const SignInTouchHint: React.FC = () => {
  const [eligible, setEligible] = useState(false);
  const [gliding, setGliding] = useState(false);
  const [captionVisible, setCaptionVisible] = useState(false);

  const cursorRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const trailOuterRef = useRef<SVGPathElement | null>(null);
  const trailInnerRef = useRef<SVGPathElement | null>(null);
  const trailGradRef = useRef<SVGLinearGradientElement | null>(null);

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

    const canShow = shouldShowMobileTouchHint({
      isCoarsePointer,
      hasTouchPoints,
      viewportWidth: window.innerWidth,
      prefersReducedMotion,
      alreadyShownInSession,
      forcePreview,
    });

    if (!canShow) return;

    setEligible(true);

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

    const clearTrailDom = () => {
      if (trailOuterRef.current) {
        trailOuterRef.current.setAttribute('d', '');
        trailOuterRef.current.style.opacity = '0';
      }
      if (trailInnerRef.current) {
        trailInnerRef.current.setAttribute('d', '');
        trailInnerRef.current.style.opacity = '0';
      }
    };

    const stopGlide = (releaseSynthetic = true, hideCaption = false) => {
      if (startTimer) {
        window.clearTimeout(startTimer);
        startTimer = 0;
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      clearTrailDom();
      if (releaseSynthetic) {
        emitSyntheticTouchPointer({ active: false, x: 0, y: 0 });
      }
      setGliding(false);
      if (hideCaption) {
        setCaptionVisible(false);
      }
    };

    const onUserInterrupt = (e: Event) => {
      if (cancelled) return;
      cancelled = true;
      markSeen();
      const isPhysicalTouch = e.type === 'touchstart';
      stopGlide(!isPhysicalTouch, true);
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
        stopGlide(false, true);
        return;
      }

      started = true;
      markSeen();
      setCaptionVisible(true);
      setGliding(true);

      const cycleDuration = GLIDE_DURATION_MS + PASS_GAP_MS;
      const totalDuration = GLIDE_DURATION_MS * TOTAL_PASSES + PASS_GAP_MS * (TOTAL_PASSES - 1);
      const startTime = performance.now();

      const tick = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTime;

        if (elapsed >= totalDuration) {
          // Keep the subtle hover caption visible until the user's first touch while cleanly ending the cursor glide
          stopGlide(true, false);
          return;
        }

        const passIndex = Math.floor(elapsed / cycleDuration);
        const passElapsed = elapsed - passIndex * cycleDuration;

        // Brief calm pause between passes
        if (passElapsed > GLIDE_DURATION_MS) {
          if (cursorRef.current) cursorRef.current.style.opacity = '0';
          clearTrailDom();
          emitSyntheticTouchPointer({ active: false, x: 0, y: 0 });
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        const progress = Math.min(1, passElapsed / GLIDE_DURATION_MS);
        const frame = sampleTouchHintFrame(waypoints, progress);
        const trailPoints = sampleTouchHintTrail(waypoints, progress, 14, 0.14);

        const cursorEl = cursorRef.current;
        const haloEl = haloRef.current;
        if (cursorEl) {
          cursorEl.style.opacity = String(frame.opacity);
          cursorEl.style.transform = `translate3d(${frame.x}px, ${frame.y}px, 0) scale(${frame.scale}) rotate(${frame.tiltDeg}deg)`;
        }
        if (haloEl) {
          const haloScale = 0.78 + frame.contactStrength * 0.28;
          haloEl.style.opacity = String((frame.contactStrength * 0.95).toFixed(3));
          haloEl.style.transform = `translate3d(-50%, -50%, 0) scale(${haloScale.toFixed(3)})`;
        }

        if (trailPoints.length >= 2) {
          const pathD = buildTrailSvgPath(trailPoints);
          const head = trailPoints[trailPoints.length - 1];
          const tail = trailPoints[0];
          const trailOpacity = Number((frame.opacity * frame.contactStrength * 0.82).toFixed(3));
          if (trailGradRef.current) {
            trailGradRef.current.setAttribute('x1', String(tail.x));
            trailGradRef.current.setAttribute('y1', String(tail.y));
            trailGradRef.current.setAttribute('x2', String(head.x));
            trailGradRef.current.setAttribute('y2', String(head.y));
          }
          if (trailOuterRef.current) {
            trailOuterRef.current.setAttribute('d', pathD);
            trailOuterRef.current.style.opacity = String(trailOpacity);
          }
          if (trailInnerRef.current) {
            trailInnerRef.current.setAttribute('d', pathD);
            trailInnerRef.current.style.opacity = String(Number((trailOpacity * 0.9).toFixed(3)));
          }
        } else {
          clearTrailDom();
        }

        emitSyntheticTouchPointer({
          active: frame.pointerActive,
          x: frame.x,
          y: frame.y,
        });

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    }, START_DELAY_MS);

    return () => {
      cancelled = true;
      window.removeEventListener('touchstart', onUserInterrupt, true);
      window.removeEventListener('pointerdown', onUserInterrupt, true);
      window.removeEventListener('wheel', onUserInterrupt);
      window.removeEventListener('keydown', onUserInterrupt);
      window.removeEventListener('resize', onUserInterrupt);
      if (startTimer) window.clearTimeout(startTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (started) {
        emitSyntheticTouchPointer({ active: false, x: 0, y: 0 });
      }
    };
  }, []);

  if (!eligible) return null;

  return (
    <>
      {/* Quiet, unboxed mobile hover cue directly beneath the 4 feature tiles */}
      <div
        data-signin-touch-caption="true"
        className={`flex items-center justify-center gap-2 pt-0.5 text-xs font-medium text-[var(--muted)] select-none transition-opacity duration-300 ${
          captionVisible ? 'opacity-95' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span
          aria-hidden="true"
          className="wa-hint-icon-glide inline-flex items-center justify-center text-[var(--accent-ink)]"
        >
          <Pointer className="w-3.5 h-3.5" strokeWidth={1.85} />
        </span>
        <span>Slide your finger across the cards to hover</span>
      </div>

      {/* Live non-blocking frosted pointer & fading icy wake ribbon sweeping across the tiles */}
      {gliding && (
        <div
          data-signin-touch-hint="true"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
        >
          {/* Silky icy frosted wake ribbon trailing right behind the fingertip */}
          <svg className="fixed inset-0 h-full w-full overflow-visible" fill="none">
            <defs>
              <linearGradient
                ref={trailGradRef}
                id="wa-touch-trail-grad"
                gradientUnits="userSpaceOnUse"
                x1="0"
                y1="0"
                x2="1"
                y2="1"
              >
                <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
                <stop offset="55%" stopColor="var(--accent)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.72" />
              </linearGradient>
            </defs>
            <path
              ref={trailOuterRef}
              d=""
              stroke="url(#wa-touch-trail-grad)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ opacity: 0, filter: 'blur(3px)' }}
            />
            <path
              ref={trailInnerRef}
              d=""
              stroke="url(#wa-touch-trail-grad)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ opacity: 0 }}
            />
          </svg>

          {/* Sleek translucent frosted glass touch badge anchored right at the fingertip contact point */}
          <div
            ref={cursorRef}
            style={{
              opacity: 0,
              willChange: 'transform, opacity',
              transformOrigin: '0px 0px',
            }}
            className="fixed left-0 top-0"
          >
            {/* Expanding icy contact ripple right at (0, 0) */}
            <div
              style={{
                willChange: 'transform, opacity',
                borderColor: 'color-mix(in srgb, var(--accent-ink) 50%, white 32%)',
              }}
              className="wa-touch-contact-ripple absolute left-0 top-0 h-8 w-8 rounded-full border"
            />
            {/* Glowing frosted contact pinpoint right at (0, 0) */}
            <div
              ref={haloRef}
              style={{
                opacity: 0,
                willChange: 'transform, opacity',
                background:
                  'radial-gradient(circle, color-mix(in srgb, var(--accent) 62%, white 35%) 0%, color-mix(in srgb, var(--accent) 22%, transparent) 55%, transparent 74%)',
                borderColor: 'color-mix(in srgb, var(--accent-ink) 45%, white 35%)',
              }}
              className="absolute left-0 top-0 h-7 w-7 rounded-full border"
            />
            {/* Sleek frosted-glass circular touch pill holding crisp thin-stroke Pointer icon */}
            <div
              style={{
                transform: 'translate3d(4px, 6px, 0)',
                backgroundColor: 'color-mix(in srgb, var(--surface) 88%, transparent)',
                borderColor: 'color-mix(in srgb, var(--accent-ink) 40%, var(--border))',
                boxShadow:
                  '0 10px 24px -8px rgba(16, 24, 36, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.72)',
              }}
              className="h-9 w-9 rounded-full border backdrop-blur-md flex items-center justify-center"
            >
              <Pointer
                className="w-[18px] h-[18px] text-[var(--accent-ink)] -rotate-12"
                strokeWidth={1.85}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
