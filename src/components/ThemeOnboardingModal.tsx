/**
 * @file src/components/ThemeOnboardingModal.tsx
 * First-run visual theme picker modal (light/dark, accent palette, gradient) shown during onboarding sequence.
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/modalMotion.ts, src/utils/themePalette.ts
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Completion state persisted via welcomeFlow.ts; previews live CSS variables via applyThemeToDom.
 */
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Palette } from 'lucide-react';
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
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';

interface ThemeOnboardingModalProps {
  open: boolean;
  onContinue: () => void;
}

export const ThemeOnboardingModal: React.FC<ThemeOnboardingModalProps> = ({
  open,
  onContinue,
}) => {
  const { settings, saveSettings } = useGymData();
  const [submitting, setSubmitting] = useState(false);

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

  const handleKeepDefaults = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await saveSettings({
        theme: 'system',
        accentHex: PALETTE_ACCENTS[0].lightHex,
        gradientPreset: 'flat',
        cardRadius: 12,
        uiGlow: 'theme',
        ...(naamJapEnabled ? { naamJapGlow: 'diya_gold' as NaamJapGlowPreset } : {}),
      });
      onContinue();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/10 dark:bg-black/20"
          >
            <motion.div
              {...MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              className="w-full max-w-xl"
            >
              <InteractiveTiltCard
                size="large"
                style={{
                  borderRadius: `${Math.max(14, currentRadius + 4)}px`,
                }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="theme-onboarding-title"
                className="max-h-[88vh] flex flex-col border border-[var(--border)] bg-[var(--surface)] [background-image:var(--surface-gradient)] shadow-2xl"
              >
              {/* Sticky Header */}
              <div className="px-5 pt-4 pb-3.5 border-b border-[var(--border)] flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-xl border border-[var(--accent-ink)]/30 bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent-ink)] shrink-0">
                    <Palette className="w-5 h-5" strokeWidth={1.65} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[var(--accent-ink)]">
                      Step 3 of 4 · Theme &amp; style
                    </div>
                    <h2
                      id="theme-onboarding-title"
                      className="text-base sm:text-lg font-semibold tracking-tight text-[var(--text)]"
                    >
                      Make WinterArc yours
                    </h2>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">
                      Choose your palette before we unveil your workspace.
                    </p>
                  </div>
                </div>

                {/* Abstract Live Swatch Preview (no dashboard spoiler) */}
                <div
                  className="hidden sm:flex items-center gap-2 px-3 py-1.5 border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium text-[var(--text)] shrink-0"
                  style={{ borderRadius: `${currentRadius}px` }}
                  aria-hidden="true"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/15"
                    style={{
                      backgroundColor: isDark ? currentAccent.darkHex : currentAccent.lightHex,
                    }}
                  />
                  {naamJapEnabled && (
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/15"
                      style={{
                        backgroundColor: currentGlow.swatchRing,
                      }}
                    />
                  )}
                  <span className="whitespace-nowrap">
                    {currentGradient.label} · {currentAccent.label}
                  </span>
                </div>
              </div>

              {/* Compact, Lightly Scrollable Middle Containing All 5 Theme Controls */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
                {/* 1. Appearance */}
                <section className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text)]">Appearance</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'light', label: 'Light' },
                        { id: 'dark', label: 'Dark' },
                        { id: 'system', label: 'Device' },
                      ] as const
                    ).map((mode) => {
                      const active = currentTheme === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => saveSettings({ theme: mode.id })}
                          className={`h-9 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'accent-fill border-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Palette Gradient */}
                <section className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text)]">Palette gradient</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                          onClick={() =>
                            saveSettings({ gradientPreset: preset.id as GradientPreset })
                          }
                          aria-pressed={active}
                          className={`text-left rounded-xl border p-2 space-y-1.5 cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent-ink)] bg-[var(--bg)]'
                              : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent-ink)]'
                          }`}
                        >
                          <div
                            className="h-7 w-full rounded-lg border border-[var(--border)] flex items-end p-1.5"
                            style={{
                              backgroundColor: swatchBase,
                              backgroundImage: swatchBg !== 'none' ? swatchBg : undefined,
                            }}
                          >
                            <div
                              className="h-1.5 w-10 rounded-full border border-black/10"
                              style={{
                                backgroundColor: accentHex,
                                backgroundImage: barGrad,
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1 px-0.5">
                            <span className="text-[11px] font-semibold truncate">
                              {preset.label}
                            </span>
                            {active && (
                              <Check
                                className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                                strokeWidth={2.2}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 3. Accent Color */}
                <section className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text)]">Accent color</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {PALETTE_ACCENTS.map((acc) => {
                      const active = currentAccent.id === acc.id;
                      const hex = isDark ? acc.darkHex : acc.lightHex;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => saveSettings({ accentHex: acc.lightHex })}
                          aria-pressed={active}
                          className={`h-9 px-2.5 rounded-xl border flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'border-[var(--accent-ink)] bg-[var(--bg)]'
                              : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent-ink)]'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0 border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                          <span className="truncate flex-1 text-left">{acc.label}</span>
                          {active && (
                            <Check
                              className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                              strokeWidth={2.2}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 4. Hover & Button Glow */}
                <section aria-label="Hover and button glow color" className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text)]">
                      Hover &amp; button glow
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">
                      {resolveUiGlow(settings?.uiGlow).label}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {UI_GLOW_PRESETS.map((opt) => {
                      const activeId: UiGlowPreset = resolveUiGlow(settings?.uiGlow).id;
                      const isSelected = activeId === opt.id;
                      const swatchStyle: React.CSSProperties =
                        opt.id === 'theme'
                          ? {
                              background: 'var(--accent-ink)',
                              boxShadow:
                                '0 0 8px color-mix(in srgb, var(--accent-ink) 60%, transparent)',
                            }
                          : opt.id === 'off'
                          ? { background: 'transparent' }
                          : {
                              background: opt.swatchHex,
                              boxShadow: `0 0 8px ${opt.swatchHex}99`,
                            };

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-onboarding-ui-glow={opt.id}
                          aria-pressed={isSelected}
                          onClick={() => saveSettings({ uiGlow: opt.id })}
                          className={`glow-btn h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 cursor-pointer text-left transition-colors ${
                            isSelected
                              ? 'border-[var(--ui-glow)] bg-[var(--bg)] text-[var(--text)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            style={swatchStyle}
                            className={`h-3 w-3 rounded-full shrink-0 ${
                              opt.id === 'off' ? 'border border-dashed border-[var(--muted)]' : ''
                            }`}
                          />
                          <span className="truncate flex-1">{opt.label}</span>
                          {isSelected && (
                            <Check
                              className="w-3.5 h-3.5 shrink-0 text-[var(--ui-glow)]"
                              strokeWidth={2.2}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 5. Naam Jap Orb Glow (only shown when Naam Jap was enabled in Step 2) */}
                {naamJapEnabled && (
                  <section aria-label="Naam Jap orb glow" className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text)]">
                        Naam Jap orb glow
                      </span>
                      <span className="text-[11px] text-[var(--muted)]">
                        Aura, ring &amp; embers
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {NAAM_JAP_GLOW_PRESETS.map((glow) => {
                        const active = currentGlow.id === glow.id;
                        const tokens = isDark ? glow.dark : glow.light;
                        return (
                          <button
                            key={glow.id}
                            type="button"
                            data-onboarding-glow={glow.id}
                            onClick={() => saveSettings({ naamJapGlow: glow.id })}
                            aria-pressed={active}
                            className={`h-9 px-2.5 rounded-xl border flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors ${
                              active
                                ? 'bg-[var(--bg)]'
                                : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent-ink)]'
                            }`}
                            style={active ? { borderColor: tokens.selectedBorder } : undefined}
                          >
                            <span
                              className="h-4 w-4 rounded-full shrink-0 border"
                              style={{
                                background: `radial-gradient(circle at 38% 35%, ${glow.swatchCore} 0%, ${glow.swatchRing} 100%)`,
                                borderColor: tokens.orbBorder,
                                boxShadow: `0 0 8px ${tokens.rippleBorder}`,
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

                {/* 5. Corner Roundness */}
                <section className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text)]">Corner roundness</div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'Crisp (8px)', value: 8 },
                      { label: 'Balanced (12px)', value: 12 },
                      { label: 'Soft (16px)', value: 16 },
                    ].map((opt) => {
                      const active = currentRadius === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => saveSettings({ cardRadius: opt.value })}
                          className={`h-9 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'accent-fill border-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Sticky Footer */}
              <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleKeepDefaults}
                  className="h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Keep defaults
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onContinue}
                  className="h-10 px-5 rounded-xl accent-fill text-[var(--accent-fg)] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              </div>
              </InteractiveTiltCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
