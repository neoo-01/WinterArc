import React, { useCallback, useEffect, useRef } from 'react';
import { hasAmbientMotionChoice } from '../utils/ambientMotion';
import {
  computeTiltTransform,
  getCalibratedTiltMaxDeg,
  type TiltCardSize,
} from '../utils/pointerMotion';
import { isPointInsideRect, subscribeTouchPointer } from '../utils/touchPointer';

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
  /** Optional sheen tint color (defaults to theme --accent) */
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
 * Reusable Apple-style interactive 3D tilt + precision border-light & soft glass sheen surface.
 *
 * Key architectural guarantees:
 * - The OUTER wrapper never transforms, so `getBoundingClientRect()` stays 100% stable
 *   near both the top and bottom edges (zero edge jitter or clipped bottom hover).
 * - Precision 1px edge highlight traces the card rim closest to the pointer without muddy fog.
 * - Supports both desktop mouse pointers and single-finger mobile touch-as-hover glides.
 */
export const InteractiveTiltCard: React.FC<InteractiveTiltCardProps> = ({
  size = 'compact',
  as = 'div',
  wrapperClassName = 'w-full',
  className = '',
  style,
  disabled = false,
  sheenColor = 'var(--accent)',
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
  const rimRef = useRef<HTMLDivElement | null>(null);
  const touchHoveringRef = useRef(false);

  const maxDeg = getCalibratedTiltMaxDeg(size);
  const sheenSize = size === 'large' ? 320 : size === 'medium' ? 260 : 210;
  const sheenStrength = size === 'large' ? '10%' : size === 'medium' ? '12%' : '14%';

  const applyTiltAtClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled || isTiltSuppressed()) return;
      const wrapper = wrapperRef.current;
      const surface = surfaceRef.current;
      const sheen = sheenRef.current;
      const frostVeil = frostVeilRef.current;
      const rim = rimRef.current;
      if (!wrapper || !surface) return;

      // Measure the FIXED outer wrapper so top & bottom edges behave symmetrically
      const rect = wrapper.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
      const tilt = computeTiltTransform(nx, ny, maxDeg);

      surface.style.transition = 'transform 110ms ease-out, border-color 220ms ease';
      surface.style.transform = `perspective(1200px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translate3d(0, -1px, 0)`;
      if (frostOnHover) {
        surface.setAttribute('data-frost-active', 'true');
      }

      if (sheen) {
        sheen.style.opacity = '1';
        sheen.style.background = frostOnHover
          ? `radial-gradient(${sheenSize + 30}px circle at ${tilt.spotX}% ${tilt.spotY}%, rgba(236, 248, 255, 0.22) 0%, color-mix(in srgb, ${sheenColor} 20%, transparent) 38%, transparent 72%)`
          : `radial-gradient(${sheenSize}px circle at ${tilt.spotX}% ${tilt.spotY}%, color-mix(in srgb, ${sheenColor} ${sheenStrength}, white 6%), transparent 68%)`;
      }
      if (frostVeil && frostOnHover) {
        const frostMask = `radial-gradient(235px circle at ${tilt.spotX}% ${tilt.spotY}%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.5) 46%, transparent 78%)`;
        frostVeil.style.opacity = '1';
        frostVeil.style.webkitMaskImage = frostMask;
        frostVeil.style.maskImage = frostMask;
      }
      if (rim) {
        rim.style.opacity = '1';
        rim.style.background = frostOnHover
          ? `radial-gradient(260px circle at ${tilt.spotX}% ${tilt.spotY}%, rgba(255, 255, 255, 0.92) 0%, color-mix(in srgb, ${sheenColor} 82%, white 18%) 38%, transparent 70%)`
          : `radial-gradient(240px circle at ${tilt.spotX}% ${tilt.spotY}%, color-mix(in srgb, ${sheenColor} 72%, white 28%), transparent 65%)`;
      }
    },
    [disabled, frostOnHover, maxDeg, sheenColor, sheenSize, sheenStrength]
  );

  const resetTilt = useCallback(() => {
    const surface = surfaceRef.current;
    const sheen = sheenRef.current;
    const frostVeil = frostVeilRef.current;
    const rim = rimRef.current;
    if (surface) {
      surface.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), border-color 260ms ease';
      surface.style.transform =
        'perspective(1200px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
      surface.removeAttribute('data-frost-active');
    }
    if (sheen) sheen.style.opacity = '0';
    if (frostVeil) frostVeil.style.opacity = '0';
    if (rim) rim.style.opacity = '0';
  }, []);

  useEffect(() => {
    if (disabled) return;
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
  }, [applyTiltAtClientPoint, disabled, resetTilt]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    applyTiltAtClientPoint(e.clientX, e.clientY);
  };

  const handlePointerLeave = () => {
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
    style: {
      ...style,
      willChange: 'transform',
    },
    className: `relative ${overflowVisible ? 'overflow-visible' : 'overflow-hidden'} ${className}`,
  };

  const sheenOverlay = (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
    >
      <div
        ref={sheenRef}
        style={{ opacity: 0, transition: 'opacity 300ms ease' }}
        className="absolute inset-0"
      />
      {frostOnHover && (
        <div
          ref={frostVeilRef}
          style={{ opacity: 0, transition: 'opacity 360ms ease' }}
          className="wa-frost-condensation absolute inset-0 rounded-[inherit]"
        />
      )}
      <div
        ref={rimRef}
        style={{
          opacity: 0,
          transition: 'opacity 240ms ease',
          padding: '1px',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
        }}
        className="absolute inset-0 rounded-[inherit]"
      />
    </div>
  );

  return (
    <div
      ref={wrapperRef}
      data-tilt-wrapper={size}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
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
          {sheenOverlay}
          {children}
        </form>
      ) : (
        <div
          ref={(node) => {
            surfaceRef.current = node;
          }}
          {...sharedSurfaceProps}
        >
          {sheenOverlay}
          {children}
        </div>
      )}
    </div>
  );
};
