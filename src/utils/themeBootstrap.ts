/**
 * @file src/utils/themeBootstrap.ts
 * Pre-mount theme snapshot reader/writer preventing flash of wrong theme (FOWT) and syncing system bar chrome.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/themePalette.ts
 * - Imported by: src/context/GymDataContext.tsx
 * - Tests: src/utils/themeBootstrap.test.ts
 * - Note: Called synchronously in src/main.tsx before React mounts.
 */
import type { GradientPreset, ThemePreference, UiGlowPreset } from '../types';
import { resolveAccentPair, resolveGradientPreset, resolveUiGlowColor } from './themePalette';

export const THEME_PREF_STORAGE_KEY = 'gymlog_theme';
export const THEME_CACHE_STORAGE_KEY = 'gymlog_theme_cache_v1';

export interface ThemeCssSnapshot {
  theme: ThemePreference;
  isDark: boolean;
  bg: string;
  surface: string;
  border: string;
  muted: string;
  accent: string;
  accentFg: string;
  accentInk: string;
  uiGlow: string;
  uiGlowEnabled: boolean;
  bgGradient: string;
  surfaceGradient: string;
  accentGradient: string;
  cardRadius: string;
}

/**
 * Resolves the effective theme preference during boot or active session.
 * Crucially, while Firestore settings are still loading (`settingsTheme === undefined`),
 * we preserve the previously stored theme instead of clobbering it with `'system'`
 * (which previously caused a dark->light or light->dark flash during the intro).
 */
export function resolveEffectiveThemePreference(
  settingsTheme: ThemePreference | undefined,
  storedTheme: string | null
): ThemePreference {
  if (settingsTheme === 'light' || settingsTheme === 'dark' || settingsTheme === 'system') {
    return settingsTheme;
  }
  if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') {
    return storedTheme;
  }
  return 'system';
}

export function resolveIsDarkMode(
  themePref: ThemePreference,
  devicePrefersDark: boolean
): boolean {
  if (themePref === 'dark') return true;
  if (themePref === 'light') return false;
  return devicePrefersDark;
}

export function buildThemeCssSnapshot(
  theme: ThemePreference,
  devicePrefersDark: boolean,
  customization?: {
    accentHex?: string;
    gradientPreset?: GradientPreset;
    cardRadius?: number;
    uiGlow?: UiGlowPreset;
  }
): ThemeCssSnapshot {
  const isDark = resolveIsDarkMode(theme, devicePrefersDark);
  const accent = resolveAccentPair(customization?.accentHex);
  const grad = resolveGradientPreset(customization?.gradientPreset);
  const radius = customization?.cardRadius ?? 12;

  const accentHex = isDark ? accent.darkHex : accent.lightHex;
  const accentFg = isDark ? accent.darkFg : accent.lightFg;
  const accentInk = isDark ? accent.darkInk : accent.lightInk;
  const accentGradEnd = isDark ? accent.darkGradEnd : accent.lightGradEnd;
  const accentGradient =
    grad.id === 'flat'
      ? 'none'
      : `linear-gradient(135deg, ${accentHex} 0%, ${accentGradEnd} 100%)`;
  const glow = resolveUiGlowColor(customization?.uiGlow, isDark, accentInk);

  return {
    theme,
    isDark,
    bg: isDark ? grad.darkCanvasHex : grad.lightCanvasHex,
    surface: isDark ? grad.darkSurfaceHex : grad.lightSurfaceHex,
    border: isDark ? grad.darkBorderHex : grad.lightBorderHex,
    muted: isDark ? grad.darkMutedHex : grad.lightMutedHex,
    accent: accentHex,
    accentFg,
    accentInk,
    uiGlow: glow.color,
    uiGlowEnabled: glow.enabled,
    bgGradient: isDark ? grad.darkBg : grad.lightBg,
    surfaceGradient: isDark ? grad.darkSurface : grad.lightSurface,
    accentGradient,
    cardRadius: `${radius}px`,
  };
}

export interface SystemBarChrome {
  themeColor: string;
  colorScheme: 'dark' | 'light';
  appleStatusBarStyle: 'black-translucent';
}

// (Removed unused buildDefaultSignInThemeSnapshot — Sign-In uses resetSignInThemeToDefault in GymDataContext.)

/**
 * Computes the mobile standalone PWA system-bar metadata (Android WebAPK
 * status/gesture navigation bar + iOS status bar) so the page extends edge-to-edge
 * behind the camera cutout / notch in both dark and light modes with zero hard cutoff.
 */
export function resolveSystemBarChrome(
  snap: Pick<ThemeCssSnapshot, 'isDark' | 'surface' | 'bg'>,
  chromeSurface: 'surface' | 'bg' = 'surface'
): SystemBarChrome {
  return {
    themeColor: chromeSurface === 'bg' ? snap.bg : snap.surface,
    colorScheme: snap.isDark ? 'dark' : 'light',
    appleStatusBarStyle: 'black-translucent',
  };
}

