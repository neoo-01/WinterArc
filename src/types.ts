/**
 * @file src/types.ts
 * Central TypeScript domain schema for WinterArc.
 *
 * Role:
 * Defines all persisted document shapes, UI enum unions, navigation tab IDs,
 * and JSON backup format shared across state management, Firestore writes,
 * components, pure utility modules, and unit tests.
 *
 * Links:
 * - Imported by: 41 runtime modules and 13 test suites (highest fan-in file in repo).
 * - MUST STAY IN SYNC with `firestore.rules` `hasOnly()` allowlists whenever
 *   fields are added, renamed, or removed on any persisted interface:
 *   UserProfile, UserSettings, ExerciseItem, DayTemplate, WorkoutLog (and
 *   WorkoutSession/WorkoutExercise/WorkoutSet/WorkoutDrop), FoodItem, FoodDayLog,
 *   BottlePreset, WaterDayLog, SleepLog, WeightLog, NaamJapDayLog.
 * - Imports: none (leaf type module).
 *
 * Cleanup note:
 * Keep every exported type here aligned with `src/context/GymDataContext.tsx`
 * sanitizers and `firestore.rules` before deleting any optional field.
 */

// ---------------------------------------------------------------------------
// Core scalar unions & visual/theme preferences
// ---------------------------------------------------------------------------
export type Goal = 'muscle_gain' | 'maintain' | 'fat_loss';
export type Sex = 'male' | 'female';
export type Unit = 'kg' | 'lbs';
export type ThemePreference = 'light' | 'dark' | 'system';

export type ExerciseCategory =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Biceps'
  | 'Triceps'
  | 'Forearms'
  | 'Legs'
  | 'Core'
  | 'Cardio';

export type ExerciseType = 'Bodyweight' | 'Machine' | 'Free weight' | 'Cable';
export type WeightType = 'bodyweight' | 'machine_only' | 'weight';
export type MealType = 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner';
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type WorkoutStatus = 'not_started' | 'in_progress' | 'done' | 'rest' | 'skipped';
export type BrahmaMuhuratStatus = 'yes' | 'no';

export type GradientPreset =
  | 'flat'
  | 'sky_white'
  | 'morning_mist'
  | 'cloud_linen'
  | 'mint_breeze'
  | 'warm_sand';

export type NaamJapGlowPreset =
  | 'diya_gold'
  | 'lotus_rose'
  | 'celestial_blue'
  | 'amethyst_aura'
  | 'emerald_prana'
  | 'moonlight_pearl';

export type UiGlowPreset =
  | 'theme'
  | 'sky'
  | 'gold'
  | 'emerald'
  | 'rose'
  | 'violet'
  | 'pearl'
  | 'off';

// Navigation tab IDs shared with AuthGateAndShell, CustomizeTab, and tabPreferences.
export type TabId =
  | 'dashboard'
  | 'workout'
  | 'food'
  | 'water'
  | 'body'
  | 'milestones'
  | 'consistency'
  | 'naamjap'
  | 'customize';

export type HideableCoreTabId = 'food' | 'water' | 'body' | 'milestones' | 'consistency';
export type CustomizableTabId = HideableCoreTabId | 'naamjap';

// ---------------------------------------------------------------------------
// User profile & settings (Firestore: `profiles/{uid}`, `settings/{uid}`)
// ---------------------------------------------------------------------------
export interface UserProfile {
  uid: string;
  heightCm: number;
  weightKg: number;
  age: number;
  sex: Sex;
  activityDays: number;
  goal: Goal;
  onboarded: boolean;
  seeded: boolean;
  updatedAt: string;
}

export interface UserSettings {
  uid: string;
  unit: Unit;
  theme: ThemePreference;
  calorieTarget: number;
  proteinTarget: number;
  waterTargetMl: number;
  accentHex?: string;
  gradientPreset?: GradientPreset;
  gradientStrength?: number;
  cardRadius?: number;
  naamJapEnabled?: boolean;
  naamJapPrompted?: boolean;
  naamJapTargetMalas?: number;
  naamJapMantra?: string;
  naamJapGlow?: NaamJapGlowPreset;
  brahmaMuhuratEnabled?: boolean;
  brahmaMuhuratMinutes?: number;
  uiGlow?: UiGlowPreset;
  hiddenTabs?: HideableCoreTabId[];
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Training library, split templates & workout logs
// ---------------------------------------------------------------------------
export interface ExerciseItem {
  id: string;
  uid: string;
  name: string;
  category: ExerciseCategory;
  type: ExerciseType;
  machineName?: string;
  imageUrl?: string;
  notes?: string;
  isCustom: boolean;
  hidden: boolean;
}

export interface DayTemplate {
  id: DayKey;
  uid: string;
  label: string;
  isRest: boolean;
  exerciseIds: string[];
}

export type WeightInputMode = 'total' | 'plates';

export interface WorkoutDrop {
  id: string;
  weightType: WeightType;
  weightKg: number;
  reps: number;
  loadMode?: WeightInputMode;
  perSideKg?: number;
  barWeightKg?: number;
}

export interface WorkoutSet {
  id: string;
  weightType: WeightType;
  weightKg: number;
  reps: number;
  loadMode?: WeightInputMode;
  perSideKg?: number;
  barWeightKg?: number;
  drops?: WorkoutDrop[];
  durationMinutes?: number;
  distanceKm?: number;
  incline?: number;
  calories?: number;
}

export interface WorkoutExercise {
  exerciseId: string;
  name: string;
  category: ExerciseCategory;
  type: ExerciseType;
  imageUrl?: string;
  notes?: string;
  targetNote?: string;
  completed?: boolean;
  weightInputMode?: WeightInputMode;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  id: string;
  label: string;
  status: 'in_progress' | 'done';
  exercises: WorkoutExercise[];
  totalSets: number;
  totalVolumeKg: number;
  startedAt?: string;
  updatedAt?: string;
}

export interface WorkoutLog {
  date: string; // YYYY-MM-DD local
  uid: string;
  status: WorkoutStatus;
  templateLabel: string;
  exercises: WorkoutExercise[];
  totalSets: number;
  totalVolumeKg: number;
  sessions?: WorkoutSession[];
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Nutrition, hydration, body & sleep logs
// ---------------------------------------------------------------------------
export interface FoodItem {
  id: string;
  uid: string;
  name: string;
  servingSize: string;
  calories: number;
  protein: number;
  category?: string;
  defaultGrams?: number;
  isCustom: boolean;
}

export interface FoodEntry {
  id: string;
  foodId: string;
  name: string;
  servingSize: string;
  quantity: number;
  caloriesPerServing: number;
  proteinPerServing: number;
  meal: MealType;
  loggedAt: string;
}

export interface FoodDayLog {
  date: string;
  uid: string;
  entries: FoodEntry[];
  updatedAt: string;
}

export interface BottlePreset {
  id: string;
  uid: string;
  name: string;
  ml: number;
}

export interface WaterEntry {
  id: string;
  bottleName: string;
  ml: number;
  loggedAt: string;
}

export interface WaterDayLog {
  date: string;
  uid: string;
  entries: WaterEntry[];
  updatedAt: string;
}

export interface SleepLog {
  date: string;
  uid: string;
  hours: number;
  updatedAt: string;
}

export interface WeightLog {
  date: string;
  uid: string;
  weightKg: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Optional Naam Jap tracker logs
// ---------------------------------------------------------------------------
export interface NaamJapEntry {
  id: string;
  malas: number;
  beads: number;
  source: 'tap' | 'quick';
  mantra?: string;
  loggedAt: string;
}

export interface NaamJapDayLog {
  date: string;
  uid: string;
  completedMalas: number;
  currentBeads: number;
  totalBeads: number;
  entries: NaamJapEntry[];
  brahmaMuhurat?: BrahmaMuhuratStatus;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Portable JSON backup envelope (exportBackupJson / importBackupJson)
// ---------------------------------------------------------------------------
export interface GymLogBackup {
  version: number;
  exportedAt: string;
  profile: UserProfile | null;
  settings: UserSettings | null;
  exercises: ExerciseItem[];
  templates: DayTemplate[];
  workouts: WorkoutLog[];
  customFoods: FoodItem[];
  foodLogs: FoodDayLog[];
  bottles: BottlePreset[];
  waterLogs: WaterDayLog[];
  sleep: SleepLog[];
  weights: WeightLog[];
  naamJapLogs?: NaamJapDayLog[];
}
