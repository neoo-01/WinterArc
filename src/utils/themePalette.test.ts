import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADIENT_PRESETS,
  PALETTE_ACCENTS,
  VALID_GRADIENT_PRESETS,
  resolveAccentPair,
  resolveGradientPreset,
} from './themePalette';

test('terracotta and clay presets are removed and light sky + white presets are included', () => {
  const accentLabels = PALETTE_ACCENTS.map((a) => a.label.toLowerCase());
  const gradientLabels = GRADIENT_PRESETS.map((g) => g.label.toLowerCase());

  assert.ok(!accentLabels.some((l) => l.includes('terracotta') || l.includes('clay')));
  assert.ok(!gradientLabels.some((l) => l.includes('terracotta') || l.includes('clay')));

  const skyWhite = GRADIENT_PRESETS.find((g) => g.id === 'sky_white');
  assert.ok(skyWhite, 'sky_white preset must exist');
  assert.ok(skyWhite.lightBg.includes('#FFFFFF') && skyWhite.lightBg.includes('gradient'));
  assert.ok(PALETTE_ACCENTS.some((a) => a.isLightTone), 'Must include light accent tones');
});

test('light accents specify dark foreground text and legacy presets normalize cleanly', () => {
  for (const acc of PALETTE_ACCENTS) {
    assert.ok(acc.lightFg && acc.darkFg && acc.lightInk && acc.darkInk);
    if (acc.isLightTone) {
      assert.notEqual(acc.lightFg.toLowerCase(), '#ffffff');
    }
  }

  // Deprecated IDs fall back to valid presets allowed in firestore.rules
  assert.ok(VALID_GRADIENT_PRESETS.includes(resolveGradientPreset('terracotta_dusk').id));
  assert.ok(VALID_GRADIENT_PRESETS.includes(resolveGradientPreset('sunlit_clay').id));
  assert.equal(resolveGradientPreset('olive_earth').id, 'mint_breeze');
  assert.equal(resolveAccentPair('#B5523B').id, PALETTE_ACCENTS[0].id);

  for (const grad of GRADIENT_PRESETS) {
    assert.ok(grad.lightCanvasHex && grad.darkCanvasHex);
    assert.ok(grad.lightSurfaceHex && grad.darkSurfaceHex);
    assert.ok(grad.lightBorderHex && grad.darkBorderHex);
    assert.ok(grad.lightMutedHex && grad.darkMutedHex);
  }
});

test('Naam Jap orb glow presets provide complete light/dark tokens and safe default fallback', async () => {
  const { NAAM_JAP_GLOW_PRESETS, VALID_NAAM_JAP_GLOW_PRESETS, resolveNaamJapGlow } = await import('./themePalette');
  assert.equal(NAAM_JAP_GLOW_PRESETS.length, 6);
  assert.equal(resolveNaamJapGlow(undefined).id, 'diya_gold');
  assert.equal(resolveNaamJapGlow('unknown_glow').id, 'diya_gold');
  for (const preset of NAAM_JAP_GLOW_PRESETS) {
    assert.ok(VALID_NAAM_JAP_GLOW_PRESETS.includes(preset.id));
    assert.equal(resolveNaamJapGlow(preset.id).id, preset.id);
    assert.ok(preset.light.arcStart && preset.light.orbBg && preset.light.mantraText);
    assert.ok(preset.dark.arcStart && preset.dark.orbBg && preset.dark.mantraText);
  }
});

test('UI hover/button glow presets resolve theme, named colors, and off cleanly', async () => {
  const { UI_GLOW_PRESETS, VALID_UI_GLOW_PRESETS, resolveUiGlow, resolveUiGlowColor } = await import('./themePalette');
  assert.equal(UI_GLOW_PRESETS.length, 8);
  assert.equal(resolveUiGlow(undefined).id, 'theme');
  assert.equal(resolveUiGlow('invalid_color').id, 'theme');
  assert.ok(VALID_UI_GLOW_PRESETS.includes('gold'));
  assert.ok(VALID_UI_GLOW_PRESETS.includes('off'));

  const themeGlow = resolveUiGlowColor('theme', true, '#93C7F0');
  assert.deepEqual(themeGlow, { color: '#93C7F0', enabled: true });

  const goldDark = resolveUiGlowColor('gold', true, '#93C7F0');
  assert.equal(goldDark.enabled, true);
  assert.notEqual(goldDark.color, '#93C7F0');

  const offGlow = resolveUiGlowColor('off', true, '#93C7F0');
  assert.equal(offGlow.enabled, false);
});

