/**
 * @file src/context/GymDataContext.tsx
 * Central React context & persistence layer for all WinterArc user data.
 *
 * Role:
 * - Subscribes to Firebase Auth (`onAuthStateChanged`) and Firestore real-time
 *   listeners for `profiles`, `settings`, `exercises`, `templates`, `workouts`,
 *   `foods`, `foodLogs`, `bottles`, `waterLogs`, `sleep`, `weights`, and `naamJapLogs`.
 * - Provides optimistic local state updates with debounced Firestore writes
 *   (`WORKOUT_WRITE_DEBOUNCE_MS = 400`), pending-write flushing, input sanitizers,
 *   first-run seeding (`createInitialSeedBundle`), and default-exercise migrations
 *   (e.g. legacy Chest Press -> Incline Chest Press via `src/utils/exerciseMigration.ts`).
 * - Exposes `applyThemeToDom()` / `resetSignInThemeToDefault()` to sync Tailwind
 *   CSS custom properties on `<html>` with `UserSettings`.
 * - Supports a localhost/dev-only synthetic demo mode (`?autostart=preview&fresh=1`)
 *   via `src/utils/previewAuth.ts` that bypasses Firestore completely.
 * - Handles portable JSON backup export (`exportBackupJson`) and full restore
 *   (`importBackupJson`), plus full account deletion (`deleteAccount`).
 *
 * Links:
 * - Imported by: `src/App.tsx`, `src/AuthGateAndShell.tsx`, and 12 feature tabs/modals.
 * - Depends on: `src/firebase.ts`, `src/data/defaultExercises.ts`,
 *   `src/data/defaultFoods.ts`, `src/types.ts`, and core `src/utils/*` helpers.
 * - Invariant: Every `sanitize*` helper and `writeDocSafe` payload MUST match
 *   `firestore.rules` `hasOnly()` schemas verbatim. Do not drop/rename persisted
 *   keys during code cleanup without updating `firestore.rules` together.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import {
  auth,
  db,
  deleteCurrentFirebaseUser,
  handleFirestoreError,
  isPermissionError,
  OperationType,
  signInWithGoogle,
  signOutFirebase,
} from '../firebase';
import { DEFAULT_BOTTLES, DEFAULT_EXERCISES, DEFAULT_TEMPLATES } from '../data/defaultExercises';
import { DEFAULT_FOODS } from '../data/defaultFoods';
import { normalizeDefaultGrams } from '../utils/foodDefaults';
import {
  normalizeBrahmaMuhuratMinutes,
  normalizeBrahmaMuhuratStatus,
} from '../utils/brahmaMuhurat';
import type {
  BottlePreset,
  DayKey,
  DayTemplate,
  ExerciseItem,
  FoodDayLog,
  FoodItem,
  GradientPreset,
  GymLogBackup,
  NaamJapDayLog,
  NaamJapGlowPreset,
  SleepLog,
  ThemePreference,
  UiGlowPreset,
  UserProfile,
  UserSettings,
  WaterDayLog,
  WeightInputMode,
  WeightLog,
  WeightType,
  WorkoutDrop,
  WorkoutExercise,
  WorkoutLog,
  WorkoutSet,
} from '../types';
import {
  buildInclineChestPressExercise,
  findDuplicateCustomInclineExercise,
  INCLINE_CHEST_PRESS_ID,
  migrateTemplatesChestPressToIncline,
  migrateWorkoutsChestPressToIncline,
  needsChestPressToInclineMigration,
} from '../utils/exerciseMigration';
import {
  addDaysToKey,
  calculateSuggestedTargets,
  calculateWorkoutSummary,
  cascadeBottleRename,
  cascadeExerciseRename,
  cascadeFoodRename,
  ftInToCm,
  MAX_DROPS_PER_SET,
  toLocalDateKey,
} from '../utils/calculations';
import {
  resolveAccentPair,
  resolveGradientPreset,
  resolveNaamJapGlow,
  resolveUiGlow,
} from '../utils/themePalette';
import {
  buildThemeCssSnapshot,
  resolveEffectiveThemePreference,
  resolveSystemBarChrome,
  THEME_CACHE_STORAGE_KEY,
  THEME_PREF_STORAGE_KEY,
} from '../utils/themeBootstrap';
import { clearAmbientMotionPreference } from '../utils/ambientMotion';
import { sanitizeHiddenTabs } from '../utils/tabPreferences';
import { clearThemeOnboardingDone } from '../utils/welcomeFlow';
import {
  getBrowserLocalPreviewMode,
  shouldResetLocalPreviewStorage,
  type LocalPreviewMode,
} from '../utils/previewAuth';
import {
  clearCachedWorkspace,
  readCachedWorkspace,
  writeCachedWorkspace,
} from '../utils/workspaceCache';

interface GymDataContextValue {
  user: { uid: string; email: string | null; displayName: string | null } | null;
  authReady: boolean;
  dataReady: boolean;
  syncNote: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  authError: string | null;

  profile: UserProfile | null;
  settings: UserSettings | null;
  exercises: ExerciseItem[];
  templates: Record<DayKey, DayTemplate>;
  workouts: Record<string, WorkoutLog>;
  foods: FoodItem[];
  foodLogs: Record<string, FoodDayLog>;
  bottles: BottlePreset[];
  waterLogs: Record<string, WaterDayLog>;
  sleepLogs: Record<string, SleepLog>;
  weightLogs: Record<string, WeightLog>;
  naamJapLogs: Record<string, NaamJapDayLog>;

  saveProfile: (next: Omit<UserProfile, 'uid' | 'updatedAt'>) => Promise<void>;
  saveSettings: (next: Partial<Omit<UserSettings, 'uid' | 'updatedAt'>>) => Promise<void>;
  saveExercise: (item: Omit<ExerciseItem, 'uid'>) => Promise<void>;
  saveTemplate: (tpl: Omit<DayTemplate, 'uid'>) => Promise<void>;
  saveWorkout: (workout: Omit<WorkoutLog, 'uid' | 'updatedAt'>) => Promise<void>;
  deleteWorkout: (dateKey: string) => Promise<void>;
  saveFoodItem: (food: Omit<FoodItem, 'uid'>) => Promise<void>;
  deleteFoodItem: (foodId: string) => Promise<void>;
  saveFoodDayLog: (log: Omit<FoodDayLog, 'uid' | 'updatedAt'>) => Promise<void>;
  saveBottle: (bottle: Omit<BottlePreset, 'uid'>) => Promise<void>;
  deleteBottle: (bottleId: string) => Promise<void>;
  saveWaterDayLog: (log: Omit<WaterDayLog, 'uid' | 'updatedAt'>) => Promise<void>;
  saveSleepLog: (dateKey: string, hours: number) => Promise<void>;
  deleteSleepLog: (dateKey: string) => Promise<void>;
  saveWeightLog: (dateKey: string, weightKg: number) => Promise<void>;
  deleteWeightLog: (dateKey: string) => Promise<void>;
  saveNaamJapDayLog: (log: Omit<NaamJapDayLog, 'uid' | 'updatedAt'>) => Promise<void>;
  exportBackupJson: () => GymLogBackup;
  importBackupJson: (raw: unknown) => Promise<void>;
}

const GymDataContext = createContext<GymDataContextValue | null>(null);

const LOCAL_PREVIEW_STORAGE_KEY = 'gymlog_local_preview_v1';

function buildDefaultTemplatesMap(uid: string): Record<DayKey, DayTemplate> {
  const map = {} as Record<DayKey, DayTemplate>;
  for (const t of DEFAULT_TEMPLATES) {
    map[t.id] = { ...t, uid };
  }
  return map;
}

function getDevicePrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyThemeToDom(
  theme: ThemePreference,
  customization?: {
    accentHex?: string;
    gradientPreset?: GradientPreset;
    gradientStrength?: number;
    cardRadius?: number;
    naamJapGlow?: NaamJapGlowPreset;
    uiGlow?: UiGlowPreset;
  },
  persist = true,
  chromeSurface: 'surface' | 'bg' = 'surface'
) {
  if (typeof document === 'undefined') return;
  const snap = buildThemeCssSnapshot(theme, getDevicePrefersDark(), customization);
  const chrome = resolveSystemBarChrome(snap, chromeSurface);
  const root = document.documentElement;
  root.classList.toggle('dark', snap.isDark);
  root.style.colorScheme = chrome.colorScheme;

  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', chrome.themeColor);
  });
  const schemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (schemeMeta) {
    schemeMeta.setAttribute('content', chrome.colorScheme);
  }
  const appleBarMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleBarMeta) {
    appleBarMeta.setAttribute('content', chrome.appleStatusBarStyle);
  }

  root.style.setProperty('--bg', snap.bg);
  root.style.setProperty('--surface', snap.surface);
  root.style.setProperty('--border', snap.border);
  root.style.setProperty('--muted', snap.muted);
  root.style.setProperty('--accent', snap.accent);
  root.style.setProperty('--accent-fg', snap.accentFg);
  root.style.setProperty('--accent-ink', snap.accentInk);
  root.style.setProperty('--ui-glow', snap.uiGlow);
  root.dataset.uiGlow = snap.uiGlowEnabled ? 'on' : 'off';
  root.style.setProperty('--bg-gradient', snap.bgGradient);
  root.style.setProperty('--surface-gradient', snap.surfaceGradient);
  root.style.setProperty('--accent-gradient', snap.accentGradient);
  root.style.setProperty('--card-radius', snap.cardRadius);

  const glowPreset = resolveNaamJapGlow(customization?.naamJapGlow);
  const g = snap.isDark ? glowPreset.dark : glowPreset.light;
  root.style.setProperty('--nj-arc-start', g.arcStart);
  root.style.setProperty('--nj-arc-mid', g.arcMid);
  root.style.setProperty('--nj-arc-end', g.arcEnd);
  root.style.setProperty('--nj-ink', g.ink);
  root.style.setProperty('--nj-halo-stroke', g.haloStroke);
  root.style.setProperty('--nj-track-stroke', g.trackStroke);
  root.style.setProperty('--nj-pearl-lit', g.pearlLit);
  root.style.setProperty('--nj-pearl-idle', g.pearlIdle);
  root.style.setProperty('--nj-aura-bg', g.auraBg);
  root.style.setProperty('--nj-aura-goal-bg', g.auraGoalBg);
  root.style.setProperty('--nj-flare-bg', g.flareBg);
  root.style.setProperty('--nj-orb-bg', g.orbBg);
  root.style.setProperty('--nj-orb-border', g.orbBorder);
  root.style.setProperty('--nj-orb-hover-border', g.orbHoverBorder);
  root.style.setProperty('--nj-orb-shadow', g.orbShadow);
  root.style.setProperty('--nj-mini-orb-bg', g.miniOrbBg);
  root.style.setProperty('--nj-mini-aura-bg', g.miniAuraBg);
  root.style.setProperty('--nj-core-flash-bg', g.coreFlashBg);
  root.style.setProperty('--nj-ripple-border', g.rippleBorder);
  root.style.setProperty('--nj-spark-bg', g.sparkBg);
  root.style.setProperty('--nj-ember-bg', g.emberBg);
  root.style.setProperty('--nj-ground-shadow-bg', g.groundShadowBg);
  root.style.setProperty('--nj-bar-fill', g.barFill);
  root.style.setProperty('--nj-bar-soft', g.barSoft);
  root.style.setProperty('--nj-selected-border', g.selectedBorder);
  root.style.setProperty('--nj-selected-bg', g.selectedBg);
  root.style.setProperty('--nj-mantra-text', g.mantraText);
  root.style.setProperty('--nj-mantra-glow', g.mantraGlow);
  root.style.setProperty('--nj-count-text', g.countText);
  root.style.setProperty('--nj-sub-text', g.subText);

  if (persist) {
    try {
      localStorage.setItem(THEME_PREF_STORAGE_KEY, theme);
      localStorage.setItem(THEME_CACHE_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore storage errors
    }
  }
}

/**
 * Strips any signed-in user's custom accent, gradient, radius, or glow overrides
 * from both localStorage cache and the live DOM so the Sign-In page always uses
 * the clean default WinterArc palette (preserving only Light/Dark preference unless cleared).
 */
export function resetSignInThemeToDefault(
  themePref?: ThemePreference,
  clearThemePref = false
) {
  let effectivePref: ThemePreference = themePref ?? 'system';
  try {
    localStorage.removeItem(THEME_CACHE_STORAGE_KEY);
    if (clearThemePref) {
      localStorage.removeItem(THEME_PREF_STORAGE_KEY);
      effectivePref = themePref ?? 'system';
    } else if (!themePref) {
      const stored = localStorage.getItem(THEME_PREF_STORAGE_KEY);
      effectivePref = resolveEffectiveThemePreference(undefined, stored);
    }
  } catch {
    // ignore storage errors
  }
  applyThemeToDom(effectivePref, undefined, false, 'bg');
}

// ---------------------------------------------------------------------------
// First-run seed bundle (default exercises, templates, bottles, foods)
// ---------------------------------------------------------------------------
function createInitialSeedBundle(uid: string) {
  const nowIso = new Date().toISOString();

  const savedTheme = (() => {
    try {
      const t = localStorage.getItem('gymlog_theme');
      if (t === 'light' || t === 'dark' || t === 'system') return t;
    } catch {
      // ignore
    }
    return 'system' as ThemePreference;
  })();

  const settings: UserSettings = {
    uid,
    unit: 'kg',
    theme: savedTheme,
    calorieTarget: 2000,
    proteinTarget: 100,
    waterTargetMl: 2500,
    updatedAt: nowIso,
  };

  const exercises: ExerciseItem[] = DEFAULT_EXERCISES.map((e) => ({ ...e, uid }));
  const templates = buildDefaultTemplatesMap(uid);
  const bottles: BottlePreset[] = DEFAULT_BOTTLES.map((b) => ({ ...b, uid }));
  const foods: FoodItem[] = DEFAULT_FOODS.map((f) => ({ ...f, uid }));

  return { settings, exercises, templates, bottles, foods };
}

// ---------------------------------------------------------------------------
// Localhost/dev-only synthetic demo state (?autostart=preview&fresh=1)
// Never hits Firestore; guarded by src/utils/previewAuth.ts.
// ---------------------------------------------------------------------------
function createDemoPreviewState(previewMode: Exclude<LocalPreviewMode, 'none'>) {
  const showOnboarding = previewMode === 'onboarding';
  const showTabSetup = previewMode === 'tabsetup';
  const uid = 'preview-user';
  const base = createInitialSeedBundle(uid);
  const today = toLocalDateKey();
  const yest = addDaysToKey(today, -1);
  const twoDaysAgo = addDaysToKey(today, -2);
  const threeDaysAgo = addDaysToKey(today, -3);
  const fourDaysAgo = addDaysToKey(today, -4);
  const sevenDaysAgo = addDaysToKey(today, -7);
  const tenDaysAgo = addDaysToKey(today, -10);
  const nowIso = new Date().toISOString();

  const demoProfile: UserProfile | null = showOnboarding
    ? null
    : {
        uid,
        heightCm: ftInToCm(5, 9),
        weightKg: 70,
        age: 24,
        sex: 'male',
        activityDays: 5,
        goal: 'muscle_gain',
        onboarded: true,
        seeded: true,
        updatedAt: nowIso,
      };

  const demoSuggested = demoProfile
    ? calculateSuggestedTargets({
        heightCm: demoProfile.heightCm,
        weightKg: demoProfile.weightKg,
        age: demoProfile.age,
        sex: demoProfile.sex,
        activityDays: demoProfile.activityDays,
        goal: demoProfile.goal,
      })
    : null;

  const demoSettings: UserSettings = {
    ...base.settings,
    ...(demoSuggested
      ? {
          calorieTarget: demoSuggested.calories,
          proteinTarget: demoSuggested.protein,
          waterTargetMl: demoSuggested.waterMl,
        }
      : {}),
    naamJapEnabled: !showOnboarding && !showTabSetup,
    naamJapPrompted: !showOnboarding && !showTabSetup,
    naamJapTargetMalas: 16,
  };

  // Derive each demo workout's totalSets and totalVolumeKg from its actual exercises via
  // calculateWorkoutSummary() instead of hardcoded placeholder totals (which previously totaled
  // 11,950 kg instead of the true 8,480 kg).
  const makeDemoWorkout = (
    date: string,
    templateLabel: string,
    exercises: WorkoutExercise[]
  ): WorkoutLog => {
    const summary = calculateWorkoutSummary(exercises);
    return {
      date,
      uid,
      status: 'done',
      templateLabel,
      totalSets: summary.totalSets,
      totalVolumeKg: summary.totalVolumeKg,
      updatedAt: nowIso,
      exercises,
    };
  };

  const workouts: Record<string, WorkoutLog> = {
    [tenDaysAgo]: makeDemoWorkout(tenDaysAgo, 'Chest, Biceps, Triceps, Forearms', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [
          { id: 't1', weightType: 'weight', weightKg: 12.5, reps: 10 },
          { id: 't2', weightType: 'weight', weightKg: 15, reps: 10 },
        ],
      },
      {
        exerciseId: 'lat_pulldown',
        name: 'Lat Pulldown',
        category: 'Back',
        type: 'Cable',
        sets: [
          { id: 't3', weightType: 'weight', weightKg: 30, reps: 12 },
          { id: 't4', weightType: 'weight', weightKg: 32.5, reps: 10 },
        ],
      },
      {
        exerciseId: 'pushups',
        name: 'Pushups',
        category: 'Chest',
        type: 'Bodyweight',
        sets: [
          { id: 't5', weightType: 'bodyweight', weightKg: 0, reps: 12 },
          { id: 't6', weightType: 'bodyweight', weightKg: 0, reps: 10 },
        ],
      },
    ]),
    [sevenDaysAgo]: makeDemoWorkout(sevenDaysAgo, 'Legs, Core', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [
          { id: 's7_1', weightType: 'weight', weightKg: 17.5, reps: 10 },
        ],
      },
      {
        exerciseId: 'squats',
        name: 'Squats',
        category: 'Legs',
        type: 'Free weight',
        sets: [
          { id: 's7_2', weightType: 'weight', weightKg: 35, reps: 10 },
          { id: 's7_3', weightType: 'weight', weightKg: 42.5, reps: 8 },
        ],
      },
      {
        exerciseId: 'plank',
        name: 'Plank',
        category: 'Core',
        type: 'Bodyweight',
        sets: [
          { id: 's7_4', weightType: 'bodyweight', weightKg: 0, reps: 50 },
        ],
      },
    ]),
    [fourDaysAgo]: makeDemoWorkout(fourDaysAgo, 'Chest, Biceps, Triceps, Forearms', [
      {
        exerciseId: 'flat_db_press',
        name: 'Flat Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [
          { id: 'd1', weightType: 'weight', weightKg: 15, reps: 10 },
          { id: 'd2', weightType: 'weight', weightKg: 17.5, reps: 10 },
          { id: 'd3', weightType: 'weight', weightKg: 20, reps: 8 },
        ],
      },
      {
        exerciseId: 'dumbbell_curl',
        name: 'Dumbbell Curl',
        category: 'Biceps',
        type: 'Free weight',
        sets: [
          { id: 'd4', weightType: 'weight', weightKg: 7.5, reps: 12 },
          { id: 'd5', weightType: 'weight', weightKg: 10, reps: 10 },
        ],
      },
      {
        exerciseId: 'tricep_pushdown',
        name: 'Tricep Pushdown',
        category: 'Triceps',
        type: 'Cable',
        sets: [
          { id: 'd6', weightType: 'weight', weightKg: 20, reps: 12 },
          { id: 'd7', weightType: 'weight', weightKg: 22.5, reps: 10 },
        ],
      },
    ]),
    [threeDaysAgo]: makeDemoWorkout(threeDaysAgo, 'Shoulders, Back', [
      {
        exerciseId: 'lat_pulldown',
        name: 'Lat Pulldown',
        category: 'Back',
        type: 'Cable',
        sets: [
          { id: 'b1', weightType: 'weight', weightKg: 35, reps: 12 },
          { id: 'b2', weightType: 'weight', weightKg: 40, reps: 10 },
          { id: 'b3', weightType: 'weight', weightKg: 40, reps: 10 },
        ],
      },
      {
        exerciseId: 'db_shoulder_press',
        name: 'Dumbbell Shoulder Press',
        category: 'Shoulders',
        type: 'Free weight',
        sets: [
          { id: 's1', weightType: 'weight', weightKg: 12.5, reps: 10 },
          { id: 's2', weightType: 'weight', weightKg: 12.5, reps: 10 },
          { id: 's3', weightType: 'weight', weightKg: 15, reps: 8 },
        ],
      },
    ]),
    [twoDaysAgo]: makeDemoWorkout(twoDaysAgo, 'Legs, Core', [
      {
        exerciseId: 'squats',
        name: 'Squats',
        category: 'Legs',
        type: 'Free weight',
        sets: [
          { id: 'l1', weightType: 'weight', weightKg: 40, reps: 10 },
          { id: 'l2', weightType: 'weight', weightKg: 50, reps: 8 },
          { id: 'l3', weightType: 'weight', weightKg: 50, reps: 8 },
        ],
      },
      {
        exerciseId: 'leg_press',
        name: 'Leg Press',
        category: 'Legs',
        type: 'Machine',
        sets: [
          { id: 'l4', weightType: 'weight', weightKg: 80, reps: 12 },
          { id: 'l5', weightType: 'weight', weightKg: 90, reps: 10 },
        ],
      },
    ]),
    [yest]: makeDemoWorkout(yest, 'Chest, Biceps, Triceps, Forearms', [
      {
        exerciseId: 'incline_chest_press',
        name: 'Incline Chest Press',
        category: 'Chest',
        type: 'Machine',
        weightInputMode: 'plates',
        sets: [
          { id: 'y0a', weightType: 'weight', weightKg: 20, loadMode: 'plates', perSideKg: 10, reps: 12 },
          { id: 'y0b', weightType: 'weight', weightKg: 30, loadMode: 'plates', perSideKg: 15, reps: 10 },
        ],
      },
      {
        exerciseId: 'incline_db_press',
        name: 'Incline Dumbbell Press',
        category: 'Chest',
        type: 'Free weight',
        sets: [
          { id: 'y1', weightType: 'weight', weightKg: 15, reps: 10 },
          { id: 'y2', weightType: 'weight', weightKg: 17.5, reps: 10 },
        ],
      },
      {
        exerciseId: 'pushups',
        name: 'Pushups',
        category: 'Chest',
        type: 'Bodyweight',
        sets: [
          { id: 'y3', weightType: 'bodyweight', weightKg: 0, reps: 18 },
          { id: 'y4', weightType: 'bodyweight', weightKg: 0, reps: 15 },
        ],
      },
    ]),
  };

  const foodLogs: Record<string, FoodDayLog> = {
    [threeDaysAgo]: {
      date: threeDaysAgo,
      uid,
      updatedAt: nowIso,
      entries: [
        {
          id: 'df1',
          foodId: 'demo_oats',
          name: 'Oats & Whey Bowl',
          servingSize: '1g',
          quantity: 450,
          caloriesPerServing: 2.2,
          proteinPerServing: 0.11,
          meal: 'Breakfast',
          loggedAt: nowIso,
        },
        {
          id: 'df2',
          foodId: 'demo_chicken_rice',
          name: 'Chicken & Rice',
          servingSize: '1g',
          quantity: 700,
          caloriesPerServing: 2.35,
          proteinPerServing: 0.085,
          meal: 'Dinner',
          loggedAt: nowIso,
        },
      ],
    },
    [twoDaysAgo]: {
      date: twoDaysAgo,
      uid,
      updatedAt: nowIso,
      entries: [
        {
          id: 'df3',
          foodId: 'demo_paneer',
          name: 'Paneer Bhurji & Roti',
          servingSize: '1g',
          quantity: 600,
          caloriesPerServing: 2.8,
          proteinPerServing: 0.1,
          meal: 'Lunch',
          loggedAt: nowIso,
        },
      ],
    },
    [yest]: {
      date: yest,
      uid,
      updatedAt: nowIso,
      entries: [
        {
          id: 'df4',
          foodId: 'demo_oats',
          name: 'Oats & Whey Bowl',
          servingSize: '1g',
          quantity: 500,
          caloriesPerServing: 2.2,
          proteinPerServing: 0.11,
          meal: 'Breakfast',
          loggedAt: nowIso,
        },
        {
          id: 'df5',
          foodId: 'demo_chicken_rice',
          name: 'Chicken & Rice',
          servingSize: '1g',
          quantity: 700,
          caloriesPerServing: 2.35,
          proteinPerServing: 0.085,
          meal: 'Dinner',
          loggedAt: nowIso,
        },
      ],
    },
  };

  const waterLogs: Record<string, WaterDayLog> = {
    [yest]: {
      date: yest,
      uid,
      updatedAt: nowIso,
      entries: [
        { id: 'w1', bottleName: 'Big bottle', ml: 1000, loggedAt: nowIso },
        { id: 'w2', bottleName: 'Big bottle', ml: 1000, loggedAt: nowIso },
        { id: 'w3', bottleName: 'Bottle', ml: 500, loggedAt: nowIso },
      ],
    },
    [today]: {
      date: today,
      uid,
      updatedAt: nowIso,
      entries: [
        { id: 'tw1', bottleName: 'Bottle', ml: 500, loggedAt: nowIso },
        { id: 'tw2', bottleName: 'Glass', ml: 250, loggedAt: nowIso },
      ],
    },
  };

  const sleepLogs: Record<string, SleepLog> = {
    [threeDaysAgo]: { date: threeDaysAgo, uid, hours: 6.5, updatedAt: nowIso },
    [twoDaysAgo]: { date: twoDaysAgo, uid, hours: 7.0, updatedAt: nowIso },
    [yest]: { date: yest, uid, hours: 6.5, updatedAt: nowIso },
  };

  const weightLogs: Record<string, WeightLog> = showOnboarding
    ? {}
    : {
        [fourDaysAgo]: { date: fourDaysAgo, uid, weightKg: 69.5, updatedAt: nowIso },
        [twoDaysAgo]: { date: twoDaysAgo, uid, weightKg: 69.8, updatedAt: nowIso },
        [yest]: { date: yest, uid, weightKg: 70.0, updatedAt: nowIso },
      };

  const naamJapLogs: Record<string, NaamJapDayLog> = showOnboarding
    ? {}
    : {
        [fourDaysAgo]: {
          date: fourDaysAgo,
          uid,
          completedMalas: 12,
          currentBeads: 0,
          totalBeads: 12 * 108,
          entries: [
            { id: 'nj_4a', malas: 8, beads: 8 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
            { id: 'nj_4b', malas: 4, beads: 4 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
          ],
          updatedAt: nowIso,
        },
        [threeDaysAgo]: {
          date: threeDaysAgo,
          uid,
          completedMalas: 16,
          currentBeads: 0,
          totalBeads: 16 * 108,
          entries: [
            { id: 'nj_3a', malas: 16, beads: 16 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
          ],
          updatedAt: nowIso,
        },
        [twoDaysAgo]: {
          date: twoDaysAgo,
          uid,
          completedMalas: 16,
          currentBeads: 0,
          totalBeads: 16 * 108,
          entries: [
            { id: 'nj_2a', malas: 10, beads: 10 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
            { id: 'nj_2b', malas: 6, beads: 6 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
          ],
          updatedAt: nowIso,
        },
        [yest]: {
          date: yest,
          uid,
          completedMalas: 16,
          currentBeads: 0,
          totalBeads: 16 * 108,
          entries: [
            { id: 'nj_1a', malas: 8, beads: 8 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
            { id: 'nj_1b', malas: 8, beads: 8 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
          ],
          updatedAt: nowIso,
        },
        [today]: {
          date: today,
          uid,
          completedMalas: 6,
          currentBeads: 0,
          totalBeads: 6 * 108,
          entries: [
            { id: 'nj_t1', malas: 4, beads: 4 * 108, source: 'quick', mantra: 'Radha Naam', loggedAt: nowIso },
            { id: 'nj_t2', malas: 2, beads: 2 * 108, source: 'tap', mantra: 'Radha Naam', loggedAt: nowIso },
          ],
          updatedAt: nowIso,
        },
      };

  const demoFoods: FoodItem[] = [
    {
      id: 'demo_oats',
      uid,
      name: 'Oats & Whey Bowl',
      servingSize: '1g',
      calories: 2.2,
      protein: 0.11,
      category: 'Custom',
      isCustom: true,
    },
    {
      id: 'demo_chicken_rice',
      uid,
      name: 'Chicken & Rice',
      servingSize: '1g',
      calories: 2.35,
      protein: 0.085,
      category: 'Custom',
      isCustom: true,
    },
    {
      id: 'demo_paneer',
      uid,
      name: 'Paneer Bhurji & Roti',
      servingSize: '1g',
      calories: 2.8,
      protein: 0.1,
      category: 'Custom',
      isCustom: true,
    },
  ];

  return {
    ...base,
    profile: demoProfile,
    settings: demoSettings,
    foods: demoFoods,
    workouts: showOnboarding ? {} : workouts,
    foodLogs: showOnboarding ? {} : foodLogs,
    waterLogs: showOnboarding ? {} : waterLogs,
    sleepLogs: showOnboarding ? {} : sleepLogs,
    weightLogs,
    naamJapLogs,
  };
}

// ---------------------------------------------------------------------------
// Firestore payload sanitizers — MUST stay synced with firestore.rules hasOnly()
// ---------------------------------------------------------------------------
function sanitizeExercise(item: ExerciseItem): ExerciseItem {
  const clean: ExerciseItem = {
    id: item.id.slice(0, 128),
    uid: item.uid,
    name: item.name.trim().slice(0, 120),
    category: item.category,
    type: item.type,
    isCustom: Boolean(item.isCustom),
    hidden: Boolean(item.hidden),
  };
  if (item.machineName !== undefined) clean.machineName = item.machineName.slice(0, 120);
  if (item.imageUrl !== undefined) clean.imageUrl = item.imageUrl.slice(0, 1024);
  if (item.notes !== undefined) clean.notes = item.notes.slice(0, 500);
  return clean;
}

function sanitizeFood(item: FoodItem): FoodItem {
  const clean: FoodItem = {
    id: item.id.slice(0, 128),
    uid: item.uid,
    name: item.name.trim().slice(0, 140),
    servingSize: item.servingSize.trim().slice(0, 80),
    calories: Math.min(5000, Math.max(0, Number(item.calories) || 0)),
    protein: Math.min(500, Math.max(0, Number(item.protein) || 0)),
    isCustom: Boolean(item.isCustom),
  };
  if (item.category !== undefined) clean.category = item.category.slice(0, 60);
  const normalizedDefault = normalizeDefaultGrams(item.defaultGrams);
  if (normalizedDefault !== undefined) clean.defaultGrams = normalizedDefault;
  return clean;
}

const VALID_WEIGHT_TYPES = new Set<WeightType>(['bodyweight', 'machine_only', 'weight']);

function sanitizeWeightType(val: unknown): WeightType {
  return typeof val === 'string' && VALID_WEIGHT_TYPES.has(val as WeightType)
    ? (val as WeightType)
    : 'weight';
}

function sanitizeLoadMode(val: unknown): WeightInputMode | undefined {
  return val === 'plates' || val === 'total' ? val : undefined;
}

function sanitizeOptionalWeight(val: unknown, max: number = 500): number | undefined {
  if (val === undefined || val === null) return undefined;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.min(max, Math.round(n * 100) / 100);
}

function sanitizeWorkoutDrop(drop: WorkoutDrop, fallbackId: string): WorkoutDrop {
  const rawWeight = Number(drop?.weightKg);
  const rawReps = Number(drop?.reps);
  const loadMode = sanitizeLoadMode(drop?.loadMode);
  const perSideKg = loadMode === 'plates' ? sanitizeOptionalWeight(drop?.perSideKg, 500) : undefined;
  const barWeightKg = loadMode === 'plates' ? sanitizeOptionalWeight(drop?.barWeightKg, 100) : undefined;
  return {
    id: (typeof drop?.id === 'string' && drop.id.trim() ? drop.id : fallbackId).slice(0, 64),
    weightType: sanitizeWeightType(drop?.weightType),
    weightKg: Number.isFinite(rawWeight)
      ? Math.min(1000, Math.max(0, Math.round(rawWeight * 100) / 100))
      : 0,
    reps: Number.isFinite(rawReps) ? Math.min(3600, Math.max(0, Math.round(rawReps))) : 0,
    ...(loadMode ? { loadMode } : {}),
    ...(perSideKg !== undefined ? { perSideKg } : {}),
    ...(barWeightKg !== undefined && barWeightKg > 0 ? { barWeightKg } : {}),
  };
}

function sanitizeWorkoutSet(set: WorkoutSet, fallbackId: string): WorkoutSet {
  const rawWeight = Number(set?.weightKg);
  const rawReps = Number(set?.reps);
  const loadMode = sanitizeLoadMode(set?.loadMode);
  const perSideKg = loadMode === 'plates' ? sanitizeOptionalWeight(set?.perSideKg, 500) : undefined;
  const barWeightKg = loadMode === 'plates' ? sanitizeOptionalWeight(set?.barWeightKg, 100) : undefined;
  const cleanDrops =
    Array.isArray(set?.drops) && set.drops.length > 0
      ? set.drops
          .slice(0, MAX_DROPS_PER_SET)
          .map((d, dIdx) => sanitizeWorkoutDrop(d, `${fallbackId}_d${dIdx + 1}`))
      : undefined;

  return {
    id: (typeof set?.id === 'string' && set.id.trim() ? set.id : fallbackId).slice(0, 64),
    weightType: sanitizeWeightType(set?.weightType),
    weightKg: Number.isFinite(rawWeight)
      ? Math.min(1000, Math.max(0, Math.round(rawWeight * 100) / 100))
      : 0,
    reps: Number.isFinite(rawReps) ? Math.min(3600, Math.max(0, Math.round(rawReps))) : 0,
    ...(loadMode ? { loadMode } : {}),
    ...(perSideKg !== undefined ? { perSideKg } : {}),
    ...(barWeightKg !== undefined && barWeightKg > 0 ? { barWeightKg } : {}),
    ...(cleanDrops ? { drops: cleanDrops } : {}),
  };
}

function sanitizeWorkoutExercises(list: WorkoutExercise[] | undefined): WorkoutExercise[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 50).map((ex, exIdx) => {
    const weightInputMode = sanitizeLoadMode(ex.weightInputMode);
    return {
      exerciseId: String(ex.exerciseId || `ex_${exIdx + 1}`).slice(0, 128),
      name: String(ex.name || 'Exercise').slice(0, 120),
      category: ex.category,
      type: ex.type,
      ...(ex.imageUrl !== undefined ? { imageUrl: String(ex.imageUrl).slice(0, 1024) } : {}),
      ...(ex.notes !== undefined ? { notes: String(ex.notes).slice(0, 500) } : {}),
      ...(ex.targetNote !== undefined ? { targetNote: String(ex.targetNote).slice(0, 300) } : {}),
      ...(ex.completed === true ? { completed: true } : {}),
      ...(weightInputMode ? { weightInputMode } : {}),
      sets: Array.isArray(ex.sets)
        ? ex.sets
            .slice(0, 40)
            .map((s, sIdx) => sanitizeWorkoutSet(s, `s_${exIdx + 1}_${sIdx + 1}`))
        : [],
    };
  });
}

const WORKOUT_WRITE_DEBOUNCE_MS = 400;

// ---------------------------------------------------------------------------
// Provider state, debounced Firestore writer & real-time collection sync
// ---------------------------------------------------------------------------
export const GymDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const previewMode = getBrowserLocalPreviewMode();
  const isDemoMode = previewMode !== 'none';
  const forceFreshPreview =
    typeof window !== 'undefined' && shouldResetLocalPreviewStorage(window.location.search);

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [demoSignedOut, setDemoSignedOut] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(isDemoMode);
  const [dataReady, setDataReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [templates, setTemplates] = useState<Record<DayKey, DayTemplate>>(() =>
    buildDefaultTemplatesMap('guest')
  );
  const [workouts, setWorkouts] = useState<Record<string, WorkoutLog>>({});
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [foodLogs, setFoodLogs] = useState<Record<string, FoodDayLog>>({});
  const [bottles, setBottles] = useState<BottlePreset[]>([]);
  const [waterLogs, setWaterLogs] = useState<Record<string, WaterDayLog>>({});
  const [sleepLogs, setSleepLogs] = useState<Record<string, SleepLog>>({});
  const [weightLogs, setWeightLogs] = useState<Record<string, WeightLog>>({});
  const [naamJapLogs, setNaamJapLogs] = useState<Record<string, NaamJapDayLog>>({});

  const seedingRef = useRef<string | null>(null);
  const syncedDefaultExercisesUidRef = useRef<string | null>(null);
  const migratedChestPressUidRef = useRef<string | null>(null);
  const deletingAccountRef = useRef<boolean>(false);

  const workoutsRef = useRef(workouts);
  workoutsRef.current = workouts;
  const foodLogsRef = useRef(foodLogs);
  foodLogsRef.current = foodLogs;
  const waterLogsRef = useRef(waterLogs);
  waterLogsRef.current = waterLogs;
  const bottlesRef = useRef(bottles);
  bottlesRef.current = bottles;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const pendingWorkoutWritesRef = useRef<
    Map<string, { timer: number; uid: string; docData: WorkoutLog }>
  >(new Map());
  const pendingNaamJapWritesRef = useRef<
    Map<string, { seq: number; docData: NaamJapDayLog }>
  >(new Map());
  const nextNaamJapWriteSeqRef = useRef(0);
  const hasLoadedSettings = settings !== null;

  // Sync theme and palette gradient customization to DOM:
  // - Signed-out users always see the clean default WinterArc palette (never a previous account's custom theme)
  // - Signed-in users get their full persisted theme once settings load without startup flash
  useEffect(() => {
    const isSignedIn = isDemoMode ? !demoSignedOut : Boolean(fbUser);

    if (authReady && !isSignedIn) {
      let storedTheme: string | null = null;
      try {
        storedTheme = localStorage.getItem(THEME_PREF_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      const signInPref = resolveEffectiveThemePreference(undefined, storedTheme);
      resetSignInThemeToDefault(signInPref, false);

      if (signInPref === 'system' && window.matchMedia) {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onChange = () => applyThemeToDom('system', undefined, false, 'bg');
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
      }
      return;
    }

    let storedTheme: string | null = null;
    try {
      storedTheme = localStorage.getItem(THEME_PREF_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }

    const themePref = resolveEffectiveThemePreference(settings?.theme, storedTheme);
    const chromeSurface = profile?.onboarded ? 'surface' : 'bg';
    const custom = {
      accentHex: settings?.accentHex,
      gradientPreset: settings?.gradientPreset,
      gradientStrength: settings?.gradientStrength,
      cardRadius: settings?.cardRadius,
      naamJapGlow: settings?.naamJapGlow,
      uiGlow: settings?.uiGlow,
    };

    // Only apply & persist once settings are loaded (before that, index.html already applied the cached theme)
    if (hasLoadedSettings) {
      applyThemeToDom(themePref, custom, true, chromeSurface);
    }

    if (themePref === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => applyThemeToDom('system', custom, hasLoadedSettings, chromeSurface);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
  }, [
    authReady,
    isDemoMode,
    demoSignedOut,
    fbUser,
    profile?.onboarded,
    hasLoadedSettings,
    settings?.theme,
    settings?.accentHex,
    settings?.gradientPreset,
    settings?.gradientStrength,
    settings?.cardRadius,
    settings?.naamJapGlow,
    settings?.uiGlow,
  ]);

  // Demo mode initialization (?autostart=1, ?autostart=onboarding, or ?autostart=tabsetup) for dev/localhost verification
  useEffect(() => {
    if (previewMode === 'none') return;
    if (previewMode === 'dashboard' && !forceFreshPreview) {
      try {
        const saved = localStorage.getItem(LOCAL_PREVIEW_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          setProfile(parsed.profile ?? null);
          setSettings(parsed.settings ?? null);
          const savedExercises: ExerciseItem[] = Array.isArray(parsed.exercises) ? parsed.exercises : [];
          const savedExIds = new Set(savedExercises.map((e) => e.id));
          const missingDefaults: ExerciseItem[] = DEFAULT_EXERCISES.filter((e) => !savedExIds.has(e.id)).map(
            (e) => ({ ...e, uid: 'preview-user' })
          );
          const mergedExercises =
            missingDefaults.length > 0 ? [...savedExercises, ...missingDefaults] : savedExercises;
          setExercises(mergedExercises);
          setTemplates(parsed.templates || buildDefaultTemplatesMap('preview-user'));
          setWorkouts(parsed.workouts || {});
          setFoods(parsed.foods || []);
          setFoodLogs(parsed.foodLogs || {});
          setBottles(parsed.bottles || []);
          setWaterLogs(parsed.waterLogs || {});
          setSleepLogs(parsed.sleepLogs || {});
          setWeightLogs(parsed.weightLogs || {});
          setNaamJapLogs(parsed.naamJapLogs || {});
          if (missingDefaults.length > 0) {
            try {
              localStorage.setItem(
                LOCAL_PREVIEW_STORAGE_KEY,
                JSON.stringify({ ...parsed, exercises: mergedExercises })
              );
            } catch {
              // ignore storage errors
            }
          }
          setDataReady(true);
          return;
        }
      } catch {
        // fall through to fresh demo seed
      }
    }
    const demo = createDemoPreviewState(previewMode);
    setProfile(demo.profile);
    setSettings(demo.settings);
    setExercises(demo.exercises);
    setTemplates(demo.templates);
    setWorkouts(demo.workouts);
    setFoods(demo.foods);
    setFoodLogs(demo.foodLogs);
    setBottles(demo.bottles);
    setWaterLogs(demo.waterLogs);
    setSleepLogs(demo.sleepLogs);
    setWeightLogs(demo.weightLogs);
    setNaamJapLogs(demo.naamJapLogs);
    try {
      localStorage.setItem(LOCAL_PREVIEW_STORAGE_KEY, JSON.stringify(demo));
    } catch {
      // ignore
    }
    setDataReady(true);
  }, [isDemoMode, previewMode, forceFreshPreview]);

  // Persist demo state changes
  const persistDemoState = useCallback(
    (patch: Partial<ReturnType<typeof createDemoPreviewState>>) => {
      if (!isDemoMode) return;
      try {
        const curRaw = localStorage.getItem(LOCAL_PREVIEW_STORAGE_KEY);
        const cur = curRaw ? JSON.parse(curRaw) : {};
        localStorage.setItem(LOCAL_PREVIEW_STORAGE_KEY, JSON.stringify({ ...cur, ...patch }));
      } catch {
        // ignore
      }
    },
    [isDemoMode]
  );

  // Real Firebase Auth listener — immediately hydrate from local snapshot cache so resumes show zero loading spinner
  useEffect(() => {
    if (isDemoMode) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
      if (!u) {
        deletingAccountRef.current = false;
        setProfile(null);
        setSettings(null);
        setExercises([]);
        setWorkouts({});
        setFoods([]);
        setFoodLogs({});
        setBottles([]);
        setWaterLogs({});
        setSleepLogs({});
        setWeightLogs({});
        setNaamJapLogs({});
        setDataReady(false);
        seedingRef.current = null;
        syncedDefaultExercisesUidRef.current = null;
        return;
      }

      const cached = readCachedWorkspace(u.uid);
      if (cached) {
        setProfile(cached.profile);
        setSettings(cached.settings);
        if (cached.exercises.length > 0) setExercises(cached.exercises);
        if (Object.keys(cached.templates).length > 0) setTemplates(cached.templates);
        setWorkouts(cached.workouts);
        setFoods(cached.foods);
        setFoodLogs(cached.foodLogs);
        setBottles(cached.bottles);
        setWaterLogs(cached.waterLogs);
        setSleepLogs(cached.sleepLogs);
        setWeightLogs(cached.weightLogs);
        setNaamJapLogs(cached.naamJapLogs);
        setDataReady(true);
      }
    });
    return () => unsub();
  }, [isDemoMode]);

  // Seed user's initial library & neutral settings in Firestore on first login (never pre-filling personal body stats)
  const ensureSeeded = useCallback(async (uid: string) => {
    if (seedingRef.current === uid) return { profile: undefined as UserProfile | null | undefined, settings: undefined as UserSettings | null | undefined };
    seedingRef.current = uid;
    const settingsRef = doc(db, 'users', uid, 'settings', 'main');
    const profileRef = doc(db, 'users', uid, 'profile', 'main');
    try {
      const [settingsSnap, profileSnap] = await Promise.all([
        getDoc(settingsRef),
        getDoc(profileRef),
      ]);
      const fetchedProfile = profileSnap.exists() ? (profileSnap.data() as UserProfile) : null;
      const fetchedSettings = settingsSnap.exists() ? (settingsSnap.data() as UserSettings) : null;
      if (settingsSnap.exists() || (profileSnap.exists() && profileSnap.data()?.seeded === true)) {
        return { profile: fetchedProfile, settings: fetchedSettings };
      }
    } catch (err) {
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}/settings/main`);
      }
    }

    const seed = createInitialSeedBundle(uid);
    const ops: Array<{ ref: ReturnType<typeof doc>; data: unknown }> = [];
    ops.push({ ref: doc(db, 'users', uid, 'settings', 'main'), data: seed.settings });
    for (const ex of seed.exercises) {
      ops.push({ ref: doc(db, 'users', uid, 'exercises', ex.id), data: sanitizeExercise(ex) });
    }
    for (const t of Object.values(seed.templates)) {
      ops.push({ ref: doc(db, 'users', uid, 'templates', t.id), data: t });
    }
    for (const b of seed.bottles) {
      ops.push({ ref: doc(db, 'users', uid, 'bottles', b.id), data: b });
    }

    try {
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        for (const item of ops.slice(i, i + 400)) {
          batch.set(item.ref, item.data as Record<string, unknown>);
        }
        await batch.commit();
      }
    } catch (err) {
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/seed`);
      }
      setSyncNote('Will retry when online');
    }
    return { profile: null, settings: seed.settings };
  }, []);

  const fbUid = fbUser?.uid ?? null;

  // Attach Firestore onSnapshot listeners once authenticated
  useEffect(() => {
    if (isDemoMode || !authReady || !fbUid) return;
    const uid = fbUid;
    let mounted = true;

    let profileSettled = false;
    let settingsSettled = false;
    const markReadyIfSettled = () => {
      if (mounted && profileSettled && settingsSettled) {
        setDataReady(true);
      }
    };

    ensureSeeded(uid)
      .then((initial) => {
        if (!mounted) return;
        if (initial.profile !== undefined && !profileSettled) {
          setProfile(initial.profile);
          profileSettled = true;
        }
        if (initial.settings !== undefined && !settingsSettled) {
          if (initial.settings) setSettings(initial.settings);
          settingsSettled = true;
        }
        markReadyIfSettled();
      })
      .catch(() => {
        // onSnapshot listeners below will settle profile & settings
      });

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'profile', 'main'),
        (snap) => {
          setProfile(snap.exists() ? (snap.data() as UserProfile) : null);
          profileSettled = true;
          markReadyIfSettled();
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/profile/main`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'settings', 'main'),
        (snap) => {
          if (snap.exists()) setSettings(snap.data() as UserSettings);
          settingsSettled = true;
          markReadyIfSettled();
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/settings/main`)
      )
    );

    let exercisesSnapLoaded = false;
    let templatesSnapLoaded = false;
    let workoutsSnapLoaded = false;
    let latestExercisesSnap: ExerciseItem[] = [];
    let latestTemplatesSnap: Record<DayKey, DayTemplate> = buildDefaultTemplatesMap(uid);
    let latestWorkoutsSnap: Record<string, WorkoutLog> = {};

    const maybeRunChestPressToInclineMigration = () => {
      if (
        deletingAccountRef.current ||
        migratedChestPressUidRef.current === uid ||
        !exercisesSnapLoaded ||
        !templatesSnapLoaded ||
        !workoutsSnapLoaded ||
        latestExercisesSnap.length === 0
      ) {
        return;
      }

      if (!needsChestPressToInclineMigration(latestExercisesSnap)) {
        migratedChestPressUidRef.current = uid;
        return;
      }

      migratedChestPressUidRef.current = uid;
      const legacyCustom = findDuplicateCustomInclineExercise(latestExercisesSnap);
      const extraSourceIds = legacyCustom ? [legacyCustom.id] : [];
      const inclineExercise = sanitizeExercise(buildInclineChestPressExercise(uid, legacyCustom));
      const { workouts: migratedWorkouts, changedDates } = migrateWorkoutsChestPressToIncline(
        latestWorkoutsSnap,
        extraSourceIds
      );
      const { templates: migratedTemplates, changedDayKeys } = migrateTemplatesChestPressToIncline(
        latestTemplatesSnap,
        extraSourceIds
      );

      // Update local state immediately so PRs, Milestones, and Workout history reflect Incline Chest Press right away
      if (changedDates.length > 0) {
        workoutsRef.current = migratedWorkouts;
        setWorkouts(migratedWorkouts);
      }
      if (changedDayKeys.length > 0) {
        setTemplates(migratedTemplates);
      }
      setExercises((prev) => {
        const mapped = prev.map((e) =>
          legacyCustom && e.id === legacyCustom.id ? { ...e, hidden: true } : e
        );
        return mapped.some((e) => e.id === INCLINE_CHEST_PRESS_ID)
          ? mapped
          : [...mapped, inclineExercise];
      });

      // Persist workouts + templates first, then write incline_chest_press marker doc last so offline interruption retries safely
      const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
      for (const dateKey of changedDates) {
        const w = migratedWorkouts[dateKey];
        if (w) {
          ops.push({
            ref: doc(db, 'users', uid, 'workouts', dateKey),
            data: w as unknown as Record<string, unknown>,
          });
        }
      }
      for (const dayKey of changedDayKeys) {
        const tpl = migratedTemplates[dayKey];
        if (tpl) {
          ops.push({
            ref: doc(db, 'users', uid, 'templates', dayKey),
            data: tpl as unknown as Record<string, unknown>,
          });
        }
      }
      if (legacyCustom) {
        ops.push({
          ref: doc(db, 'users', uid, 'exercises', legacyCustom.id),
          data: sanitizeExercise({ ...legacyCustom, hidden: true }) as unknown as Record<
            string,
            unknown
          >,
        });
      }
      ops.push({
        ref: doc(db, 'users', uid, 'exercises', inclineExercise.id),
        data: inclineExercise as unknown as Record<string, unknown>,
      });

      (async () => {
        try {
          for (let i = 0; i < ops.length; i += 400) {
            const batch = writeBatch(db);
            for (const op of ops.slice(i, i + 400)) {
              batch.set(op.ref, op.data);
            }
            await batch.commit();
          }
        } catch {
          migratedChestPressUidRef.current = null;
        }
      })();
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'exercises'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ExerciseItem);
          latestExercisesSnap = list;
          exercisesSnapLoaded = true;
          setExercises(list);

          // Backfill newly added default exercises once per session for already-seeded users
          // (hold back incline_chest_press until atomic Chest Press -> Incline migration completes)
          if (!deletingAccountRef.current && list.length > 0 && syncedDefaultExercisesUidRef.current !== uid) {
            syncedDefaultExercisesUidRef.current = uid;
            const existingIds = new Set(list.map((e) => e.id));
            const missing = DEFAULT_EXERCISES.filter(
              (e) => !existingIds.has(e.id) && e.id !== INCLINE_CHEST_PRESS_ID
            );
            if (missing.length > 0) {
              for (let i = 0; i < missing.length; i += 400) {
                const batch = writeBatch(db);
                for (const ex of missing.slice(i, i + 400)) {
                  batch.set(
                    doc(db, 'users', uid, 'exercises', ex.id),
                    sanitizeExercise({ ...ex, uid })
                  );
                }
                batch.commit().catch(() => {
                  // Retry next session if offline
                  syncedDefaultExercisesUidRef.current = null;
                });
              }
            }
          }

          maybeRunChestPressToInclineMigration();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/exercises`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'templates'), where('uid', '==', uid)),
        (snap) => {
          const map = buildDefaultTemplatesMap(uid);
          for (const d of snap.docs) {
            const tpl = d.data() as DayTemplate;
            map[tpl.id] = tpl;
          }
          latestTemplatesSnap = map;
          templatesSnapLoaded = true;
          setTemplates(map);
          maybeRunChestPressToInclineMigration();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/templates`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'workouts'), where('uid', '==', uid)),
        (snap) => {
          const map: Record<string, WorkoutLog> = {};
          for (const d of snap.docs) map[d.id] = d.data() as WorkoutLog;
          // Preserve any locally edited workouts waiting in the debounce queue so background reconnects never clobber recent edits
          for (const [dateKey, pending] of pendingWorkoutWritesRef.current.entries()) {
            if (pending.uid === uid) {
              map[dateKey] = pending.docData;
            }
          }
          latestWorkoutsSnap = map;
          workoutsSnapLoaded = true;
          setWorkouts(map);
          maybeRunChestPressToInclineMigration();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/workouts`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'customFoods'), where('uid', '==', uid)),
        (snap) => {
          const all = snap.docs.map((d) => d.data() as FoodItem);
          const customOnly = all.filter((f) => f.isCustom === true);
          setFoods(customOnly);

          // Remove any legacy pre-seeded (isCustom: false) dishes once
          const staleSeeded = snap.docs.filter((d) => (d.data() as FoodItem).isCustom === false);
          if (staleSeeded.length > 0) {
            for (let i = 0; i < staleSeeded.length; i += 400) {
              const batch = writeBatch(db);
              for (const staleDoc of staleSeeded.slice(i, i + 400)) {
                batch.delete(staleDoc.ref);
              }
              batch.commit().catch(() => {
                // ignore offline batch delete failures; UI already filters them out
              });
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/customFoods`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'foodLogs'), where('uid', '==', uid)),
        (snap) => {
          const map: Record<string, FoodDayLog> = {};
          for (const d of snap.docs) map[d.id] = d.data() as FoodDayLog;
          setFoodLogs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/foodLogs`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'bottles'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as BottlePreset);
          setBottles(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bottles`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'waterLogs'), where('uid', '==', uid)),
        (snap) => {
          const map: Record<string, WaterDayLog> = {};
          for (const d of snap.docs) map[d.id] = d.data() as WaterDayLog;
          setWaterLogs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/waterLogs`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'sleep'), where('uid', '==', uid)),
        (snap) => {
          const map: Record<string, SleepLog> = {};
          for (const d of snap.docs) map[d.id] = d.data() as SleepLog;
          setSleepLogs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/sleep`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'weights'), where('uid', '==', uid)),
        (snap) => {
          const map: Record<string, WeightLog> = {};
          for (const d of snap.docs) map[d.id] = d.data() as WeightLog;
          setWeightLogs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/weights`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'naamJapLogs'), where('uid', '==', uid)),
        (snap) => {
          const map: Record<string, NaamJapDayLog> = {};
          for (const d of snap.docs) map[d.id] = d.data() as NaamJapDayLog;
          // Preserve in-flight local mala taps so background reconnect snapshots never snap the counter backward
          for (const [dateKey, pending] of pendingNaamJapWritesRef.current.entries()) {
            if (pending.docData.uid === uid) {
              map[dateKey] = pending.docData;
            }
          }
          setNaamJapLogs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/naamJapLogs`)
      )
    );

    return () => {
      mounted = false;
      for (const u of unsubs) u();
    };
  }, [isDemoMode, authReady, fbUid, ensureSeeded]);

  // Persist a debounced local snapshot of the signed-in workspace for instant zero-spinner resume
  useEffect(() => {
    if (isDemoMode || !fbUid || !dataReady || !settings || deletingAccountRef.current) return;
    const timer = window.setTimeout(() => {
      writeCachedWorkspace({
        uid: fbUid,
        profile,
        settings,
        exercises,
        templates,
        workouts,
        foods,
        foodLogs,
        bottles,
        waterLogs,
        sleepLogs,
        weightLogs,
        naamJapLogs,
      });
      // Coalesce rapid edits (sets, water taps, mala taps) for 2.5s so phones avoid repeated
      // full-workspace JSON.stringify CPU & GC spikes during active sessions.
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [
    isDemoMode,
    fbUid,
    dataReady,
    profile,
    settings,
    exercises,
    templates,
    workouts,
    foods,
    foodLogs,
    bottles,
    waterLogs,
    sleepLogs,
    weightLogs,
    naamJapLogs,
  ]);

  const user = useMemo(() => {
    if (isDemoMode) {
      if (demoSignedOut) return null;
      return { uid: 'preview-user', email: 'athlete@gymlog.local', displayName: 'Athlete' };
    }
    if (!fbUser) return null;
    return { uid: fbUser.uid, email: fbUser.email, displayName: fbUser.displayName };
  }, [isDemoMode, demoSignedOut, fbUser]);

  // -------------------------------------------------------------------------
  // Auth lifecycle actions: signIn, signOut, deleteAccount
  // -------------------------------------------------------------------------
  const signIn = useCallback(async () => {
    setAuthError(null);
    if (isDemoMode) {
      const freshDemo = createDemoPreviewState('onboarding');
      setProfile(freshDemo.profile);
      setSettings(freshDemo.settings);
      setExercises(freshDemo.exercises);
      setTemplates(freshDemo.templates);
      setWorkouts(freshDemo.workouts);
      setFoods(freshDemo.foods);
      setFoodLogs(freshDemo.foodLogs);
      setBottles(freshDemo.bottles);
      setWaterLogs(freshDemo.waterLogs);
      setSleepLogs(freshDemo.sleepLogs);
      setWeightLogs(freshDemo.weightLogs);
      setNaamJapLogs(freshDemo.naamJapLogs);
      try {
        localStorage.setItem(LOCAL_PREVIEW_STORAGE_KEY, JSON.stringify(freshDemo));
      } catch {
        // ignore storage errors
      }
      setDataReady(true);
      setDemoSignedOut(false);
      return;
    }
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      setAuthError(msg);
    }
  }, [isDemoMode]);

  const signOut = useCallback(async () => {
    // Flush any queued workout writes before signing out
    const pending = Array.from(pendingWorkoutWritesRef.current.entries());
    pendingWorkoutWritesRef.current.clear();
    for (const [, entry] of pending) {
      window.clearTimeout(entry.timer);
      if (!isDemoMode) {
        try {
          await setDoc(
            doc(db, 'users', entry.uid, 'workouts', entry.docData.date),
            entry.docData as unknown as Record<string, unknown>
          );
        } catch {
          // Best-effort flush on sign out
        }
      }
    }
    resetSignInThemeToDefault('system', true);
    clearCachedWorkspace(fbUser?.uid);
    if (isDemoMode) {
      localStorage.removeItem(LOCAL_PREVIEW_STORAGE_KEY);
      window.location.href = '/';
      return;
    }
    await signOutFirebase();
  }, [isDemoMode, fbUser?.uid]);

  const deleteAccount = useCallback(async () => {
    if (!user) return;
    const uid = user.uid;
    deletingAccountRef.current = true;
    for (const [, entry] of pendingWorkoutWritesRef.current.entries()) {
      window.clearTimeout(entry.timer);
    }
    pendingWorkoutWritesRef.current.clear();

    const clearLocalAccountState = () => {
      try {
        localStorage.removeItem(LOCAL_PREVIEW_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      clearCachedWorkspace(uid);
      resetSignInThemeToDefault('system', true);
      clearAmbientMotionPreference(uid);
      clearThemeOnboardingDone(uid);
      setProfile(null);
      setSettings(null);
      setExercises([]);
      setTemplates(buildDefaultTemplatesMap('guest'));
      setWorkouts({});
      setFoods([]);
      setFoodLogs({});
      setBottles([]);
      setWaterLogs({});
      setSleepLogs({});
      setWeightLogs({});
      setNaamJapLogs({});
      setSyncNote(null);
      seedingRef.current = null;
      syncedDefaultExercisesUidRef.current = null;
    };

    if (isDemoMode) {
      clearLocalAccountState();
      setDataReady(false);
      setDemoSignedOut(true);
      deletingAccountRef.current = false;
      return;
    }

    try {
      const subcollections = [
        'exercises',
        'templates',
        'workouts',
        'customFoods',
        'foodLogs',
        'bottles',
        'waterLogs',
        'sleep',
        'weights',
        'naamJapLogs',
      ] as const;

      const snaps = await Promise.all(
        subcollections.map((sub) =>
          getDocs(query(collection(db, 'users', uid, sub), where('uid', '==', uid)))
        )
      );

      const refsToDelete: DocumentReference[] = [
        doc(db, 'users', uid, 'profile', 'main'),
        doc(db, 'users', uid, 'settings', 'main'),
      ];
      for (const snap of snaps) {
        for (const d of snap.docs) {
          refsToDelete.push(d.ref);
        }
      }

      for (let i = 0; i < refsToDelete.length; i += 400) {
        const batch = writeBatch(db);
        for (const ref of refsToDelete.slice(i, i + 400)) {
          batch.delete(ref);
        }
        await batch.commit();
      }

      clearLocalAccountState();
      setDataReady(false);

      // Remove Firebase Auth user if session is recent; otherwise sign out cleanly
      // (Firestore data is already completely erased so signing in again starts brand new)
      try {
        await deleteCurrentFirebaseUser();
      } catch {
        await signOutFirebase();
      }
    } catch (err) {
      deletingAccountRef.current = false;
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
      }
      throw err;
    }
  }, [user, isDemoMode]);

  const writeDocSafe = useCallback(
    async (pathParts: [string, ...string[]], data: unknown) => {
      try {
        const ref = doc(db, ...pathParts);
        await setDoc(ref, data as Record<string, unknown>);
        setSyncNote(null);
      } catch (err) {
        if (isPermissionError(err)) {
          handleFirestoreError(err, OperationType.WRITE, pathParts.join('/'));
        }
        setSyncNote('Will retry when online');
      }
    },
    []
  );

  const deleteDocSafe = useCallback(async (pathParts: [string, ...string[]]) => {
    try {
      const ref = doc(db, ...pathParts);
      await deleteDoc(ref);
      setSyncNote(null);
    } catch (err) {
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.DELETE, pathParts.join('/'));
      }
      setSyncNote('Will retry when online');
    }
  }, []);

  const cancelPendingWorkoutWrite = useCallback((dateKey: string) => {
    const existing = pendingWorkoutWritesRef.current.get(dateKey);
    if (existing) {
      window.clearTimeout(existing.timer);
      pendingWorkoutWritesRef.current.delete(dateKey);
    }
  }, []);

  const flushPendingWorkoutWrites = useCallback(
    async (onlyDateKey?: string) => {
      if (isDemoMode) {
        if (onlyDateKey) {
          cancelPendingWorkoutWrite(onlyDateKey);
        } else {
          for (const [, entry] of pendingWorkoutWritesRef.current.entries()) {
            window.clearTimeout(entry.timer);
          }
          pendingWorkoutWritesRef.current.clear();
        }
        return;
      }

      if (onlyDateKey) {
        const entry = pendingWorkoutWritesRef.current.get(onlyDateKey);
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingWorkoutWritesRef.current.delete(onlyDateKey);
        await writeDocSafe(['users', entry.uid, 'workouts', entry.docData.date], entry.docData);
        return;
      }

      const entries = Array.from(pendingWorkoutWritesRef.current.values());
      pendingWorkoutWritesRef.current.clear();
      await Promise.all(
        entries.map((entry) => {
          window.clearTimeout(entry.timer);
          return writeDocSafe(['users', entry.uid, 'workouts', entry.docData.date], entry.docData);
        })
      );
    },
    [cancelPendingWorkoutWrite, isDemoMode, writeDocSafe]
  );

  // Flush any coalesced workout writes when the tab is backgrounded, closed, or provider unmounts
  useEffect(() => {
    if (isDemoMode) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingWorkoutWrites();
      }
    };
    const onPageHide = () => {
      void flushPendingWorkoutWrites();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('freeze', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('freeze', onPageHide);
      void flushPendingWorkoutWrites();
    };
  }, [flushPendingWorkoutWrites, isDemoMode]);

  // -------------------------------------------------------------------------
  // Domain CRUD mutations (optimistic UI state + Firestore persistence)
  // -------------------------------------------------------------------------
  const saveProfile = useCallback(
    async (next: Omit<UserProfile, 'uid' | 'updatedAt'>) => {
      if (!user) return;
      const docData: UserProfile = {
        ...next,
        uid: user.uid,
        heightCm: Math.min(260, Math.max(80, Number(next.heightCm) || 170)),
        weightKg: Math.min(400, Math.max(20, Number(next.weightKg) || 60)),
        age: Math.min(120, Math.max(10, Math.round(Number(next.age) || 18))),
        activityDays: Math.min(7, Math.max(0, Math.round(Number(next.activityDays) || 0))),
        updatedAt: new Date().toISOString(),
      };
      setProfile(docData);
      if (isDemoMode) {
        persistDemoState({ profile: docData });
        return;
      }
      await writeDocSafe(['users', user.uid, 'profile', 'main'], docData);
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const saveSettings = useCallback(
    async (patch: Partial<Omit<UserSettings, 'uid' | 'updatedAt'>>) => {
      if (!user) return;
      const cur: UserSettings = settingsRef.current ?? {
        uid: user.uid,
        unit: 'kg',
        theme: 'system',
        calorieTarget: 2500,
        proteinTarget: 100,
        waterTargetMl: 3000,
        updatedAt: new Date().toISOString(),
      };
      const docData: UserSettings = {
        ...cur,
        ...patch,
        uid: user.uid,
        calorieTarget: Math.min(10000, Math.max(500, Math.round(Number(patch.calorieTarget ?? cur.calorieTarget)))),
        proteinTarget: Math.min(600, Math.max(20, Math.round(Number(patch.proteinTarget ?? cur.proteinTarget)))),
        waterTargetMl: Math.min(12000, Math.max(500, Math.round(Number(patch.waterTargetMl ?? cur.waterTargetMl)))),
        updatedAt: new Date().toISOString(),
      };
      if (docData.gradientPreset !== undefined) {
        docData.gradientPreset = resolveGradientPreset(docData.gradientPreset).id;
      }
      if (docData.accentHex !== undefined) {
        docData.accentHex = resolveAccentPair(docData.accentHex).lightHex;
      }
      if (docData.cardRadius !== undefined) {
        docData.cardRadius = Math.min(24, Math.max(6, Math.round(docData.cardRadius)));
      }
      if (docData.gradientStrength !== undefined) {
        docData.gradientStrength = Math.min(100, Math.max(0, Math.round(docData.gradientStrength)));
      }
      if (docData.naamJapEnabled !== undefined) {
        docData.naamJapEnabled = Boolean(docData.naamJapEnabled);
      }
      if (docData.naamJapPrompted !== undefined) {
        docData.naamJapPrompted = Boolean(docData.naamJapPrompted);
      }
      if (docData.naamJapTargetMalas !== undefined) {
        docData.naamJapTargetMalas = Math.min(108, Math.max(1, Math.round(Number(docData.naamJapTargetMalas) || 16)));
      }
      if (docData.naamJapMantra !== undefined) {
        docData.naamJapMantra = String(docData.naamJapMantra).trim().slice(0, 60);
      }
      if (docData.naamJapGlow !== undefined) {
        docData.naamJapGlow = resolveNaamJapGlow(docData.naamJapGlow).id;
      }
      if (docData.brahmaMuhuratEnabled !== undefined) {
        docData.brahmaMuhuratEnabled = Boolean(docData.brahmaMuhuratEnabled);
      }
      if (docData.brahmaMuhuratMinutes !== undefined) {
        docData.brahmaMuhuratMinutes = normalizeBrahmaMuhuratMinutes(docData.brahmaMuhuratMinutes);
      }
      if (docData.uiGlow !== undefined) {
        docData.uiGlow = resolveUiGlow(docData.uiGlow).id;
      }
      if (docData.hiddenTabs !== undefined) {
        docData.hiddenTabs = sanitizeHiddenTabs(docData.hiddenTabs);
      }
      settingsRef.current = docData;
      setSettings(docData);
      if (isDemoMode) {
        persistDemoState({ settings: docData });
        return;
      }
      await writeDocSafe(['users', user.uid, 'settings', 'main'], docData);
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const saveExercise = useCallback(
    async (item: Omit<ExerciseItem, 'uid'>) => {
      if (!user) return;
      const docData = sanitizeExercise({ ...item, uid: user.uid });
      setExercises((prev) => {
        const idx = prev.findIndex((e) => e.id === docData.id);
        const next = idx >= 0 ? prev.map((e, i) => (i === idx ? docData : e)) : [...prev, docData];
        if (isDemoMode) persistDemoState({ exercises: next });
        return next;
      });

      const { nextWorkouts, changedDates } = cascadeExerciseRename(
        workoutsRef.current,
        docData.id,
        { name: docData.name, category: docData.category, type: docData.type }
      );
      if (changedDates.length > 0) {
        workoutsRef.current = nextWorkouts;
        setWorkouts(nextWorkouts);
        if (isDemoMode) persistDemoState({ workouts: nextWorkouts });
      }

      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'exercises', docData.id], docData);
        if (changedDates.length > 0) {
          try {
            for (let i = 0; i < changedDates.length; i += 400) {
              const batch = writeBatch(db);
              for (const dateKey of changedDates.slice(i, i + 400)) {
                const updated = nextWorkouts[dateKey];
                if (updated) {
                  batch.set(
                    doc(db, 'users', user.uid, 'workouts', dateKey),
                    updated as unknown as Record<string, unknown>
                  );
                }
              }
              await batch.commit();
            }
          } catch (err) {
            if (isPermissionError(err)) {
              handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workouts`);
            }
            setSyncNote('Will retry when online');
          }
        }
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const saveTemplate = useCallback(
    async (tpl: Omit<DayTemplate, 'uid'>) => {
      if (!user) return;
      const docData: DayTemplate = {
        ...tpl,
        uid: user.uid,
        label: tpl.label.trim().slice(0, 120) || (tpl.isRest ? 'Rest' : 'Workout'),
        exerciseIds: tpl.exerciseIds.slice(0, 40),
      };
      setTemplates((prev) => {
        const next = { ...prev, [docData.id]: docData };
        if (isDemoMode) persistDemoState({ templates: next });
        return next;
      });
      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'templates', docData.id], docData);
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const saveWorkout = useCallback(
    async (workout: Omit<WorkoutLog, 'uid' | 'updatedAt'>) => {
      if (!user) return;
      const nowIso = new Date().toISOString();
      // Always recompute totalSets and totalVolumeKg from sanitized exercises so stale,
      // caller-supplied, or timed-hold-inflated totals can never be persisted to Firestore or demo state.
      const cleanSessions =
        Array.isArray(workout.sessions) && workout.sessions.length > 0
          ? workout.sessions.slice(0, 4).map((sess, idx) => {
              const sessExercises = sanitizeWorkoutExercises(sess.exercises);
              const sessSummary = calculateWorkoutSummary(sessExercises);
              return {
                id: (sess.id || `session_${idx + 1}`).slice(0, 64),
                label: (sess.label || `Session ${idx + 1}`).slice(0, 120),
                status: sess.status === 'done' ? ('done' as const) : ('in_progress' as const),
                exercises: sessExercises,
                totalSets: Math.min(1000, Math.max(0, sessSummary.totalSets)),
                totalVolumeKg: Math.min(500000, Math.max(0, sessSummary.totalVolumeKg)),
                updatedAt: sess.updatedAt || nowIso,
              };
            })
          : undefined;

      const cleanExercises = sanitizeWorkoutExercises(workout.exercises);
      const topSummary = cleanSessions
        ? {
            totalSets: cleanSessions.reduce((sum, s) => sum + s.totalSets, 0),
            totalVolumeKg:
              Math.round(cleanSessions.reduce((sum, s) => sum + s.totalVolumeKg, 0) * 100) / 100,
          }
        : calculateWorkoutSummary(cleanExercises);

      const docData: WorkoutLog = {
        date: workout.date,
        uid: user.uid,
        status: workout.status,
        templateLabel: (workout.templateLabel || '').slice(0, 120),
        exercises: cleanExercises,
        totalSets: Math.min(1000, Math.max(0, topSummary.totalSets)),
        totalVolumeKg: Math.min(500000, Math.max(0, topSummary.totalVolumeKg)),
        ...(cleanSessions ? { sessions: cleanSessions } : {}),
        updatedAt: nowIso,
      };
      setWorkouts((prev) => {
        const next = { ...prev, [docData.date]: docData };
        workoutsRef.current = next;
        if (isDemoMode) persistDemoState({ workouts: next });
        return next;
      });
      if (!isDemoMode) {
        // Commit terminal day states immediately; coalesce rapid in-progress edits (typing/steppers)
        const shouldCommitImmediately =
          docData.status === 'done' || docData.status === 'rest' || docData.status === 'skipped';
        cancelPendingWorkoutWrite(docData.date);
        if (shouldCommitImmediately) {
          await writeDocSafe(['users', user.uid, 'workouts', docData.date], docData);
        } else {
          const uid = user.uid;
          const timer = window.setTimeout(() => {
            const pending = pendingWorkoutWritesRef.current.get(docData.date);
            if (!pending) return;
            pendingWorkoutWritesRef.current.delete(docData.date);
            void writeDocSafe(['users', pending.uid, 'workouts', pending.docData.date], pending.docData);
          }, WORKOUT_WRITE_DEBOUNCE_MS);
          pendingWorkoutWritesRef.current.set(docData.date, { timer, uid, docData });
        }
      }
    },
    [cancelPendingWorkoutWrite, user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const deleteWorkout = useCallback(
    async (dateKey: string) => {
      if (!user) return;
      cancelPendingWorkoutWrite(dateKey);
      setWorkouts((prev) => {
        const next = { ...prev };
        delete next[dateKey];
        workoutsRef.current = next;
        if (isDemoMode) persistDemoState({ workouts: next });
        return next;
      });
      if (!isDemoMode) {
        await deleteDocSafe(['users', user.uid, 'workouts', dateKey]);
      }
    },
    [cancelPendingWorkoutWrite, user, isDemoMode, persistDemoState, deleteDocSafe]
  );

  const saveFoodItem = useCallback(
    async (food: Omit<FoodItem, 'uid'>) => {
      if (!user) return;
      const docData = sanitizeFood({ ...food, isCustom: true, uid: user.uid });
      setFoods((prev) => {
        const idx = prev.findIndex((f) => f.id === docData.id);
        const next = idx >= 0 ? prev.map((f, i) => (i === idx ? docData : f)) : [docData, ...prev];
        if (isDemoMode) persistDemoState({ foods: next });
        return next;
      });

      const { nextFoodLogs, changedDates } = cascadeFoodRename(
        foodLogsRef.current,
        docData.id,
        docData.name
      );
      if (changedDates.length > 0) {
        foodLogsRef.current = nextFoodLogs;
        setFoodLogs(nextFoodLogs);
        if (isDemoMode) persistDemoState({ foodLogs: nextFoodLogs });
      }

      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'customFoods', docData.id], docData);
        if (changedDates.length > 0) {
          try {
            for (let i = 0; i < changedDates.length; i += 400) {
              const batch = writeBatch(db);
              for (const dateKey of changedDates.slice(i, i + 400)) {
                const updated = nextFoodLogs[dateKey];
                if (updated) {
                  batch.set(
                    doc(db, 'users', user.uid, 'foodLogs', dateKey),
                    updated as unknown as Record<string, unknown>
                  );
                }
              }
              await batch.commit();
            }
          } catch (err) {
            if (isPermissionError(err)) {
              handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/foodLogs`);
            }
            setSyncNote('Will retry when online');
          }
        }
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const deleteFoodItem = useCallback(
    async (foodId: string) => {
      if (!user) return;
      setFoods((prev) => {
        const next = prev.filter((f) => f.id !== foodId);
        if (isDemoMode) persistDemoState({ foods: next });
        return next;
      });
      if (!isDemoMode) {
        await deleteDocSafe(['users', user.uid, 'customFoods', foodId]);
      }
    },
    [user, isDemoMode, persistDemoState, deleteDocSafe]
  );

  const saveFoodDayLog = useCallback(
    async (log: Omit<FoodDayLog, 'uid' | 'updatedAt'>) => {
      if (!user) return;
      const docData: FoodDayLog = {
        ...log,
        uid: user.uid,
        entries: log.entries.slice(0, 100),
        updatedAt: new Date().toISOString(),
      };
      setFoodLogs((prev) => {
        const next = { ...prev, [docData.date]: docData };
        if (isDemoMode) persistDemoState({ foodLogs: next });
        return next;
      });
      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'foodLogs', docData.date], docData);
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const saveBottle = useCallback(
    async (bottle: Omit<BottlePreset, 'uid'>) => {
      if (!user) return;
      const existingBottle = bottlesRef.current.find((b) => b.id === bottle.id);
      const docData: BottlePreset = {
        id: bottle.id.slice(0, 128),
        uid: user.uid,
        name: bottle.name.trim().slice(0, 60) || 'Bottle',
        ml: Math.min(10000, Math.max(10, Math.round(Number(bottle.ml) || 250))),
      };
      setBottles((prev) => {
        const idx = prev.findIndex((b) => b.id === docData.id);
        const next = idx >= 0 ? prev.map((b, i) => (i === idx ? docData : b)) : [...prev, docData];
        bottlesRef.current = next;
        if (isDemoMode) persistDemoState({ bottles: next });
        return next;
      });

      const oldName = existingBottle?.name ?? '';
      const { nextWaterLogs, changedDates } = oldName
        ? cascadeBottleRename(waterLogsRef.current, oldName, docData.name)
        : { nextWaterLogs: waterLogsRef.current, changedDates: [] };

      if (changedDates.length > 0) {
        waterLogsRef.current = nextWaterLogs;
        setWaterLogs(nextWaterLogs);
        if (isDemoMode) persistDemoState({ waterLogs: nextWaterLogs });
      }

      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'bottles', docData.id], docData);
        if (changedDates.length > 0) {
          try {
            for (let i = 0; i < changedDates.length; i += 400) {
              const batch = writeBatch(db);
              for (const dateKey of changedDates.slice(i, i + 400)) {
                const updated = nextWaterLogs[dateKey];
                if (updated) {
                  batch.set(
                    doc(db, 'users', user.uid, 'waterLogs', dateKey),
                    updated as unknown as Record<string, unknown>
                  );
                }
              }
              await batch.commit();
            }
          } catch (err) {
            if (isPermissionError(err)) {
              handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/waterLogs`);
            }
            setSyncNote('Will retry when online');
          }
        }
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const deleteBottle = useCallback(
    async (bottleId: string) => {
      if (!user) return;
      setBottles((prev) => {
        const next = prev.filter((b) => b.id !== bottleId);
        if (isDemoMode) persistDemoState({ bottles: next });
        return next;
      });
      if (!isDemoMode) {
        await deleteDocSafe(['users', user.uid, 'bottles', bottleId]);
      }
    },
    [user, isDemoMode, persistDemoState, deleteDocSafe]
  );

  const saveWaterDayLog = useCallback(
    async (log: Omit<WaterDayLog, 'uid' | 'updatedAt'>) => {
      if (!user) return;
      const docData: WaterDayLog = {
        ...log,
        uid: user.uid,
        entries: log.entries.slice(0, 100),
        updatedAt: new Date().toISOString(),
      };
      setWaterLogs((prev) => {
        const next = { ...prev, [docData.date]: docData };
        if (isDemoMode) persistDemoState({ waterLogs: next });
        return next;
      });
      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'waterLogs', docData.date], docData);
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const saveSleepLog = useCallback(
    async (dateKey: string, hours: number) => {
      if (!user) return;
      const clamped = Math.min(14, Math.max(0, Math.round(hours * 2) / 2));
      const docData: SleepLog = {
        date: dateKey,
        uid: user.uid,
        hours: clamped,
        updatedAt: new Date().toISOString(),
      };
      setSleepLogs((prev) => {
        const next = { ...prev, [dateKey]: docData };
        if (isDemoMode) persistDemoState({ sleepLogs: next });
        return next;
      });
      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'sleep', dateKey], docData);
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const deleteSleepLog = useCallback(
    async (dateKey: string) => {
      if (!user) return;
      setSleepLogs((prev) => {
        const next = { ...prev };
        delete next[dateKey];
        if (isDemoMode) persistDemoState({ sleepLogs: next });
        return next;
      });
      if (!isDemoMode) {
        await deleteDocSafe(['users', user.uid, 'sleep', dateKey]);
      }
    },
    [user, isDemoMode, persistDemoState, deleteDocSafe]
  );

  const saveWeightLog = useCallback(
    async (dateKey: string, weightKg: number) => {
      if (!user) return;
      const clamped = Math.min(400, Math.max(20, Math.round(weightKg * 100) / 100));
      const docData: WeightLog = {
        date: dateKey,
        uid: user.uid,
        weightKg: clamped,
        updatedAt: new Date().toISOString(),
      };
      setWeightLogs((prev) => {
        const next = { ...prev, [dateKey]: docData };
        if (isDemoMode) persistDemoState({ weightLogs: next });
        return next;
      });
      if (!isDemoMode) {
        await writeDocSafe(['users', user.uid, 'weights', dateKey], docData);
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  const deleteWeightLog = useCallback(
    async (dateKey: string) => {
      if (!user) return;
      setWeightLogs((prev) => {
        const next = { ...prev };
        delete next[dateKey];
        if (isDemoMode) persistDemoState({ weightLogs: next });
        return next;
      });
      if (!isDemoMode) {
        await deleteDocSafe(['users', user.uid, 'weights', dateKey]);
      }
    },
    [user, isDemoMode, persistDemoState, deleteDocSafe]
  );

  const saveNaamJapDayLog = useCallback(
    async (log: Omit<NaamJapDayLog, 'uid' | 'updatedAt'>) => {
      if (!user) return;
      const completedMalas = Math.min(500, Math.max(0, Math.floor(Number(log.completedMalas) || 0)));
      const currentBeads = Math.min(107, Math.max(0, Math.floor(Number(log.currentBeads) || 0)));
      const brahmaMuhurat = normalizeBrahmaMuhuratStatus(log.brahmaMuhurat);
      const docData: NaamJapDayLog = {
        date: log.date,
        uid: user.uid,
        completedMalas,
        currentBeads,
        totalBeads: completedMalas * 108 + currentBeads,
        entries: log.entries.slice(0, 200),
        ...(brahmaMuhurat ? { brahmaMuhurat } : {}),
        updatedAt: new Date().toISOString(),
      };
      setNaamJapLogs((prev) => {
        const next = { ...prev, [docData.date]: docData };
        if (isDemoMode) persistDemoState({ naamJapLogs: next });
        return next;
      });
      if (!isDemoMode) {
        const seq = ++nextNaamJapWriteSeqRef.current;
        pendingNaamJapWritesRef.current.set(docData.date, { seq, docData });
        try {
          await writeDocSafe(['users', user.uid, 'naamJapLogs', docData.date], docData);
        } finally {
          const currentPending = pendingNaamJapWritesRef.current.get(docData.date);
          if (currentPending?.seq === seq) {
            pendingNaamJapWritesRef.current.delete(docData.date);
          }
        }
      }
    },
    [user, isDemoMode, persistDemoState, writeDocSafe]
  );

  // -------------------------------------------------------------------------
  // Portable JSON backup export & restore (GymLogBackup envelope)
  // -------------------------------------------------------------------------
  const exportBackupJson = useCallback((): GymLogBackup => {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      settings,
      exercises,
      templates: Object.values(templates),
      workouts: Object.values(workouts),
      customFoods: foods,
      foodLogs: Object.values(foodLogs),
      bottles,
      waterLogs: Object.values(waterLogs),
      sleep: Object.values(sleepLogs),
      weights: Object.values(weightLogs),
      naamJapLogs: Object.values(naamJapLogs),
    };
  }, [profile, settings, exercises, templates, workouts, foods, foodLogs, bottles, waterLogs, sleepLogs, weightLogs, naamJapLogs]);

  const importBackupJson = useCallback(
    async (raw: unknown) => {
      if (!user || !raw || typeof raw !== 'object') {
        throw new Error('Invalid backup file format.');
      }
      const data = raw as Partial<GymLogBackup>;
      const uid = user.uid;
      const nowIso = new Date().toISOString();

      const nextProfile: UserProfile | null = data.profile
        ? { ...data.profile, uid, updatedAt: nowIso }
        : profile;
      const nextSettings: UserSettings | null = data.settings
        ? {
            ...data.settings,
            uid,
            calorieTarget: Math.min(10000, Math.max(500, Math.round(Number(data.settings.calorieTarget) || 2500))),
            proteinTarget: Math.min(600, Math.max(20, Math.round(Number(data.settings.proteinTarget) || 100))),
            waterTargetMl: Math.min(12000, Math.max(500, Math.round(Number(data.settings.waterTargetMl) || 3000))),
            ...(data.settings.gradientPreset !== undefined
              ? { gradientPreset: resolveGradientPreset(data.settings.gradientPreset).id }
              : {}),
            ...(data.settings.accentHex !== undefined
              ? { accentHex: resolveAccentPair(data.settings.accentHex).lightHex }
              : {}),
            ...(data.settings.naamJapGlow !== undefined
              ? { naamJapGlow: resolveNaamJapGlow(data.settings.naamJapGlow).id }
              : {}),
            ...(data.settings.uiGlow !== undefined
              ? { uiGlow: resolveUiGlow(data.settings.uiGlow).id }
              : {}),
            ...(data.settings.cardRadius !== undefined
              ? {
                  cardRadius: Math.min(
                    24,
                    Math.max(6, Math.round(Number(data.settings.cardRadius) || 12))
                  ),
                }
              : {}),
            ...(data.settings.gradientStrength !== undefined
              ? {
                  gradientStrength: Math.min(
                    100,
                    Math.max(0, Math.round(Number(data.settings.gradientStrength) || 0))
                  ),
                }
              : {}),
            ...(data.settings.naamJapTargetMalas !== undefined
              ? {
                  naamJapTargetMalas: Math.min(
                    108,
                    Math.max(1, Math.round(Number(data.settings.naamJapTargetMalas) || 16))
                  ),
                }
              : {}),
            ...(data.settings.brahmaMuhuratEnabled !== undefined
              ? { brahmaMuhuratEnabled: Boolean(data.settings.brahmaMuhuratEnabled) }
              : {}),
            ...(data.settings.brahmaMuhuratMinutes !== undefined
              ? { brahmaMuhuratMinutes: normalizeBrahmaMuhuratMinutes(data.settings.brahmaMuhuratMinutes) }
              : {}),
            ...(data.settings.hiddenTabs !== undefined
              ? { hiddenTabs: sanitizeHiddenTabs(data.settings.hiddenTabs) }
              : {}),
            updatedAt: nowIso,
          }
        : settings;

      let nextExercises = Array.isArray(data.exercises)
        ? data.exercises.map((e) => sanitizeExercise({ ...e, uid }))
        : exercises;
      let nextTemplatesMap = { ...templates };
      if (Array.isArray(data.templates)) {
        for (const t of data.templates) {
          if (t?.id) nextTemplatesMap[t.id] = { ...t, uid };
        }
      }
      let nextWorkoutsMap = { ...workouts };
      if (Array.isArray(data.workouts)) {
        for (const w of data.workouts) {
          if (w?.date && /^\d{4}-\d{2}-\d{2}$/.test(w.date)) {
            const sanitizedExercises = sanitizeWorkoutExercises(w.exercises);
            const sanitizedSessions = Array.isArray(w.sessions)
              ? w.sessions.map((sess) => ({
                  ...sess,
                  exercises: sanitizeWorkoutExercises(sess.exercises),
                }))
              : undefined;
            nextWorkoutsMap[w.date] = {
              ...w,
              uid,
              exercises: sanitizedExercises,
              ...(sanitizedSessions ? { sessions: sanitizedSessions } : {}),
              updatedAt: nowIso,
            };
          }
        }
      }
      if (needsChestPressToInclineMigration(nextExercises)) {
        const legacyCustom = findDuplicateCustomInclineExercise(nextExercises);
        const extraSourceIds = legacyCustom ? [legacyCustom.id] : [];
        nextWorkoutsMap = migrateWorkoutsChestPressToIncline(nextWorkoutsMap, extraSourceIds).workouts;
        nextTemplatesMap = migrateTemplatesChestPressToIncline(nextTemplatesMap, extraSourceIds).templates;
        nextExercises = [
          ...nextExercises.map((e) =>
            legacyCustom && e.id === legacyCustom.id ? { ...e, hidden: true } : e
          ),
          sanitizeExercise(buildInclineChestPressExercise(uid, legacyCustom)),
        ];
      }
      const nextFoods = Array.isArray(data.customFoods)
        ? (() => {
            const merged = new Map<string, FoodItem>();
            for (const f of DEFAULT_FOODS) {
              merged.set(f.id, sanitizeFood({ ...f, uid }));
            }
            for (const f of data.customFoods) {
              if (f && f.isCustom !== false && f.id) {
                merged.set(f.id, sanitizeFood({ ...f, isCustom: true, uid }));
              }
            }
            return Array.from(merged.values());
          })()
        : foods;
      const nextFoodLogsMap = { ...foodLogs };
      if (Array.isArray(data.foodLogs)) {
        for (const fl of data.foodLogs) {
          if (fl?.date) nextFoodLogsMap[fl.date] = { ...fl, uid, updatedAt: nowIso };
        }
      }
      const nextBottles = Array.isArray(data.bottles)
        ? data.bottles.map((b) => ({ ...b, uid }))
        : bottles;
      const nextWaterLogsMap = { ...waterLogs };
      if (Array.isArray(data.waterLogs)) {
        for (const wl of data.waterLogs) {
          if (wl?.date) nextWaterLogsMap[wl.date] = { ...wl, uid, updatedAt: nowIso };
        }
      }
      const nextSleepMap = { ...sleepLogs };
      if (Array.isArray(data.sleep)) {
        for (const s of data.sleep) {
          if (s?.date) nextSleepMap[s.date] = { ...s, uid, updatedAt: nowIso };
        }
      }
      const nextWeightsMap = { ...weightLogs };
      if (Array.isArray(data.weights)) {
        for (const wt of data.weights) {
          if (wt?.date) nextWeightsMap[wt.date] = { ...wt, uid, updatedAt: nowIso };
        }
      }
      const nextNaamJapMap = { ...naamJapLogs };
      if (Array.isArray(data.naamJapLogs)) {
        for (const nj of data.naamJapLogs) {
          if (nj?.date && /^\d{4}-\d{2}-\d{2}$/.test(nj.date)) {
            const cm = Math.min(500, Math.max(0, Math.floor(Number(nj.completedMalas) || 0)));
            const cb = Math.min(107, Math.max(0, Math.floor(Number(nj.currentBeads) || 0)));
            const bm = normalizeBrahmaMuhuratStatus(nj.brahmaMuhurat);
            nextNaamJapMap[nj.date] = {
              date: nj.date,
              uid,
              completedMalas: cm,
              currentBeads: cb,
              totalBeads: cm * 108 + cb,
              entries: Array.isArray(nj.entries) ? nj.entries.slice(0, 200) : [],
              ...(bm ? { brahmaMuhurat: bm } : {}),
              updatedAt: nowIso,
            };
          }
        }
      }

      setProfile(nextProfile);
      setSettings(nextSettings);
      setExercises(nextExercises);
      setTemplates(nextTemplatesMap);
      setWorkouts(nextWorkoutsMap);
      setFoods(nextFoods);
      setFoodLogs(nextFoodLogsMap);
      setBottles(nextBottles);
      setWaterLogs(nextWaterLogsMap);
      setSleepLogs(nextSleepMap);
      setWeightLogs(nextWeightsMap);
      setNaamJapLogs(nextNaamJapMap);

      if (isDemoMode) {
        persistDemoState({
          profile: nextProfile ?? undefined,
          settings: nextSettings ?? undefined,
          exercises: nextExercises,
          templates: nextTemplatesMap,
          workouts: nextWorkoutsMap,
          foods: nextFoods,
          foodLogs: nextFoodLogsMap,
          bottles: nextBottles,
          waterLogs: nextWaterLogsMap,
          sleepLogs: nextSleepMap,
          weightLogs: nextWeightsMap,
          naamJapLogs: nextNaamJapMap,
        });
        return;
      }

      const ops: Array<{ ref: ReturnType<typeof doc>; data: unknown }> = [];
      if (nextProfile) ops.push({ ref: doc(db, 'users', uid, 'profile', 'main'), data: nextProfile });
      if (nextSettings) ops.push({ ref: doc(db, 'users', uid, 'settings', 'main'), data: nextSettings });
      for (const e of nextExercises) ops.push({ ref: doc(db, 'users', uid, 'exercises', e.id), data: e });
      for (const t of Object.values(nextTemplatesMap)) ops.push({ ref: doc(db, 'users', uid, 'templates', t.id), data: t });
      for (const w of Object.values(nextWorkoutsMap)) ops.push({ ref: doc(db, 'users', uid, 'workouts', w.date), data: w });
      for (const f of nextFoods) ops.push({ ref: doc(db, 'users', uid, 'customFoods', f.id), data: f });
      for (const fl of Object.values(nextFoodLogsMap)) ops.push({ ref: doc(db, 'users', uid, 'foodLogs', fl.date), data: fl });
      for (const b of nextBottles) ops.push({ ref: doc(db, 'users', uid, 'bottles', b.id), data: b });
      for (const wl of Object.values(nextWaterLogsMap)) ops.push({ ref: doc(db, 'users', uid, 'waterLogs', wl.date), data: wl });
      for (const s of Object.values(nextSleepMap)) ops.push({ ref: doc(db, 'users', uid, 'sleep', s.date), data: s });
      for (const wt of Object.values(nextWeightsMap)) ops.push({ ref: doc(db, 'users', uid, 'weights', wt.date), data: wt });
      for (const nj of Object.values(nextNaamJapMap)) ops.push({ ref: doc(db, 'users', uid, 'naamJapLogs', nj.date), data: nj });

      try {
        for (let i = 0; i < ops.length; i += 400) {
          const batch = writeBatch(db);
          for (const item of ops.slice(i, i + 400)) {
            batch.set(item.ref, item.data as Record<string, unknown>);
          }
          await batch.commit();
        }
        setSyncNote(null);
      } catch (err) {
        if (isPermissionError(err)) {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}/import`);
        }
        setSyncNote('Will retry when online');
      }
    },
    [
      user,
      profile,
      settings,
      exercises,
      templates,
      workouts,
      foods,
      foodLogs,
      bottles,
      waterLogs,
      sleepLogs,
      weightLogs,
      naamJapLogs,
      isDemoMode,
      persistDemoState,
    ]
  );

  // Ensure fallback default lists if Firestore seeding is still settling offline
  const resolvedExercises = useMemo(
    () =>
      exercises.length > 0
        ? exercises
        : DEFAULT_EXERCISES.map((e) => ({ ...e, uid: user?.uid || 'guest' })),
    [exercises, user?.uid]
  );
  const resolvedBottles = useMemo(
    () =>
      bottles.length > 0
        ? bottles
        : DEFAULT_BOTTLES.map((b) => ({ ...b, uid: user?.uid || 'guest' })),
    [bottles, user?.uid]
  );

  const value = useMemo<GymDataContextValue>(
    () => ({
      user,
      authReady,
      dataReady,
      syncNote,
      signIn,
      signOut,
      deleteAccount,
      authError,
      profile,
      settings,
      exercises: resolvedExercises,
      templates,
      workouts,
      foods,
      foodLogs,
      bottles: resolvedBottles,
      waterLogs,
      sleepLogs,
      weightLogs,
      naamJapLogs,
      saveProfile,
      saveSettings,
      saveExercise,
      saveTemplate,
      saveWorkout,
      deleteWorkout,
      saveFoodItem,
      deleteFoodItem,
      saveFoodDayLog,
      saveBottle,
      deleteBottle,
      saveWaterDayLog,
      saveSleepLog,
      deleteSleepLog,
      saveWeightLog,
      deleteWeightLog,
      saveNaamJapDayLog,
      exportBackupJson,
      importBackupJson,
    }),
    [
      user,
      authReady,
      dataReady,
      syncNote,
      signIn,
      signOut,
      deleteAccount,
      authError,
      profile,
      settings,
      resolvedExercises,
      templates,
      workouts,
      foods,
      foodLogs,
      resolvedBottles,
      waterLogs,
      sleepLogs,
      weightLogs,
      naamJapLogs,
      saveProfile,
      saveSettings,
      saveExercise,
      saveTemplate,
      saveWorkout,
      deleteWorkout,
      saveFoodItem,
      deleteFoodItem,
      saveFoodDayLog,
      saveBottle,
      deleteBottle,
      saveWaterDayLog,
      saveSleepLog,
      deleteSleepLog,
      saveWeightLog,
      deleteWeightLog,
      saveNaamJapDayLog,
      exportBackupJson,
      importBackupJson,
    ]
  );

  return <GymDataContext.Provider value={value}>{children}</GymDataContext.Provider>;
};

export function useGymData() {
  const ctx = useContext(GymDataContext);
  if (!ctx) throw new Error('useGymData must be used inside GymDataProvider');
  return ctx;
}
