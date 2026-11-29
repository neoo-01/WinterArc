import React, { useMemo, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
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

export const SignInScreen: React.FC = () => {
  const { signIn, authError } = useGymData();
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--text)]">
      <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl border border-[var(--border)] flex items-center justify-center text-[var(--accent-ink)]">
            <Dumbbell className="w-5 h-5" strokeWidth={1.6} />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">WinterArc</h1>
            <p className="text-xs text-[var(--muted)]">Quiet personal training and health log</p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Sign in with your Google account to sync workouts, meals, water, sleep, and body weight privately across your laptop and phone.
        </p>

        {authError && (
          <div className="rounded-xl border border-[#B5523B]/40 p-3 text-xs text-[#B5523B]">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={signingIn}
          className="w-full h-12 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
        >
          {signingIn ? 'Signing in...' : 'Continue with Google'}
        </button>

        <p className="text-xs text-[var(--muted)] leading-relaxed">
          Your entries stay private under your account and remain usable offline.
        </p>
      </div>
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
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[var(--bg)] text-[var(--text)]">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-xl rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 space-y-6"
      >
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Set up your profile</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Enter your own stats to calculate initial calorie and protein targets. You can edit any number later.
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
          className="w-full h-12 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Start tracking'}
        </button>
      </form>
    </div>
  );
};
