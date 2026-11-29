import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import { applyThemeToDom, useGymData } from '../context/GymDataContext';
import type { Goal, Sex } from '../types';
import {
  calculateSuggestedTargets,
  cmToFtIn,
  ftInToCm,
  kgToLbs,
  lbsToKg,
  toLocalDateKey,
} from '../utils/calculations';
import { validateOnboardingDraft } from '../utils/naamJap';
import { computeMagneticOffset, computeTiltTransform } from '../utils/pointerMotion';
import { WelcomeAmbientCanvas } from './WelcomeAmbientCanvas';

const INTRO_CAPABILITIES = [
  {
    num: '01.',
    title: 'Workouts & PRs',
    desc: 'Daily splits, multi-session logging, rest timer, and automatic milestones.',
  },
  {
    num: '02.',
    title: 'Food & Hydration',
    desc: 'Live calorie, protein, and water pacing tuned to your daily targets.',
  },
  {
    num: '03.',
    title: 'Body & Consistency',
    desc: 'Weight trends, sleep logs, and streak heatmaps at a glance.',
  },
  {
    num: '04.',
    title: 'Optional Naam Jap',
    desc: 'A quiet mala sanctuary when you want it, completely hidden when you do not.',
  },
] as const;

/** Apple-style subtle magnetic tile with pointer-tracking surface spotlight */
const InteractiveCapabilityTile: React.FC<{
  num: string;
  title: string;
  desc: string;
  delay: number;
}> = ({ num, title, desc, delay }) => {
  const tileRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = tileRef.current;
    const sheen = sheenRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const pull = computeMagneticOffset(nx, ny, 4);
    el.style.transform = `translate3d(${pull.x}px, ${pull.y - 2}px, 0)`;
    if (sheen) {
      const px = (((nx + 1) * 0.5) * 100).toFixed(1);
      const py = (((ny + 1) * 0.5) * 100).toFixed(1);
      sheen.style.opacity = '1';
      sheen.style.background = `radial-gradient(220px circle at ${px}% ${py}%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 70%)`;
    }
  };

  const handlePointerLeave = () => {
    const el = tileRef.current;
    const sheen = sheenRef.current;
    if (el) el.style.transform = 'translate3d(0px, 0px, 0)';
    if (sheen) sheen.style.opacity = '0';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      <div
        ref={tileRef}
        data-magnetic-tile={num}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), border-color 200ms ease',
          willChange: 'transform',
        }}
        className="relative overflow-hidden rounded-xl border border-transparent hover:border-[var(--border)] bg-transparent hover:bg-[var(--surface)]/75 p-3 -m-3 space-y-1 cursor-default"
      >
        <div
          ref={sheenRef}
          aria-hidden="true"
          style={{ opacity: 0, transition: 'opacity 220ms ease' }}
          className="pointer-events-none absolute inset-0"
        />
        <div className="relative z-10 text-sm font-semibold tracking-tight text-[var(--text)]">
          <span className="text-[var(--accent-ink)] tabular-nums mr-1.5">{num}</span>
          {title}
        </div>
        <p className="relative z-10 text-xs sm:text-[13px] text-[var(--muted)] leading-relaxed">
          {desc}
        </p>
      </div>
    </motion.div>
  );
};

export const SignInScreen: React.FC = () => {
  const { signIn, authError } = useGymData();
  const [signingIn, setSigningIn] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  // Direct DOM refs for 120fps pointer parallax, 3D tilt, specular sheen, & magnetic CTA (zero React re-renders)
  const bgOrbRef = useRef<HTMLDivElement | null>(null);
  const ringsRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const cardSheenRef = useRef<HTMLDivElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Multi-layer viewport pointer parallax (spring-lerped in RAF, pauses when hidden or reduced motion)
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      targetX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      if (bgOrbRef.current) {
        bgOrbRef.current.style.transform = `translate3d(${(-curX * 26).toFixed(2)}px, ${(-curY * 20).toFixed(2)}px, 0)`;
      }
      if (ringsRef.current) {
        ringsRef.current.style.transform = `translate3d(${(curX * 18).toFixed(2)}px, ${(curY * 14).toFixed(2)}px, 0)`;
      }
      if (heroRef.current) {
        heroRef.current.style.transform = `translate3d(${(curX * 6).toFixed(2)}px, ${(curY * 4).toFixed(2)}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const card = cardRef.current;
    const sheen = cardSheenRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const tilt = computeTiltTransform(nx, ny, 5.2);
    card.style.transition = 'transform 90ms ease-out';
    card.style.transform = `perspective(1100px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translate3d(0, -2px, 0)`;
    if (sheen) {
      sheen.style.opacity = '1';
      sheen.style.background = `radial-gradient(320px circle at ${tilt.spotX}% ${tilt.spotY}%, color-mix(in srgb, var(--accent) 26%, white 10%), transparent 68%)`;
    }
  };

  const handleCardPointerLeave = () => {
    const card = cardRef.current;
    const sheen = cardSheenRef.current;
    if (card) {
      card.style.transition = 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)';
      card.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)';
    }
    if (sheen) {
      sheen.style.opacity = '0';
    }
  };

  const handleCtaPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'touch') return;
    const btn = ctaRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const pull = computeMagneticOffset(nx, ny, 6.5);
    btn.style.transition = 'transform 80ms ease-out';
    btn.style.transform = `translate3d(${pull.x}px, ${pull.y}px, 0)`;
  };

  const handleCtaPointerLeave = () => {
    const btn = ctaRef.current;
    if (!btn) return;
    btn.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
    btn.style.transform = 'translate3d(0px, 0px, 0)';
  };

  const handleToggleLightDark = () => {
    const next = isDark ? 'light' : 'dark';
    applyThemeToDom(next);
    try {
      window.localStorage.setItem('gymlog_theme', next);
    } catch {
      // ignore storage errors
    }
    setIsDark(next === 'dark');
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      data-welcome-landing="true"
      className="relative min-h-[100dvh] flex flex-col bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)] overflow-hidden"
    >
      {/* Interactive High-DPI Pointer-Reactive Particle Field */}
      <WelcomeAmbientCanvas particleCount={60} />

      {/* Parallax Atmospheric Light Orbs */}
      <div
        ref={bgOrbRef}
        aria-hidden="true"
        style={{ willChange: 'transform' }}
        className="pointer-events-none fixed inset-[-40px] z-[1]"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(46% 42% at 74% 20%, color-mix(in srgb, var(--accent) 26%, transparent) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(42% 38% at 18% 82%, color-mix(in srgb, var(--accent-ink) 14%, transparent) 0%, transparent 72%)',
          }}
        />
      </div>

      {/* Subtle Spatial Orbital Rings behind the Sign-In Zone (Pointer Parallax) */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:flex fixed right-[7%] inset-y-0 my-auto h-[540px] w-[540px] z-[1] items-center justify-center"
      >
        <div
          ref={ringsRef}
          style={{ willChange: 'transform' }}
          className="w-full h-full flex items-center justify-center"
        >
          <svg viewBox="0 0 560 560" className="w-[540px] h-[540px] opacity-70" fill="none">
            <circle
              cx="280"
              cy="280"
              r="268"
              stroke="var(--border)"
              strokeWidth="1.15"
              strokeDasharray="3 8"
              className="nj-orbit-cw"
              style={{ transformOrigin: '280px 280px' }}
            />
            <circle
              cx="280"
              cy="280"
              r="212"
              stroke="var(--accent-ink)"
              strokeOpacity="0.28"
              strokeWidth="1.15"
              strokeDasharray="2 10"
              className="nj-orbit-ccw"
              style={{ transformOrigin: '280px 280px' }}
            />
            <circle
              cx="280"
              cy="280"
              r="156"
              stroke="var(--accent)"
              strokeOpacity="0.32"
              strokeWidth="1"
              className="nj-orbit-cw"
              style={{ transformOrigin: '280px 280px' }}
            />
          </svg>
        </div>
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-6">
        <span className="text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
          WinterArc
        </span>

        <button
          type="button"
          onClick={handleToggleLightDark}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="glow-btn h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]/90 text-xs font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" strokeWidth={1.7} /> : <Moon className="w-3.5 h-3.5" strokeWidth={1.7} />}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      {/* Single-Viewport Architectural Hero + 3D Pointer-Reactive Sign-In Card */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-6 sm:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* Left: Concise WinterArc Story */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 space-y-6 sm:space-y-8"
          >
            <div ref={heroRef} style={{ willChange: 'transform' }} className="space-y-3.5">
              <p className="text-xs sm:text-sm font-medium text-[var(--accent-ink)]">
                Personal training, nutrition &amp; daily discipline
              </p>
              <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-balance">
                One quiet place for your entire WinterArc.
              </h1>
              <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed max-w-xl">
                Track workouts, calories, protein, water, sleep, and daily habits in a space tailored to your colors — private to your account and ready offline.
              </p>
            </div>

            {/* Clean 2x2 Interactive Editorial Capability Grid (Apple-style magnetic cursor sheen) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 pt-5 border-t border-[var(--border)]">
              {INTRO_CAPABILITIES.map((item, idx) => (
                <InteractiveCapabilityTile
                  key={item.num}
                  num={item.num}
                  title={item.title}
                  desc={item.desc}
                  delay={0.14 + idx * 0.07}
                />
              ))}
            </div>
          </motion.section>

          {/* Right: Apple-Style 3D Tilt + Specular Highlight Sign-In Card */}
          <motion.section
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.56, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <div
              ref={cardRef}
              data-tilt-card="true"
              onPointerMove={handleCardPointerMove}
              onPointerLeave={handleCardPointerLeave}
              style={{ willChange: 'transform', transformStyle: 'preserve-3d' }}
              className="relative overflow-hidden surface-card border border-[var(--border)] p-6 sm:p-8 space-y-6"
            >
              {/* Live Specular Cursor Sheen inside the Card */}
              <div
                ref={cardSheenRef}
                aria-hidden="true"
                style={{ opacity: 0, transition: 'opacity 260ms ease' }}
                className="pointer-events-none absolute inset-0 z-0"
              />

              <div className="relative z-10 space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight text-[var(--text)]">
                  Sign in or create account
                </h2>
                <p className="text-sm text-[var(--muted)] leading-relaxed">
                  Continue with Google to open your log — new accounts walk through a quick 1-minute setup.
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="relative z-10 rounded-xl border border-[#B5523B]/40 bg-[#B5523B]/5 p-3 text-xs text-[#B5523B]"
                >
                  {authError}
                </div>
              )}

              <div className="relative z-10">
                <button
                  ref={ctaRef}
                  type="button"
                  onClick={handleSignIn}
                  onPointerMove={handleCtaPointerMove}
                  onPointerLeave={handleCtaPointerLeave}
                  disabled={signingIn}
                  style={{ willChange: 'transform' }}
                  className="glow-btn-primary w-full h-12 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1H12v2.98h5.35c-.24 1.38-1.46 4.04-5.35 4.04-3.22 0-5.85-2.66-5.85-5.94S8.78 6.24 12 6.24c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.68 3.69 14.55 2.75 12 2.75 6.89 2.75 2.75 6.89 2.75 12S6.89 21.25 12 21.25c6.93 0 9.25-4.86 9.25-7.38 0-.5-.05-.88-.13-1.26Z"
                    />
                  </svg>
                  <span>{signingIn ? 'Signing in…' : 'Continue with Google'}</span>
                </button>
              </div>

              <div className="relative z-10 pt-4 border-t border-[var(--border)] space-y-2">
                <div className="text-xs font-medium text-[var(--text)]">
                  First-time setup takes under a minute
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
                  <span>Profile</span>
                  <span aria-hidden="true">·</span>
                  <span>Naam Jap</span>
                  <span aria-hidden="true">·</span>
                  <span>Theme &amp; colors</span>
                  <span aria-hidden="true">·</span>
                  <span>Visuals</span>
                </div>
              </div>

              <p className="relative z-10 text-xs text-[var(--muted)] leading-relaxed">
                Private under your Google account · Syncs across phone and laptop · Works offline
              </p>
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
};

export const OnboardingScreen: React.FC = () => {
  const { saveProfile, saveSettings, saveWeightLog } = useGymData();

  // Always start completely blank for every new account so no personal defaults are ever exposed
  const [heightMode, setHeightMode] = useState<'ftin' | 'cm'>('ftin');
  const [feet, setFeet] = useState<string>('');
  const [inches, setInches] = useState<string>('');
  const [heightCmInput, setHeightCmInput] = useState<string>('');

  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [weightInput, setWeightInput] = useState<string>('');
  const [age, setAge] = useState<string>('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [activityDays, setActivityDays] = useState<string>('');
  const [goal, setGoal] = useState<Goal | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const validated = useMemo(
    () =>
      validateOnboardingDraft({
        heightMode,
        feet,
        inches,
        heightCmInput,
        weightInput,
        weightUnit,
        age,
        sex,
        activityDays,
        goal,
      }),
    [heightMode, feet, inches, heightCmInput, weightInput, weightUnit, age, sex, activityDays, goal]
  );

  const suggested = useMemo(
    () => (validated ? calculateSuggestedTargets(validated) : null),
    [validated]
  );

  const handleSwitchHeightMode = (nextMode: 'ftin' | 'cm') => {
    if (nextMode === heightMode) return;
    if (nextMode === 'cm') {
      const ft = Number(feet);
      const inc = inches.trim() === '' ? 0 : Number(inches);
      if (feet.trim() !== '' && Number.isFinite(ft) && Number.isFinite(inc) && ft >= 3 && ft <= 8) {
        setHeightCmInput(String(Math.round(ftInToCm(ft, inc))));
      } else {
        setHeightCmInput('');
      }
    } else {
      const cm = Number(heightCmInput);
      if (heightCmInput.trim() !== '' && Number.isFinite(cm) && cm >= 80 && cm <= 260) {
        const fi = cmToFtIn(cm);
        setFeet(String(fi.ft));
        setInches(String(fi.inches));
      } else {
        setFeet('');
        setInches('');
      }
    }
    setHeightMode(nextMode);
  };

  const handleSwitchWeightUnit = (nextUnit: 'kg' | 'lbs') => {
    if (nextUnit === weightUnit) return;
    const raw = Number(weightInput);
    if (weightInput.trim() !== '' && Number.isFinite(raw) && raw > 0) {
      if (nextUnit === 'kg') {
        setWeightInput(String(Math.round(lbsToKg(raw) * 10) / 10));
      } else {
        setWeightInput(String(kgToLbs(raw)));
      }
    } else {
      setWeightInput('');
    }
    setWeightUnit(nextUnit);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validated || !suggested) {
      setErrorMsg('Please fill in your height, weight, age, sex, training days, and goal to continue.');
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      await saveProfile({
        heightCm: validated.heightCm,
        weightKg: validated.weightKg,
        age: validated.age,
        sex: validated.sex,
        activityDays: validated.activityDays,
        goal: validated.goal,
        onboarded: true,
        seeded: true,
      });
      await saveSettings({
        unit: weightUnit,
        calorieTarget: suggested.calories,
        proteinTarget: suggested.protein,
        waterTargetMl: suggested.waterMl,
      });
      await saveWeightLog(toLocalDateKey(), validated.weightKg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 sm:p-6 bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)]">
      <motion.form
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-xl surface-card border border-[var(--border)] p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-1">
          <div className="text-xs font-medium text-[var(--accent-ink)]">Step 1 of 4 · Profile</div>
          <h1 className="text-2xl font-semibold tracking-tight">Set up your profile</h1>
          <p className="text-sm text-[var(--muted)]">
            Enter your stats to calculate initial calorie and protein targets. You can edit any number later.
          </p>
        </div>

        <div className="space-y-4">
          {/* Height */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">Height</label>
              <div className="inline-flex rounded-xl border border-[var(--border)] p-0.5 bg-[var(--bg)]">
                <button
                  type="button"
                  onClick={() => handleSwitchHeightMode('ftin')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    heightMode === 'ftin'
                      ? 'bg-[var(--surface)] text-[var(--text)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  ft / in
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchHeightMode('cm')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    heightMode === 'cm'
                      ? 'bg-[var(--surface)] text-[var(--text)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  cm
                </button>
              </div>
            </div>
            {heightMode === 'ftin' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="onb-ft" className="block text-xs text-[var(--muted)] mb-1">
                    Feet
                  </label>
                  <input
                    id="onb-ft"
                    type="number"
                    min={3}
                    max={8}
                    placeholder="ft"
                    value={feet}
                    onChange={(e) => {
                      setFeet(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums placeholder:text-[var(--muted)]/60"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="onb-in" className="block text-xs text-[var(--muted)] mb-1">
                    Inches
                  </label>
                  <input
                    id="onb-in"
                    type="number"
                    min={0}
                    max={11}
                    placeholder="in"
                    value={inches}
                    onChange={(e) => {
                      setInches(e.target.value);
                      setErrorMsg(null);
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums placeholder:text-[var(--muted)]/60"
                  />
                </div>
              </div>
            ) : (
              <input
                id="onb-cm"
                aria-label="Height in cm"
                type="number"
                min={80}
                max={260}
                placeholder="cm"
                value={heightCmInput}
                onChange={(e) => {
                  setHeightCmInput(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums placeholder:text-[var(--muted)]/60"
                required
              />
            )}
          </div>

          {/* Weight & Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="onb-weight" className="text-sm font-medium">
                  Body weight ({weightUnit})
                </label>
                <div className="inline-flex rounded-xl border border-[var(--border)] p-0.5 bg-[var(--bg)]">
                  <button
                    type="button"
                    onClick={() => handleSwitchWeightUnit('kg')}
                    className={`px-2.5 py-0.5 rounded-lg text-xs font-medium cursor-pointer ${
                      weightUnit === 'kg'
                        ? 'bg-[var(--surface)] text-[var(--text)]'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchWeightUnit('lbs')}
                    className={`px-2.5 py-0.5 rounded-lg text-xs font-medium cursor-pointer ${
                      weightUnit === 'lbs'
                        ? 'bg-[var(--surface)] text-[var(--text)]'
                        : 'text-[var(--muted)]'
                    }`}
                  >
                    lbs
                  </button>
                </div>
              </div>
              <input
                id="onb-weight"
                type="number"
                step="0.1"
                min={20}
                max={500}
                placeholder={weightUnit}
                value={weightInput}
                onChange={(e) => {
                  setWeightInput(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums placeholder:text-[var(--muted)]/60"
                required
              />
            </div>

            <div>
              <label htmlFor="onb-age" className="block text-sm font-medium mb-1.5">
                Age
              </label>
              <input
                id="onb-age"
                type="number"
                min={10}
                max={120}
                placeholder="years"
                value={age}
                onChange={(e) => {
                  setAge(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums placeholder:text-[var(--muted)]/60"
                required
              />
            </div>
          </div>

          {/* Sex & Training days */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-sm font-medium mb-1.5">Sex</span>
              <div className="grid grid-cols-2 gap-2">
                {(['male', 'female'] as Sex[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={sex === s}
                    onClick={() => {
                      setSex(s);
                      setErrorMsg(null);
                    }}
                    className={`h-11 rounded-xl border text-sm font-medium capitalize cursor-pointer transition-colors ${
                      sex === s
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]/50'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="onb-days" className="block text-sm font-medium mb-1.5">
                Training days / week
              </label>
              <input
                id="onb-days"
                type="number"
                min={0}
                max={7}
                placeholder="0 – 7"
                value={activityDays}
                onChange={(e) => {
                  setActivityDays(e.target.value);
                  setErrorMsg(null);
                }}
                className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums placeholder:text-[var(--muted)]/60"
                required
              />
            </div>
          </div>

          {/* Goal */}
          <div>
            <span className="block text-sm font-medium mb-1.5">Goal</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'muscle_gain', label: 'Muscle gain' },
                  { id: 'maintain', label: 'Maintain' },
                  { id: 'fat_loss', label: 'Fat loss' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={goal === g.id}
                  onClick={() => {
                    setGoal(g.id);
                    setErrorMsg(null);
                  }}
                  className={`h-11 px-2 rounded-xl border text-xs sm:text-sm font-medium cursor-pointer transition-colors ${
                    goal === g.id
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]/50'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Suggested preview */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[var(--muted)]">Suggested daily targets</div>
            {suggested ? (
              <div className="mt-1 text-sm font-medium tabular-nums">
                {suggested.calories} kcal · {suggested.protein} g protein · {suggested.waterMl} ml water
              </div>
            ) : (
              <div className="mt-1 text-xs text-[var(--muted)]">
                Fill in your details above to calculate your personal starting targets.
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-[#B5523B]">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="glow-btn-primary w-full h-12 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Continue'}
        </button>
      </motion.form>
    </div>
  );
};
