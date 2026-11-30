import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { computeMagneticOffset } from '../utils/pointerMotion';
import { isPointInsideRect, subscribeTouchPointer } from '../utils/touchPointer';
import { WinterFrostCap, type FrostVariant } from './WinterFrostCap';

interface FeatureVisualItem {
  id: Exclude<FrostVariant, 'signin'>;
  title: string;
  tag: string;
  accentTint: string;
  visual: React.ReactNode;
}

/**
 * 1. Sculpted Athletic Dumbbell Emblem
 * Chamfered metallic weight plates, knurled steel shaft, angled dynamic press motion,
 * and subtle kinetic lift halo.
 */
const AnimatedDumbbellVisual: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 overflow-visible" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="wa-db-plate" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.96" />
        <stop offset="55%" stopColor="var(--accent-ink)" stopOpacity="0.82" />
        <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.98" />
      </linearGradient>
      <linearGradient id="wa-db-bar" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="var(--surface)" />
        <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.55" />
        <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.45" />
      </linearGradient>
      <radialGradient id="wa-db-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Soft ambient lift aura */}
    <circle cx="32" cy="30" r="21" fill="url(#wa-db-glow)" />

    {/* Ground shadow breathing opposite the press */}
    <ellipse
      cx="32"
      cy="54"
      rx="16.5"
      ry="2.6"
      fill="var(--accent-ink)"
      className="wa-dumbbell-shadow"
      style={{ transformOrigin: '32px 54px' }}
    />

    {/* Angled kinetic dumbbell press */}
    <g className="wa-dumbbell-lift" style={{ transformOrigin: '32px 30px' }}>
      <g transform="rotate(-14 32 30)">
        {/* Outer end caps */}
        <rect x="6" y="25.5" width="3.6" height="9" rx="1.6" fill="var(--accent-ink)" fillOpacity="0.85" />
        <rect x="54.4" y="25.5" width="3.6" height="9" rx="1.6" fill="var(--accent-ink)" fillOpacity="0.85" />

        {/* Outer sculpted bumper plates */}
        <rect x="9.5" y="19.5" width="5.8" height="21" rx="2.4" fill="url(#wa-db-plate)" />
        <rect x="10.8" y="21.5" width="1.2" height="17" rx="0.6" fill="#FFFFFF" fillOpacity="0.35" />
        <rect x="48.7" y="19.5" width="5.8" height="21" rx="2.4" fill="url(#wa-db-plate)" />
        <rect x="50" y="21.5" width="1.2" height="17" rx="0.6" fill="#FFFFFF" fillOpacity="0.35" />

        {/* Inner primary heavy plates */}
        <rect x="16" y="14.5" width="7.2" height="31" rx="2.8" fill="url(#wa-db-plate)" stroke="var(--surface)" strokeOpacity="0.28" strokeWidth="0.9" />
        <rect x="17.5" y="17" width="1.5" height="26" rx="0.75" fill="#FFFFFF" fillOpacity="0.4" />
        <rect x="40.8" y="14.5" width="7.2" height="31" rx="2.8" fill="url(#wa-db-plate)" stroke="var(--surface)" strokeOpacity="0.28" strokeWidth="0.9" />
        <rect x="42.3" y="17" width="1.5" height="26" rx="0.75" fill="#FFFFFF" fillOpacity="0.4" />

        {/* Precision knurled center handle */}
        <rect x="23.2" y="27.2" width="17.6" height="5.6" rx="1.4" fill="url(#wa-db-bar)" stroke="var(--accent-ink)" strokeOpacity="0.75" strokeWidth="1.15" />
        <line x1="28.2" y1="28.4" x2="28.2" y2="31.6" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="30.8" y1="28.4" x2="30.8" y2="31.6" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="33.4" y1="28.4" x2="33.4" y2="31.6" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
        <line x1="36" y1="28.4" x2="36" y2="31.6" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </g>
  </svg>
);

/**
 * 2. Sculpted Frosted Glass Hydration Flask
 * Curved tapered flask with carry-loop cap, graduated ml ticks, specular glass gloss,
 * and silky GPU-composited dual flowing waves + effervescent bubbles inside.
 */
const AnimatedWaterBottleVisual: React.FC = () => (
  <div className="relative w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center" aria-hidden="true">
    {/* Soft ice-cyan backdrop aura */}
    <div
      className="pointer-events-none absolute inset-1 rounded-full opacity-40"
      style={{
        background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 42%, transparent) 0%, transparent 72%)',
      }}
    />

    {/* Clipped liquid interior conforming cleanly to the tapered glass flask body */}
    <div
      className="absolute overflow-hidden"
      style={{
        left: '29%',
        right: '29%',
        top: '31%',
        bottom: '12.5%',
        borderRadius: '7px 7px 9px 9px',
        background: 'linear-gradient(180deg, color-mix(in srgb, var(--accent) 12%, transparent) 0%, color-mix(in srgb, var(--accent) 26%, transparent) 100%)',
      }}
    >
      {/* Back gentle glacial wave */}
      <svg
        viewBox="0 0 96 40"
        preserveAspectRatio="none"
        className="wa-mini-wave-back absolute inset-x-0 bottom-0 w-[200%] h-[78%]"
        style={{ willChange: 'transform' }}
      >
        <path
          d="M0 10 Q12 4 24 10 T48 10 T72 10 T96 10 L96 40 L0 40 Z"
          fill="var(--accent)"
          fillOpacity="0.72"
        />
      </svg>
      {/* Front deep aqua wave */}
      <svg
        viewBox="0 0 96 40"
        preserveAspectRatio="none"
        className="wa-mini-wave-front absolute inset-x-0 bottom-0 w-[200%] h-[70%]"
        style={{ willChange: 'transform' }}
      >
        <path
          d="M0 11 Q12 16.5 24 11 T48 11 T72 11 T96 11 L96 40 L0 40 Z"
          fill="var(--accent-ink)"
          fillOpacity="0.42"
        />
      </svg>
      {/* Delicate rising micro-bubbles */}
      <span
        className="wa-mini-bubble absolute bottom-1.5 left-[28%] w-1.5 h-1.5 rounded-full bg-white/90"
        style={{ willChange: 'transform, opacity' }}
      />
      <span
        className="wa-mini-bubble-delay absolute bottom-1 right-[24%] w-1 h-1 rounded-full bg-white/80"
        style={{ willChange: 'transform, opacity' }}
      />
    </div>

    {/* Crisp sculpted glass flask silhouette + cap loop + graduated ml ticks */}
    <svg viewBox="0 0 64 64" className="relative z-10 w-full h-full" fill="none">
      <defs>
        <linearGradient id="wa-flask-cap" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--accent)" />
          <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.88" />
        </linearGradient>
      </defs>
      {/* Minimalist carry-ring loop */}
      <path
        d="M27.5 8.5 C27.5 6.2 29.4 5 32 5 C34.6 5 36.5 6.2 36.5 8.5"
        stroke="var(--accent-ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Sculpted cap */}
      <rect x="24.5" y="8.5" width="15" height="6.2" rx="2.4" fill="url(#wa-flask-cap)" />
      <line x1="27" y1="10.8" x2="37" y2="10.8" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />

      {/* Curved tapered glass flask body */}
      <path
        d="M25.2 15.2 L25.2 17.5 C25.2 19.6 18.2 21.8 18.2 27.2 L18.2 49.5 C18.2 53.3 21.2 56.2 25 56.2 L39 56.2 C42.8 56.2 45.8 53.3 45.8 49.5 L45.8 27.2 C45.8 21.8 38.8 19.6 38.8 17.5 L38.8 15.2"
        stroke="var(--accent-ink)"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />

      {/* Left vertical glass specular highlight */}
      <path d="M21.8 27.5 L21.8 47.5" stroke="#FFFFFF" strokeOpacity="0.72" strokeWidth="1.6" strokeLinecap="round" />

      {/* Right graduated volume ticks */}
      <line x1="40.5" y1="31" x2="43.2" y2="31" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="39.2" y1="38" x2="43.2" y2="38" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />
      <line x1="40.5" y1="45" x2="43.2" y2="45" stroke="var(--accent-ink)" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  </div>
);

/**
 * 3. Sculpted Ceramic Meal Bowl (Real Plated Macros — Not a Pie Chart)
 * Architectural overhead ceramic bowl with balanced plated protein slices,
 * fresh botanical greens, and artisan grain mound rotating gently on a turntable.
 */
const AnimatedFoodPlateVisual: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 overflow-visible" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="wa-bowl-rim" x1="15%" y1="10%" x2="85%" y2="90%">
        <stop offset="0%" stopColor="var(--surface)" />
        <stop offset="100%" stopColor="var(--border)" />
      </linearGradient>
      <linearGradient id="wa-protein-fill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#D67A5B" />
        <stop offset="100%" stopColor="#A94F37" />
      </linearGradient>
      <linearGradient id="wa-greens-fill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#8AA86B" />
        <stop offset="100%" stopColor="#5D7743" />
      </linearGradient>
      <linearGradient id="wa-grain-fill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.92" />
        <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.55" />
      </linearGradient>
    </defs>

    {/* Subtle ceramic plate base shadow */}
    <circle cx="32" cy="34.5" r="22.5" fill="var(--accent-ink)" fillOpacity="0.09" />

    {/* Outer porcelain rim */}
    <circle cx="32" cy="32" r="22.5" fill="url(#wa-bowl-rim)" stroke="var(--accent-ink)" strokeOpacity="0.6" strokeWidth="1.4" />
    <circle cx="32" cy="32" r="18.2" fill="var(--bg)" stroke="var(--border)" strokeWidth="1" />

    {/* Gently rotating composed performance bowl */}
    <g className="wa-plate-spin" style={{ transformOrigin: '32px 32px' }}>
      {/* Section 1: Sliced seared protein medallions (top-right arc) */}
      <g transform="rotate(14 32 32)">
        <rect x="31.5" y="17.2" width="12.5" height="4.8" rx="2.4" fill="url(#wa-protein-fill)" />
        <rect x="33" y="23.2" width="13.2" height="4.8" rx="2.4" fill="url(#wa-protein-fill)" fillOpacity="0.9" />
        <rect x="32.2" y="29.2" width="11.2" height="4.4" rx="2.2" fill="url(#wa-protein-fill)" fillOpacity="0.82" />
        {/* Delicate sear highlights */}
        <line x1="34.5" y1="19.6" x2="40.5" y2="19.6" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1" strokeLinecap="round" />
        <line x1="36" y1="25.6" x2="42.5" y2="25.6" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="1" strokeLinecap="round" />
      </g>

      {/* Section 2: Fresh botanical greens / avocado leaves (bottom-left) */}
      <path
        d="M17.5 34.5 C19.5 28 26.8 27.2 30.8 32.5 C27.2 38.2 20.5 39.2 17.5 34.5 Z"
        fill="url(#wa-greens-fill)"
      />
      <path
        d="M21 43.2 C22.5 37.8 28.8 36.8 33.4 40.5 C31.4 45.8 25 47.2 21 43.2 Z"
        fill="url(#wa-greens-fill)"
        fillOpacity="0.86"
      />
      <path d="M20.5 34.4 Q24.5 32.8 28.4 33.1" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />
      <path d="M23.8 42.4 Q27.5 40.8 30.8 41.2" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1" strokeLinecap="round" />

      {/* Section 3: Artisan whole-grain dome with sesame specks (top-left) */}
      <circle cx="24.2" cy="23.6" r="6.4" fill="url(#wa-grain-fill)" />
      <circle cx="22.4" cy="22.1" r="0.9" fill="#FFFFFF" fillOpacity="0.8" />
      <circle cx="25.8" cy="21.8" r="0.85" fill="#FFFFFF" fillOpacity="0.72" />
      <circle cx="24.2" cy="25.2" r="0.85" fill="#FFFFFF" fillOpacity="0.76" />
      <circle cx="26.5" cy="24.6" r="0.75" fill="#FFFFFF" fillOpacity="0.65" />
    </g>

    {/* Crisp porcelain specular crescent along top-left rim */}
    <path
      d="M15.8 21.8 A20.5 20.5 0 0 1 26.8 12.2"
      stroke="#FFFFFF"
      strokeOpacity="0.65"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const MALA_BEAD_COUNT = 16;
const MALA_BEADS = Array.from({ length: MALA_BEAD_COUNT }, (_, idx) => {
  // Start at 12 o'clock (-PI/2) and step around the sacred circle
  const angle = -Math.PI / 2 + (idx / MALA_BEAD_COUNT) * Math.PI * 2;
  const r = 18.2;
  return {
    idx,
    cx: Number((32 + Math.cos(angle) * r).toFixed(2)),
    cy: Number((32 + Math.sin(angle) * r).toFixed(2)),
    isSumeru: idx === 0,
  };
});

/**
 * 4. Sculpted Sacred Mala Ring (16 Individual 3D-Shaded Sandalwood Beads + Sumeru Crown)
 * Orbits serenely around a warm golden meditative diya core with soft concentric radiance.
 */
const AnimatedMalaVisual: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 overflow-visible" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="wa-mala-sanctuary" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#F2B463" stopOpacity="0.48" />
        <stop offset="55%" stopColor="#C97828" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#C97828" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="wa-bead-wood" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#F4BE76" />
        <stop offset="55%" stopColor="#C8752A" />
        <stop offset="100%" stopColor="#7C4115" />
      </radialGradient>
      <radialGradient id="wa-bead-sumeru" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#FFE1A6" />
        <stop offset="55%" stopColor="#DF8F32" />
        <stop offset="100%" stopColor="#8F4D16" />
      </radialGradient>
      <linearGradient id="wa-diya-flame" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor="#FFF0C2" />
        <stop offset="55%" stopColor="#F0A545" />
        <stop offset="100%" stopColor="#C86D20" />
      </linearGradient>
    </defs>

    {/* Breathing golden meditative sanctuary aura */}
    <circle cx="32" cy="32" r="24" fill="url(#wa-mala-sanctuary)" className="nj-aura-soft" />

    {/* Delicate inner concentric sacred ring */}
    <circle cx="32" cy="32" r="11.5" stroke="#D98B32" strokeOpacity="0.28" strokeWidth="1" />

    {/* Slowly orbiting 3D-shaded sandalwood mala beads */}
    <g className="wa-mala-orbit" style={{ transformOrigin: '32px 32px' }}>
      {/* Silk thread connecting every bead */}
      <circle cx="32" cy="32" r="18.2" stroke="#C8752A" strokeOpacity="0.42" strokeWidth="1.2" />

      {MALA_BEADS.map((bead) =>
        bead.isSumeru ? (
          <g key={bead.idx}>
            {/* Twin delicate silk crown tassels */}
            <path d="M32 10 L30.2 6.8" stroke="#DF8F32" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M32 10 L33.8 6.8" stroke="#DF8F32" strokeWidth="1.2" strokeLinecap="round" />
            {/* Sumeru guru crown bead */}
            <circle cx={bead.cx} cy={bead.cy} r="3.6" fill="url(#wa-bead-sumeru)" stroke="var(--surface)" strokeWidth="0.9" />
          </g>
        ) : (
          <circle
            key={bead.idx}
            cx={bead.cx}
            cy={bead.cy}
            r="2.45"
            fill="url(#wa-bead-wood)"
          />
        )
      )}
    </g>

    {/* Serene central lotus / diya spark */}
    <path
      d="M32 23.6 C35 27.6 35 32.1 32 35.6 C29 32.1 29 27.6 32 23.6 Z"
      fill="url(#wa-diya-flame)"
    />
    <path
      d="M32 27.2 C33.3 29.2 33.3 31.4 32 33.2 C30.7 31.4 30.7 29.2 32 27.2 Z"
      fill="#FFF8DF"
      fillOpacity="0.85"
    />
    <ellipse cx="32" cy="38.2" rx="4.2" ry="1.35" fill="#C8752A" fillOpacity="0.65" />
  </svg>
);

const FEATURE_VISUALS: FeatureVisualItem[] = [
  {
    id: 'workouts',
    title: 'Workouts',
    tag: 'Splits & PRs',
    accentTint: 'var(--accent)',
    visual: <AnimatedDumbbellVisual />,
  },
  {
    id: 'hydration',
    title: 'Hydration',
    tag: 'Daily water',
    accentTint: 'var(--accent)',
    visual: <AnimatedWaterBottleVisual />,
  },
  {
    id: 'nutrition',
    title: 'Nutrition',
    tag: 'Daily macros',
    accentTint: '#8AA86B',
    visual: <AnimatedFoodPlateVisual />,
  },
  {
    id: 'naam-jap',
    title: 'Naam Jap',
    tag: 'Daily mala',
    accentTint: '#E0953F',
    visual: <AnimatedMalaVisual />,
  },
];

function setSubtreeAnimationRate(container: HTMLElement | null, rate: number) {
  if (!container || typeof container.getAnimations !== 'function') return;
  const animations = container.getAnimations({ subtree: true });
  for (let i = 0; i < animations.length; i += 1) {
    const anim = animations[i];
    // Only adjust continuous CSS keyframe animations (never CSS transitions)
    if (typeof CSSAnimation !== 'undefined' && !(anim instanceof CSSAnimation)) continue;
    if (Math.abs(anim.playbackRate - rate) < 0.01) continue;
    try {
      if (typeof anim.updatePlaybackRate === 'function') {
        anim.updatePlaybackRate(rate);
      } else {
        anim.playbackRate = rate;
      }
    } catch {
      // Ignore animations in unsupported states
    }
  }
}

const MagneticVisualTile: React.FC<{
  item: FeatureVisualItem;
  delay: number;
}> = ({ item, delay }) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const visualBoxRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const frostVeilRef = useRef<HTMLDivElement | null>(null);
  const rimRef = useRef<HTMLDivElement | null>(null);
  const touchHoveringRef = useRef(false);
  const appliedRateRef = useRef(1);
  const tapTimerRef = useRef<number | null>(null);
  const [tileActive, setTileActive] = useState(false);

  const syncRate = useCallback((rate: number) => {
    if (appliedRateRef.current === rate) return;
    appliedRateRef.current = rate;
    setSubtreeAnimationRate(visualBoxRef.current, rate);
  }, []);

  const applyHoverAtPoint = useCallback(
    (clientX: number, clientY: number) => {
      const wrap = wrapRef.current;
      const card = cardRef.current;
      const sheen = sheenRef.current;
      const frostVeil = frostVeilRef.current;
      const rim = rimRef.current;
      if (!wrap || !card) return;
      const rect = wrap.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
      const pull = computeMagneticOffset(nx, ny, 4.5);
      card.style.transition = 'transform 110ms ease-out, border-color 200ms ease';
      card.style.transform = `translate3d(${pull.x}px, ${pull.y - 2}px, 0)`;
      card.setAttribute('data-frost-active', 'true');

      const px = (((nx + 1) * 0.5) * 100).toFixed(1);
      const py = (((ny + 1) * 0.5) * 100).toFixed(1);
      if (sheen) {
        sheen.style.opacity = '1';
        sheen.style.background = `radial-gradient(200px circle at ${px}% ${py}%, rgba(236, 248, 255, 0.22) 0%, color-mix(in srgb, ${item.accentTint} 18%, transparent) 42%, transparent 74%)`;
      }
      if (frostVeil) {
        const frostMask = `radial-gradient(195px circle at ${px}% ${py}%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.48) 46%, transparent 78%)`;
        frostVeil.style.opacity = '1';
        frostVeil.style.webkitMaskImage = frostMask;
        frostVeil.style.maskImage = frostMask;
      }
      if (rim) {
        rim.style.opacity = '1';
        rim.style.background = `radial-gradient(210px circle at ${px}% ${py}%, rgba(255, 255, 255, 0.92) 0%, color-mix(in srgb, ${item.accentTint} 82%, white 18%) 40%, transparent 68%)`;
      }

      syncRate(1.85);
    },
    [item.accentTint, syncRate]
  );

  const resetHover = useCallback(() => {
    const card = cardRef.current;
    const sheen = sheenRef.current;
    const frostVeil = frostVeilRef.current;
    const rim = rimRef.current;
    if (card) {
      card.style.transition =
        'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), border-color 240ms ease';
      card.style.transform = 'translate3d(0px, 0px, 0)';
      card.removeAttribute('data-frost-active');
    }
    if (sheen) sheen.style.opacity = '0';
    if (frostVeil) frostVeil.style.opacity = '0';
    if (rim) rim.style.opacity = '0';
    syncRate(1);
  }, [syncRate]);

  useEffect(() => {
    return subscribeTouchPointer((ev) => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      if (ev.active && isPointInsideRect(ev.x, ev.y, wrap.getBoundingClientRect())) {
        if (!touchHoveringRef.current) {
          touchHoveringRef.current = true;
          setTileActive(true);
        }
        applyHoverAtPoint(ev.x, ev.y);
        return;
      }
      if (touchHoveringRef.current) {
        touchHoveringRef.current = false;
        setTileActive(false);
        resetHover();
      }
    });
  }, [applyHoverAtPoint, resetHover]);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
    };
  }, []);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    syncRate(1.85);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    applyHoverAtPoint(e.clientX, e.clientY);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    resetHover();
  };

  const handleTap = () => {
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
    }
    setTileActive(true);
    syncRate(1.85);
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      if (!touchHoveringRef.current) {
        setTileActive(false);
        syncRate(1);
      }
    }, 950);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.44, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        ref={wrapRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleTap}
      >
        <div
          ref={cardRef}
          data-magnetic-tile={item.id}
          data-touch-hover={tileActive ? 'true' : undefined}
          style={{ willChange: 'transform' }}
          className={`group wa-frost-card relative overflow-hidden rounded-2xl border border-[var(--border)]/90 bg-[var(--surface)]/80 backdrop-blur-md hover:border-[var(--accent-ink)]/45 shadow-[0_4px_16px_-10px_rgba(16,24,36,0.08),inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.09)] px-3 py-3 sm:px-4 sm:py-4 flex items-center gap-2.5 sm:gap-4 cursor-default select-none transition-colors ${tileActive ? 'wa-tile-active border-[var(--accent-ink)]/45' : ''}`}
        >
          {/* Clipped interior frost sheen + localized frozen condensation veil + razor-thin icy rim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-0"
          >
            <div
              ref={sheenRef}
              style={{ opacity: 0, transition: 'opacity 260ms ease' }}
              className="absolute inset-0"
            />
            <div
              ref={frostVeilRef}
              style={{ opacity: 0, transition: 'opacity 340ms ease' }}
              className="wa-frost-condensation absolute inset-0 rounded-[inherit]"
            />
            <div
              ref={rimRef}
              style={{
                opacity: 0,
                transition: 'opacity 220ms ease',
                padding: '1px',
                WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                WebkitMaskComposite: 'xor',
                mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                maskComposite: 'exclude',
              }}
              className="absolute inset-0 rounded-[inherit]"
            />
          </div>

          {/* Soft Settled Snow Dusting Along Top Rim */}
          <WinterFrostCap variant={item.id} />

          <div
            ref={visualBoxRef}
            className="wa-tile-icon-box relative z-10 h-12 w-12 sm:h-16 sm:w-16 rounded-xl bg-[var(--bg)]/85 border border-[var(--border)]/80 shadow-[inset_0_1px_3px_rgba(16,24,36,0.04)] dark:shadow-[inset_0_1px_4px_rgba(0,0,0,0.35)] flex items-center justify-center shrink-0 transition-transform duration-300"
          >
            {item.visual}
          </div>
          <div className="relative z-10 min-w-0">
            <div className="text-[13px] sm:text-[15px] font-semibold tracking-tight text-[var(--text)] truncate">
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
