import React, { useRef } from 'react';
import { hasAmbientMotionChoice } from '../utils/ambientMotion';
import {
  computeTiltTransform,
  getCalibratedTiltMaxDeg,
  type TiltCardSize,
} from '../utils/pointerMotion';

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
  /** Disable tilt explicitly (also auto-disabled on touch, reduced motion, and explicit Low-GPU mode) */
  disabled?: boolean;
  /** Optional sheen tint color (defaults to theme --accent) */
  sheenColor?: string;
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
 * Reusable Apple-style interactive 3D tilt + specular cursor sheen surface.
 *
 * Key architectural fix:
 * - The OUTER wrapper never transforms, so `getBoundingClientRect()` stays 100% stable
 *   near both the top and bottom edges (zero edge jitter or clipped bottom hover).
 * - The specular sheen sits on an absolute overlay decoupled from content spacing,
 *   keeping top & bottom padding perfectly symmetrical.
 */
export const InteractiveTiltCard: React.FC<InteractiveTiltCardProps> = ({
  size = 'compact',
  as = 'div',
  wrapperClassName = 'w-full',
  className = '',
  style,
  disabled = false,
  sheenColor = 'var(--accent)',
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

  const maxDeg = getCalibratedTiltMaxDeg(size);
  const sheenSize = size === 'large' ? 420 : size === 'medium' ? 340 : 290;
  const sheenStrength = size === 'large' ? '16%' : size === 'medium' ? '20%' : '24%';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.pointerType === 'touch' || isTiltSuppressed()) return;
    const wrapper = wrapperRef.current;
    const surface = surfaceRef.current;
    const sheen = sheenRef.current;
    if (!wrapper || !surface) return;

    // Measure the FIXED outer wrapper so top & bottom edges behave symmetrically
    const rect = wrapper.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const tilt = computeTiltTransform(nx, ny, maxDeg);

    surface.style.transition = 'transform 110ms ease-out';
    surface.style.transform = `perspective(1200px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translate3d(0, -1px, 0)`;

    if (sheen) {
      sheen.style.opacity = '1';
      sheen.style.background = `radial-gradient(${sheenSize}px circle at ${tilt.spotX}% ${tilt.spotY}%, color-mix(in srgb, ${sheenColor} ${sheenStrength}, white 8%), transparent 68%)`;
    }
  };

  const handlePointerLeave = () => {
    const surface = surfaceRef.current;
    const sheen = sheenRef.current;
    if (surface) {
      surface.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
      surface.style.transform =
        'perspective(1200px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    }
    if (sheen) {
      sheen.style.opacity = '0';
    }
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
    className: `relative overflow-hidden ${className}`,
  };

  const sheenOverlay = (
    <div
      ref={sheenRef}
      aria-hidden="true"
      style={{ opacity: 0, transition: 'opacity 260ms ease' }}
      className="pointer-events-none absolute inset-0 rounded-[inherit] z-0"
    />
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
