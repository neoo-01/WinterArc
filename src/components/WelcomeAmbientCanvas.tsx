import React, { useEffect, useRef } from 'react';
import {
  createAmbientParticles,
  stepAmbientParticles,
  type AmbientParticle,
  type PointerVec2,
  type PointerVelocity,
} from '../utils/pointerMotion';

interface WelcomeAmbientCanvasProps {
  /** Number of multi-layer winter snowflakes (auto-scaled on mobile) */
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
 * Pre-renders a delicate 6-branch dendritic ice crystal onto an offscreen canvas.
 * Drawn once per theme change and blitted with rotation via drawImage for locked 60–120fps.
 */
function buildDendriticSnowflakeSprite(
  strokeRgb: [number, number, number],
  glowRgb: [number, number, number],
  isDark: boolean
): HTMLCanvasElement {
  const size = 64;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  // Soft powdery frost halo behind crystal center
  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.92);
  halo.addColorStop(0, rgbStr(isDark ? [255, 255, 255] : glowRgb, isDark ? 0.45 : 0.34));
  halo.addColorStop(0.45, rgbStr(glowRgb, isDark ? 0.16 : 0.13));
  halo.addColorStop(1, rgbStr(glowRgb, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.translate(half, half);
  ctx.shadowColor = rgbStr(isDark ? [230, 244, 255] : glowRgb, isDark ? 0.65 : 0.45);
  ctx.shadowBlur = 4;
  ctx.strokeStyle = rgbStr(strokeRgb, isDark ? 0.94 : 0.78);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const armLen = half * 0.68;
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    // Primary crystalline spine
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -armLen);
    ctx.stroke();

    // Inner chevron branches
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -armLen * 0.42);
    ctx.lineTo(-armLen * 0.26, -armLen * 0.6);
    ctx.moveTo(0, -armLen * 0.42);
    ctx.lineTo(armLen * 0.26, -armLen * 0.6);

    // Outer delicate chevron branches
    ctx.moveTo(0, -armLen * 0.72);
    ctx.lineTo(-armLen * 0.19, -armLen * 0.87);
    ctx.moveTo(0, -armLen * 0.72);
    ctx.lineTo(armLen * 0.19, -armLen * 0.87);
    ctx.stroke();

    ctx.restore();
  }

  // Luminous snow-powder core
  ctx.shadowBlur = 0;
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.94)';
  ctx.beginPath();
  ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
  ctx.fill();

  return off;
}

/**
 * Pre-renders a second organic snowflake crystal variety (6-petal stellar plate crystal)
 * so falling snowflakes feel genuinely natural rather than cloned stamps.
 */
function buildStarSnowflakeSprite(
  strokeRgb: [number, number, number],
  glowRgb: [number, number, number],
  isDark: boolean
): HTMLCanvasElement {
  const size = 64;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.88);
  halo.addColorStop(0, rgbStr(isDark ? [255, 255, 255] : glowRgb, isDark ? 0.4 : 0.28));
  halo.addColorStop(0.5, rgbStr(glowRgb, isDark ? 0.12 : 0.1));
  halo.addColorStop(1, rgbStr(glowRgb, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.translate(half, half);
  ctx.shadowColor = rgbStr(isDark ? [230, 244, 255] : glowRgb, isDark ? 0.6 : 0.4);
  ctx.shadowBlur = 3.5;
  ctx.strokeStyle = rgbStr(strokeRgb, isDark ? 0.9 : 0.74);
  ctx.fillStyle = rgbStr(isDark ? [255, 255, 255] : strokeRgb, isDark ? 0.34 : 0.22);
  ctx.lineCap = 'round';

  const armLen = half * 0.64;

  // Delicate hexagonal core ring
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * (armLen * 0.35);
    const py = Math.sin(a) * (armLen * 0.35);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 6 fine tapered crystal rays with crystalline tips
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(0, -armLen * 0.3);
    ctx.lineTo(0, -armLen);
    ctx.stroke();

    // Small diamond crystal tip
    ctx.beginPath();
    ctx.moveTo(0, -armLen * 0.64);
    ctx.lineTo(-armLen * 0.15, -armLen * 0.78);
    ctx.moveTo(0, -armLen * 0.64);
    ctx.lineTo(armLen * 0.15, -armLen * 0.78);
    ctx.stroke();
    ctx.restore();
  }

  return off;
}

/** Pre-renders a crisp distant snow flurry grain. */
function buildFlurrySprite(
  coreRgb: [number, number, number],
  outerRgb: [number, number, number]
): HTMLCanvasElement {
  const size = 24;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, rgbStr(coreRgb, 1));
  grad.addColorStop(0.4, rgbStr(coreRgb, 0.75));
  grad.addColorStop(0.72, rgbStr(outerRgb, 0.24));
  grad.addColorStop(1, rgbStr(outerRgb, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return off;
}

/** Pre-renders a soft, dreamy out-of-focus foreground snow bokeh puff. */
function buildSoftSnowBokehSprite(
  coreRgb: [number, number, number],
  outerRgb: [number, number, number]
): HTMLCanvasElement {
  const size = 56;
  const half = size / 2;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, rgbStr(coreRgb, 0.78));
  grad.addColorStop(0.38, rgbStr(outerRgb, 0.36));
  grad.addColorStop(0.72, rgbStr(outerRgb, 0.11));
  grad.addColorStop(1, rgbStr(outerRgb, 0));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return off;
}

/**
 * Realistic multi-layer winter snowfall canvas:
 * - Far drifting snow flurry grains
 * - Mid-depth 6-pointed dendritic & stellar ice crystals that gently tumble on a breathing winter breeze
 * - Foreground soft out-of-focus snow puffs with depth parallax
 * - Interactive cursor air-wake swirl & soft frost glint
 */
export const WelcomeAmbientCanvas: React.FC<WelcomeAmbientCanvasProps> = ({
  particleCount = 96,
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

      // In dark mode: moonlit snow white; in light mode: crisp glacial ice-blue blended with theme ink
      const crystalStrokeRgb: [number, number, number] = isDark
        ? [244, 249, 255]
        : [
            Math.round(inkRgb[0] * 0.55 + 112 * 0.45),
            Math.round(inkRgb[1] * 0.55 + 158 * 0.45),
            Math.round(inkRgb[2] * 0.55 + 196 * 0.45),
          ];

      const flurryCoreRgb: [number, number, number] = isDark
        ? [246, 250, 255]
        : [
            Math.round(inkRgb[0] * 0.48 + 135 * 0.52),
            Math.round(inkRgb[1] * 0.48 + 174 * 0.52),
            Math.round(inkRgb[2] * 0.48 + 208 * 0.52),
          ];

      const bokehCoreRgb: [number, number, number] = isDark
        ? [235, 245, 255]
        : [255, 255, 255];

      return {
        isDark,
        inkRgb,
        accentRgb,
        crystalASprite: buildDendriticSnowflakeSprite(crystalStrokeRgb, accentRgb, isDark),
        crystalBSprite: buildStarSnowflakeSprite(crystalStrokeRgb, accentRgb, isDark),
        flurrySprite: buildFlurrySprite(flurryCoreRgb, accentRgb),
        bokehSprite: buildSoftSnowBokehSprite(bokehCoreRgb, accentRgb),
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

    const getTargetCount = (w: number) => (w < 640 ? Math.min(44, particleCount) : particleCount);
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
    const pointerVel: PointerVelocity = { vx: 0, vy: 0 };
    let lastPointerTime = performance.now();

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastPointerTime) / 1000);
      lastPointerTime = now;

      if (pointerTarget.active) {
        const instVx = (e.clientX - pointerTarget.x) / dt;
        const instVy = (e.clientY - pointerTarget.y) / dt;
        pointerVel.vx = pointerVel.vx * 0.55 + instVx * 0.45;
        pointerVel.vy = pointerVel.vy * 0.55 + instVy * 0.45;
      } else {
        pointerSmooth.x = e.clientX;
        pointerSmooth.y = e.clientY;
        pointerVel.vx = 0;
        pointerVel.vy = 0;
      }

      pointerTarget.x = e.clientX;
      pointerTarget.y = e.clientY;
      pointerTarget.active = true;
      pointerSmooth.active = true;
    };

    const onPointerLeave = () => {
      pointerTarget.active = false;
      pointerSmooth.active = false;
      pointerVel.vx = 0;
      pointerVel.vy = 0;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('blur', onPointerLeave, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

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
          185,
          elapsedSec,
          pointerVel
        );
        // Smoothly damp instantaneous pointer velocity between mousemove events
        const velDecay = Math.exp(-dt * 10);
        pointerVel.vx *= velDecay;
        pointerVel.vy *= velDecay;
      }

      ctx.clearRect(0, 0, width, height);
      const {
        isDark,
        inkRgb,
        accentRgb,
        crystalASprite,
        crystalBSprite,
        flurrySprite,
        bokehSprite,
      } = visuals;

      // Subtle atmospheric frost glow following the pointer
      if (pointerSmooth.active) {
        const auraRadius = isDark ? 250 : 220;
        const grad = ctx.createRadialGradient(
          pointerSmooth.x,
          pointerSmooth.y,
          0,
          pointerSmooth.x,
          pointerSmooth.y,
          auraRadius
        );
        grad.addColorStop(0, rgbStr(accentRgb, isDark ? 0.14 : 0.18));
        grad.addColorStop(0.52, rgbStr(inkRgb, isDark ? 0.04 : 0.045));
        grad.addColorStop(1, rgbStr(inkRgb, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pointerSmooth.x, pointerSmooth.y, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw multi-layer snowfall with pre-rendered rotating crystal & bokeh sprites
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        // Delicate crystalline facet twinkle
        const twinkle = 0.78 + 0.22 * Math.sin(p.glintPhase);
        const alpha = Math.min(0.94, p.baseAlpha * twinkle + p.glow * 0.38);

        if (p.kind === 'flurry') {
          const drawR = (p.baseRadius + p.glow * 0.9) * 2.1;
          ctx.globalAlpha = alpha * (isDark ? 0.9 : 0.78);
          ctx.drawImage(flurrySprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
        } else if (p.kind === 'bokeh') {
          const drawR = (p.baseRadius + p.glow * 1.4) * 2.1;
          ctx.globalAlpha = alpha * (isDark ? 0.78 : 0.72);
          ctx.drawImage(bokehSprite, p.x - drawR, p.y - drawR, drawR * 2, drawR * 2);
        } else {
          const sprite = p.kind === 'crystalA' ? crystalASprite : crystalBSprite;
          const drawR = (p.baseRadius + p.glow * 1.6) * 1.75;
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
