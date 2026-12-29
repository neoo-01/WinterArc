/**
 * @file src/components/WelcomeAmbientCanvas.tsx
 * Full-viewport HTML5 canvas rendering ambient snowfall & winter sky particles behind SignInScreen.
 *
 * Links:
 * - Imports: src/utils/ambientMotion.ts, src/utils/pointerMotion.ts, src/utils/touchPointer.ts
 * - Imported by: src/components/AuthAndOnboarding.tsx
 * - Note: Respects prefers-reduced-motion and ambientMotion.ts preference; pauses when hidden.
 */
import React, { useEffect, useRef } from 'react';
import { AMBIENT_MOTION_EVENT, getAmbientMotionEnabled } from '../utils/ambientMotion';
import {
  createAmbientParticles,
  stepAmbientParticles,
  type AmbientParticle,
  type PointerVec2,
  type PointerVelocity,
} from '../utils/pointerMotion';
import { subscribeTouchPointer } from '../utils/touchPointer';

interface WelcomeAmbientCanvasProps {
  /** Number of multi-layer winter snow particles (auto-scaled on mobile) */
  particleCount?: number;
}

function hexToRgbTuple(color: string, fallback: [number, number, number]): [number, number, number] {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return fallback;
}

function rgbStr(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

/**
 * Pre-renders a natural, soft-edged organic snowflake cluster (zero geometric star clipart).
 * Built from subtly offset feathered puffs so every tumbling flake feels like real snow in camera focus.
 */
function buildOrganicFlakeSprite(
  coreRgb: [number, number, number],
  rimRgb: [number, number, number],
  lobes: ReadonlyArray<{ dx: number; dy: number; r: number; a: number }>
): HTMLCanvasElement {
  const size = 40;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  for (let i = 0; i < lobes.length; i += 1) {
    const lobe = lobes[i];
    const cx = half + lobe.dx;
    const cy = half + lobe.dy;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, lobe.r);
    grad.addColorStop(0, rgbStr(coreRgb, lobe.a));
    grad.addColorStop(0.45, rgbStr(coreRgb, lobe.a * 0.62));
    grad.addColorStop(0.76, rgbStr(rimRgb, lobe.a * 0.2));
    grad.addColorStop(1, rgbStr(rimRgb, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, lobe.r, 0, Math.PI * 2);
    ctx.fill();
  }

  return off;
}

/** Pre-renders a tiny crisp distant background snow speck. */
function buildFarSpeckSprite(
  coreRgb: [number, number, number],
  outerRgb: [number, number, number]
): HTMLCanvasElement {
  const size = 20;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, rgbStr(coreRgb, 0.95));
  grad.addColorStop(0.38, rgbStr(coreRgb, 0.64));
  grad.addColorStop(0.74, rgbStr(outerRgb, 0.16));
  grad.addColorStop(1, rgbStr(outerRgb, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return off;
}

/** Pre-renders a dreamy, out-of-focus foreground snow bokeh puff (film depth of field). */
function buildBokehSnowSprite(
  coreRgb: [number, number, number],
  outerRgb: [number, number, number]
): HTMLCanvasElement {
  const size = 64;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, rgbStr(coreRgb, 0.62));
  grad.addColorStop(0.35, rgbStr(coreRgb, 0.34));
  grad.addColorStop(0.68, rgbStr(outerRgb, 0.11));
  grad.addColorStop(1, rgbStr(outerRgb, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return off;
}

/** Pre-renders a crisp micro diamond-dust ice glint pinpoint. */
function buildDiamondDustSprite(
  coreRgb: [number, number, number],
  glintRgb: [number, number, number]
): HTMLCanvasElement {
  const size = 28;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  // Soft pinpoint cold glow
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.72);
  grad.addColorStop(0, rgbStr(coreRgb, 1));
  grad.addColorStop(0.28, rgbStr(glintRgb, 0.55));
  grad.addColorStop(1, rgbStr(glintRgb, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Ultra-delicate micro-specular cross (sub-pixel thin so it reads as cold ice dust, not a star)
  ctx.strokeStyle = rgbStr(coreRgb, 0.65);
  ctx.lineWidth = 0.85;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(half - 5.5, half);
  ctx.lineTo(half + 5.5, half);
  ctx.moveTo(half, half - 5.5);
  ctx.lineTo(half, half + 5.5);
  ctx.stroke();

  return off;
}

/**
 * Cinematic depth-of-field winter snowfall canvas:
 * - Far pinpoint snow specks drifting gently in the distance
 * - Soft-edged natural organic mid-ground snowflakes riding a diagonal winter breeze
 * - Subtle asynchronous diamond-dust ice motes catching cold light
 * - Dreamy out-of-focus foreground snow bokeh puffs
 * - Invisible cursor & single-finger winter air-wake (zero cursor glow blob or drawn trail)
 */
export const WelcomeAmbientCanvas: React.FC<WelcomeAmbientCanvasProps> = ({
  particleCount = 112,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resolveVisuals = () => {
      const style = getComputedStyle(document.documentElement);
      const isDark = document.documentElement.classList.contains('dark');
      const inkRgb = hexToRgbTuple(
        style.getPropertyValue('--accent-ink'),
        isDark ? [152, 204, 245] : [45, 102, 150]
      );
      const accentRgb = hexToRgbTuple(
        style.getPropertyValue('--accent'),
        isDark ? [146, 198, 240] : [176, 214, 242]
      );

      // Dark mode: pure moonlit winter white; Light mode: crisp cool glacier-slate so snow reads naturally on pale skies
      const flakeCoreRgb: [number, number, number] = isDark
        ? [244, 249, 255]
        : [
            Math.round(inkRgb[0] * 0.44 + 148 * 0.56),
            Math.round(inkRgb[1] * 0.44 + 180 * 0.56),
            Math.round(inkRgb[2] * 0.44 + 210 * 0.56),
          ];

      const flakeRimRgb: [number, number, number] = isDark
        ? [194, 224, 250]
        : [
            Math.round(accentRgb[0] * 0.72 + 120 * 0.28),
            Math.round(accentRgb[1] * 0.72 + 165 * 0.28),
            Math.round(accentRgb[2] * 0.72 + 205 * 0.28),
          ];

      const bokehCoreRgb: [number, number, number] = isDark
        ? [232, 244, 255]
        : [
            Math.round(inkRgb[0] * 0.26 + 188 * 0.74),
            Math.round(inkRgb[1] * 0.26 + 212 * 0.74),
            Math.round(inkRgb[2] * 0.26 + 234 * 0.74),
          ];

      const dustCoreRgb: [number, number, number] = isDark
        ? [255, 255, 255]
        : [
            Math.round(inkRgb[0] * 0.62 + 125 * 0.38),
            Math.round(inkRgb[1] * 0.62 + 170 * 0.38),
            Math.round(inkRgb[2] * 0.62 + 212 * 0.38),
          ];

      return {
        isDark,
        farSprite: buildFarSpeckSprite(flakeCoreRgb, flakeRimRgb),
        flakeASprite: buildOrganicFlakeSprite(flakeCoreRgb, flakeRimRgb, [
          { dx: -2.1, dy: -1.4, r: 10.5, a: 0.88 },
          { dx: 2.6, dy: 0.8, r: 9.2, a: 0.82 },
          { dx: -0.6, dy: 2.8, r: 8.6, a: 0.74 },
        ]),
        flakeBSprite: buildOrganicFlakeSprite(flakeCoreRgb, flakeRimRgb, [
          { dx: 1.8, dy: -2.0, r: 9.8, a: 0.86 },
          { dx: -2.4, dy: 1.2, r: 9.4, a: 0.8 },
          { dx: 1.6, dy: 2.4, r: 7.8, a: 0.7 },
        ]),
        bokehSprite: buildBokehSnowSprite(bokehCoreRgb, flakeRimRgb),
        dustSprite: buildDiamondDustSprite(dustCoreRgb, accentRgb),
      };
    };

    let ambientEnabled = getAmbientMotionEnabled();
    // Lazy-allocated: in low-GPU mode we do NOT allocate 5 offscreen sprite canvases or 112 particles at all.
    let visuals: ReturnType<typeof resolveVisuals> | null = null;
    const themeObs = new MutationObserver(() => {
      if (reducedMotion || !ambientEnabled) return;
      visuals = resolveVisuals();
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    });

    const getTargetCount = (w: number) => (w < 640 ? Math.min(54, particleCount) : particleCount);
    let particles: AmbientParticle[] = [];

    const resize = () => {
      if (reducedMotion || !ambientEnabled) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width || window.innerWidth));
      height = Math.max(1, Math.round(rect.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const nextCount = getTargetCount(width);
      if (particles.length !== nextCount) {
        particles = createAmbientParticles(nextCount, width, height);
      }
    };
    if (ambientEnabled && !reducedMotion) {
      visuals = resolveVisuals();
      resize();
    }

    const pointerTarget: PointerVec2 = { x: width * 0.5, y: height * 0.5, active: false };
    const pointerSmooth: PointerVec2 = { x: width * 0.5, y: height * 0.5, active: false };
    const pointerVel: PointerVelocity = { vx: 0, vy: 0 };
    let lastPointerTime = performance.now();

    const feedPointerCoords = (clientX: number, clientY: number) => {
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastPointerTime) / 1000);
      lastPointerTime = now;

      if (pointerTarget.active) {
        const instVx = (clientX - pointerTarget.x) / dt;
        const instVy = (clientY - pointerTarget.y) / dt;
        pointerVel.vx = pointerVel.vx * 0.55 + instVx * 0.45;
        pointerVel.vy = pointerVel.vy * 0.55 + instVy * 0.45;
      } else {
        pointerSmooth.x = clientX;
        pointerSmooth.y = clientY;
        pointerVel.vx = 0;
        pointerVel.vy = 0;
      }

      pointerTarget.x = clientX;
      pointerTarget.y = clientY;
      pointerTarget.active = true;
      pointerSmooth.active = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || !ambientEnabled || e.pointerType === 'touch') return;
      feedPointerCoords(e.clientX, e.clientY);
    };

    const onPointerLeave = () => {
      pointerTarget.active = false;
      pointerSmooth.active = false;
      pointerVel.vx = 0;
      pointerVel.vy = 0;
    };

    const unsubscribeTouch = subscribeTouchPointer((ev) => {
      if (reducedMotion || !ambientEnabled) return;
      if (ev.active) {
        feedPointerCoords(ev.x, ev.y);
      } else {
        onPointerLeave();
      }
    });

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('orientationchange', resize, { passive: true });
    window.visualViewport?.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const drawFrame = (now: number, advancePhysics: boolean) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      const elapsedSec = (now - startTime) / 1000;
      lastTime = now;

      if (advancePhysics) {
        const follow = Math.min(1, dt * 11);
        pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * follow;
        pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * follow;
        stepAmbientParticles(
          particles,
          width,
          height,
          pointerSmooth,
          dt,
          175,
          elapsedSec,
          pointerVel
        );
        const velDecay = Math.exp(-dt * 10);
        pointerVel.vx *= velDecay;
        pointerVel.vy *= velDecay;
      }

      ctx.clearRect(0, 0, width, height);
      if (!visuals) return;
      const { isDark, farSprite, flakeASprite, flakeBSprite, bokehSprite, dustSprite } = visuals;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (p.kind === 'far') {
          const twinkle = 0.84 + 0.16 * Math.sin(p.glintPhase);
          const alpha = Math.min(0.86, p.baseAlpha * twinkle + p.glow * 0.32);
          const drawR = (p.baseRadius + p.glow * 0.6) * 2.15;
          ctx.globalAlpha = alpha * (isDark ? 0.88 : 0.74);
          ctx.drawImage(farSprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
        } else if (p.kind === 'bokeh') {
          const alpha = Math.min(0.42, p.baseAlpha + p.glow * 0.12);
          const drawR = (p.baseRadius + p.glow * 1.1) * 2.1;
          ctx.globalAlpha = alpha * (isDark ? 0.82 : 0.68);
          ctx.drawImage(bokehSprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
        } else if (p.kind === 'dust') {
          // Subtle intermittent diamond-dust glint (only a few tiny motes catch light at once)
          const pulse = Math.pow(Math.max(0, Math.sin(p.glintPhase * 0.85)), 5);
          const alpha = Math.min(0.95, p.baseAlpha * (0.28 + pulse * 1.35) + p.glow * 0.52);
          const drawR = (p.baseRadius * (2.6 + pulse * 1.9) + p.glow * 1.4);
          ctx.globalAlpha = alpha * (isDark ? 0.92 : 0.72);
          ctx.drawImage(dustSprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
        } else {
          const sprite = p.kind === 'flakeA' ? flakeASprite : flakeBSprite;
          const twinkle = 0.86 + 0.14 * Math.sin(p.glintPhase);
          const alpha = Math.min(0.92, p.baseAlpha * twinkle + p.glow * 0.36);
          const drawR = (p.baseRadius + p.glow * 0.9) * 2.15;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = alpha * (isDark ? 0.92 : 0.78);
          ctx.drawImage(sprite, -drawR, -drawR, drawR * 2, drawR * 2);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      if (!ambientEnabled || reducedMotion) {
        rafId = 0;
        return;
      }
      if (!document.hidden) {
        drawFrame(now, true);
      } else {
        lastTime = now;
      }
      rafId = window.requestAnimationFrame(loop);
    };

    const syncLoopMode = () => {
      ambientEnabled = getAmbientMotionEnabled();
      if (reducedMotion || !ambientEnabled) {
        // True 0% idle GPU/VRAM/RAM in low-GPU mode: stop RAF, free sprite canvases & particles,
        // hide the full-screen canvas, and shrink its backing bitmap to 1x1.
        stopLoop();
        onPointerLeave();
        visuals = null;
        particles = [];
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.width = 1;
        canvas.height = 1;
        canvas.style.display = 'none';
      } else {
        canvas.style.display = '';
        visuals = resolveVisuals();
        resize();
        if (!rafId) {
          lastTime = performance.now();
          rafId = window.requestAnimationFrame(loop);
        }
      }
    };

    window.addEventListener(AMBIENT_MOTION_EVENT, syncLoopMode);
    syncLoopMode();

    return () => {
      stopLoop();
      window.removeEventListener(AMBIENT_MOTION_EVENT, syncLoopMode);
      themeObs.disconnect();
      unsubscribeTouch();
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
    };
  }, [particleCount]);

  return (
    <canvas
      ref={canvasRef}
      data-welcome-particles="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 w-full h-full min-h-[100lvh] z-0"
    />
  );
};
