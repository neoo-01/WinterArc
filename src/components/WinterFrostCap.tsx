import React from 'react';

export type FrostVariant = 'workouts' | 'hydration' | 'nutrition' | 'naam-jap' | 'signin';

/**
 * Refined architectural winter hoarfrost overlay for login cards.
 * Lives cleanly inside the card's rounded glass frame (`overflow-hidden rounded-[inherit]`)
 * with zero protruding spikes: a chilled top ice sheen, razor-thin frost lip, and delicate
 * windowpane ice-crystal ferns etched into the upper corner(s).
 */
export const WinterFrostCap: React.FC<{ variant: FrostVariant }> = ({ variant }) => {
  const isSignIn = variant === 'signin';
  const washGradId = `wa-frost-wash-${variant}`;
  const crystalGradId = `wa-frost-crystal-${variant}`;

  return (
    <div
      data-winter-frost={variant}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] z-[1]"
    >
      {/* Subtle chilled glass top-edge rim highlight */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 4%, color-mix(in srgb, var(--accent) 42%, white 58%) 30%, color-mix(in srgb, var(--accent) 52%, white 48%) 70%, transparent 96%)',
          opacity: 0.72,
        }}
      />

      {/* Whisper-soft frosted condensation wash along the upper glass edge */}
      <div
        className="absolute inset-x-0 top-0"
        style={{
          height: isSignIn ? '44px' : '28px',
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--accent) 13%, white 10%) 0%, color-mix(in srgb, var(--accent) 4%, transparent) 55%, transparent 100%)',
          opacity: 0.65,
        }}
      />

      {/* Delicate etched hoarfrost crystal fern — top-right corner (never blocks icons or text) */}
      <svg
        viewBox="0 0 96 64"
        fill="none"
        className={`absolute top-0 right-0 opacity-60 dark:opacity-50 ${
          isSignIn ? 'w-28 h-[74px]' : 'w-[76px] h-[50px]'
        }`}
      >
        <defs>
          <radialGradient id={washGradId} cx="96%" cy="4%" r="92%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
            <stop offset="42%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={crystalGradId} x1="100%" y1="0%" x2="10%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="48%" stopColor="var(--accent)" stopOpacity="0.72" />
            <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        {/* Soft corner frost mist */}
        <path d="M96 0 L96 64 C74 52 54 34 26 0 Z" fill={`url(#${washGradId})`} />

        {/* Fine crystalline hoarfrost fern branches radiating softly from the corner */}
        <g
          stroke={`url(#${crystalGradId})`}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Main diagonal ice spine */}
          <path d="M95 1 C84 10 73 20 57 31" strokeWidth="1.05" />
          {/* Secondary upper frost frond */}
          <path d="M94 2 C78 6 61 9 41 11" strokeWidth="0.9" />
          {/* Secondary vertical-right frost frond */}
          <path d="M95 2 C91 17 88 31 84 48" strokeWidth="0.9" />

          {/* Delicate crystalline side chevrons along diagonal spine */}
          <path d="M84 10 L79 4.5 M84 10 L89 15.5" strokeWidth="0.75" />
          <path d="M74 18.5 L67.5 13.5 M74 18.5 L77 25.5" strokeWidth="0.75" />
          <path d="M64.5 25.8 L59 22.5 M64.5 25.8 L65.5 32" strokeWidth="0.65" />

          {/* Fine barbs on upper horizontal frond */}
          <path d="M76 6.4 L71 1.5 M76 6.4 L71.5 11.2" strokeWidth="0.7" />
          <path d="M61 8.8 L56 4.2 M61 8.8 L57.5 13.5" strokeWidth="0.65" />
          <path d="M49 10.2 L44.5 6.8" strokeWidth="0.6" />

          {/* Fine barbs on right downward frond */}
          <path d="M91.5 17 L86 15 M91.5 17 L94.8 22" strokeWidth="0.7" />
          <path d="M88.5 30 L82.8 28.5 M88.5 30 L91.8 35" strokeWidth="0.65" />
          <path d="M85.8 41 L81.5 39.8" strokeWidth="0.6" />
        </g>

        {/* Micro ice-facet glint dots */}
        <circle cx="84" cy="10" r="1.15" fill="#FFFFFF" fillOpacity="0.82" />
        <circle cx="74" cy="18.5" r="0.95" fill="#FFFFFF" fillOpacity="0.72" />
        <circle cx="61" cy="8.8" r="0.85" fill="#FFFFFF" fillOpacity="0.64" />
        <circle cx="88.5" cy="30" r="0.85" fill="#FFFFFF" fillOpacity="0.62" />
      </svg>

      {/* Sign-in card gets a subtle mirrored frost crystal accent in the bottom-left corner for balance */}
      {isSignIn && (
        <svg
          viewBox="0 0 80 56"
          fill="none"
          className="absolute bottom-0 left-0 w-20 h-14 opacity-45 dark:opacity-38"
        >
          <g
            stroke={`url(#${crystalGradId})`}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M1 55 C11 46 21 38 35 29" strokeWidth="0.95" />
            <path d="M2 54 C16 51 30 49 46 47" strokeWidth="0.8" />
            <path d="M1 54 C4 41 7 29 10 16" strokeWidth="0.8" />
            <path d="M12 45.5 L16 50.5 M12 45.5 L8 40" strokeWidth="0.7" />
            <path d="M22.5 37.5 L27 41.5 M22.5 37.5 L20 31.5" strokeWidth="0.65" />
            <path d="M18 51 L22 46.5 M31 49 L35 45.5" strokeWidth="0.6" />
            <path d="M5 39.5 L10 41 M7.5 27.5 L12 29" strokeWidth="0.6" />
          </g>
          <circle cx="12" cy="45.5" r="1" fill="#FFFFFF" fillOpacity="0.75" />
          <circle cx="22.5" cy="37.5" r="0.8" fill="#FFFFFF" fillOpacity="0.6" />
        </svg>
      )}
    </div>
  );
};
