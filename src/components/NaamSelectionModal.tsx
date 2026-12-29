/**
 * @file src/components/NaamSelectionModal.tsx
 * Modal for picking or customizing the active Naam Jap mantra and daily mala goal.
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/utils/modalMotion.ts, src/utils/naamJap.ts
 * - Imported by: src/components/NaamJapTab.tsx
 * - Note: Opened from NaamJapTab and SettingsModal; uses MANTRA_PRESETS from src/utils/naamJap.ts.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { sanitizeMantraInput } from '../utils/naamJap';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_STYLE,
  MODAL_FOCUS_AFTER_SPRING_MS,
  SACRED_MODAL_CARD_MOTION,
  resolveModalRevealDelayMs,
} from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';

interface NaamSelectionModalProps {
  open: boolean;
  onConfirm: (mantra: string) => Promise<void> | void;
  onDismiss?: () => void;
}

const MODAL_EMBERS = [
  { id: 'me1', left: '20%', top: '72%', size: 4, dx: '7px', dy: '-40px', dur: '5.6s', delay: '0s' },
  { id: 'me2', left: '80%', top: '66%', size: 3.5, dx: '-8px', dy: '-44px', dur: '6.2s', delay: '1.1s' },
  { id: 'me3', left: '50%', top: '26%', size: 3, dx: '5px', dy: '-32px', dur: '5.2s', delay: '2.0s' },
] as const;

export const NaamSelectionModal: React.FC<NaamSelectionModalProps> = ({
  open,
  onConfirm,
  onDismiss,
}) => {
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Wait one brief beat for the Naam Jap tab transition to settle before gliding the modal in;
  // close immediately with zero delay when `open` turns false.
  useEffect(() => {
    if (!open) {
      setRevealed(false);
      return;
    }
    const delayMs = resolveModalRevealDelayMs(open, true);
    let rafId = 0;
    const timer = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        setRevealed(true);
      });
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  useEffect(() => {
    if (!revealed) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, MODAL_FOCUS_AFTER_SPRING_MS);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onDismiss?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [revealed, saving, onDismiss]);

  const cleaned = sanitizeMantraInput(draft);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleaned || saving) return;
    setSaving(true);
    try {
      await onConfirm(cleaned);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {revealed && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
            onClick={() => {
              if (!saving) onDismiss?.();
            }}
          >
            <motion.div
              {...SACRED_MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              className="w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <InteractiveTiltCard
                size="medium"
                sheenColor="var(--nj-ember-bg, #D98B32)"
                role="dialog"
                aria-modal="true"
                aria-labelledby="naam-selection-title"
                aria-describedby="naam-selection-desc"
                className="nj-stage-contain rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-6 py-7 sm:px-8 sm:py-8 shadow-2xl"
              >
              {/* Soft breathing sanctuary aura */}
              <div
                aria-hidden="true"
                className="nj-aura-breathe pointer-events-none absolute -top-10 inset-x-0 h-56"
                style={{
                  background:
                    'var(--nj-aura-bg, radial-gradient(circle at 50% 42%, rgba(224,146,58,0.22) 0%, transparent 72%))',
                }}
              />

              {/* Subtle rising meditation light motes */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {MODAL_EMBERS.map((ember) => (
                  <span
                    key={ember.id}
                    className="nj-ember absolute rounded-full"
                    style={
                      {
                        left: ember.left,
                        top: ember.top,
                        width: ember.size,
                        height: ember.size,
                        backgroundColor: 'var(--nj-ember-bg, #D98B32)',
                        '--ember-dx': ember.dx,
                        '--ember-dy': ember.dy,
                        '--ember-dur': ember.dur,
                        '--ember-delay': ember.delay,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>

              <div className="relative z-10 flex flex-col items-center text-center space-y-5">
                {/* Animated Sacred Lotus & Counter-Rotating Meditation Halo */}
                <div
                  className="relative h-24 w-24 flex items-center justify-center"
                  aria-hidden="true"
                >
                  {/* Outer clockwise sacred petal ring */}
                  <svg
                    viewBox="0 0 120 120"
                    className="nj-orbit-cw pointer-events-none absolute inset-0 w-full h-full opacity-55 dark:opacity-45"
                  >
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      stroke="var(--nj-halo-stroke, rgba(194,118,46,0.55))"
                      strokeWidth="1.2"
                      strokeDasharray="2 7"
                    />
                    {[0, 60, 120, 180, 240, 300].map((deg) => (
                      <g key={deg} transform={`rotate(${deg} 60 60)`}>
                        <path
                          d="M60 4 C62 8 62 11 60 14 C58 11 58 8 60 4 Z"
                          fill="var(--nj-arc-mid, #E3973B)"
                        />
                      </g>
                    ))}
                  </svg>

                  {/* Inner counter-clockwise stillness ring */}
                  <svg
                    viewBox="0 0 100 100"
                    className="nj-orbit-ccw pointer-events-none absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)] opacity-45"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="var(--nj-halo-stroke, rgba(194,118,46,0.55))"
                      strokeWidth="0.9"
                      strokeDasharray="16 10 3 10"
                    />
                  </svg>

                  {/* Gently levitating serene lotus medallion */}
                  <div
                    className="nj-levitate-mini relative h-14 w-14 rounded-full border flex items-center justify-center"
                    style={{
                      background: 'var(--nj-mini-orb-bg)',
                      borderColor: 'var(--nj-orb-border)',
                      boxShadow: 'var(--nj-orb-shadow)',
                    }}
                  >
                    <svg
                      viewBox="0 0 48 48"
                      className="w-7 h-7"
                      fill="none"
                      style={{ color: 'var(--nj-ink, #A95F1D)' }}
                    >
                      {/* Center lotus petal */}
                      <path
                        d="M24 12C27.2 17 27.2 23.2 24 28.5C20.8 23.2 20.8 17 24 12Z"
                        stroke="currentColor"
                        strokeWidth="1.65"
                        strokeLinejoin="round"
                      />
                      {/* Inner side petals */}
                      <path
                        d="M24 28.5C28.8 27.4 32 23.5 32.8 18.6C28.6 19.6 25.5 22.8 24 28.5Z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                        opacity="0.85"
                      />
                      <path
                        d="M24 28.5C19.2 27.4 16 23.5 15.2 18.6C19.4 19.6 22.5 22.8 24 28.5Z"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                        opacity="0.85"
                      />
                      {/* Soft outer petals */}
                      <path
                        d="M24 30.5C30 30.5 34.8 27.6 36.8 23.4C32.4 24.4 28.2 26.8 24 30.5Z"
                        stroke="currentColor"
                        strokeWidth="1.35"
                        strokeLinejoin="round"
                        opacity="0.58"
                      />
                      <path
                        d="M24 30.5C18 30.5 13.2 27.6 11.2 23.4C15.6 24.4 19.8 26.8 24 30.5Z"
                        stroke="currentColor"
                        strokeWidth="1.35"
                        strokeLinejoin="round"
                        opacity="0.58"
                      />
                      {/* Calm water/earth line beneath */}
                      <path
                        d="M15 35H33"
                        stroke="currentColor"
                        strokeWidth="1.35"
                        strokeLinecap="round"
                        opacity="0.5"
                      />
                    </svg>
                  </div>
                </div>

                {/* Reverent, Universal Phrasing */}
                <div className="space-y-2">
                  <div
                    style={{ color: 'var(--nj-ink, #A95F1D)' }}
                    className="text-[11px] font-medium uppercase tracking-[0.18em]"
                  >
                    Begin in Stillness
                  </div>
                  <h2
                    id="naam-selection-title"
                    className="text-xl sm:text-[22px] font-semibold tracking-tight text-balance text-[var(--text)]"
                  >
                    Which sacred Naam would you like to chant?
                  </h2>
                  <p
                    id="naam-selection-desc"
                    className="text-sm text-[var(--muted)] leading-relaxed max-w-sm mx-auto"
                  >
                    Enter the name or mantra closest to your heart. It will gently accompany your daily malas and can be updated anytime.
                  </p>
                </div>

                {/* Calm Input Form */}
                <form onSubmit={handleSubmit} className="w-full space-y-3 pt-1">
                  <div>
                    <label htmlFor="first-naam-input" className="sr-only">
                      Sacred Naam or mantra
                    </label>
                    <input
                      ref={inputRef}
                      id="first-naam-input"
                      type="text"
                      maxLength={60}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Enter your Naam or mantra..."
                      autoComplete="off"
                      className="w-full h-12 px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-center text-[15px] font-medium text-[var(--text)] placeholder:text-[var(--muted)]/75 focus:outline-none focus:border-[var(--nj-selected-border,#C2762E)] transition-colors"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!cleaned || saving}
                    style={{ backgroundColor: 'var(--nj-bar-fill, #B86A24)' }}
                    className="w-full h-12 px-4 rounded-2xl text-white dark:text-[#141210] text-sm font-medium transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {saving ? 'Preparing your sanctuary...' : 'Begin Naam Jap'}
                  </button>

                  {onDismiss && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={onDismiss}
                      className="w-full h-9 text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer disabled:opacity-40"
                    >
                      Set later
                    </button>
                  )}
                </form>
              </div>
              </InteractiveTiltCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
