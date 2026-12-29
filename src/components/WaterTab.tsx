/**
 * @file src/components/WaterTab.tsx
 * Lazy-loaded Water hydration tab with physics-driven glass bottle vessel, bottle presets, and quick logging.
 *
 * Links:
 * - Imports: src/components/DateBar.tsx, src/components/DayTransitionStage.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/ambientMotion.ts, src/utils/calculations.ts, src/utils/dayTransition.ts, src/utils/waterPhysics.ts (+1 more)
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Uses waterPhysics.ts and waterVessel.ts SVG geometry.
 */
import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls } from 'motion/react';
import { Edit2, Plus, RotateCcw, Settings2, Trash2, X } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { BottlePreset, WaterEntry } from '../types';
import { sumWaterMl } from '../utils/calculations';
import type { DayDirection } from '../utils/dayTransition';
import {
  clamp01,
  computeWaveDamping,
  createInitialFluidState,
  formatWaterReadout,
  stepFluidSpring,
  triggerFluidImpulse,
  type FluidSpringState,
} from '../utils/waterPhysics';
import {
  BOTTLE_FLUID_BOTTOM_Y,
  BOTTLE_INNER_PATH,
  BOTTLE_OUTER_PATH,
  BOTTLE_SPECULAR_LEFT_BAND,
  BOTTLE_SPECULAR_NECK_GLINT,
  BOTTLE_SPECULAR_RIGHT_BAND,
  BOTTLE_VIEWBOX_H,
  BOTTLE_VIEWBOX_W,
  computeBottleFluidY,
} from '../utils/waterVessel';
import {
  AMBIENT_MOTION_EVENT,
  getAmbientMotionEnabled,
  shouldStopIdleWaterLoop,
} from '../utils/ambientMotion';
import { DateBar } from './DateBar';
import { DayTransitionStage } from './DayTransitionStage';

interface WaterTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (d: string) => void;
}

interface BubbleParticle {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  alpha: number;
}

interface HydrationVesselProps {
  totalMl: number;
  targetMl: number;
  resetKey: string;
  actionTick: number;
  actionDeltaMl: number;
}

const BOTTLE_RENDER_W = 166;
const BOTTLE_RENDER_H = 286;
const TAB_SETTLE_DELAY_MS = 120;

/**
 * Interactive brushed-silver-cap cylindrical glass water bottle where ONE single
 * requestAnimationFrame loop drives the Path2D-clipped vibrant cyan-to-azure liquid,
 * 3D elliptical meniscus surface, rising micro-bubbles, submerged glass rim glow,
 * and liter/remaining readouts in lockstep with ZERO React re-renders per frame.
 */
const HydrationVessel: React.FC<HydrationVesselProps> = React.memo(
  ({ totalMl, targetMl, resetKey, actionTick, actionDeltaMl }) => {
    const uid = useId().replace(/:/g, '');
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rimClipRectRef = useRef<SVGRectElement>(null);
    const litersTextRef = useRef<HTMLDivElement>(null);
    const remainingTextRef = useRef<HTMLSpanElement>(null);
    const vesselControls = useAnimationControls();

    const targetRatio = clamp01(totalMl / Math.max(1, targetMl));
    const isEmpty = totalMl <= 0;
    const isTargetMet = totalMl >= targetMl && targetMl > 0;

    const targetMlRef = useRef(totalMl);
    const goalMlRef = useRef(Math.max(1, targetMl));
    const targetRatioRef = useRef(targetRatio);
    const springRef = useRef<FluidSpringState>(createInitialFluidState(targetRatio > 0.005));
    const displayMlRef = useRef(0);
    const bubblesRef = useRef<BubbleParticle[]>([]);
    const themeRef = useRef({ isDark: false });
    const sizeRef = useRef({ w: BOTTLE_RENDER_W, h: BOTTLE_RENDER_H });
    const startAfterTsRef = useRef(0);
    const lastResetKeyRef = useRef(resetKey);
    const lastActionTickRef = useRef(actionTick);
    const wakeLoopRef = useRef<(() => void) | null>(null);
    const reducedMotionRef = useRef(false);

    // Reusable typed buffers for front & back wave crest coordinates (zero per-frame allocations)
    const crestXRef = useRef<Float32Array>(new Float32Array(64));
    const crestYRef = useRef<Float32Array>(new Float32Array(64));
    const backYRef = useRef<Float32Array>(new Float32Array(64));

    const spawnBubbles = (count: number) => {
      const currentY = computeBottleFluidY(Math.max(springRef.current.pos, targetRatioRef.current), 0);
      const minYRatio = Math.min(0.89, Math.max(0.36, (currentY + 14) / BOTTLE_VIEWBOX_H));
      const maxYRatio = 0.91;
      for (let i = 0; i < count; i++) {
        bubblesRef.current.push({
          x: 0.28 + Math.random() * 0.44,
          y: minYRatio + Math.random() * Math.max(0.02, maxYRatio - minYRatio),
          r: 1.4 + Math.random() * 1.9,
          speed: 0.2 + Math.random() * 0.18,
          drift: Math.random() * Math.PI * 2,
          alpha: 0.42 + Math.random() * 0.32,
        });
      }
      if (bubblesRef.current.length > 16) {
        bubblesRef.current = bubblesRef.current.slice(-16);
      }
    };

    // Sync target values whenever totalMl or targetMl updates
    useEffect(() => {
      targetMlRef.current = totalMl;
      goalMlRef.current = Math.max(1, targetMl);
      targetRatioRef.current = clamp01(totalMl / Math.max(1, targetMl));
      wakeLoopRef.current?.();
    }, [totalMl, targetMl]);

    // Reset to 0 when switching dates so the newly selected day's intake visibly pours in
    useEffect(() => {
      if (resetKey === lastResetKeyRef.current) return;
      lastResetKeyRef.current = resetKey;

      const hasWater = targetRatioRef.current > 0.005;
      const isStatic = reducedMotionRef.current || !getAmbientMotionEnabled();
      springRef.current = isStatic
        ? { pos: targetRatioRef.current, vel: 0, slosh: 0, swirlDir: 1 }
        : createInitialFluidState(hasWater);
      displayMlRef.current = isStatic ? targetMlRef.current : 0;
      bubblesRef.current = [];
      startAfterTsRef.current = performance.now() + (isStatic ? 0 : 100);

      if (hasWater && !isStatic) {
        spawnBubbles(7);
      }
      wakeLoopRef.current?.();
    }, [resetKey]);

    // Handle explicit user Add (+ml) and Undo/Delete (-ml) impulses with tactile bottle response
    useEffect(() => {
      if (actionTick === lastActionTickRef.current) return;
      lastActionTickRef.current = actionTick;

      startAfterTsRef.current = 0;

      if (reducedMotionRef.current || !getAmbientMotionEnabled()) {
        // Low-GPU mode: snap bottle level & readout cleanly in 1 frame with zero bubble/slosh loop.
        springRef.current = { pos: targetRatioRef.current, vel: 0, slosh: 0, swirlDir: 1 };
        displayMlRef.current = targetMlRef.current;
        bubblesRef.current = [];
        wakeLoopRef.current?.();
        return;
      }

      const deltaRatio = actionDeltaMl / Math.max(1, goalMlRef.current);
      springRef.current = triggerFluidImpulse(springRef.current, deltaRatio);

      if (actionDeltaMl > 0) {
        spawnBubbles(8);
        void vesselControls.start({
          scale: [1, 1.022, 1],
          transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
        });
      } else if (actionDeltaMl < 0) {
        void vesselControls.start({
          scale: [1, 0.984, 1],
          transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] },
        });
      }

      wakeLoopRef.current?.();
    }, [actionTick, actionDeltaMl, vesselControls]);

    // Main unified render loop: Path2D-clipped bottle liquid + 3D meniscus + submerged rim + readouts
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const innerClipPath =
        typeof Path2D !== 'undefined' ? new Path2D(BOTTLE_INNER_PATH) : null;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      reducedMotionRef.current = prefersReducedMotion;
      const initialAmbientEnabled = getAmbientMotionEnabled();
      const initialStatic = prefersReducedMotion || !initialAmbientEnabled;

      if (initialStatic) {
        // Low-GPU / reduced motion: render final water level in a single frame (0 bubbles, 0 settle loop).
        springRef.current = {
          pos: targetRatioRef.current,
          vel: 0,
          slosh: 0,
          swirlDir: 1,
        };
        displayMlRef.current = targetMlRef.current;
      } else if (targetRatioRef.current > 0.005) {
        spawnBubbles(7);
      }

      let rafId = 0;
      let isRunning = false;
      let isInViewport = true;
      let lastTs = performance.now();
      let lastClipY = -1;
      startAfterTsRef.current = initialStatic ? 0 : lastTs + TAB_SETTLE_DELAY_MS;
      let phaseA = 0;
      let phaseB = 1.7;
      let sloshPhase = 0;
      let smoothedTilt = 0;
      let cachedGrad: CanvasGradient | null = null;
      let cachedGradY = -999;

      let ambientMotionEnabled = getAmbientMotionEnabled();
      let gradientDirty = true;
      const syncTheme = () => {
        themeRef.current = {
          isDark: document.documentElement.classList.contains('dark'),
        };
        const nextAmbient = getAmbientMotionEnabled();
        const turnedBackOn = !ambientMotionEnabled && nextAmbient;
        const turnedOff = ambientMotionEnabled && !nextAmbient;
        ambientMotionEnabled = nextAmbient;
        gradientDirty = true;
        if (turnedOff && isRunning) {
          // Low-GPU toggled ON: halt idle RAF immediately if liquid has already settled.
          const s = springRef.current;
          if (
            shouldStopIdleWaterLoop({
              ambientMotionEnabled: false,
              pos: s.pos,
              targetRatio: targetRatioRef.current,
              vel: s.vel,
              slosh: s.slosh,
              displayMl: displayMlRef.current,
              targetMl: targetMlRef.current,
              activeBubbles: bubblesRef.current.length,
            })
          ) {
            window.cancelAnimationFrame(rafId);
            isRunning = false;
            return;
          }
        }
        if (turnedBackOn || !isRunning) {
          wakeLoopRef.current?.();
        }
      };

      const themeObserver = new MutationObserver(syncTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'style', 'data-ambient-motion'],
      });

      const syncSize = () => {
        const cssW = canvas.clientWidth || BOTTLE_RENDER_W;
        const cssH = canvas.clientHeight || BOTTLE_RENDER_H;
        sizeRef.current = { w: cssW, h: cssH };
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const pxW = Math.round(cssW * dpr);
        const pxH = Math.round(cssH * dpr);
        const resized = canvas.width !== pxW || canvas.height !== pxH;
        if (resized) {
          canvas.width = pxW;
          canvas.height = pxH;
        }
        gradientDirty = true;
        if (resized && !isRunning) {
          wakeLoopRef.current?.();
        }
      };
      syncSize();

      const resizeObserver =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
      resizeObserver?.observe(canvas);

      const syncDomReadouts = (ratio: number, visualMl: number, syncedBaseY?: number) => {
        if (rimClipRectRef.current) {
          const rClamped = clamp01(ratio);
          const clipY =
            rClamped <= 0.0005
              ? BOTTLE_VIEWBOX_H
              : Math.max(58, syncedBaseY ?? computeBottleFluidY(rClamped, 0));
          if (Math.abs(clipY - lastClipY) >= 0.25) {
            lastClipY = clipY;
            rimClipRectRef.current.setAttribute('y', `${clipY}`);
            rimClipRectRef.current.setAttribute(
              'height',
              `${Math.max(0, BOTTLE_VIEWBOX_H - clipY)}`
            );
          }
        }
        const { litersLabel, remainingLabel } = formatWaterReadout(visualMl, goalMlRef.current);
        if (litersTextRef.current && litersTextRef.current.textContent !== litersLabel) {
          litersTextRef.current.textContent = litersLabel;
        }
        if (remainingTextRef.current && remainingTextRef.current.textContent !== remainingLabel) {
          remainingTextRef.current.textContent = remainingLabel;
        }
      };

      syncDomReadouts(springRef.current.pos, displayMlRef.current);

      const drawFrame = (now: number) => {
        if (document.hidden || !isInViewport) {
          isRunning = false;
          return;
        }

        const targetR = targetRatioRef.current;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const { w: cssW, h: cssH } = sizeRef.current;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const scaleX = (cssW / BOTTLE_VIEWBOX_W) * dpr;
        const scaleY = (cssH / BOTTLE_VIEWBOX_H) * dpr;

        const isStaticFrame = prefersReducedMotion || !ambientMotionEnabled;
        const canAnimate = isStaticFrame || now >= startAfterTsRef.current;

        if (isStaticFrame) {
          springRef.current = { pos: targetR, vel: 0, slosh: 0, swirlDir: 1 };
          displayMlRef.current = targetMlRef.current;
          bubblesRef.current = [];
        } else if (canAnimate) {
          springRef.current = stepFluidSpring(springRef.current, targetR, dt);

          const goalMl = goalMlRef.current;
          const targetMlVal = targetMlRef.current;
          if (targetMlVal <= goalMl) {
            displayMlRef.current = springRef.current.pos * goalMl;
          } else {
            const mlDiff = targetMlVal - displayMlRef.current;
            displayMlRef.current =
              Math.abs(mlDiff) < 1
                ? targetMlVal
                : displayMlRef.current + mlDiff * Math.min(1, dt * 8);
          }
          if (springRef.current.pos === targetR && springRef.current.vel === 0) {
            displayMlRef.current = targetMlVal;
          }
        }

        const { pos: r, vel, slosh, swirlDir } = springRef.current;

        // Smooth continuous forward wave propagation (paused in low-GPU mode so settled water costs 0% GPU/CPU)
        if (!prefersReducedMotion && ambientMotionEnabled) {
          phaseA += dt * (1.85 + slosh * 2.4);
          phaseB += dt * (1.35 + slosh * 1.7);
          sloshPhase += dt * (5.2 + slosh * 1.8);
        }

        ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
        ctx.clearRect(0, 0, BOTTLE_VIEWBOX_W, BOTTLE_VIEWBOX_H);

        const damping = computeWaveDamping(r);
        const idleFrontBase = ambientMotionEnabled ? 2.1 : 0.4;
        const idleBackBase = ambientMotionEnabled ? 1.4 : 0.25;
        const ampFront = (idleFrontBase + slosh * 4.6) * damping;
        const ampBack = (idleBackBase + slosh * 3.1) * damping;
        const baseY = computeBottleFluidY(r, ampFront + 2);

        syncDomReadouts(r, displayMlRef.current, baseY);

        // Pause RAF loop cleanly when bottle is completely empty (0% idle CPU/GPU)
        if (r <= 0.0005 && targetR <= 0.0005 && slosh <= 0.003 && bubblesRef.current.length === 0) {
          isRunning = false;
          return;
        }

        if (baseY < BOTTLE_FLUID_BOTTOM_Y + ampFront + 8 && r > 0.0005) {
          const { isDark } = themeRef.current;
          // Smoothly damped tilt prevents any 1-frame snap when reversing between Add and Undo
          const targetTilt = Math.sin(sloshPhase) * slosh * 4.2 * damping * swirlDir;
          smoothedTilt += (targetTilt - smoothedTilt) * Math.min(1, dt * 11);
          const fadeIn = Math.min(1, r / 0.045);

          // Taper 3D surface ellipse subtly as water enters the narrow upper shoulder
          const shoulderTaper = baseY < 114 ? Math.max(0.55, (baseY - 76) / 38) : 1;
          const halfEllipseDepth = 5.4 * damping * shoulderTaper;

          ctx.save();
          if (innerClipPath) {
            ctx.clip(innerClipPath);
          } else {
            ctx.beginPath();
            ctx.rect(38, 62, 104, 224);
            ctx.clip();
          }

          const step = 3;
          const xStart = 36;
          const xEnd = 144;
          const xSpan = xEnd - xStart;

          const cxArr = crestXRef.current;
          const cyArr = crestYRef.current;
          const byArr = backYRef.current;
          let crestCount = 0;

          // Compute cohesive front & back rims of ONE unified 3D water surface
          for (let x = xStart; x <= xEnd + step; x += step) {
            const clampedX = Math.min(x, xEnd);
            const nx = (clampedX - xStart) / xSpan;
            const rimCurve = Math.sin(nx * Math.PI);
            const wallSoften = 0.35 + 0.65 * rimCurve;

            const waveFront =
              (Math.sin(nx * Math.PI * 2 + phaseA) * ampFront +
                Math.sin(nx * Math.PI * 3.5 - phaseB * 0.85) * (ampFront * 0.24)) *
              wallSoften;
            const waveBack =
              Math.sin(nx * Math.PI * 2 - phaseB) * ampBack * wallSoften;

            const tiltOffset = smoothedTilt * (nx - 0.5);
            const frontY = baseY + rimCurve * halfEllipseDepth + tiltOffset + waveFront;
            const rawBackY = baseY - rimCurve * halfEllipseDepth + tiltOffset * 0.8 + waveBack;
            // Guarantee the back rim never dips below the front rim so the 3D surface stays cleanly convex
            const backY = Math.min(frontY - 0.8 * rimCurve, rawBackY);

            if (crestCount < cxArr.length) {
              cxArr[crestCount] = clampedX;
              cyArr[crestCount] = frontY;
              byArr[crestCount] = backY;
              crestCount++;
            }
            if (clampedX >= xEnd) break;
          }

          // 1. Primary water body filled cleanly from the back rim down to the bottle floor
          //    (eliminates any disconnected dark hump poking above the 3D surface)
          if (crestCount > 2) {
            ctx.beginPath();
            ctx.moveTo(xStart, BOTTLE_VIEWBOX_H);
            for (let i = 0; i < crestCount; i++) {
              ctx.lineTo(cxArr[i], byArr[i]);
            }
            ctx.lineTo(xEnd, BOTTLE_VIEWBOX_H);
            ctx.closePath();

            const gradTop = Math.max(84, baseY - 12);
            if (gradientDirty || !cachedGrad || Math.abs(gradTop - cachedGradY) > 2) {
              const grad = ctx.createLinearGradient(0, gradTop, 0, BOTTLE_FLUID_BOTTOM_Y);
              grad.addColorStop(0, '#33E4FF');
              grad.addColorStop(0.45, '#1FB9FF');
              grad.addColorStop(1, '#1A7FF5');
              cachedGrad = grad;
              cachedGradY = gradTop;
              gradientDirty = false;
            }
            ctx.globalAlpha = (isDark ? 0.94 : 0.91) * fadeIn;
            ctx.fillStyle = cachedGrad;
            ctx.fill();

            // 2. Subtle subsurface depth band right under the front crest (stays strictly inside the liquid)
            ctx.beginPath();
            ctx.moveTo(cxArr[0], cyArr[0]);
            for (let i = 1; i < crestCount; i++) {
              ctx.lineTo(cxArr[i], cyArr[i]);
            }
            for (let i = crestCount - 1; i >= 0; i--) {
              const nx = (cxArr[i] - xStart) / xSpan;
              const depthBand = (4.5 + Math.sin(nx * Math.PI) * 5.5) * damping;
              ctx.lineTo(cxArr[i], cyArr[i] + depthBand);
            }
            ctx.closePath();
            ctx.fillStyle = '#0D8BE0';
            ctx.globalAlpha = 0.22 * fadeIn;
            ctx.fill();

            // 3. Unified 3D Elliptical Translucent Water Surface Cap (exact space between back rim & front rim)
            if (r > 0.025) {
              const capAlpha = Math.min(1, (r - 0.025) / 0.055);
              ctx.beginPath();
              ctx.moveTo(cxArr[0], cyArr[0]);
              for (let i = 1; i < crestCount; i++) {
                ctx.lineTo(cxArr[i], cyArr[i]);
              }
              for (let i = crestCount - 1; i >= 0; i--) {
                ctx.lineTo(cxArr[i], byArr[i]);
              }
              ctx.closePath();
              ctx.fillStyle = 'rgba(136, 248, 255, 0.52)';
              ctx.globalAlpha = capAlpha;
              ctx.fill();

              // Crisp back-rim meniscus hairline
              ctx.beginPath();
              ctx.moveTo(cxArr[0], byArr[0]);
              for (let i = 1; i < crestCount; i++) {
                ctx.lineTo(cxArr[i], byArr[i]);
              }
              ctx.strokeStyle = 'rgba(186, 252, 255, 0.5)';
              ctx.lineWidth = 1.05;
              ctx.globalAlpha = capAlpha * 0.85;
              ctx.stroke();

              // Luminous front meniscus highlight crescent
              ctx.beginPath();
              ctx.moveTo(cxArr[0], cyArr[0]);
              for (let i = 1; i < crestCount; i++) {
                ctx.lineTo(cxArr[i], cyArr[i]);
              }
              ctx.strokeStyle = 'rgba(235, 254, 255, 0.92)';
              ctx.lineWidth = 2;
              ctx.globalAlpha = capAlpha;
              ctx.stroke();
            }
          }

          // 4. Rising micro-bubbles strictly inside the submerged water body
          if (!prefersReducedMotion && bubblesRef.current.length > 0) {
            const nextBubbles: BubbleParticle[] = [];
            for (const b of bubblesRef.current) {
              b.y -= b.speed * dt;
              b.drift += dt * 3.2;
              const bx = b.x * BOTTLE_VIEWBOX_W + Math.sin(b.drift) * 2.5;
              const by = b.y * BOTTLE_VIEWBOX_H;
              if (by > baseY + 10) {
                ctx.beginPath();
                ctx.arc(bx, by, b.r, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(235, 253, 255, 0.72)';
                ctx.globalAlpha = b.alpha * fadeIn;
                ctx.fill();
                nextBubbles.push(b);
              }
            }
            bubblesRef.current = nextBubbles;
          }

          ctx.restore();
        } else if (canAnimate && targetR <= 0.0005) {
          // Only clear bubbles when truly empty (never during the initial settle delay)
          bubblesRef.current = [];
        }

        const shouldPauseIdle = shouldStopIdleWaterLoop({
          ambientMotionEnabled,
          pos: r,
          targetRatio: targetR,
          vel,
          slosh,
          displayMl: displayMlRef.current,
          targetMl: targetMlRef.current,
          activeBubbles: bubblesRef.current.length,
        });

        if (!prefersReducedMotion && !shouldPauseIdle) {
          rafId = requestAnimationFrame(drawFrame);
        } else {
          isRunning = false;
        }
      };

      const startLoop = () => {
        if (isRunning || document.hidden || !isInViewport) return;
        isRunning = true;
        lastTs = performance.now();
        rafId = requestAnimationFrame(drawFrame);
      };

      const viewportObserver =
        typeof IntersectionObserver !== 'undefined'
          ? new IntersectionObserver(
              ([entry]) => {
                isInViewport = entry.isIntersecting;
                if (isInViewport) startLoop();
              },
              { threshold: 0.05 }
            )
          : null;
      viewportObserver?.observe(canvas);

      const onVisibilityChange = () => {
        if (!document.hidden) {
          startLoop();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener(AMBIENT_MOTION_EVENT, syncTheme);

      themeRef.current = {
        isDark: document.documentElement.classList.contains('dark'),
      };
      wakeLoopRef.current = startLoop;
      startLoop();

      return () => {
        isRunning = false;
        wakeLoopRef.current = null;
        cancelAnimationFrame(rafId);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener(AMBIENT_MOTION_EVENT, syncTheme);
        themeObserver.disconnect();
        resizeObserver?.disconnect();
        viewportObserver?.disconnect();
      };
    }, []);

    const initialReadout = formatWaterReadout(0, targetMl);
    const capMetalGradId = `bottle-cap-metal-${uid}`;
    const collarGradId = `bottle-collar-grad-${uid}`;
    const glassBodyGradId = `bottle-glass-body-${uid}`;
    const glassRimGradId = `bottle-glass-rim-${uid}`;
    const leftSpecGradId = `bottle-left-spec-${uid}`;
    const rightSpecGradId = `bottle-right-spec-${uid}`;
    const rimClipId = `bottle-rim-clip-${uid}`;

    return (
      <div className="flex flex-col items-center gap-3.5 select-none">
        <motion.div
          animate={vesselControls}
          className="relative flex items-center justify-center"
          style={{ width: BOTTLE_RENDER_W, height: BOTTLE_RENDER_H }}
        >
          {/* Seamlessly feathered Ambient Aqua Aura behind the glass bottle (zero rectangular/circle edge) */}
          <div
            aria-hidden="true"
            className="water-aura-breathe pointer-events-none absolute -inset-16"
            style={{
              background: isEmpty
                ? 'radial-gradient(closest-side at 50% 58%, rgba(45, 198, 255, 0.14) 0%, rgba(36, 152, 245, 0.06) 46%, transparent 90%)'
                : isTargetMet
                ? 'radial-gradient(closest-side at 50% 56%, rgba(45, 224, 255, 0.28) 0%, rgba(32, 146, 255, 0.11) 48%, transparent 92%)'
                : 'radial-gradient(closest-side at 50% 60%, rgba(45, 212, 255, 0.22) 0%, rgba(32, 142, 255, 0.08) 46%, transparent 90%)',
            }}
          />

          {/* Soft grounded bottle base shadow (pure radial gradient, zero GPU blur pass) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-5 w-36 rounded-full opacity-55"
            style={{
              background:
                'radial-gradient(closest-side at center, rgba(16, 128, 220, 0.32) 0%, rgba(15, 23, 42, 0.14) 55%, transparent 100%)',
            }}
          />

          {/* Layer 1: Back Glass Interior Shell (clean transparent glass, zero black box) */}
          <svg
            viewBox={`0 0 ${BOTTLE_VIEWBOX_W} ${BOTTLE_VIEWBOX_H}`}
            width={BOTTLE_RENDER_W}
            height={BOTTLE_RENDER_H}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
          >
            <defs>
              <linearGradient id={glassBodyGradId} x1="0" y1="0" x2="1" y2="0.9">
                <stop offset="0%" stopColor="#6D869E" stopOpacity="0.28" />
                <stop offset="32%" stopColor="#465C72" stopOpacity="0.16" />
                <stop offset="72%" stopColor="#3B5168" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#7C98B3" stopOpacity="0.32" />
              </linearGradient>
            </defs>

            {/* Translucent crystal-slate glass cavity */}
            <path d={BOTTLE_OUTER_PATH} fill={`url(#${glassBodyGradId})`} />

            {/* Soft luminous floor curve inside the empty glass base */}
            <ellipse cx="90" cy="276" rx="46" ry="8" fill="#8CCCF8" fillOpacity="0.14" />
          </svg>

          {/* Layer 2: Real-Time 60fps Path2D-Clipped Vibrant Cyan-to-Azure Water Canvas */}
          <canvas
            ref={canvasRef}
            data-testid="water-fluid-canvas"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full block pointer-events-none z-10"
          />

          {/* Layer 3: Empty-State Droplet/Ripple + Iconic Glass Highlights + Thick Glass Walls + Brushed Metallic Cap */}
          <svg
            viewBox={`0 0 ${BOTTLE_VIEWBOX_W} ${BOTTLE_VIEWBOX_H}`}
            width={BOTTLE_RENDER_W}
            height={BOTTLE_RENDER_H}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none z-20"
          >
            <defs>
              {/* Multi-band brushed metallic aluminum cap matching reference image */}
              <linearGradient id={capMetalGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#8695A4" />
                <stop offset="13%" stopColor="#C1CCD6" />
                <stop offset="21%" stopColor="#FFFFFF" />
                <stop offset="30%" stopColor="#EFF5FA" />
                <stop offset="37%" stopColor="#A6B4C0" />
                <stop offset="52%" stopColor="#8A98A6" />
                <stop offset="65%" stopColor="#798897" />
                <stop offset="76%" stopColor="#A9B7C4" />
                <stop offset="88%" stopColor="#8A99A8" />
                <stop offset="100%" stopColor="#6D7C8B" />
              </linearGradient>

              <linearGradient id={collarGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#8FA7BE" />
                <stop offset="24%" stopColor="#DDEAF5" />
                <stop offset="56%" stopColor="#A2BBD2" />
                <stop offset="84%" stopColor="#B8CFE3" />
                <stop offset="100%" stopColor="#7D96AE" />
              </linearGradient>

              {/* Icy translucent glass wall rim */}
              <linearGradient id={glassRimGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#BFD7EC" />
                <stop offset="22%" stopColor="#DCECF9" />
                <stop offset="50%" stopColor="#9AB6CF" />
                <stop offset="80%" stopColor="#C6DDF0" />
                <stop offset="100%" stopColor="#A3BFD8" />
              </linearGradient>

              {/* Signature vertical left specular band fading smoothly down over water */}
              <linearGradient id={leftSpecGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
                <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.46" />
                <stop offset="58%" stopColor="#FFFFFF" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
              </linearGradient>

              {/* Signature curved right shoulder reflection */}
              <linearGradient id={rightSpecGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                <stop offset="30%" stopColor="#FFFFFF" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.03" />
              </linearGradient>

              <clipPath id={rimClipId}>
                <rect
                  ref={rimClipRectRef}
                  x="0"
                  y={BOTTLE_VIEWBOX_H}
                  width={BOTTLE_VIEWBOX_W}
                  height="0"
                />
              </clipPath>
            </defs>

            {/* Iconic Curved Left & Right Glass Specular Reflections (layered OVER moving water!) */}
            <path d={BOTTLE_SPECULAR_LEFT_BAND} fill={`url(#${leftSpecGradId})`} />
            <path d={BOTTLE_SPECULAR_RIGHT_BAND} fill={`url(#${rightSpecGradId})`} />
            <path
              d={BOTTLE_SPECULAR_NECK_GLINT}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Outer crisp slate glass outline (reads cleanly on BOTH light and dark backgrounds) */}
            <path
              d={BOTTLE_OUTER_PATH}
              fill="none"
              stroke="#24303E"
              strokeOpacity="0.72"
              strokeWidth="7.5"
              strokeLinejoin="round"
            />

            {/* Thick translucent icy-blue blown glass wall rim */}
            <path
              d={BOTTLE_OUTER_PATH}
              fill="none"
              stroke={`url(#${glassRimGradId})`}
              strokeWidth="4.2"
              strokeLinejoin="round"
            />

            {/* Symmetric Bottom-Up Luminous Aqua Rim Accent (zero-filter pure vector glow, synced 1:1 with waterline) */}
            <g clipPath={`url(#${rimClipId})`}>
              <path
                d={BOTTLE_OUTER_PATH}
                fill="none"
                stroke="#2BD4FF"
                strokeOpacity="0.24"
                strokeWidth="5.8"
                strokeLinejoin="round"
              />
              <path
                d={BOTTLE_OUTER_PATH}
                fill="none"
                stroke="#64E9FF"
                strokeOpacity="0.8"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
            </g>

            {/* Subtle inner cavity edge rim for glass thickness */}
            <path
              d={BOTTLE_INNER_PATH}
              fill="none"
              stroke="#DCEEFF"
              strokeOpacity="0.24"
              strokeWidth="1"
            />

            {/* Glass Neck Collar Ring directly under the metal cap */}
            <rect
              x="56"
              y="49"
              width="68"
              height="9.5"
              rx="4.2"
              fill={`url(#${collarGradId})`}
              stroke="#24303E"
              strokeOpacity="0.78"
              strokeWidth="2.2"
            />
            {/* Collar subtle top highlight */}
            <line
              x1="62"
              y1="52"
              x2="118"
              y2="52"
              stroke="#FFFFFF"
              strokeOpacity="0.45"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            {/* Brushed Metallic Silver Cap */}
            <rect
              x="51"
              y="14"
              width="78"
              height="35.5"
              rx="9"
              fill={`url(#${capMetalGradId})`}
              stroke="#24303E"
              strokeOpacity="0.82"
              strokeWidth="2.6"
            />
            {/* Crisp metallic top bevel sheen */}
            <path
              d="M 59 17.2 L 121 17.2"
              stroke="#FFFFFF"
              strokeOpacity="0.72"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Subtle bottom cap shading band */}
            <path
              d="M 55 46.5 L 125 46.5"
              stroke="#1E293B"
              strokeOpacity="0.28"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </motion.div>

        {/* Crisp High-Contrast Hydration Readout Cleanly Centered Beneath the Bottle */}
        <div className="relative z-10 flex flex-col items-center text-center gap-1 tabular-nums">
          <div
            ref={litersTextRef}
            data-testid="water-liters-readout"
            className="text-3xl leading-none font-semibold tracking-tight text-[var(--text)]"
          >
            {initialReadout.litersLabel}
          </div>
          <div className="flex items-center justify-center gap-2 text-xs">
            <span className="text-[var(--muted)]">of {(targetMl / 1000).toFixed(1)} L</span>
            <span aria-hidden="true" className="text-[var(--muted)]">
              ·
            </span>
            <span
              ref={remainingTextRef}
              data-testid="water-remaining-readout"
              className={
                isTargetMet
                  ? 'font-medium text-[#22B8FF]'
                  : 'text-[var(--text)]/80 font-medium'
              }
            >
              {initialReadout.remainingLabel}
            </span>
          </div>
        </div>
      </div>
    );
  }
);

HydrationVessel.displayName = 'HydrationVessel';

export const WaterTab: React.FC<WaterTabProps> = ({
  selectedDate,
  dateDirection = 0,
  onChangeDate,
}) => {
  const { settings, bottles, waterLogs, saveWaterDayLog, saveBottle, deleteBottle } = useGymData();

  const targetMl = settings?.waterTargetMl ?? 3000;
  const dayLog = waterLogs[selectedDate];
  const entries = dayLog?.entries ?? [];
  const totalMl = sumWaterMl(dayLog);

  // Keep a synchronous ref of current day's entries so rapid add/undo taps never collide
  const latestEntriesRef = useRef<WaterEntry[]>(entries);
  const latestDateRef = useRef<string>(selectedDate);
  if (latestDateRef.current !== selectedDate) {
    latestDateRef.current = selectedDate;
    latestEntriesRef.current = entries;
  } else {
    latestEntriesRef.current = entries;
  }

  const [manageOpen, setManageOpen] = useState(false);
  const [editingBottle, setEditingBottle] = useState<BottlePreset | null>(null);
  const [bName, setBName] = useState('');
  const [bMl, setBMl] = useState('');
  const [vesselAction, setVesselAction] = useState<{ tick: number; deltaMl: number }>({
    tick: 0,
    deltaMl: 0,
  });

  const addWater = async (bottle: BottlePreset) => {
    if (latestEntriesRef.current.length >= 100) return;
    const entry: WaterEntry = {
      id: `we_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      bottleName: bottle.name,
      ml: bottle.ml,
      loggedAt: new Date().toISOString(),
    };
    const nextEntries = [...latestEntriesRef.current, entry];
    latestEntriesRef.current = nextEntries;
    setVesselAction((prev) => ({ tick: prev.tick + 1, deltaMl: bottle.ml }));
    await saveWaterDayLog({
      date: selectedDate,
      entries: nextEntries,
    });
  };

  const undoLast = async () => {
    const current = latestEntriesRef.current;
    if (current.length === 0) return;
    const removed = current[current.length - 1];
    const nextEntries = current.slice(0, -1);
    latestEntriesRef.current = nextEntries;
    setVesselAction((prev) => ({ tick: prev.tick + 1, deltaMl: -removed.ml }));
    await saveWaterDayLog({
      date: selectedDate,
      entries: nextEntries,
    });
  };

  const removeEntry = async (id: string) => {
    const current = latestEntriesRef.current;
    const removed = current.find((e) => e.id === id);
    if (!removed) return;
    const nextEntries = current.filter((e) => e.id !== id);
    latestEntriesRef.current = nextEntries;
    setVesselAction((prev) => ({ tick: prev.tick + 1, deltaMl: -removed.ml }));
    await saveWaterDayLog({
      date: selectedDate,
      entries: nextEntries,
    });
  };

  const handleSaveBottle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bName.trim()) return;
    const id =
      editingBottle?.id ||
      `bottle_${bName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 30)}_${Date.now().toString(36)}`;
    await saveBottle({
      id,
      name: bName.trim().slice(0, 60),
      ml: Math.min(10000, Math.max(10, Math.round(Number(bMl) || 250))),
    });
    setEditingBottle(null);
    setBName('');
    setBMl('');
  };

  return (
    <div className="space-y-6">
      <DateBar selectedDate={selectedDate} onChangeDate={onChangeDate} />

      <DayTransitionStage dateKey={selectedDate} direction={dateDirection} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sleek Glass Hydration Bottle + Bottle Taps */}
          <section className="lg:col-span-7 surface-card border border-[var(--border)] p-6 sm:p-7 flex flex-col items-center space-y-6 relative overflow-hidden">
            <HydrationVessel
              totalMl={totalMl}
              targetMl={targetMl}
              resetKey={selectedDate}
              actionTick={vesselAction.tick}
              actionDeltaMl={vesselAction.deltaMl}
            />

            {/* Bottle preset buttons */}
            <div className="w-full space-y-3 relative z-10">
              <div className="grid grid-cols-3 gap-2">
                {bottles.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => addWater(b)}
                    className="glow-tile min-h-[3.75rem] px-2 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] cursor-pointer flex flex-col items-center justify-center gap-0.5 text-center"
                  >
                    <span className="text-xs sm:text-sm font-medium leading-tight truncate max-w-full">
                      {b.name}
                    </span>
                    <span className="text-[11px] sm:text-xs text-[var(--muted)] tabular-nums">
                      +{b.ml} ml
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={undoLast}
                  disabled={entries.length === 0}
                  className="glow-btn h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-default disabled:pointer-events-none"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Undo last</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManageOpen((o) => !o)}
                  className="glow-btn h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Manage bottles</span>
                </button>
              </div>
            </div>
          </section>

          {/* Entries list + Manage bottles panel */}
          <div className="lg:col-span-5 space-y-4">
            <AnimatePresence>
              {manageOpen && (
                <motion.section
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="surface-card border border-[var(--border)] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Bottle presets</h2>
                    <button
                      type="button"
                      onClick={() => setManageOpen(false)}
                      aria-label="Close bottle manager"
                      className="glow-btn-subtle h-8 w-8 rounded-lg border border-transparent flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <X className="w-4 h-4" strokeWidth={1.6} />
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--border)]">
                    {bottles.map((b) => (
                      <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBottle(b);
                            setBName(b.name);
                            setBMl(String(b.ml));
                          }}
                          className="flex-1 min-w-0 text-left text-sm cursor-pointer hover:text-[var(--accent-ink)] transition-colors truncate"
                        >
                          <span className="font-medium">{b.name}</span>{' '}
                          <span className="text-xs text-[var(--muted)] tabular-nums">
                            · {b.ml} ml
                          </span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBottle(b);
                              setBName(b.name);
                              setBMl(String(b.ml));
                            }}
                            aria-label={`Edit ${b.name} preset`}
                            title="Edit bottle preset"
                            className="glow-btn-subtle h-8 w-8 rounded-lg border border-transparent flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingBottle?.id === b.id) {
                                setEditingBottle(null);
                                setBName('');
                                setBMl('');
                              }
                              deleteBottle(b.id);
                            }}
                            aria-label={`Delete ${b.name} preset`}
                            className="glow-btn-subtle h-8 w-8 rounded-lg border border-transparent flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleSaveBottle}
                    className="space-y-2.5 pt-2 border-t border-[var(--border)]"
                  >
                    <div className="text-xs font-medium text-[var(--muted)]">
                      {editingBottle ? `Editing ${editingBottle.name}` : 'New bottle preset'}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Name (e.g. Shaker)"
                        aria-label="Bottle name"
                        value={bName}
                        onChange={(e) => setBName(e.target.value)}
                        required
                        className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs"
                      />
                      <input
                        type="number"
                        placeholder="ml (e.g. 750)"
                        aria-label="Bottle size in ml"
                        min={10}
                        max={10000}
                        value={bMl}
                        onChange={(e) => setBMl(e.target.value)}
                        required
                        className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="glow-btn-primary h-9 px-3.5 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>{editingBottle ? 'Update' : 'Add bottle'}</span>
                      </button>
                      {editingBottle && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBottle(null);
                            setBName('');
                            setBMl('');
                          }}
                          className="glow-btn h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                </motion.section>
              )}
            </AnimatePresence>

            <section className="surface-card border border-[var(--border)] p-5 space-y-3">
              <h2 className="text-sm font-semibold">Entries</h2>
              <div>
                <AnimatePresence initial={false}>
                  {entries.length === 0 ? (
                    <motion.p
                      key="water-empty"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden text-xs text-[var(--muted)]"
                    >
                      No water logged for this date yet.
                    </motion.p>
                  ) : (
                    [...entries].reverse().map((en, idx) => {
                      const timeStr = new Date(en.loggedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <motion.div
                          key={en.id}
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div
                            className={`py-2.5 flex items-center justify-between gap-2 ${
                              idx > 0 ? 'border-t border-[var(--border)]' : ''
                            }`}
                          >
                            <div>
                              <div className="text-sm font-medium">{en.bottleName}</div>
                              <div className="text-xs text-[var(--muted)] tabular-nums">
                                {en.ml} ml · {timeStr}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeEntry(en.id)}
                              aria-label={`Delete ${en.bottleName} entry (${en.ml} ml)`}
                              className="glow-btn-subtle h-9 w-9 rounded-lg border border-transparent flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </AnimatePresence>
              </div>
            </section>
          </div>
        </div>
      </DayTransitionStage>
    </div>
  );
};
