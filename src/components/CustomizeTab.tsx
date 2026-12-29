/**
 * @file src/components/CustomizeTab.tsx
 * Lazy-loaded Customize tab for accent color, gradients, card radius, UI glow, dark mode, and optional tab visibility.
 *
 * Links:
 * - Imports: src/context/GymDataContext.tsx, src/types.ts, src/utils/themePalette.ts
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Changes update UserSettings via GymDataContext.saveSettings and apply immediately via applyThemeToDom().
 */
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, RotateCcw } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { GradientPreset, NaamJapGlowPreset, ThemePreference, UiGlowPreset } from '../types';
import {
  GRADIENT_PRESETS,
  NAAM_JAP_GLOW_PRESETS,
  PALETTE_ACCENTS,
  UI_GLOW_PRESETS,
  resolveAccentPair,
  resolveGradientPreset,
  resolveNaamJapGlow,
  resolveUiGlow,
} from '../utils/themePalette';

export const CustomizeTab: React.FC = () => {
  const { settings, saveSettings } = useGymData();

  const currentTheme: ThemePreference = settings?.theme ?? 'system';
  const currentAccent = resolveAccentPair(settings?.accentHex);
  const currentGradient = resolveGradientPreset(settings?.gradientPreset);
  const currentGlow = resolveNaamJapGlow(settings?.naamJapGlow);
  const currentRadius = settings?.cardRadius ?? 12;
  const naamJapEnabled = Boolean(settings?.naamJapEnabled);

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark = currentTheme === 'dark' || (currentTheme === 'system' && systemPrefersDark);

  const handleReset = async () => {
    await saveSettings({
      theme: 'system',
      accentHex: PALETTE_ACCENTS[0].lightHex,
      gradientPreset: 'flat',
      cardRadius: 12,
      uiGlow: 'theme',
      ...(naamJapEnabled ? { naamJapGlow: 'diya_gold' as NaamJapGlowPreset } : {}),
    });
  };

  return (
    <div className="space-y-6">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Customize</h1>
          <p className="text-xs text-[var(--muted)]">
            Choose light sky, white, and calm palette tones, surface gradients, and corner radius
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
          <span>Reset defaults</span>
        </button>
      </div>

      {/* Live Preview */}
      <section
        className="surface-card border border-[var(--border)] p-5 space-y-4"
        style={{ borderRadius: `${currentRadius}px` }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[var(--muted)]">Live preview</div>
            <h2 className="text-base font-semibold mt-0.5">
              {currentGradient.label} · {currentAccent.label}
            </h2>
          </div>
          <span
            className="glow-btn-primary accent-fill px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)] shrink-0 cursor-default"
            style={{ borderRadius: `${Math.max(8, currentRadius - 2)}px` }}
          >
            Primary button
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-[var(--muted)] tabular-nums">
            <span>Daily target progress</span>
            <span>72%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
            <div className="accent-fill h-full w-[72%] transition-all duration-200" />
          </div>
        </div>
      </section>

      {/* Theme Mode */}
      <section className="surface-card border border-[var(--border)] p-5 space-y-3">
        <h2 className="text-sm font-semibold">Appearance</h2>
        {(() => {
          const modes = [
            { id: 'light', label: 'Light' },
            { id: 'dark', label: 'Dark' },
            { id: 'system', label: 'Device' },
          ] as const;
          const activeIndex = Math.max(
            0,
            modes.findIndex((m) => m.id === currentTheme)
          );
          return (
            <div
              role="radiogroup"
              aria-label="Appearance"
              data-segmented-track="theme"
              className="relative grid grid-cols-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1 overflow-hidden transition-colors duration-200"
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-1">
                {/* Removed permanent will-change-transform so idle CustomizeTab does not hold GPU compositor layers; Motion promotes temporarily while sliding. */}
                <motion.div
                  initial={false}
                  animate={{ x: `${activeIndex * 100}%` }}
                  transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }}
                  className="h-full w-1/3 rounded-lg accent-fill"
                />
              </div>
              {modes.map((mode) => {
                const active = currentTheme === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => saveSettings({ theme: mode.id })}
                    className={`relative z-10 h-9 rounded-lg text-xs font-medium cursor-pointer transition-colors duration-200 ${
                      active
                        ? 'text-[var(--accent-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          );
        })()}
      </section>

      {/* Palette Gradients */}
      <section className="surface-card border border-[var(--border)] p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Palette gradient</h2>
          <p className="text-xs text-[var(--muted)]">
            Soft, easy-on-the-eye gradients from light blue &amp; white to calm neutrals
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {GRADIENT_PRESETS.map((preset) => {
            const active = currentGradient.id === preset.id;
            const swatchBg = isDark ? preset.darkBg : preset.lightBg;
            const swatchBase = isDark ? preset.darkPreviewColor : preset.lightPreviewColor;
            const accentHex = isDark ? currentAccent.darkHex : currentAccent.lightHex;
            const accentEnd = isDark ? currentAccent.darkGradEnd : currentAccent.lightGradEnd;
            const barGrad =
              preset.id === 'flat'
                ? undefined
                : `linear-gradient(135deg, ${accentHex} 0%, ${accentEnd} 100%)`;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => saveSettings({ gradientPreset: preset.id as GradientPreset })}
                aria-pressed={active}
                className={`text-left rounded-xl border p-3.5 space-y-2.5 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent-ink)] bg-[var(--bg)]'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent-ink)]'
                }`}
              >
                <div
                  className="h-12 w-full rounded-lg border border-[var(--border)] flex items-end p-2"
                  style={{
                    backgroundColor: swatchBase,
                    backgroundImage: swatchBg !== 'none' ? swatchBg : undefined,
                  }}
                >
                  <div
                    className="h-2.5 w-16 rounded-full border border-black/10"
                    style={{
                      backgroundColor: accentHex,
                      backgroundImage: barGrad,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">{preset.label}</div>
                    <div className="text-[11px] text-[var(--muted)]">{preset.description}</div>
                  </div>
                  {active && (
                    <Check className="w-4 h-4 text-[var(--accent-ink)] shrink-0" strokeWidth={2} />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Accent Color */}
      <section className="surface-card border border-[var(--border)] p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Accent color</h2>
          <p className="text-xs text-[var(--muted)]">
            Light pastels and calm tones with balanced button contrast
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {PALETTE_ACCENTS.map((acc) => {
            const active = currentAccent.id === acc.id;
            const hex = isDark ? acc.darkHex : acc.lightHex;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => saveSettings({ accentHex: acc.lightHex })}
                aria-pressed={active}
                className={`h-11 px-3 rounded-xl border flex items-center gap-2.5 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent-ink)] bg-[var(--bg)]'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent-ink)]'
                }`}
              >
                <span
                  className="h-4 w-4 rounded-full shrink-0 border border-black/15"
                  style={{ backgroundColor: hex }}
                />
                <span className="truncate">{acc.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hover & Button Glow */}
      <section
        aria-label="Hover and button glow color"
        className="surface-card border border-[var(--border)] p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Hover &amp; button glow</h2>
            <p className="text-xs text-[var(--muted)]">
              Pick the glow color for tabs, cards, buttons, and pointer highlights
            </p>
          </div>
          <span className="text-xs font-medium text-[var(--muted)] whitespace-nowrap">
            {resolveUiGlow(settings?.uiGlow).label}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {UI_GLOW_PRESETS.map((opt) => {
            const activeId: UiGlowPreset = resolveUiGlow(settings?.uiGlow).id;
            const isSelected = activeId === opt.id;
            const swatchStyle: React.CSSProperties =
              opt.id === 'theme'
                ? {
                    background: 'var(--accent-ink)',
                    boxShadow: '0 0 10px color-mix(in srgb, var(--accent-ink) 60%, transparent)',
                  }
                : opt.id === 'off'
                ? {
                    background: 'transparent',
                  }
                : {
                    background: opt.swatchHex,
                    boxShadow: `0 0 10px ${opt.swatchHex}99`,
                  };

            return (
              <button
                key={opt.id}
                type="button"
                data-ui-glow-option={opt.id}
                aria-pressed={isSelected}
                onClick={() => saveSettings({ uiGlow: opt.id })}
                className={`glow-btn h-11 px-3 rounded-xl border text-xs font-medium flex items-center gap-2.5 cursor-pointer text-left transition-colors ${
                  isSelected
                    ? 'border-[var(--ui-glow)] bg-[var(--bg)] text-[var(--text)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  style={swatchStyle}
                  className={`h-3.5 w-3.5 rounded-full shrink-0 flex items-center justify-center ${
                    opt.id === 'off' ? 'border border-dashed border-[var(--muted)]' : ''
                  }`}
                />
                <span className="truncate flex-1">{opt.label}</span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 shrink-0 text-[var(--ui-glow)]" strokeWidth={2.2} />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Naam Jap Orb Glow (only shown when Naam Jap is enabled) */}
      {naamJapEnabled && (
        <section
          aria-label="Naam Jap orb glow"
          className="surface-card border border-[var(--border)] p-5 space-y-3"
        >
          <div>
            <h2 className="text-sm font-semibold">Naam Jap orb glow</h2>
            <p className="text-xs text-[var(--muted)]">
              Changes the aura, luminous ring, embers, and ascending mantra glow
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {NAAM_JAP_GLOW_PRESETS.map((glow) => {
              const active = currentGlow.id === glow.id;
              const tokens = isDark ? glow.dark : glow.light;
              return (
                <button
                  key={glow.id}
                  type="button"
                  data-glow-option={glow.id}
                  onClick={() => saveSettings({ naamJapGlow: glow.id })}
                  aria-pressed={active}
                  className={`h-12 px-3 rounded-xl border flex items-center gap-2.5 text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--bg)]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent-ink)]'
                  }`}
                  style={active ? { borderColor: tokens.selectedBorder } : undefined}
                >
                  <span
                    className="h-5 w-5 rounded-full shrink-0 border flex items-center justify-center"
                    style={{
                      background: `radial-gradient(circle at 38% 35%, ${glow.swatchCore} 0%, ${glow.swatchRing} 100%)`,
                      borderColor: tokens.orbBorder,
                      boxShadow: `0 0 10px ${tokens.rippleBorder}`,
                    }}
                  />
                  <span className="truncate flex-1 text-left">{glow.label}</span>
                  {active && (
                    <Check
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: tokens.ink }}
                      strokeWidth={2.2}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Corner Radius */}
      <section className="surface-card border border-[var(--border)] p-5 space-y-3">
        <h2 className="text-sm font-semibold">Corner roundness</h2>
        {(() => {
          const radiusOpts = [
            { label: 'Crisp (8px)', value: 8 },
            { label: 'Balanced (12px)', value: 12 },
            { label: 'Soft (16px)', value: 16 },
          ] as const;
          const matchedIndex = radiusOpts.findIndex((opt) => opt.value === currentRadius);
          const activeIndex = matchedIndex >= 0 ? matchedIndex : 1;
          return (
            <div
              role="radiogroup"
              aria-label="Corner roundness"
              data-segmented-track="radius"
              className="relative grid grid-cols-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1 overflow-hidden transition-colors duration-200"
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-1">
                {/* Removed permanent will-change-transform so idle CustomizeTab does not hold GPU compositor layers; Motion promotes temporarily while sliding. */}
                <motion.div
                  initial={false}
                  animate={{ x: `${activeIndex * 100}%` }}
                  transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }}
                  className="h-full w-1/3 rounded-lg accent-fill"
                />
              </div>
              {radiusOpts.map((opt) => {
                const active = currentRadius === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => saveSettings({ cardRadius: opt.value })}
                    className={`relative z-10 h-9 rounded-lg text-xs font-medium cursor-pointer transition-colors duration-200 ${
                      active
                        ? 'text-[var(--accent-fg)]'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          );
        })()}
      </section>
    </div>
  );
};
