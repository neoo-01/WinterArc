import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultSignInThemeSnapshot,
  buildThemeCssSnapshot,
  resolveEffectiveThemePreference,
  resolveIsDarkMode,
  resolveSystemBarChrome,
} from './themeBootstrap';

test('preserves stored light theme while settings are still loading even when OS prefers dark', () => {
  const effective = resolveEffectiveThemePreference(undefined, 'light');
  assert.equal(effective, 'light');
  assert.equal(resolveIsDarkMode(effective, true), false);

  const snap = buildThemeCssSnapshot(effective, true);
  assert.equal(snap.isDark, false);
  assert.equal(snap.bg, '#FAF8F5');
});

test('preserves stored dark theme while settings are still loading even when OS prefers light', () => {
  const effective = resolveEffectiveThemePreference(undefined, 'dark');
  assert.equal(effective, 'dark');
  assert.equal(resolveIsDarkMode(effective, false), true);

  const snap = buildThemeCssSnapshot(effective, false);
  assert.equal(snap.isDark, true);
  assert.equal(snap.bg, '#141210');
});

test('falls back to system only when neither settings nor stored theme is set', () => {
  const effective = resolveEffectiveThemePreference(undefined, null);
  assert.equal(effective, 'system');
  assert.equal(resolveIsDarkMode(effective, true), true);
  assert.equal(resolveIsDarkMode(effective, false), false);
});

test('loaded settings theme always overrides stored theme', () => {
  assert.equal(resolveEffectiveThemePreference('dark', 'light'), 'dark');
  assert.equal(resolveEffectiveThemePreference('light', 'dark'), 'light');
  assert.equal(resolveEffectiveThemePreference('system', 'dark'), 'system');
});

test('builds matching gradient and accent snapshot for custom presets', () => {
  const lightSky = buildThemeCssSnapshot('light', true, {
    gradientPreset: 'sky_white',
    cardRadius: 16,
  });
  assert.equal(lightSky.isDark, false);
  assert.equal(lightSky.bg, '#F3F8FD');
  assert.equal(lightSky.cardRadius, '16px');
  assert.ok(lightSky.bgGradient.includes('linear-gradient'));
  assert.equal(lightSky.uiGlowEnabled, true);
  assert.equal(lightSky.uiGlow, lightSky.accentInk);
});

test('builds custom uiGlow color and off state cleanly', () => {
  const goldSnap = buildThemeCssSnapshot('dark', true, { uiGlow: 'gold' });
  assert.equal(goldSnap.uiGlowEnabled, true);
  assert.equal(goldSnap.uiGlow, '#F4BA63');

  const offSnap = buildThemeCssSnapshot('dark', true, { uiGlow: 'off' });
  assert.equal(offSnap.uiGlowEnabled, false);
});

test('resolves edge-to-edge full-screen system bar chrome for dark, light, and sign-in bg modes', () => {
  const darkSnap = buildThemeCssSnapshot('dark', false);
  assert.deepEqual(resolveSystemBarChrome(darkSnap), {
    themeColor: darkSnap.surface,
    colorScheme: 'dark',
    appleStatusBarStyle: 'black-translucent',
  });

  const lightSnap = buildThemeCssSnapshot('light', true);
  assert.deepEqual(resolveSystemBarChrome(lightSnap), {
    themeColor: lightSnap.surface,
    colorScheme: 'light',
    appleStatusBarStyle: 'black-translucent',
  });

  assert.deepEqual(resolveSystemBarChrome(lightSnap, 'bg'), {
    themeColor: lightSnap.bg,
    colorScheme: 'light',
    appleStatusBarStyle: 'black-translucent',
  });

  const darkSky = buildThemeCssSnapshot('dark', true, { gradientPreset: 'sky_white' });
  assert.equal(resolveSystemBarChrome(darkSky).themeColor, darkSky.surface);
  assert.equal(resolveSystemBarChrome(darkSky, 'bg').themeColor, darkSky.bg);
});

test('buildDefaultSignInThemeSnapshot always resets to default WinterArc palette without custom user overrides', () => {
  const customUserSnap = buildThemeCssSnapshot('dark', true, {
    accentHex: '#C6DFC0',
    gradientPreset: 'sky_white',
    cardRadius: 20,
    uiGlow: 'gold',
  });
  const signInDark = buildDefaultSignInThemeSnapshot('dark', true);
  const signInLight = buildDefaultSignInThemeSnapshot('light', false);

  assert.notEqual(signInDark.accent, customUserSnap.accent);
  assert.equal(signInDark.bg, '#141210');
  assert.equal(signInDark.bgGradient, 'none');
  assert.equal(signInDark.cardRadius, '12px');
  assert.equal(signInLight.bg, '#FAF8F5');
  assert.equal(signInLight.bgGradient, 'none');
});


