import React, { useEffect, useRef } from 'react';
import {
  createAmbientParticles,
  stepAmbientParticles,
  type AmbientParticle,
  type PointerVec2,
} from '../utils/pointerMotion';

interface WelcomeAmbientCanvasProps {
  /** Number of ambient light particles (automatically scaled down on narrow viewports) */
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
 * High-DPI, 60–120fps interactive ambient particle field for the Welcome screen.
 * Particles drift softly upward like quiet winter light, gently deflect and
 * illuminate around the mouse pointer, and weave delicate constellation threads
 * right inside the cursor's magnetic halo.
 */
export const WelcomeAmbientCanvas: React.FC<WelcomeAmbientCanvasProps> = ({
  particleCount = 58,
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

    const resolveColors = () => {
      const style = getComputedStyle(document.documentElement);
      const isDark = document.documentElement.classList.contains('dark');
      const inkRgb = hexToRgbTuple(
        style.getPropertyValue('--accent-ink'),
        isDark ? [147, 199, 240] : [37, 95, 144]
      );
      const accentRgb = hexToRgbTuple(
        style.getPropertyValue('--accent'),
        isDark ? [140, 192, 234] : [184, 220, 245]
      );
      return { isDark, inkRgb, accentRgb };
    };

    let palette = resolveColors();
    const themeObs = new MutationObserver(() => {
      palette = resolveColors();
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    });

    const targetCount = width < 640 ? Math.min(30, particleCount) : particleCount;
    let particles: AmbientParticle[] = createAmbientParticles(targetCount, width, height);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const nextCount = width < 640 ? Math.min(30, particleCount) : particleCount;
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
        // Silky spring-lerp for the cursor's light halo
        const follow = Math.min(1, dt * 11);
        pointerSmooth.x += (pointerTarget.x - pointerSmooth.x) * follow;
        pointerSmooth.y += (pointerTarget.y - pointerSmooth.y) * follow;
        stepAmbientParticles(particles, width, height, pointerSmooth, dt, 165);
      }

      ctx.clearRect(0, 0, width, height);
      const { isDark, inkRgb, accentRgb } = palette;
      const [ir, ig, ib] = inkRgb;
      const [ar, ag, ab] = accentRgb;

      // Soft Apple-style radial cursor aura behind the hero canvas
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
        grad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${isDark ? 0.14 : 0.19})`);
        grad.addColorStop(0.45, `rgba(${ir}, ${ig}, ${ib}, ${isDark ? 0.05 : 0.06})`);
        grad.addColorStop(1, `rgba(${ir}, ${ig}, ${ib}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pointerSmooth.x, pointerSmooth.y, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate constellation threads between close illuminated particles & cursor
      const linkDist = 112;
      const linkDistSq = linkDist * linkDist;
      ctx.lineWidth = 0.85;

      for (let i = 0; i < particles.length; i += 1) {
        const a = particles[i];

        if (pointerSmooth.active && a.glow > 0.08) {
          ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${(a.glow * (isDark ? 0.24 : 0.18)).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointerSmooth.x, pointerSmooth.y);
          ctx.stroke();
        }

        for (let j = i + 1; j < particles.length; j += 1) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < linkDistSq) {
            const distAlpha = 1 - Math.sqrt(dSq) / linkDist;
            const boost = Math.max(a.glow, b.glow);
            const alpha = distAlpha * ((isDark ? 0.085 : 0.07) + boost * 0.22);
            if (alpha > 0.015) {
              ctx.strokeStyle = `rgba(${ir}, ${ig}, ${ib}, ${alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }

      // Luminous drifting winter-light particles
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const twinkle = 0.82 + 0.18 * Math.sin(p.phase * 1.3);
        const alpha = Math.min(0.92, (p.baseAlpha * twinkle) + p.glow * 0.52);
        const radius = p.baseRadius + p.glow * 1.45;

        if (p.glow > 0.15) {
          ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${(p.glow * 0.26).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${ir}, ${ig}, ${ib}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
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
