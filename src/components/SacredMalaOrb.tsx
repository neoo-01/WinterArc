/**
 * @file src/components/SacredMalaOrb.tsx
 * Animated luminous mala orb SVG with spring-driven progress ring and orbiting beads for NaamJapTab.
 *
 * Links:
 * - Imports: src/utils/ambientMotion.ts, src/utils/malaRingPhysics.ts
 * - Imported by: src/components/DashboardTab.tsx, src/components/NaamJapTab.tsx
 * - Note: Uses malaRingPhysics.ts and GPU keyframes nj-* in src/index.css; snaps immediately with 0 RAF in low-GPU mode.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AMBIENT_MOTION_EVENT, getAmbientMotionEnabled } from '../utils/ambientMotion';
import {
  ORB_CENTER,
  ORB_RING_CIRCUMFERENCE,
  ORB_RING_RADIUS,
  ORB_TAB_SETTLE_DELAY_MS,
  clampRingRatio,
  computeMalaRingGeometry,
  createInitialMalaRingState,
  isMalaPearlLit,
  isMalaRingAtRest,
  stepMalaRingSpring,
  type MalaRingSpringState,
} from '../utils/malaRingPhysics';

export interface TapCeremony {
  id: number;
  mantra: string;
  driftX: number;
  tilt: number;
}

interface SacredMalaOrbProps {
  variant: 'full' | 'mini';
  completedMalas: number;
  targetMalas: number;
  mantra: string;
  goalReached: boolean;
  pulseCount: number;
  ceremonies: TapCeremony[];
  onTap: () => void;
  ariaLabel: string;
  /** Changing this key (e.g. selected date) sweeps the orb smoothly up from 0 like the Water bottle. */
  resetKey?: string;
}

/** 6 radial spark directions emitted subtly from the orb rim on each tap */
const TAP_SPARK_ANGLES = [-145, -108, -72, -35, 28, 152] as const;

export const SacredMalaOrb: React.FC<SacredMalaOrbProps> = React.memo(({
  variant,
  completedMalas,
  targetMalas,
  mantra,
  goalReached,
  pulseCount,
  ceremonies,
  onTap,
  ariaLabel,
  resetKey = 'default',
}) => {
  const prefersReducedMotion = useReducedMotion();
  // Mirror global low-GPU mode (src/utils/ambientMotion.ts) so SacredMalaOrb skips its spring RAF loop.
  const [ambientMotionOn, setAmbientMotionOn] = useState<boolean>(() => getAmbientMotionEnabled());
  useEffect(() => {
    const sync = () => setAmbientMotionOn(getAmbientMotionEnabled());
    window.addEventListener(AMBIENT_MOTION_EVENT, sync);
    return () => window.removeEventListener(AMBIENT_MOTION_EVENT, sync);
  }, []);
  const motionDisabled = Boolean(prefersReducedMotion) || !ambientMotionOn;
  const isMini = variant === 'mini';
  const gradId = isMini ? 'nj-arc-grad-mini' : 'nj-arc-grad-full';

  const targetFillRatio = clampRingRatio(completedMalas / Math.max(1, targetMalas));

  // Milestone pearl coordinates along the ring (positions only change when targetMalas changes)
  const milestoneDots = useMemo(() => {
    const count = targetMalas <= 32 ? Math.max(1, targetMalas) : 16;
    return Array.from({ length: count }, (_, idx) => {
      const fraction = (idx + 1) / count;
      const rad = ((-90 + fraction * 360) * Math.PI) / 180;
      const cx = ORB_CENTER + ORB_RING_RADIUS * Math.cos(rad);
      const cy = ORB_CENTER + ORB_RING_RADIUS * Math.sin(rad);
      return { idx, cx, cy };
    });
  }, [targetMalas]);

  // Direct SVG element refs so the 60-120fps spring loop causes 0 React re-renders per frame
  const arcGroupRef = useRef<SVGGElement | null>(null);
  const outerArcRef = useRef<SVGCircleElement | null>(null);
  const midArcRef = useRef<SVGCircleElement | null>(null);
  const coreArcRef = useRef<SVGCircleElement | null>(null);
  const sparkGroupRef = useRef<SVGGElement | null>(null);
  const pearlRefs = useRef<Array<SVGCircleElement | null>>([]);
  const pearlLitCacheRef = useRef<boolean[]>([]);

  const springRef = useRef<MalaRingSpringState>(
    createInitialMalaRingState(motionDisabled ? targetFillRatio : 0)
  );
  const targetRatioRef = useRef<number>(targetFillRatio);
  const pearlCountRef = useRef<number>(milestoneDots.length);
  const startAfterTsRef = useRef<number>(0);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const paintRatioRef = useRef<((ratio: number, forcePearls?: boolean) => void) | null>(null);
  const lastResetKeyRef = useRef<string>(resetKey);

  targetRatioRef.current = targetFillRatio;
  pearlCountRef.current = milestoneDots.length;

  // Main spring-driven SVG render loop (auto-pauses with 0% idle CPU/GPU once settled)
  useEffect(() => {
    let rafId = 0;
    let isRunning = false;
    let lastTs = performance.now();

    const litRadius = isMini ? '3.8' : '2.6';
    const idleRadius = isMini ? '2.5' : '1.7';
    const litFill = 'var(--nj-pearl-lit, #D98426)';
    const idleFill = 'var(--nj-pearl-idle, rgba(194,118,46,0.3))';

    const paintRatio = (ratio: number, forcePearls = false) => {
      const geom = computeMalaRingGeometry(ratio);
      const dashStr = geom.strokeDashoffset.toFixed(2);
      const arcOpacityStr = geom.arcOpacity.toFixed(3);

      if (arcGroupRef.current) {
        arcGroupRef.current.setAttribute('opacity', arcOpacityStr);
      }
      if (outerArcRef.current) {
        outerArcRef.current.setAttribute('stroke-dashoffset', dashStr);
      }
      if (midArcRef.current) {
        midArcRef.current.setAttribute('stroke-dashoffset', dashStr);
      }
      if (coreArcRef.current) {
        coreArcRef.current.setAttribute('stroke-dashoffset', dashStr);
      }
      if (sparkGroupRef.current) {
        sparkGroupRef.current.setAttribute(
          'transform',
          `translate(${geom.leadingX.toFixed(2)}, ${geom.leadingY.toFixed(2)})`
        );
        sparkGroupRef.current.setAttribute('opacity', geom.sparkOpacity.toFixed(3));
      }

      const count = pearlCountRef.current;
      const cache = pearlLitCacheRef.current;
      for (let i = 0; i < count; i++) {
        const el = pearlRefs.current[i];
        if (!el) continue;
        const lit = isMalaPearlLit(i, count, geom.ratio);
        if (forcePearls || cache[i] !== lit) {
          cache[i] = lit;
          el.setAttribute('r', lit ? litRadius : idleRadius);
          el.setAttribute('fill', lit ? litFill : idleFill);
        }
      }
    };

    paintRatioRef.current = paintRatio;

    const tick = (now: number) => {
      if (document.hidden) {
        isRunning = false;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const target = targetRatioRef.current;

      if (motionDisabled) {
        springRef.current = { pos: target, vel: 0 };
        paintRatio(target, true);
        isRunning = false;
        return;
      }

      if (now < startAfterTsRef.current) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      springRef.current = stepMalaRingSpring(springRef.current, target, dt);
      paintRatio(springRef.current.pos);

      if (isMalaRingAtRest(springRef.current, target)) {
        springRef.current = { pos: target, vel: 0 };
        paintRatio(target);
        isRunning = false;
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const wakeLoop = () => {
      if (document.hidden) return;
      if (motionDisabled) {
        springRef.current = { pos: targetRatioRef.current, vel: 0 };
        paintRatio(targetRatioRef.current, true);
        return;
      }
      if (!isRunning) {
        isRunning = true;
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    wakeLoopRef.current = wakeLoop;

    // Initial mount sweep: start at 0, settle briefly after tab switch, then glide smoothly up
    if (motionDisabled) {
      springRef.current = createInitialMalaRingState(targetRatioRef.current);
      paintRatio(targetRatioRef.current, true);
    } else {
      springRef.current = createInitialMalaRingState(0);
      pearlLitCacheRef.current = [];
      paintRatio(0, true);
      if (targetRatioRef.current > 0.0005) {
        startAfterTsRef.current = performance.now() + ORB_TAB_SETTLE_DELAY_MS;
        wakeLoop();
      }
    }

    const onVisibility = () => {
      if (!document.hidden && !isMalaRingAtRest(springRef.current, targetRatioRef.current)) {
        wakeLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      isRunning = false;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      wakeLoopRef.current = null;
      paintRatioRef.current = null;
    };
  }, [isMini, motionDisabled]);

  // Reset & sweep cleanly from 0 whenever the selected date (`resetKey`) changes
  useEffect(() => {
    if (resetKey === lastResetKeyRef.current) return;
    lastResetKeyRef.current = resetKey;

    if (motionDisabled) {
      springRef.current = createInitialMalaRingState(targetFillRatio);
      paintRatioRef.current?.(targetFillRatio, true);
      return;
    }

    springRef.current = createInitialMalaRingState(0);
    pearlLitCacheRef.current = [];
    paintRatioRef.current?.(0, true);
    if (targetFillRatio > 0.0005) {
      startAfterTsRef.current = performance.now() + ORB_TAB_SETTLE_DELAY_MS;
      wakeLoopRef.current?.();
    }
  }, [resetKey, motionDisabled, targetFillRatio]);

  // Respond immediately (zero delay) whenever mala count or daily goal changes on the active day
  useEffect(() => {
    if (resetKey !== lastResetKeyRef.current) return;
    // Allow initial mount settle delay to finish if we haven't interacted yet
    if (pulseCount > 0 || springRef.current.pos > 0.0005) {
      startAfterTsRef.current = 0;
    }
    wakeLoopRef.current?.();
  }, [targetFillRatio, pulseCount, resetKey]);

  // Re-sync pearl attributes cleanly if the milestone count changed (e.g. user changed daily goal)
  useEffect(() => {
    pearlLitCacheRef.current = [];
    paintRatioRef.current?.(springRef.current.pos, true);
  }, [milestoneDots.length]);

  const initialSparkTransform = `translate(${ORB_CENTER}, ${ORB_CENTER - ORB_RING_RADIUS})`;

  return (
    <div
      className={
        isMini
          ? 'relative flex flex-col items-center justify-center shrink-0 select-none'
          : 'relative w-full flex flex-col items-center justify-center my-auto z-10 select-none'
      }
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      {/* 60fps Hardware-Accelerated Levitating Sacred Vessel Assembly */}
      <div
        className={
          isMini
            ? 'nj-levitate-mini relative w-[138px] h-[138px] flex items-center justify-center z-10'
            : 'nj-levitate relative w-full max-w-[336px] aspect-square flex items-center justify-center z-10'
        }
      >
        {/* Outer Counter-Rotating Celestial Lotus Halo (Clockwise, pure GPU CSS) */}
        <svg
          viewBox="0 0 360 360"
          className={
            isMini
              ? 'nj-orbit-cw pointer-events-none absolute -inset-2.5 w-[calc(100%+1.25rem)] h-[calc(100%+1.25rem)] opacity-50 dark:opacity-40'
              : 'nj-orbit-cw pointer-events-none absolute -inset-5 w-[calc(100%+2.5rem)] h-[calc(100%+2.5rem)] opacity-45 dark:opacity-35'
          }
          aria-hidden="true"
        >
          <circle
            cx="180"
            cy="180"
            r="164"
            fill="none"
            stroke="var(--nj-halo-stroke, rgba(194,118,46,0.55))"
            strokeWidth={isMini ? '1.6' : '0.9'}
            strokeDasharray={isMini ? '2.5 11' : '1.5 10'}
          />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 180 180)`}>
              <path
                d={
                  isMini
                    ? 'M180 4 C184 13 184 21 180 27 C176 21 176 13 180 4 Z'
                    : 'M180 8 C182.8 14.5 182.8 20.5 180 25 C177.2 20.5 177.2 14.5 180 8 Z'
                }
                fill="var(--nj-halo-stroke, rgba(194,118,46,0.55))"
              />
            </g>
          ))}
        </svg>

        {/* Inner Whisper-Thin Sacred Orbit (Counter-Clockwise, full orb only to keep Dashboard lightweight) */}
        {!isMini && (
          <svg
            viewBox="0 0 340 340"
            className="nj-orbit-ccw pointer-events-none absolute -inset-1.5 w-[calc(100%+0.75rem)] h-[calc(100%+0.75rem)] opacity-35 dark:opacity-30"
            aria-hidden="true"
          >
            <circle
              cx="170"
              cy="170"
              r="152"
              fill="none"
              stroke="var(--nj-halo-stroke, rgba(194,118,46,0.55))"
              strokeWidth="0.75"
              strokeDasharray="32 18 4 18"
            />
            {[0, 90, 180, 270].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 170 170)`}>
                <path
                  d="M170 14 L173 18 L170 22 L167 18 Z"
                  fill="var(--nj-arc-mid, #E3973B)"
                />
              </g>
            ))}
          </svg>
        )}

        {/* Luminous Energy Ring (Spring-Driven Synchronized Arc & Leading Star — 0% Idle CPU) */}
        <svg
          viewBox="0 0 320 320"
          className="w-full h-full select-none overflow-visible relative z-10"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--nj-arc-start, #F8D48B)" />
              <stop offset="50%" stopColor="var(--nj-arc-mid, #E3973B)" />
              <stop offset="100%" stopColor="var(--nj-arc-end, #C16A1D)" />
            </linearGradient>
          </defs>

          {/* Ambient recessed ring track */}
          <circle
            cx={ORB_CENTER}
            cy={ORB_CENTER}
            r={ORB_RING_RADIUS}
            fill="none"
            stroke="var(--nj-track-stroke, rgba(194,118,46,0.18))"
            strokeWidth={isMini ? '3.2' : '2'}
          />

          {/* Subtle sacred milestone pearls (light up progressively as the star sweeps over them) */}
          {milestoneDots.map((dot, idx) => (
            <circle
              key={dot.idx}
              ref={(el) => {
                pearlRefs.current[idx] = el;
              }}
              cx={dot.cx}
              cy={dot.cy}
              r={isMini ? 2.5 : 1.7}
              fill="var(--nj-pearl-idle, rgba(194,118,46,0.3))"
              className="transition-[fill,r] duration-200 ease-out"
            />
          ))}

          {/* Always-mounted multi-layer vector luminescence driven in lockstep by spring RAF */}
          <g ref={arcGroupRef} opacity={0}>
            <circle
              ref={outerArcRef}
              cx={ORB_CENTER}
              cy={ORB_CENTER}
              r={ORB_RING_RADIUS}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={isMini ? '19' : '13'}
              strokeLinecap="round"
              strokeDasharray={ORB_RING_CIRCUMFERENCE}
              strokeDashoffset={ORB_RING_CIRCUMFERENCE}
              transform={`rotate(-90 ${ORB_CENTER} ${ORB_CENTER})`}
              opacity={isMini ? 0.16 : 0.14}
            />
            <circle
              ref={midArcRef}
              cx={ORB_CENTER}
              cy={ORB_CENTER}
              r={ORB_RING_RADIUS}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={isMini ? '11.5' : '7.8'}
              strokeLinecap="round"
              strokeDasharray={ORB_RING_CIRCUMFERENCE}
              strokeDashoffset={ORB_RING_CIRCUMFERENCE}
              transform={`rotate(-90 ${ORB_CENTER} ${ORB_CENTER})`}
              opacity={isMini ? 0.3 : 0.28}
            />
            <circle
              ref={coreArcRef}
              data-mala-core-arc={isMini ? 'mini' : 'full'}
              cx={ORB_CENTER}
              cy={ORB_CENTER}
              r={ORB_RING_RADIUS}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={isMini ? '6.2' : '3.8'}
              strokeLinecap="round"
              strokeDasharray={ORB_RING_CIRCUMFERENCE}
              strokeDashoffset={ORB_RING_CIRCUMFERENCE}
              transform={`rotate(-90 ${ORB_CENTER} ${ORB_CENTER})`}
            />
          </g>

          {/* 12-o'clock Diya Crown Crest */}
          <g transform={isMini ? 'translate(160, 26) scale(1.24)' : 'translate(160, 26)'}>
            <circle
              cx="0"
              cy="-2"
              r="11"
              fill="var(--nj-arc-start, #F8D48B)"
              opacity={goalReached ? 0.32 : 0.18}
            />
            <path
              d="M0 -14 C3.6 -8.5 3.6 -3.5 0 -0.5 C-3.6 -3.5 -3.6 -8.5 0 -14 Z"
              fill="var(--nj-arc-mid, #E3973B)"
            />
            <circle cx="0" cy="6" r="4.5" fill="var(--nj-arc-end, #C16A1D)" />
          </g>

          {/* Glowing Leading Star Spark moving in exact lockstep with the sweeping arc tip */}
          <g
            ref={sparkGroupRef}
            data-mala-leading-spark={isMini ? 'mini' : 'full'}
            transform={initialSparkTransform}
            opacity={0}
          >
            <circle
              cx="0"
              cy="0"
              r={isMini ? '15' : '11.5'}
              fill="var(--nj-arc-start, #F8D48B)"
              opacity={0.24}
            />
            <circle
              cx="0"
              cy="0"
              r={isMini ? '9' : '6.5'}
              fill="var(--nj-arc-mid, #E3973B)"
              opacity={0.48}
            />
            <circle cx="0" cy="0" r={isMini ? '4.8' : '3.4'} fill="#FFFFFF" />
          </g>
        </svg>

        {/* Tap Ceremony Layer: Concentric Energy Ripples, Sparks, and Ascending Glowing Mantra */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center z-30"
        >
          <AnimatePresence>
            {ceremonies.map((item) => (
              <React.Fragment key={item.id}>
                <motion.span
                  initial={{ scale: 0.84, opacity: 0.62 }}
                  animate={{ scale: 1.48, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: isMini ? 0.72 : 0.85, ease: [0.16, 1, 0.3, 1] }}
                  style={{ borderColor: 'var(--nj-ripple-border, rgba(227,154,66,0.78))' }}
                  className={
                    isMini
                      ? 'absolute h-[86px] w-[86px] rounded-full border-[1.5px]'
                      : 'absolute h-52 w-52 sm:h-56 sm:w-56 rounded-full border-2'
                  }
                />
                <motion.span
                  initial={{ scale: 0.88, opacity: 0.42 }}
                  animate={{ scale: 1.62, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{
                    duration: isMini ? 0.9 : 1.05,
                    delay: 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{ borderColor: 'var(--nj-ripple-border, rgba(227,154,66,0.55))' }}
                  className={
                    isMini
                      ? 'absolute h-[86px] w-[86px] rounded-full border'
                      : 'absolute h-52 w-52 sm:h-56 sm:w-56 rounded-full border'
                  }
                />

                {!prefersReducedMotion &&
                  TAP_SPARK_ANGLES.map((deg, idx) => {
                    const rad = (deg * Math.PI) / 180;
                    const startR = isMini ? 44 : 104;
                    const endR = isMini ? 65 + (idx % 2) * 8 : 148 + (idx % 2) * 14;
                    return (
                      <motion.span
                        key={`${item.id}-sp-${idx}`}
                        initial={{
                          x: Math.cos(rad) * startR,
                          y: Math.sin(rad) * startR,
                          scale: 1,
                          opacity: 0.9,
                        }}
                        animate={{
                          x: Math.cos(rad) * endR,
                          y: Math.sin(rad) * endR - (isMini ? 6 : 10),
                          scale: 0.2,
                          opacity: 0,
                        }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: isMini ? 0.68 : 0.78, ease: [0.16, 1, 0.3, 1] }}
                        style={{
                          backgroundColor: 'var(--nj-spark-bg, #E8A045)',
                        }}
                        className={
                          isMini
                            ? 'absolute h-1 w-1 rounded-full'
                            : 'absolute h-1.5 w-1.5 rounded-full'
                        }
                      />
                    );
                  })}

                {/* Ascending Glowing Mantra */}
                <motion.span
                  initial={{
                    y: isMini ? -10 : -18,
                    x: 0,
                    opacity: 0,
                    scale: 0.9,
                    rotate: 0,
                  }}
                  animate={{
                    y: isMini ? -68 : -148,
                    x: isMini ? item.driftX * 0.45 : item.driftX,
                    opacity: [0, 1, 0.95, 0],
                    scale: isMini ? [0.9, 1.05, 1.1, 1.14] : [0.9, 1.08, 1.15, 1.2],
                    rotate: isMini ? item.tilt * 0.5 : item.tilt,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: isMini ? 1.2 : 1.45, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    color: 'var(--nj-mantra-text, #9A5316)',
                    textShadow: 'var(--nj-mantra-glow, 0 0 18px rgba(232,168,90,0.75))',
                  }}
                  className={
                    isMini
                      ? 'absolute text-xs font-semibold tracking-wide whitespace-nowrap select-none'
                      : 'absolute text-base sm:text-lg font-semibold tracking-wide whitespace-nowrap select-none'
                  }
                >
                  {item.mantra}
                </motion.span>
              </React.Fragment>
            ))}
          </AnimatePresence>
        </div>

        {/* Central Luminous Sanctum Orb Button */}
        <motion.button
          type="button"
          data-mala-tap={isMini ? undefined : 'true'}
          data-dashboard-mala-tap={isMini ? 'true' : undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onTap}
          whileTap={{ scale: isMini ? 0.94 : 0.95 }}
          transition={{ type: 'spring', stiffness: 460, damping: 28 }}
          aria-label={ariaLabel}
          style={{
            background: isMini ? 'var(--nj-mini-orb-bg)' : 'var(--nj-orb-bg)',
            borderColor: 'var(--nj-orb-border)',
            boxShadow: 'var(--nj-orb-shadow)',
            WebkitTapHighlightColor: 'transparent',
            WebkitUserSelect: 'none',
            userSelect: 'none',
          }}
          className={
            isMini
              ? 'group absolute z-20 h-[86px] w-[86px] rounded-full border flex flex-col items-center justify-center cursor-pointer select-none outline-none overflow-hidden transition-[border-color,filter] duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nj-selected-border,#C2762E)]'
              : 'group absolute z-20 h-52 w-52 sm:h-56 sm:w-56 rounded-full border flex flex-col items-center justify-center gap-1 cursor-pointer select-none outline-none overflow-hidden transition-[border-color,filter] duration-200 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--nj-selected-border,#C2762E)]'
          }
        >
          {/* Soft inner etched sacred lotus watermark inside the luminous core */}
          <svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            style={{ color: 'var(--nj-ink, #A95F1D)' }}
            className={
              isMini
                ? 'pointer-events-none absolute inset-1.5 w-[calc(100%-0.75rem)] h-[calc(100%-0.75rem)] opacity-[0.13]'
                : 'pointer-events-none absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] opacity-[0.1]'
            }
          >
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <path
                key={deg}
                d="M60 14 C68 30 68 46 60 58 C52 46 52 30 60 14 Z"
                fill="none"
                stroke="currentColor"
                strokeWidth={isMini ? '1.6' : '1.2'}
                transform={`rotate(${deg} 60 60)`}
              />
            ))}
          </svg>

          {/* Inner core flash on tap */}
          <AnimatePresence>
            {pulseCount > 0 && (
              <motion.span
                key={`core-${pulseCount}`}
                aria-hidden="true"
                initial={{ opacity: 0.72, scale: 0.6 }}
                animate={{ opacity: 0, scale: 1.35 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{ background: 'var(--nj-core-flash-bg)' }}
              />
            )}
          </AnimatePresence>

          {/* Calm Steady Mantra Label Inside the Orb (never highlights on tap) */}
          <span
            style={{
              color: 'var(--nj-mantra-text, #9A5316)',
            }}
            className={
              isMini
                ? 'relative z-10 text-[9px] font-medium tracking-wide max-w-[68px] truncate leading-tight mb-0.5 select-none pointer-events-none'
                : 'relative z-10 text-xs sm:text-[13px] font-medium tracking-wide max-w-[156px] truncate select-none pointer-events-none'
            }
          >
            {mantra}
          </span>

          {/* Crisp Living Mala Count */}
          <motion.span
            key={completedMalas}
            initial={{ scale: 0.84, opacity: 0.7 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            style={{ color: 'var(--nj-count-text, var(--text))' }}
            className={
              isMini
                ? 'relative z-10 text-[24px] font-semibold tracking-tight tabular-nums leading-none select-none pointer-events-none'
                : 'relative z-10 text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums leading-none select-none pointer-events-none'
            }
          >
            {completedMalas}
          </motion.span>

          <span
            style={{ color: 'var(--nj-sub-text, var(--muted))' }}
            className={
              isMini
                ? 'relative z-10 text-[9.5px] tabular-nums leading-none mt-0.5 select-none pointer-events-none'
                : 'relative z-10 text-xs tabular-nums mt-0.5 select-none pointer-events-none'
            }
          >
            / {targetMalas}
          </span>
        </motion.button>
      </div>

      {/* Subtle Floating Ground Glow Beneath the Levitating Orb (pure radial gradient, zero GPU blur pass) */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(closest-side at center, var(--nj-ground-shadow-bg, rgba(194,118,46,0.34)) 0%, transparent 100%)',
        }}
        className={
          isMini
            ? 'nj-shadow-breathe h-3 w-20 rounded-full mt-0.5'
            : 'nj-shadow-breathe h-5 w-44 rounded-full mt-0.5'
        }
      />
    </div>
  );
});

SacredMalaOrb.displayName = 'SacredMalaOrb';
