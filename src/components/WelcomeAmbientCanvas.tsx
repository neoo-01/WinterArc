import React, { useEffect, useRef } from 'react';
import {
  createAmbientParticles,
  stepAmbientParticles,
  type AmbientParticle,
  type PointerVec2,
} from '../utils/pointerMotion';

interface WelcomeAmbientCanvasProps {
  /** Number of drifting winter snow / bokeh light motes (auto-scaled on mobile) */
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

/**
 * Pre-renders a soft radial bokeh/snow orb onto a tiny offscreen canvas once per theme change.
 * Blitting with `drawImage` is ~30x faster than allocating per-particle radial gradients each frame.
 */
function buildBokehSprite(
  innerRgb: [number, number, number],
  outerRgb: [number, number, number],
  softCore: boolean
): HTMLCanvasElement {
  const size = 48;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return off;

  const [ir, ig, ib] = innerRgb;
  const [or, og, ob] = outerRgb;
  const grad = octx.createRadialGradient(half, half, 0, half, half, half);
  if (softCore) {
    grad.addColorStop(0, `rgba(${ir}, ${ig}, ${ib}, 0.85)`);
    grad.addColorStop(0.45, `rgba(${or}, ${og}, ${ob}, 0.32)`);
    grad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`);
  } else {
    grad.addColorStop(0, `rgba(${ir}, ${ig}, ${ib}, 1)`);
    grad.addColorStop(0.32, `rgba(${ir}, ${ig}, ${ib}, 0.85)`);
    grad.addColorStop(0.6, `rgba(${or}, ${og}, ${ob}, 0.28)`);
    grad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`);
  }
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

/**
 * Pure organic winter snow & soft bokeh dust canvas (zero geometric lines or polygons).
 * Uses pre-rendered offscreen bokeh sprites for ultra-lightweight 60–120fps on desktop and mobile.
 */
export const WelcomeAmbientCanvas: React.FC<WelcomeAmbientCanvasProps> = ({
  particleCount = 60,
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
      const snowRgb: [number, number, number] = isDark ? [242, 247, 255] : [110, 152, 190];
      return {
        isDark,
        inkRgb,
        accentRgb,
        farSprite: buildBokehSprite(snowRgb, accentRgb, true),
        nearSprite: buildBokehSprite(snowRgb, accentRgb, false),
      };
    };

    let visuals = resolveVisuals();
    const themeObs = new MutationObserver(() => {
      visuals = resolveVisuals();
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    });

    const getTargetCount = (w: number) => (w < 640 ? Math.min(28, particleCount) : particleCount);
    let particles: AmbientParticle[] = createAmbientParticles(getTargetCount(width), width, height);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const nextCount = getTargetCount(width);
      if (particles.length !== nextCount) {
        particles = createAmbientParticles(nextCount, width, height);
      }
    };
    resize();

    const pointerTarget: PointerVec2 = { x: width * 0.5, y: height * 0.5, active: false };
    const pointerSmooth: PointerVec2 = { x: width * 0.5, y: height * 0.5, active: false };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointerTarget.x = e.clientX;
      pointerTarget.y = e.clientY;
      if (!pointerTarget.active) {
        pointerSmooth.x = e.clientX;
        pointerSmooth.y = e.clientY;
      }
      pointerTarget.active = true;
      pointerSmooth.active = true;
    };

    const onPointerLeave = () => {
      pointerTarget.active = false;
      pointerSmooth.active = false;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number, advancePhysics: boolean) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (advancePhysics) {
        const follow = Math.min(1, dt * 10);
        pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * follow;
        pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * follow;
        stepAmbientParticles(particles, width, height, pointerSmooth, dt, 175);
      }

      ctx.clearRect(0, 0, width, height);
      const { isDark, inkRgb, accentRgb, farSprite, nearSprite } = visuals;
      const [ir, ig, ib] = inkRgb;
      const [ar, ag, ab] = accentRgb;

      // Single soft atmospheric pointer light wash
      if (pointerSmooth.active) {
        const auraRadius = isDark ? 240 : 210;
        const grad = ctx.createRadialGradient(
          pointerSmooth.x,
          pointerSmooth.y,
          0,
          pointerSmooth.x,
          pointerSmooth.y,
          auraRadius
        );
        grad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${isDark ? 0.13 : 0.2})`);
        grad.addColorStop(0.5, `rgba(${ir}, ${ig}, ${ib}, ${isDark ? 0.04 : 0.05})`);
        grad.addColorStop(1, `rgba(${ir}, ${ig}, ${ib}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pointerSmooth.x, pointerSmooth.y, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ultra-fast pre-rendered winter snow & soft bokeh dust blitting
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const shimmer = 0.8 + 0.2 * Math.sin(p.phase * 1.4);
        const alpha = Math.min(0.92, (p.baseAlpha * shimmer) + p.glow * 0.45);
        const radius = p.baseRadius + p.glow * 1.3;
        const drawR = p.depth < 0.56 ? radius * 2.4 : radius * 2.15;

        ctx.globalAlpha = p.depth < 0.56 ? alpha * (isDark ? 0.72 : 0.62) : alpha;
        ctx.drawImage(
          p.depth < 0.56 ? farSprite : nearSprite,
          p.x - drawR,
          p.y - drawR,
          drawR * 2,
          drawR * 2
        );
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      if (!document.hidden) {
        drawFrame(now, true);
      } else {
        lastTime = now;
      }
      rafId = window.requestAnimationFrame(loop);
    };

    if (reducedMotion) {
      drawFrame(performance.now(), false);
    } else {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      themeObs.disconnect();
      window.removeEventListener('resize', resize);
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
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
};
