/**
 * @file src/components/BrahmaSunIcon.tsx
 * Animated SVG sun emblem used for Brahma Muhurat badges across Naam Jap and Dashboard.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/ConsistencyTab.tsx, src/components/NaamJapTab.tsx
 * - Note: Relies on GPU keyframes bm-sun-spin / bm-sun-pulse / bm-sun-core-glow in src/index.css.
 */
import React, { useId } from 'react';

export type BrahmaSunSize = 'xs' | 'sm' | 'md';

interface BrahmaSunIconProps {
  size?: BrahmaSunSize;
  /** When false (e.g., unanswered/missed state), renders calmer muted rays without pulsing halo */
  lit?: boolean;
  title?: string;
  className?: string;
}

const SIZE_PX: Record<BrahmaSunSize, number> = {
  xs: 13,
  sm: 16,
  md: 22,
};

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

export const BrahmaSunIcon: React.FC<BrahmaSunIconProps> = React.memo(({
  size = 'sm',
  lit = true,
  title,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const coreGradId = `bm-sun-core-${uid}`;
  const haloGradId = `bm-sun-halo-${uid}`;
  const px = SIZE_PX[size];
  const pulseDetails = lit && size === 'md';

  return (
    <span
      title={title}
      aria-hidden="true"
      style={{ width: px, height: px }}
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible"
      >
        <defs>
          <radialGradient id={coreGradId} cx="42%" cy="38%" r="62%">
            <stop offset="0%" stopColor={lit ? '#FFF6C8' : '#E8D8BE'} />
            <stop offset="52%" stopColor={lit ? '#F5AE3B' : '#C9B190'} />
            <stop offset="100%" stopColor={lit ? '#D46E17' : '#9E8A72'} />
          </radialGradient>
          {lit && (
            <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F7B733" stopOpacity="0.58" />
              <stop offset="65%" stopColor="#E68A1E" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#E68A1E" stopOpacity="0" />
            </radialGradient>
          )}
        </defs>

        {/* Soft golden aura (breathes on hero md size, static lightweight glow on small calendar cells) */}
        {lit && (
          <circle
            cx="14"
            cy="14"
            r="13.5"
            fill={`url(#${haloGradId})`}
            className={pulseDetails ? 'bm-sun-halo' : undefined}
          />
        )}

        {/* Slowly rotating sculpted rays radiating outward */}
        <g className={lit ? 'bm-sun-rays' : undefined}>
          {RAY_ANGLES.map((angle, idx) => {
            const isCardinal = idx % 2 === 0;
            const yOuter = isCardinal ? 1.4 : 2.8;
            const yInner = 6.3;
            return (
              <line
                key={angle}
                x1="14"
                y1={yOuter}
                x2="14"
                y2={yInner}
                stroke={lit ? (isCardinal ? '#E5881E' : '#F3AF3D') : '#A89784'}
                strokeWidth={isCardinal ? 2.1 : 1.75}
                strokeLinecap="round"
                transform={`rotate(${angle} 14 14)`}
              />
            );
          })}
        </g>

        {/* Warm luminous sun disc */}
        <circle
          cx="14"
          cy="14"
          r="5.6"
          fill={`url(#${coreGradId})`}
          className={pulseDetails ? 'bm-sun-core' : undefined}
        />
      </svg>
    </span>
  );
});

BrahmaSunIcon.displayName = 'BrahmaSunIcon';
