import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { computeMagneticOffset } from '../utils/pointerMotion';

interface FeatureVisualItem {
  id: string;
  title: string;
  tag: string;
  visual: React.ReactNode;
}

/** 1. Animated Dumbbell (Primary gym identity — smooth vertical press rep) */
const AnimatedDumbbellVisual: React.FC = () => (
  <svg viewBox="0 0 64 56" className="w-12 h-11 sm:w-14 sm:h-12 overflow-visible" fill="none" aria-hidden="true">
    {/* Subtle floor anchor shadow that breathes with the lift */}
    <ellipse
      cx="32"
      cy="48"
      rx="16"
      ry="2.6"
      fill="var(--accent-ink)"
      className="wa-dumbbell-shadow"
      style={{ transformOrigin: '32px 48px' }}
    />
    {/* Lifting dumbbell group */}
    <g className="wa-dumbbell-lift" style={{ transformOrigin: '32px 28px' }}>
      {/* Outer plates */}
      <rect x="7" y="19" width="5.5" height="18" rx="2.5" fill="var(--accent)" stroke="var(--accent-ink)" strokeWidth="1.5" />
      <rect x="51.5" y="19" width="5.5" height="18" rx="2.5" fill="var(--accent)" stroke="var(--accent-ink)" strokeWidth="1.5" />
      {/* Inner heavy plates */}
      <rect x="13.5" y="14.5" width="6.5" height="27" rx="2.8" fill="var(--accent)" fillOpacity="0.65" stroke="var(--accent-ink)" strokeWidth="1.6" />
      <rect x="44" y="14.5" width="6.5" height="27" rx="2.8" fill="var(--accent)" fillOpacity="0.65" stroke="var(--accent-ink)" strokeWidth="1.6" />
      {/* Knurled center bar */}
      <rect x="20" y="25.5" width="24" height="5" rx="2.2" fill="var(--surface)" stroke="var(--accent-ink)" strokeWidth="1.6" />
      <line x1="27" y1="26.5" x2="27" y2="29.5" stroke="var(--accent-ink)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="32" y1="26.5" x2="32" y2="29.5" stroke="var(--accent-ink)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="37" y1="26.5" x2="37" y2="29.5" stroke="var(--accent-ink)" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  </svg>
);

/** 2. Animated Flowing Water Bottle (echoes WinterArc's signature live bottle, 100% GPU-composited) */
const AnimatedWaterBottleVisual: React.FC = () => (
  <div className="relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center" aria-hidden="true">
    {/* Clipped liquid interior using native HTML overflow-hidden (zero SVG clipPath main-thread repaint) */}
    <div
      className="absolute overflow-hidden"
      style={{
        left: '31%',
        right: '31%',
        top: '28%',
        bottom: '11%',
        borderRadius: '5px 5px 7px 7px',
      }}
    >
      {/* Back gentle wave */}
      <svg
        viewBox="0 0 96 36"
        preserveAspectRatio="none"
        className="wa-mini-wave-back absolute inset-x-0 bottom-0 w-[200%] h-[78%]"
        style={{ willChange: 'transform' }}
      >
        <path
          d="M0 9 Q12 4 24 9 T48 9 T72 9 T96 9 L96 36 L0 36 Z"
          fill="var(--accent)"
          fillOpacity="0.58"
        />
      </svg>
      {/* Front flowing wave */}
      <svg
        viewBox="0 0 96 36"
        preserveAspectRatio="none"
        className="wa-mini-wave-front absolute inset-x-0 bottom-0 w-[200%] h-[72%]"
        style={{ willChange: 'transform' }}
      >
        <path
          d="M0 11 Q12 16 24 11 T48 11 T72 11 T96 11 L96 36 L0 36 Z"
          fill="var(--accent-ink)"
          fillOpacity="0.34"
        />
      </svg>
      {/* Delicate rising micro-bubbles */}
      <span
        className="wa-mini-bubble absolute bottom-1.5 left-[28%] w-1 h-1 rounded-full bg-[var(--surface)]/85"
        style={{ willChange: 'transform, opacity' }}
      />
      <span
        className="wa-mini-bubble-delay absolute bottom-1 right-[26%] w-[3px] h-[3px] rounded-full bg-[var(--surface)]/75"
        style={{ willChange: 'transform, opacity' }}
      />
    </div>

    {/* Crisp static bottle contour overlay */}
    <svg viewBox="0 0 56 56" className="relative z-10 w-full h-full" fill="none">
      <rect x="22.5" y="5.5" width="11" height="5.5" rx="2" fill="var(--accent)" stroke="var(--accent-ink)" strokeWidth="1.5" />
      <line x1="21.5" y1="12.5" x2="34.5" y2="12.5" stroke="var(--accent-ink)" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M22 12.5 L22 14.5 C22 16.5 16.5 18.5 16.5 23 L16.5 45 C16.5 48.2 19 50.5 22 50.5 L34 50.5 C37 50.5 39.5 48.2 39.5 45 L39.5 23 C39.5 18.5 34 16.5 34 14.5 L34 12.5"
        stroke="var(--accent-ink)"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path d="M20 24 L20 35" stroke="var(--surface)" strokeOpacity="0.78" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  </div>
);

/** 3. Animated Rotating Food Plate (clean top-down macro plate) */
const AnimatedFoodPlateVisual: React.FC = () => (
  <svg viewBox="0 0 56 56" className="w-11 h-11 sm:w-12 sm:h-12" fill="none" aria-hidden="true">
    {/* Outer ceramic rim */}
    <circle cx="28" cy="28" r="20.5" fill="var(--surface)" stroke="var(--accent-ink)" strokeWidth="1.6" />
    <circle cx="28" cy="28" r="15.5" stroke="var(--border)" strokeWidth="1.1" />

    {/* Smoothly rotating macro portions inside the plate */}
    <g className="wa-plate-spin" style={{ transformOrigin: '28px 28px' }}>
      {/* Protein arc */}
      <path
        d="M28 14 A14 14 0 0 1 41.3 23.8 L28 28 Z"
        fill="var(--accent)"
        fillOpacity="0.85"
      />
      {/* Balanced carbs arc */}
      <path
        d="M41.3 23.8 A14 14 0 0 1 24.4 41.5 L28 28 Z"
        fill="#6B7F4E"
        fillOpacity="0.45"
      />
      {/* Micronutrients / greens arc */}
      <path
        d="M24.4 41.5 A14 14 0 0 1 28 14 L28 28 Z"
        fill="var(--accent-ink)"
        fillOpacity="0.22"
      />
      {/* Clean hairline dividers */}
      <line x1="28" y1="28" x2="28" y2="14" stroke="var(--surface)" strokeWidth="1.5" />
      <line x1="28" y1="28" x2="41.3" y2="23.8" stroke="var(--surface)" strokeWidth="1.5" />
      <line x1="28" y1="28" x2="24.4" y2="41.5" stroke="var(--surface)" strokeWidth="1.5" />
      <circle cx="28" cy="28" r="2.6" fill="var(--surface)" stroke="var(--accent-ink)" strokeWidth="1.2" />
    </g>
  </svg>
);

/** 4. Animated Naam Jap Mala Ring (orbiting beads + warm luminous core) */
const AnimatedMalaVisual: React.FC = () => (
  <svg viewBox="0 0 56 56" className="w-11 h-11 sm:w-12 sm:h-12" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="wa-intro-mala-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#E8A85A" stopOpacity="0.42" />
        <stop offset="70%" stopColor="#C2762E" stopOpacity="0.12" />
        <stop offset="100%" stopColor="#C2762E" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Breathing sanctuary glow */}
    <circle cx="28" cy="28" r="21" fill="url(#wa-intro-mala-glow)" className="nj-aura-soft" />

    {/* Slowly orbiting mala beads */}
    <g className="wa-mala-orbit" style={{ transformOrigin: '28px 28px' }}>
      <circle
        cx="28"
        cy="28"
        r="15.5"
        stroke="#C2762E"
        strokeOpacity="0.9"
        strokeWidth="2.4"
        strokeDasharray="1.4 5.1"
        strokeLinecap="round"
      />
      {/* Sumeru crown bead */}
      <circle cx="28" cy="12.5" r="3.2" fill="#D98B32" stroke="var(--surface)" strokeWidth="1.1" />
    </g>

    {/* Center lotus / diya spark */}
    <path
      d="M28 21.5 C30.4 24.8 30.4 28.4 28 31.4 C25.6 28.4 25.6 24.8 28 21.5 Z"
      fill="#D98B32"
      fillOpacity="0.85"
    />
    <circle cx="28" cy="34.2" r="1.4" fill="#D98B32" fillOpacity="0.65" />
  </svg>
);

const FEATURE_VISUALS: FeatureVisualItem[] = [
  {
    id: 'workouts',
    title: 'Workouts',
    tag: 'Splits & PRs',
    visual: <AnimatedDumbbellVisual />,
  },
  {
    id: 'hydration',
    title: 'Hydration',
    tag: 'Live bottle',
    visual: <AnimatedWaterBottleVisual />,
  },
  {
    id: 'nutrition',
    title: 'Nutrition',
    tag: 'Macros & log',
    visual: <AnimatedFoodPlateVisual />,
  },
  {
    id: 'naam-jap',
    title: 'Naam Jap',
    tag: 'Optional mala',
    visual: <AnimatedMalaVisual />,
  },
];

const MagneticVisualTile: React.FC<{
  item: FeatureVisualItem;
  delay: number;
}> = ({ item, delay }) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const wrap = wrapRef.current;
    const card = cardRef.current;
    const sheen = sheenRef.current;
    if (!wrap || !card) return;
    const rect = wrap.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const pull = computeMagneticOffset(nx, ny, 4.5);
    card.style.transition = 'transform 110ms ease-out, border-color 180ms ease';
    card.style.transform = `translate3d(${pull.x}px, ${pull.y - 2}px, 0)`;
    if (sheen) {
      const px = (((nx + 1) * 0.5) * 100).toFixed(1);
      const py = (((ny + 1) * 0.5) * 100).toFixed(1);
      sheen.style.opacity = '1';
      sheen.style.background = `radial-gradient(190px circle at ${px}% ${py}%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 72%)`;
    }
  };

  const handlePointerLeave = () => {
    const card = cardRef.current;
    const sheen = sheenRef.current;
    if (card) {
      card.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease';
      card.style.transform = 'translate3d(0px, 0px, 0)';
    }
    if (sheen) sheen.style.opacity = '0';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.44, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        ref={wrapRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        <div
          ref={cardRef}
          data-magnetic-tile={item.id}
          style={{ willChange: 'transform' }}
          className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 hover:border-[var(--accent-ink)]/45 p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 cursor-default select-none transition-colors"
        >
          <div
            ref={sheenRef}
            aria-hidden="true"
            style={{ opacity: 0, transition: 'opacity 220ms ease' }}
            className="pointer-events-none absolute inset-0 z-0"
          />
          <div className="relative z-10 h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-[var(--bg)] border border-[var(--border)]/80 flex items-center justify-center shrink-0">
            {item.visual}
          </div>
          <div className="relative z-10 min-w-0">
            <div className="text-sm font-semibold tracking-tight text-[var(--text)] truncate">
              {item.title}
            </div>
            <div className="text-[11px] sm:text-xs text-[var(--muted)] truncate mt-0.5">
              {item.tag}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export const WelcomeFeatureShowcase: React.FC = () => {
  return (
    <div
      data-welcome-showcase="true"
      className="grid grid-cols-2 gap-3 sm:gap-4"
    >
      {FEATURE_VISUALS.map((item, idx) => (
        <MagneticVisualTile key={item.id} item={item} delay={0.12 + idx * 0.07} />
      ))}
    </div>
  );
};
