/**
 * @file src/components/InteractiveTiltCard.tsx
 * Shared interactive 3D-tilt / spotlight surface card driven by pointerMotion.ts physics.
 *
 * Links:
 * - Imports: src/utils/ambientMotion.ts, src/utils/pointerMotion.ts, src/utils/touchPointer.ts
 * - Imported by: src/components/AmbientMotionOptInModal.tsx, src/components/AuthAndOnboarding.tsx, src/components/FoodTab.tsx, src/components/NaamSelectionModal.tsx, src/components/PWAInstallButton.tsx, src/components/SettingsModal.tsx, src/components/TabSetupModal.tsx (+4 more)
 * - Note: High fan-in shared wrapper (12 importers). Automatically respects prefers-reduced-motion and ambient motion toggles (low-GPU mode strips overlays, listeners, and compositor hints).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AMBIENT_MOTION_EVENT, hasAmbientMotionChoice } from '../utils/ambientMotion';
import {
  computeEdgeSafeTiltScale,
  computeTiltTransform,
  getCalibratedTiltMaxDeg,
  type TiltCardSize,
} from '../utils/pointerMotion';
import { isPointInsideRect, subscribeTouchPointer } from '../utils/touchPointer';

const TILT_PERSPECTIVE_PX = 1600;

export interface InteractiveTiltCardProps {
  /** Calibrates tilt strength by footprint: compact (4.4°), medium (2.2°), large (1.35°) */
  size?: TiltCardSize;
  /** Render the inner surface as a div or form */
  as?: 'div' | 'form';
  /** Classes applied to the fixed, non-tilted outer pointer wrapper (width/max-width) */
  wrapperClassName?: string;
  /** Classes applied to the tilted inner surface card */
  className?: string;
  /** Inline style applied to the inner surface card */
  style?: React.CSSProperties;
  /** Disable tilt explicitly (also auto-disabled on reduced motion and explicit Low-GPU mode) */
  disabled?: boolean;
  /** Optional sheen tint color override (defaults to user's --ui-glow hover glow color) */
  sheenColor?: string;
  /** Reveal an interactive chilled/frozen glass condensation veil & icy rim around the cursor or single finger */
  frostOnHover?: boolean;
  /** Allow outer decorative accents to extend past card bounds while keeping sheen clipped */
  overflowVisible?: boolean;
  role?: React.AriaRole;
  'aria-modal'?: boolean | 'true' | 'false';
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  noValidate?: boolean;
  onSubmit?: React.FormEventHandler<HTMLFormElement>;
  onClick?: React.MouseEventHandler<HTMLElement>;
  children: React.ReactNode;
}

function isTiltSuppressed(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  // Only suppress tilt if the user has explicitly turned ambient motion off
  if (
    document.documentElement.dataset.ambientMotion === 'off' &&
    hasAmbientMotionChoice()
  ) {
    return true;
  }
  return false;
}

/**
 * Reusable Apple-style interactive 3D tilt + seamless ambient glass sheen surface.
 *
 * Key architectural guarantees:
 * - The OUTER wrapper never transforms, so `getBoundingClientRect()` stays 100% stable.
 * - Minimal perspective-compensation scale (`computeEdgeSafeTiltScale`) keeps receding edges
 *   (especially the bottom edge under negative rotateX) anchored flush with the wrapper so
 *   hover never drops out at the bottom edge.
 * - Soft top-layer specular sheen blends seamlessly to all edges without any harsh 1px inner
 *   mask seam line; the card's native border gently illuminates via `data-tilt-active`.
 * - Supports both desktop mouse pointers and single-finger mobile touch-as-hover glides.
 */
export const InteractiveTiltCard: React.FC<InteractiveTiltCardProps> = ({
  size = 'compact',
  as = 'div',
  wrapperClassName = 'w-full',
  className = '',
  style,
  disabled = false,
  sheenColor,
  frostOnHover = false,
  overflowVisible = false,
  role,
  'aria-modal': ariaModal,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  noValidate,
  onSubmit,
  onClick,
  children,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const frostVeilRef = useRef<HTMLDivElement | null>(null);
  const touchHoveringRef = useRef(false);
  // Reactive mirror of low-GPU / reduced-motion state so toggling animations off immediately
  // frees touch subscriptions, inline transforms, and frost/sheen overlay DOM layers.
  const [tiltSuppressed, setTiltSuppressed] = useState<boolean>(() => isTiltSuppressed());

  const usesUiGlow = !sheenColor && !frostOnHover;
  const resolvedSheenColor = sheenColor ?? (frostOnHover ? 'var(--accent)' : 'var(--ui-glow)');
  const maxDeg = getCalibratedTiltMaxDeg(size);
  const sheenSize = size === 'large' ? 360 : size === 'medium' ? 300 : 250;
  const sheenCoreStrength = size === 'large' ? '14%' : size === 'medium' ? '16%' : '18%';
  const sheenMidStrength = size === 'large' ? '5%' : size === 'medium' ? '6%' : '7%';

  const applyTiltAtClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled || isTiltSuppressed()) return;
      const wrapper = wrapperRef.current;
      const surface = surfaceRef.current;
      const sheen = sheenRef.current;
      const frostVeil = frostVeilRef.current;
      if (!wrapper || !surface) return;

      // Measure the FIXED outer wrapper so top & bottom edges behave symmetrically
      const rect = wrapper.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
      const tilt = computeTiltTransform(nx, ny, maxDeg);
      const edgeScale = computeEdgeSafeTiltScale(
        rect.width,
        rect.height,
        tilt.rotateX,
        tilt.rotateY,
        TILT_PERSPECTIVE_PX
      );

      // Promote compositor layer only while actively tilted, never permanently at rest.
      surface.style.willChange = 'transform';
      surface.style.transition = 'transform 110ms ease-out, border-color 220ms ease';
      surface.style.transform = `perspective(${TILT_PERSPECTIVE_PX}px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale3d(${edgeScale}, ${edgeScale}, 1)`;
      surface.setAttribute('data-tilt-active', 'true');
      if (frostOnHover) {
        surface.setAttribute('data-frost-active', 'true');
      }

      if (sheen) {
        const uiGlowDisabled =
          usesUiGlow && document.documentElement.dataset.uiGlow === 'off';
        sheen.style.opacity = uiGlowDisabled ? '0' : '1';
        sheen.style.background = frostOnHover
          ? `radial-gradient(${sheenSize + 36}px circle at ${tilt.spotX}% ${tilt.spotY}%, rgba(236, 248, 255, 0.16) 0%, color-mix(in srgb, ${resolvedSheenColor} 14%, transparent) 38%, transparent 72%)`
          : `radial-gradient(${sheenSize}px circle at ${tilt.spotX}% ${tilt.spotY}%, color-mix(in srgb, ${resolvedSheenColor} ${sheenCoreStrength}, transparent) 0%, color-mix(in srgb, ${resolvedSheenColor} ${sheenMidStrength}, transparent) 38%, transparent 72%)`;
      }
      if (frostVeil && frostOnHover) {
        const frostMask = `radial-gradient(245px circle at ${tilt.spotX}% ${tilt.spotY}%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.45) 46%, transparent 78%)`;
        frostVeil.style.opacity = '1';
        frostVeil.style.webkitMaskImage = frostMask;
        frostVeil.style.maskImage = frostMask;
      }
    },
    [
      disabled,
      frostOnHover,
      maxDeg,
      resolvedSheenColor,
      sheenCoreStrength,
      sheenMidStrength,
      sheenSize,
      usesUiGlow,
    ]
  );

  const resetTilt = useCallback((instant = false) => {
    const surface = surfaceRef.current;
    const sheen = sheenRef.current;
    const frostVeil = frostVeilRef.current;
    if (surface) {
      if (instant) {
        // Low-GPU / suppressed mode: strip all inline transform & compositor hints cleanly.
        surface.style.transition = '';
        surface.style.transform = '';
        surface.style.willChange = '';
      } else {
        surface.style.transition = 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), border-color 260ms ease';
        surface.style.transform = `perspective(${TILT_PERSPECTIVE_PX}px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`;
        surface.style.willChange = '';
      }
      surface.removeAttribute('data-tilt-active');
      surface.removeAttribute('data-frost-active');
    }
    if (sheen) sheen.style.opacity = '0';
    if (frostVeil) frostVeil.style.opacity = '0';
  }, []);

  // Stay synced with the ambient motion toggle (AMBIENT_MOTION_EVENT) and OS reduced-motion setting.
  useEffect(() => {
    const sync = () => {
      const next = isTiltSuppressed();
      setTiltSuppressed(next);
      if (next) {
        touchHoveringRef.current = false;
        resetTilt(true);
      }
    };
    sync();
    window.addEventListener(AMBIENT_MOTION_EVENT, sync);
    const mq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    mq?.addEventListener?.('change', sync);
    return () => {
      window.removeEventListener(AMBIENT_MOTION_EVENT, sync);
      mq?.removeEventListener?.('change', sync);
    };
  }, [resetTilt]);

  useEffect(() => {
    if (disabled || tiltSuppressed) return;
    return subscribeTouchPointer((ev) => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      if (ev.active && !isTiltSuppressed()) {
        const rect = wrapper.getBoundingClientRect();
        if (isPointInsideRect(ev.x, ev.y, rect)) {
          touchHoveringRef.current = true;
          applyTiltAtClientPoint(ev.x, ev.y);
          return;
        }
      }
      if (touchHoveringRef.current) {
        touchHoveringRef.current = false;
        resetTilt();
      }
    });
  }, [applyTiltAtClientPoint, disabled, resetTilt, tiltSuppressed]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || tiltSuppressed || e.pointerType === 'touch') return;
    applyTiltAtClientPoint(e.clientX, e.clientY);
  };

  const handlePointerLeave = () => {
    if (tiltSuppressed) return;
    touchHoveringRef.current = false;
    resetTilt();
  };

  const sharedSurfaceProps = {
    'data-tilt-card': size,
    role,
    'aria-modal': ariaModal,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    onClick,
    // Do NOT set permanent `willChange: 'transform'` / `backfaceVisibility: 'hidden'` on every card;
    // allocating dozens of idle compositor layers burns GPU VRAM/bandwidth even when nothing moves.
    style: {
      ...style,
    },
    className: `relative ${overflowVisible ? 'overflow-visible' : 'overflow-hidden'} ${className}`,
  };

  const frostBackgroundLayer =
    frostOnHover && !tiltSuppressed ? (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
      >
        <div
          ref={frostVeilRef}
          style={{ opacity: 0, transition: 'opacity 360ms ease' }}
          className="wa-frost-condensation absolute inset-0 rounded-[inherit]"
        />
      </div>
    ) : null;

  const sheenOverlay = !tiltSuppressed ? (
    <div
      aria-hidden="true"
      data-tilt-sheen={usesUiGlow ? 'ui-glow' : 'custom'}
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-20"
    >
      <div
        ref={sheenRef}
        style={{ opacity: 0, transition: 'opacity 280ms ease' }}
        className="absolute inset-0"
      />
    </div>
  ) : null;

  return (
    <div
      ref={wrapperRef}
      data-tilt-wrapper={size}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className={wrapperClassName}
    >
      {as === 'form' ? (
        <form
          ref={(node) => {
            surfaceRef.current = node;
          }}
          noValidate={noValidate}
          onSubmit={onSubmit}
          {...sharedSurfaceProps}
        >
          {frostBackgroundLayer}
          {children}
          {sheenOverlay}
        </form>
      ) : (
        <div
          ref={(node) => {
            surfaceRef.current = node;
          }}
          {...sharedSurfaceProps}
        >
          {frostBackgroundLayer}
          {children}
          {sheenOverlay}
        </div>
      )}
    </div>
  );
};
