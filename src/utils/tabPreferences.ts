/**
 * @file src/utils/tabPreferences.ts
 * Sanitizes hidden core tabs and optional Naam Jap visibility plus mobile bottom-dock grid column class mapping.
 *
 * Links:
 * - Imports: src/types.ts
 * - Imported by: src/AuthGateAndShell.tsx, src/components/DashboardTab.tsx, src/components/SettingsModal.tsx, src/components/TabSetupModal.tsx, src/context/GymDataContext.tsx
 * - Tests: src/utils/tabPreferences.test.ts
 * - Note: Syncs with UserSettings.hiddenTabs and UserSettings.naamJapEnabled.
 * - CLEANUP (internal-only export; keep code, optional un-export): HIDEABLE_CORE_TABS
 */
import type { CustomizableTabId, HideableCoreTabId, TabId, UserSettings } from '../types';

export const HIDEABLE_CORE_TABS: readonly HideableCoreTabId[] = [
  'food',
  'water',
  'body',
  'milestones',
  'consistency',
] as const;

const HIDEABLE_CORE_TAB_SET = new Set<string>(HIDEABLE_CORE_TABS);

export interface CustomizableTabOption {
  id: CustomizableTabId;
  label: string;
  mobileLabel: string;
  description: string;
  defaultEnabled: boolean;
}

export const CUSTOMIZABLE_TAB_OPTIONS: readonly CustomizableTabOption[] = [
  {
    id: 'food',
    label: 'Food',
    mobileLabel: 'Food',
    description: 'Calories, protein & meals',
    defaultEnabled: true,
  },
  {
    id: 'water',
    label: 'Water',
    mobileLabel: 'Water',
    description: 'Daily water & bottle tracker',
    defaultEnabled: true,
  },
  {
    id: 'body',
    label: 'Body',
    mobileLabel: 'Body',
    description: 'Weight trends & sleep log',
    defaultEnabled: true,
  },
  {
    id: 'milestones',
    label: 'Milestones',
    mobileLabel: 'PRs',
    description: 'PRs & strength milestones',
    defaultEnabled: true,
  },
  {
    id: 'consistency',
    label: 'Consistency',
    mobileLabel: 'Streak',
    description: 'Calendar & workout streaks',
    defaultEnabled: true,
  },
  {
    id: 'naamjap',
    label: 'Naam Jap',
    mobileLabel: 'Jap',
    description: 'Daily mala & mantra counter',
    defaultEnabled: false,
  },
] as const;

export type TabVisibilitySettings = Pick<UserSettings, 'hiddenTabs' | 'naamJapEnabled'> | null | undefined;

/**
 * Strictly sanitizes and deduplicates any incoming hiddenTabs array to match Firestore rules
 * (max 5 unique allowlisted optional core tab IDs).
 */
export function sanitizeHiddenTabs(raw: unknown): HideableCoreTabId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<HideableCoreTabId>();
  for (const entry of raw) {
    if (typeof entry === 'string' && HIDEABLE_CORE_TAB_SET.has(entry)) {
      seen.add(entry as HideableCoreTabId);
    }
  }
  return HIDEABLE_CORE_TABS.filter((id) => seen.has(id));
}

/**
 * Returns whether a given tab is currently enabled and visible to the user.
 * Core tabs ('dashboard', 'workout', 'customize') are always enabled.
 */
export function isTabVisible(settings: TabVisibilitySettings, tabId: TabId): boolean {
  if (tabId === 'dashboard' || tabId === 'workout' || tabId === 'customize') {
    return true;
  }
  if (tabId === 'naamjap') {
    return Boolean(settings?.naamJapEnabled);
  }
  const hidden = sanitizeHiddenTabs(settings?.hiddenTabs);
  return !hidden.includes(tabId);
}

/**
 * Returns the ordered list of currently enabled optional tabs (for checklists and settings).
 */
export function getEnabledOptionalTabIds(settings: TabVisibilitySettings): CustomizableTabId[] {
  return CUSTOMIZABLE_TAB_OPTIONS.filter((opt) => isTabVisible(settings, opt.id)).map((opt) => opt.id);
}

/**
 * Returns the default startup selection for new users:
 * core fitness trackers on, Naam Jap opt-in off until toggled on.
 */
export function getDefaultEnabledOptionalTabIds(): CustomizableTabId[] {
  return CUSTOMIZABLE_TAB_OPTIONS.filter((opt) => opt.defaultEnabled).map((opt) => opt.id);
}

/**
 * Computes the exact UserSettings patch to persist a user's chosen set of optional tabs.
 */
export function buildSettingsPatchForEnabledTabs(
  enabledTabs: Iterable<CustomizableTabId>,
  existingNaamJapTargetMalas?: number
): Partial<Omit<UserSettings, 'uid' | 'updatedAt'>> {
  const enabledSet = new Set<CustomizableTabId>(enabledTabs);
  const hiddenTabs = HIDEABLE_CORE_TABS.filter((id) => !enabledSet.has(id));
  const naamJapEnabled = enabledSet.has('naamjap');

  return {
    hiddenTabs,
    naamJapEnabled,
    naamJapPrompted: true,
    ...(naamJapEnabled && !existingNaamJapTargetMalas ? { naamJapTargetMalas: 16 } : {}),
  };
}

/**
 * Toggles a single optional tab on/off and returns the exact UserSettings patch to save.
 */
export function buildSettingsPatchForTabToggle(
  settings: TabVisibilitySettings,
  tabId: CustomizableTabId,
  enabled: boolean,
  existingNaamJapTargetMalas?: number
): Partial<Omit<UserSettings, 'uid' | 'updatedAt'>> {
  const current = new Set<CustomizableTabId>(getEnabledOptionalTabIds(settings));
  if (enabled) {
    current.add(tabId);
  } else {
    current.delete(tabId);
  }
  return buildSettingsPatchForEnabledTabs(current, existingNaamJapTargetMalas);
}

/**
 * Maps visible mobile navigation tab count (2..8) to static Tailwind grid column classes
 * so Tailwind's JIT scanner always emits every layout variant.
 */
export function getMobileNavGridColsClass(visibleTabCount: number): string {
  switch (Math.max(2, Math.min(8, Math.round(visibleTabCount)))) {
    case 2:
      return 'grid-cols-2';
    case 3:
      return 'grid-cols-3';
    case 4:
      return 'grid-cols-4';
    case 5:
      return 'grid-cols-5';
    case 6:
      return 'grid-cols-6';
    case 7:
      return 'grid-cols-7';
    default:
      return 'grid-cols-8';
  }
}

/**
 * Adapts Dashboard KPI grid columns cleanly to the number of visible cards (1..4)
 * so disabling Food, Water, or Body never leaves empty columns.
 */
export function getDashboardKpiGridColsClass(cardCount: number): string {
  switch (Math.max(1, Math.min(4, Math.round(cardCount)))) {
    case 1:
      return 'grid-cols-1';
    case 2:
      return 'grid-cols-1 sm:grid-cols-2';
    case 3:
      return 'grid-cols-1 sm:grid-cols-3';
    default:
      return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
  }
}
