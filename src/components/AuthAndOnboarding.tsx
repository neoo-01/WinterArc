/**
 * @file src/components/AuthAndOnboarding.tsx
 * Exports SignInScreen (Google sign-in hero with animated canvas, showcase & touch hint) and OnboardingScreen (biometric profile & target setup).
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/components/SignInTouchHint.tsx, src/components/WelcomeAmbientCanvas.tsx, src/components/WelcomeFeatureShowcase.tsx, src/components/WinterFrostCap.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/calculations.ts (+3 more)
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: First impression & initial profile creation flow; syncs initial targets via GymDataContext.saveProfile.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import { applyThemeToDom, resetSignInThemeToDefault, useGymData } from '../context/GymDataContext';
import type { Goal, Sex } from '../types';
import {
  calculateSuggestedTargets,
  cmToFtIn,
  ftInToCm,
  kgToLbs,
  lbsToKg,
  toLocalDateKey,
} from '../utils/calculations';
import { AMBIENT_MOTION_EVENT, getAmbientMotionEnabled } from '../utils/ambientMotion';
import { validateOnboardingDraft } from '../utils/naamJap';
import { computeMagneticOffset } from '../utils/pointerMotion';
import { isPointInsideRect, subscribeTouchPointer } from '../utils/touchPointer';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { SignInTouchHint } from './SignInTouchHint';
import { WelcomeAmbientCanvas } from './WelcomeAmbientCanvas';
import { WelcomeFeatureShowcase } from './WelcomeFeatureShowcase';
import { WinterFrostCap } from './WinterFrostCap';

export const SignInScreen: React.FC<{ introDone?: boolean }> = ({ introDone = true }) => {
  const { signIn, authError } = useGymData();
  const [signingIn, setSigningIn] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  // Direct DOM refs for 120fps pointer parallax & magnetic CTA (zero React re-renders)
  const bgOrbRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const ctaWrapRef = useRef<HTMLDivElement | null>(null);
  const ctaRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    resetSignInThemeToDefault(undefined, false);
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // On-demand viewport pointer parallax (springs smoothly on move, stops RAF when settled).
  // Link: also disables immediately in low-GPU mode (AMBIENT_MOTION_EVENT / src/utils/ambientMotion.ts).
  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let ambientEnabled = getAmbientMotionEnabled();
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const clearTransforms = () => {
      if (bgOrbRef.current) bgOrbRef.current.style.transform = '';
      if (heroRef.current) heroRef.current.style.transform = '';
    };

    const tick = () => {
      rafId = 0;
      if (!ambientEnabled) {
        clearTransforms();
        return;
      }
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      if (bgOrbRef.current) {
        bgOrbRef.current.style.transform = `translate3d(${(-curX * 26).toFixed(2)}px, ${(-curY * 20).toFixed(2)}px, 0)`;
      }
      if (heroRef.current) {
        heroRef.current.style.transform = `translate3d(${(curX * 6).toFixed(2)}px, ${(curY * 4).toFixed(2)}px, 0)`;
      }
      if (Math.abs(targetX - curX) > 0.002 || Math.abs(targetY - curY) > 0.002) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const schedule = () => {
      if (!ambientEnabled) return;
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const applyViewportPoint = (clientX: number, clientY: number) => {
      if (!ambientEnabled) return;
      targetX = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      targetY = (clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      schedule();
    };
    const onMove = (e: PointerEvent) => {
      if (!ambientEnabled || e.pointerType === 'touch') return;
      applyViewportPoint(e.clientX, e.clientY);
    };
    const onLeave = () => {
      if (!ambientEnabled) return;
      targetX = 0;
      targetY = 0;
      schedule();
    };

    const onAmbientChange = () => {
      ambientEnabled = getAmbientMotionEnabled();
      if (!ambientEnabled) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        targetX = 0;
        targetY = 0;
        curX = 0;
        curY = 0;
        clearTransforms();
      }
    };

    const unsubscribeTouch = subscribeTouchPointer((ev) => {
      if (!ambientEnabled) return;
      if (ev.active) {
        applyViewportPoint(ev.x, ev.y);
      } else {
        onLeave();
      }
    });

    window.addEventListener(AMBIENT_MOTION_EVENT, onAmbientChange);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener(AMBIENT_MOTION_EVENT, onAmbientChange);
      unsubscribeTouch();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  const applyCtaMagnetAt = (clientX: number, clientY: number) => {
    // Low-GPU mode: skip bounding-rect read and inline transform writes (also neutralized by src/index.css).
    if (!getAmbientMotionEnabled()) return;
    const wrap = ctaWrapRef.current;
    const btn = ctaRef.current;
    if (!wrap || !btn) return;
    const rect = wrap.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    const pull = computeMagneticOffset(nx, ny, 5.5);
    btn.style.transition = 'transform 90ms ease-out';
    btn.style.transform = `translate3d(${pull.x}px, ${pull.y}px, 0)`;
  };

  const resetCtaMagnet = () => {
    const btn = ctaRef.current;
    if (!btn) return;
    if (!getAmbientMotionEnabled()) {
      btn.style.transition = '';
      btn.style.transform = '';
      return;
    }
    btn.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
    btn.style.transform = 'translate3d(0px, 0px, 0)';
  };

  useEffect(() => {
    let wasOverCta = false;
    return subscribeTouchPointer((ev) => {
      const wrap = ctaWrapRef.current;
      if (!wrap) return;
      if (ev.active && isPointInsideRect(ev.x, ev.y, wrap.getBoundingClientRect())) {
        wasOverCta = true;
        applyCtaMagnetAt(ev.x, ev.y);
      } else if (wasOverCta) {
        wasOverCta = false;
        resetCtaMagnet();
      }
    });
  }, []);

  const handleCtaPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    applyCtaMagnetAt(e.clientX, e.clientY);
  };

  const handleCtaPointerLeave = () => {
    resetCtaMagnet();
  };

  const handleToggleLightDark = () => {
    const next = isDark ? 'light' : 'dark';
    applyThemeToDom(next, undefined, false, 'bg');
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
      className="relative min-h-viewport flex flex-col bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)] overflow-x-clip pb-[env(safe-area-inset-bottom)]"
    >
      {/* Cinematic Depth-of-Field Winter Snowfall Canvas */}
      <WelcomeAmbientCanvas particleCount={112} />

      {/* Quiet Cold Winter Sky Wash — feathered cleanly to pure --bg at y=0 so mobile status bar & camera cutout blend seamlessly.
          Link: data-welcome-sky="true" is hidden by `html[data-ambient-motion="off"]` in src/index.css so low-GPU mode
          frees all 3 full-viewport gradient layers and the full-screen CSS mask-image alpha surface. */}
      <div
        ref={bgOrbRef}
        data-welcome-sky="true"
        aria-hidden="true"
        style={{
          willChange: 'transform',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 11%, black 100%)',
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 11%, black 100%)',
        }}
        className="pointer-events-none fixed inset-[-40px] z-[1]"
      >
        <div
          className="wa-sky-breathe absolute inset-0"
          style={{
            background:
              'radial-gradient(95% 54% at 50% 4%, color-mix(in srgb, var(--accent) 26%, transparent) 0%, color-mix(in srgb, var(--accent-ink) 10%, transparent) 46%, transparent 78%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(60% 34% at 84% 16%, color-mix(in srgb, var(--accent) 12%, transparent) 0%, transparent 70%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to top, color-mix(in srgb, var(--accent) 10%, transparent) 0%, transparent 24%)',
          }}
        />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-8 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-3 flex items-center justify-between gap-6">
        <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <svg viewBox="0 0 24 24" className="w-5 h-5 text-[var(--accent-ink)] shrink-0" fill="none" aria-hidden="true">
            <path d="M12 2.5V21.5M3.77 7.25L20.23 16.75M20.23 7.25L3.77 16.75" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M9.6 5.2L12 7.5L14.4 5.2M9.6 18.8L12 16.5L14.4 18.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="2.1" fill="var(--bg)" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span className="text-base sm:text-lg font-semibold tracking-tight text-[var(--text)]">
            WinterArc
          </span>
        </div>

        <button
          type="button"
          onClick={handleToggleLightDark}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="glow-btn h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-md text-xs font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" strokeWidth={1.7} /> : <Moon className="w-3.5 h-3.5" strokeWidth={1.7} />}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </header>

      {/* Single-Viewport Visual Hero + Frosted 3D Tilt Sign-In Card */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-8 py-5 sm:py-8 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          {/* Left: Concise Headline + 4 Frosted Live Animated Visual Tiles */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7 space-y-6 sm:space-y-8"
          >
            <div ref={heroRef} style={{ willChange: 'transform' }} className="space-y-3">
              <h1 className="text-3xl sm:text-[3.35rem] font-semibold tracking-[-0.03em] leading-[1.06] text-balance">
                Built for your{' '}
                <span className="text-[var(--accent-ink)]">WinterArc.</span>
              </h1>
              <p className="text-sm sm:text-base text-[var(--muted)] leading-relaxed max-w-xl text-pretty">
                Workouts, hydration, nutrition, and daily practice — tailored to your theme.
              </p>
            </div>

            <WelcomeFeatureShowcase />
          </motion.section>

          {/* Right: Frosted Winter Glass 3D Tilt Sign-In Card */}
          <motion.section
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.56, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <InteractiveTiltCard
              size="compact"
              frostOnHover
              className="wa-frost-card surface-card rounded-2xl bg-[var(--surface)]/84 backdrop-blur-xl border border-[var(--border)]/95 shadow-[0_20px_50px_-28px_rgba(16,24,36,0.22),inset_0_1px_0_rgba(255,255,255,0.68)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.12)] p-6 sm:p-8"
            >
              {/* Soft Settled Snow Dusting Along Top Rim */}
              <WinterFrostCap variant="signin" />

              <div className="relative z-10 space-y-6">
                <div className="space-y-1.5">
                  <h2 className="text-xl sm:text-[1.35rem] font-semibold tracking-[-0.02em] text-[var(--text)]">
                    Sign in to start
                  </h2>
                  <p className="text-sm text-[var(--muted)] leading-relaxed">
                    Private to your Google account and synced across phone and laptop.
                  </p>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#B5523B]/40 bg-[#B5523B]/5 p-3 text-xs text-[#B5523B]"
                  >
                    {authError}
                  </div>
                )}

                <div
                  ref={ctaWrapRef}
                  onPointerMove={handleCtaPointerMove}
                  onPointerLeave={handleCtaPointerLeave}
                >
                  <button
                    ref={ctaRef}
                    type="button"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    style={{ willChange: 'transform' }}
                    className="glow-btn-primary wa-cta-shine w-full h-12 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-semibold tracking-[-0.01em] inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shadow-[0_8px_24px_-12px_color-mix(in_srgb,var(--accent-ink)_55%,transparent),inset_0_1px_0_rgba(255,255,255,0.42)]"
                  >
                    <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
                      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                        />
                        <path
                          fill="#34A853"
                          d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                        />
                      </svg>
                    </span>
                    <span>{signingIn ? 'Signing in…' : 'Continue with Google'}</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-[var(--border)]/80 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[var(--muted)]">
                  <span>1-min setup</span>
                  <span aria-hidden="true">·</span>
                  <span>Private</span>
                  <span aria-hidden="true">·</span>
                  <span>Works offline</span>
                </div>
              </div>
            </InteractiveTiltCard>
          </motion.section>
        </div>
      </main>

      {/* Post-load centered dimmed touch-hover intro overlay (mobile Sign-In only) */}
      <SignInTouchHint ready={introDone} />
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
    <div className="min-h-viewport flex items-center justify-center px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] bg-[var(--bg)] [background-image:var(--bg-gradient)] text-[var(--text)]">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-xl"
      >
        <InteractiveTiltCard
          as="form"
          size="medium"
          onSubmit={handleSubmit}
          noValidate
          className="surface-card border border-[var(--border)] p-6 sm:p-8"
        >
        <div className="relative z-10 space-y-6">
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
        </div>
        </InteractiveTiltCard>
      </motion.div>
    </div>
  );
};
