/**
 * @file src/components/WrappedStoryStage.tsx
 * Full-screen YouTube Music / Spotify Wrapped-style animated story reveal for WinterArc.
 * Displays 5-6 paced beats (~10s per data slide) using existing WrappedSummary data (Best Streak only):
 * 1. opener  — Festive 2026 comet strike-through -> 2027 shockwave reveal + "2026 Wrapped" subtitle
 * 2. rhythm  — Animated count-up training days + 12-month rising equalizer bars with peak cap
 * 3. volume  — Exact full Indian-grouped hero volume count-up + shimmer sweep + Sessions, Sets, PRs hit
 * 4. streak  — Dedicated Best Streak spotlight with golden halo ring + rising gold embers
 * 5. growth  — Optional per-muscle Start (Month) -> Best animated climb bars + 3D tilt glass cards
 * 6. muscles — Sweeping top-3 muscle bars + corner confetti cannons + Best PRs 3D glass card
 *
 * Links:
 * - Imports: src/components/WrappedCelebrationBackdrop.tsx, src/components/InteractiveTiltCard.tsx,
 *   src/types.ts, src/utils/trainingInsights.ts, src/utils/wrappedStory.ts
 * - Imported by: src/components/WrappedModal.tsx
 * - Interactions: ArrowRight/ArrowLeft jump beats, Space pauses/resumes, Escape closes.
 *   Tap-and-hold (~180ms) anywhere on the stage pauses playback and fades UI chrome for clean viewing.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pause,
  Play,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import type { Unit } from '../types';
import {
  formatWrappedPeriodSubtitle,
  type WrappedMuscleGrowthItem,
  type WrappedSummary,
} from '../utils/trainingInsights';
import {
  NEW_YEAR_PALETTE,
  formatCountUpVolume,
  generateStreakEmbers,
  getBeatDurationMs,
  getBeatIndex,
  getNextBeat,
  getPrevBeat,
  getStoryBeatIds,
  interpolateCountValue,
  type WrappedStoryBeatId,
} from '../utils/wrappedStory';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { WrappedCelebrationBackdrop } from './WrappedCelebrationBackdrop';

interface WrappedStoryStageProps {
  wrapped: WrappedSummary;
  unit: Unit;
  year: number;
  festive: boolean;
  accentHex?: string;
  /** Incremented by parent Replay action to reset cleanly back to Beat 1. */
  replayToken: number;
  onFinishToSummary: () => void;
  onClose: () => void;
}

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const BEAT_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const HOLD_PAUSE_DELAY_MS = 180;

/** Computes the clamped [0.06..0.82] start marker position along a Strength Growth climb track. */
function getGrowthStartRatio(item: WrappedMuscleGrowthItem): number {
  if (!item.isRepsOnly && !item.isTimed && item.bestWeightKg > 0) {
    return Math.max(0.06, Math.min(0.82, item.startWeightKg / item.bestWeightKg));
  }
  const startNum = parseFloat(item.startLabel.replace(/[^\d.]/g, ''));
  const bestNum = parseFloat(item.bestLabel.replace(/[^\d.]/g, ''));
  if (Number.isFinite(startNum) && Number.isFinite(bestNum) && bestNum > 0) {
    return Math.max(0.06, Math.min(0.82, startNum / bestNum));
  }
  return 0.32;
}

export const WrappedStoryStage: React.FC<WrappedStoryStageProps> = ({
  wrapped,
  unit,
  year,
  festive,
  accentHex,
  replayToken,
  onFinishToSummary,
  onClose,
}) => {
  const [beat, setBeat] = useState<WrappedStoryBeatId>('opener');
  const [paused, setPaused] = useState(false);
  const [holdPaused, setHoldPaused] = useState(false);
  const [countProgress, setCountProgress] = useState(0);

  // Track elapsed auto-advance time across pause/resume so progress bars stay exact.
  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const progressBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const onFinishRef = useRef(onFinishToSummary);
  onFinishRef.current = onFinishToSummary;

  // Tap-and-hold gesture refs so releasing after a >=180ms hold resumes instead of skipping slides.
  const holdTimerRef = useRef<number | null>(null);
  const didHoldRef = useRef(false);

  const effectivePaused = paused || holdPaused;

  // Dynamically include the 'growth' slide whenever at least one muscle improved across >=2 days.
  const activeBeats = useMemo(
    () => getStoryBeatIds(wrapped.muscleGrowth.length > 0),
    [wrapped.muscleGrowth.length]
  );

  // Guard against stale beat ID if period data shrinks while viewing.
  const safeBeat: WrappedStoryBeatId = activeBeats.includes(beat) ? beat : 'opener';
  const beatIndex = getBeatIndex(safeBeat, activeBeats);
  const durationMs = getBeatDurationMs(safeBeat, wrapped.scope, festive);
  const accentColor = festive
    ? '#E6C67A'
    : accentHex && /^#?[0-9a-f]{6}$/i.test(accentHex)
    ? accentHex.startsWith('#')
      ? accentHex
      : `#${accentHex}`
    : '#8CC0EA';

  // Deterministic rising gold embers drifting inside the Best Streak spotlight halo ring.
  const streakEmbers = useMemo(
    () =>
      generateStreakEmbers(
        2026 + replayToken * 31,
        festive ? 16 : 10,
        festive ? NEW_YEAR_PALETTE : [accentColor, '#F8FAFC', accentColor]
      ),
    [replayToken, festive, accentColor]
  );

  // Helper syncing EVERY segmented bar directly on the DOM so going Prev/Next or jumping never
  // leaves an old directly-mutated bar frozen at a partial scaleX percentage.
  const syncAllProgressBars = useCallback(
    (activeIdx: number, fillActiveBar: boolean) => {
      activeBeats.forEach((_, idx) => {
        const bar = progressBarRefs.current[idx];
        if (!bar) return;
        if (idx < activeIdx) {
          bar.style.transform = 'scaleX(1)';
        } else if (idx > activeIdx) {
          bar.style.transform = 'scaleX(0)';
        } else {
          bar.style.transform = fillActiveBar ? 'scaleX(1)' : 'scaleX(0)';
        }
      });
    },
    [activeBeats]
  );

  // Clear any pending tap-and-hold timeout on unmount.
  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  // Reset to Beat 1 whenever replayToken increments.
  useEffect(() => {
    setBeat('opener');
    setPaused(false);
    setHoldPaused(false);
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setCountProgress(0);
    syncAllProgressBars(0, false);
  }, [replayToken, syncAllProgressBars]);

  // Reset beat timers and synchronize ALL progress bars BEFORE paint whenever active beat changes.
  // When explicitly paused, snap count-ups to 1 and active bar to 1 so stepped slides show full totals immediately.
  useLayoutEffect(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setCountProgress(paused ? 1 : 0);
    syncAllProgressBars(beatIndex, paused);
    // Intentionally omit `paused` from deps so resuming/pausing mid-beat preserves elapsed progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeBeat, beatIndex, replayToken, syncAllProgressBars]);

  const goNext = useCallback(() => {
    const next = getNextBeat(safeBeat, activeBeats);
    if (next === 'summary') {
      onFinishRef.current();
    } else {
      setBeat(next);
    }
  }, [safeBeat, activeBeats]);

  const goPrev = useCallback(() => {
    if (safeBeat === 'opener') {
      // Restart opener animation cleanly if already on Beat 1.
      elapsedRef.current = 0;
      lastFrameRef.current = null;
      setCountProgress(paused ? 1 : 0);
      syncAllProgressBars(0, paused);
      return;
    }
    const prev = getPrevBeat(safeBeat, activeBeats);
    if (prev !== 'summary') {
      setBeat(prev);
    }
  }, [safeBeat, activeBeats, paused, syncAllProgressBars]);

  // Press-and-hold gesture handlers (Instagram/Spotify Stories feel):
  // holding anywhere pauses playback & gently dims chrome; releasing resumes cleanly.
  const startHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
    }
    didHoldRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      didHoldRef.current = true;
      setHoldPaused(true);
    }, HOLD_PAUSE_DELAY_MS);
  }, []);

  const endHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldPaused(false);
  }, []);

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      // Ignore real UI chrome buttons (Close, Pause, Skip, Replay, Progress segments, View summary).
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-story-control="true"]')) return;
      startHoldTimer();
    },
    [startHoldTimer]
  );

  const handleTapZoneClick = useCallback(
    (dir: 'prev' | 'next') => {
      if (didHoldRef.current) {
        didHoldRef.current = false;
        return;
      }
      if (dir === 'prev') goPrev();
      else goNext();
    },
    [goPrev, goNext]
  );

  // Single lightweight RAF loop driving both the top progress bar (direct DOM transform — 0 React
  // re-renders for the bar) and throttled count-up updates during the first 1050ms of numeric beats.
  useEffect(() => {
    if (effectivePaused) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    let lastCountEmit = 0;
    const isNumericBeat = safeBeat === 'rhythm' || safeBeat === 'volume' || safeBeat === 'streak';

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = Math.min(80, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;
      elapsedRef.current += delta;

      const pct = Math.min(1, elapsedRef.current / durationMs);
      const activeBar = progressBarRefs.current[beatIndex];
      if (activeBar) {
        activeBar.style.transform = `scaleX(${pct.toFixed(4)})`;
      }

      if (!effectivePaused && isNumericBeat) {
        const countT = Math.min(1, elapsedRef.current / 1050);
        if (countT >= 1 || now - lastCountEmit >= 32) {
          lastCountEmit = now;
          setCountProgress(countT);
        }
      }

      if (!effectivePaused && elapsedRef.current >= durationMs) {
        const next = getNextBeat(safeBeat, activeBeats);
        if (next === 'summary') {
          onFinishRef.current();
          return;
        }
        setBeat(next);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [safeBeat, activeBeats, beatIndex, durationMs, effectivePaused, replayToken]);

  // Keyboard navigation for desktop users.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, onClose]);

  const periodSubtitle = formatWrappedPeriodSubtitle(wrapped, year);
  const maxMonthly = Math.max(1, ...wrapped.monthlyCounts);
  const topMuscleMax = Math.max(1, wrapped.topMuscles[0]?.sets ?? 1);
  const showBurst = safeBeat === 'opener' || safeBeat === 'muscles';
  const wrappedYearNum = Number(wrapped.periodKey.slice(0, 4)) || year;
  const nextYearNum = wrappedYearNum + 1;
  const isNewYearOpener = festive && wrapped.scope === 'year';

  const animatedDays = Math.round(interpolateCountValue(wrapped.workoutsCount, countProgress));
  const animatedSessions = Math.round(interpolateCountValue(wrapped.sessionsCount, countProgress));
  const animatedSets = Math.round(interpolateCountValue(wrapped.totalSets, countProgress));
  const animatedPrs = Math.round(interpolateCountValue(wrapped.prsBroken, countProgress));
  const animatedStreak = Math.round(interpolateCountValue(wrapped.longestStreak, countProgress));

  // Gently fade UI chrome during tap-and-hold so users can admire or screenshot the slide cleanly.
  const chromeFadeClass = holdPaused ? 'opacity-15' : 'opacity-100';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24, ease: BEAT_EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Training Wrapped story"
      data-testid="wrapped-story-stage"
      data-beat={safeBeat}
      data-festive={festive ? 'true' : 'false'}
      data-hold-paused={holdPaused ? 'true' : 'false'}
      onPointerDown={handleStagePointerDown}
      onPointerUp={endHoldTimer}
      onPointerCancel={endHoldTimer}
      onPointerLeave={endHoldTimer}
      className="fixed inset-0 z-50 isolate flex flex-col justify-between text-[#F8FAFC] select-none overflow-hidden touch-none"
      style={{
        background: festive
          ? 'linear-gradient(155deg, #070A12 0%, #0E131D 52%, #131926 100%)'
          : 'linear-gradient(155deg, #0B0F15 0%, #11161F 55%, #161C26 100%)',
      }}
    >
      {/* Living per-beat aurora backdrop, subtle grain, multi-wave fireworks, confetti & corner cannons */}
      <WrappedCelebrationBackdrop
        enabled={true}
        beat={safeBeat}
        festive={festive}
        burstKey={`${replayToken}-${wrapped.periodKey}-${safeBeat}`}
        showBurst={showBurst}
        accentHex={accentHex}
      />

      {/* Top segmented story progress bars + clean utility controls */}
      <div
        className={`relative z-20 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-3 transition-opacity duration-200 ${chromeFadeClass}`}
      >
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${activeBeats.length}, minmax(0, 1fr))` }}
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={activeBeats.length}
          aria-valuenow={beatIndex + 1}
          aria-label={`Story step ${beatIndex + 1} of ${activeBeats.length}`}
        >
          {activeBeats.map((id, idx) => (
            <button
              key={id}
              type="button"
              data-story-control="true"
              onClick={() => setBeat(id)}
              aria-label={`Jump to slide ${idx + 1}`}
              className="py-2 -my-2 cursor-pointer group"
            >
              <span className="block h-[3px] w-full rounded-full bg-white/20 overflow-hidden">
                {/* Transform is managed exclusively by syncAllProgressBars + RAF loop to prevent React/DOM drift. */}
                <span
                  ref={(el) => {
                    progressBarRefs.current[idx] = el;
                  }}
                  className="block h-full w-full origin-left rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-white/70 whitespace-nowrap">
            <span style={{ color: accentColor }}>WinterArc</span>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <span className="tabular-nums text-white/80">
              {wrapped.scope === 'year' ? wrapped.periodKey : wrapped.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-story-control="true"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Resume story' : 'Pause story'}
              aria-pressed={paused}
              className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/18 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              data-story-control="true"
              onClick={onFinishToSummary}
              className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/18 text-xs font-medium text-white cursor-pointer transition-colors whitespace-nowrap"
            >
              Skip
            </button>
            <button
              type="button"
              data-story-control="true"
              onClick={onClose}
              aria-label="Close wrapped"
              className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/18 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Tap zones for mobile thumb navigation (tap = prev/next; press & hold >=180ms pauses) */}
      <button
        type="button"
        aria-label="Previous slide"
        onClick={() => handleTapZoneClick('prev')}
        className="absolute inset-y-24 left-0 w-[26%] z-10 cursor-pointer bg-transparent border-0"
      />
      <button
        type="button"
        aria-label="Next slide"
        onClick={() => handleTapZoneClick('next')}
        className="absolute inset-y-24 right-0 w-[26%] z-10 cursor-pointer bg-transparent border-0"
      />

      {/* Centered theatrical story stage */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-6 sm:px-10 py-6 pointer-events-none">
        <div className="w-full max-w-xl">
          <AnimatePresence mode="wait">
            {safeBeat === 'opener' && (
              <motion.div
                key={`beat-opener-${replayToken}`}
                initial={{ opacity: 0, scale: 0.92, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.04, y: -14 }}
                transition={{ duration: paused ? 0.15 : 0.45, ease: BEAT_EASE }}
                className="text-center space-y-4"
              >
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: paused ? 0 : 0.1, duration: paused ? 0.15 : 0.38, ease: BEAT_EASE }}
                  className="text-xs sm:text-sm font-semibold uppercase tracking-[0.26em]"
                  style={{ color: accentColor }}
                >
                  {isNewYearOpener ? 'Happy New Year' : wrapped.scope === 'year' ? 'Year in review' : 'Month in review'}
                </motion.div>

                {isNewYearOpener ? (
                  // Festive New Year comet handoff: a glowing gold comet draws the strike-through across
                  // 2026, 2026 gently dissolves upward, and 2027 lands inside an expanding shockwave ring.
                  <div className="flex flex-col items-center justify-center gap-2 py-1">
                    <motion.div
                      initial={{ opacity: 1, y: 0, scale: 1 }}
                      animate={{ opacity: 0.42, y: -6, scale: 0.92 }}
                      transition={{ delay: paused ? 0 : 0.98, duration: paused ? 0.15 : 0.56, ease: BEAT_EASE }}
                      className="relative inline-flex items-center justify-center"
                    >
                      <span
                        className="font-bold tracking-tight leading-none tabular-nums text-white/85"
                        style={{ fontSize: 'clamp(3.1rem, 11vw, 5.2rem)' }}
                      >
                        {wrappedYearNum}
                      </span>
                      {/* Static wrapper owns positioning & tilt so Motion scaleX/left never override rotate(-6deg) */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-x-4 top-1/2 -translate-y-1/2 -rotate-6 flex items-center"
                      >
                        <motion.span
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ delay: paused ? 0 : 0.68, duration: paused ? 0.15 : 0.48, ease: BEAT_EASE }}
                          className="block h-[4px] sm:h-[5px] w-full origin-left rounded-full"
                          style={{
                            background: 'linear-gradient(90deg, #D4A64E 0%, #FFF4D2 62%, #E6C67A 100%)',
                          }}
                        />
                        {/* Leading glowing comet head riding across the strike-through bar */}
                        {!paused && (
                          <motion.span
                            initial={{ left: '0%', opacity: 0, scale: 0.6 }}
                            animate={{
                              left: ['0%', '100%'],
                              opacity: [0, 1, 1, 0],
                              scale: [0.6, 1.35, 1.15, 0.5],
                            }}
                            transition={{
                              delay: 0.66,
                              duration: 0.54,
                              times: [0, 0.16, 0.86, 1],
                              ease: BEAT_EASE,
                            }}
                            className="wa-wrapped-comet-glow absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full"
                          />
                        )}
                      </span>
                    </motion.div>

                    <div className="relative inline-flex items-center justify-center">
                      {/* Expanding golden shockwave ring behind the landing 2027 */}
                      <span
                        aria-hidden="true"
                        className="wa-wrapped-shockwave pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 sm:h-56 sm:w-56 rounded-full border-2 border-[#E6C67A]/70"
                        style={{ '--sw-delay': '1060ms' } as React.CSSProperties}
                      />
                      <span
                        aria-hidden="true"
                        className="wa-wrapped-shockwave pointer-events-none absolute left-1/2 top-1/2 h-32 w-32 sm:h-40 sm:w-40 rounded-full border border-[#F5E4B8]/60"
                        style={{ '--sw-delay': '1180ms' } as React.CSSProperties}
                      />
                      <motion.h2
                        initial={{ opacity: 0, y: 22, scale: 0.84 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ delay: paused ? 0 : 1.06, duration: paused ? 0.15 : 0.62, ease: BEAT_EASE }}
                        className="relative font-bold tracking-tight leading-none tabular-nums"
                        style={{
                          fontSize: 'clamp(4.4rem, 15.5vw, 7.8rem)',
                          color: '#FFF8E7',
                        }}
                      >
                        {nextYearNum}
                      </motion.h2>
                    </div>
                  </div>
                ) : (
                  <motion.h2
                    initial={{ opacity: 0, scale: 0.88 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: paused ? 0 : 0.2, duration: paused ? 0.15 : 0.55, ease: BEAT_EASE }}
                    className="font-bold tracking-tight leading-none tabular-nums text-[#F8FAFC]"
                    style={{
                      fontSize:
                        wrapped.scope === 'year'
                          ? 'clamp(4.5rem, 16vw, 8.2rem)'
                          : 'clamp(2.5rem, 9vw, 4.4rem)',
                    }}
                  >
                    {wrapped.scope === 'year' ? wrapped.periodKey : wrapped.title}
                  </motion.h2>
                )}

                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    delay: paused ? 0 : isNewYearOpener ? 1.46 : 0.46,
                    duration: paused ? 0.15 : 0.55,
                    ease: BEAT_EASE,
                  }}
                  className="mx-auto h-[2px] w-28 origin-center rounded-full"
                  style={{
                    background: festive
                      ? 'linear-gradient(90deg, transparent 0%, #E6C67A 50%, transparent 100%)'
                      : accentColor,
                  }}
                />

                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: paused ? 0 : isNewYearOpener ? 1.62 : 0.65,
                    duration: paused ? 0.15 : 0.42,
                  }}
                  className="text-sm sm:text-base font-medium text-white/80 tabular-nums"
                >
                  {isNewYearOpener ? `${wrappedYearNum} Wrapped` : 'Wrapped'}
                </motion.div>
              </motion.div>
            )}

            {safeBeat === 'rhythm' && (
              <motion.div
                key={`beat-rhythm-${replayToken}`}
                initial={{ opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.45, ease: BEAT_EASE }}
                className="space-y-8"
              >
                <div className="text-center space-y-2">
                  <div
                    className="text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: accentColor }}
                  >
                    {wrapped.workoutsCount === 1 ? 'Training day' : 'Training days'}
                  </div>
                  <div
                    className="font-bold tracking-tight leading-none tabular-nums"
                    style={{ fontSize: 'clamp(4.4rem, 15vw, 7.2rem)' }}
                  >
                    {animatedDays}
                  </div>
                  <div className="text-sm text-white/70 tabular-nums pt-1">
                    {wrapped.sessionsCount > wrapped.workoutsCount
                      ? `${wrapped.sessionsCount} total sessions`
                      : periodSubtitle}
                  </div>
                </div>

                {wrapped.scope === 'year' && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      <span>Monthly rhythm</span>
                      <span className="tabular-nums normal-case font-medium text-white/75">
                        Peak {Math.max(0, ...wrapped.monthlyCounts)} d
                      </span>
                    </div>
                    <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end">
                      {(() => {
                        // Stagger only across months with workouts so single-month data (e.g. Dec)
                        // starts rising promptly instead of waiting 895ms for empty Jan-Nov slots.
                        let activeOrder = 0;
                        return wrapped.monthlyCounts.map((count, idx) => {
                          const pct = count > 0 ? Math.max(16, Math.round((count / maxMonthly) * 100)) : 0;
                          const isPeak = count > 0 && count === maxMonthly;
                          const barDelayMs = count > 0 ? 120 + activeOrder++ * 70 : 0;
                          return (
                            <div key={MONTH_LETTERS[idx] + idx} className="flex flex-col items-center gap-2">
                              <div className="w-full h-24 sm:h-28 rounded-md bg-white/[0.06] flex items-end overflow-hidden p-[1px]">
                                {pct > 0 && (
                                  <span
                                    className="wa-wrapped-bar-rise relative block w-full rounded-[4px] origin-bottom overflow-hidden"
                                    style={
                                      {
                                        height: `${pct}%`,
                                        minHeight: '8px',
                                        background: isPeak
                                          ? `linear-gradient(180deg, #FFF3CF 0%, ${accentColor} 38%, color-mix(in srgb, ${accentColor} 65%, #0B111B) 100%)`
                                          : festive
                                          ? 'linear-gradient(180deg, #CBE5FA 0%, #8CC0EA 100%)'
                                          : accentColor,
                                        opacity: isPeak ? 1 : 0.72,
                                        '--bar-delay': `${barDelayMs}ms`,
                                      } as React.CSSProperties
                                    }
                                  >
                                    {/* Crisp peak cap highlight signaling the strongest month */}
                                    {isPeak && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute inset-x-0 top-0 h-[3px] bg-white/90"
                                      />
                                    )}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-[10px] sm:text-xs font-semibold ${
                                  isPeak ? 'text-white' : count > 0 ? 'text-white/75' : 'text-white/35'
                                }`}
                              >
                                {MONTH_LETTERS[idx]}
                              </span>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {safeBeat === 'volume' && (
              <motion.div
                key={`beat-volume-${replayToken}`}
                initial={{ opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: paused ? 0.15 : 0.45, ease: BEAT_EASE }}
                className="space-y-9 text-center"
              >
                <div className="space-y-2">
                  <div
                    className="text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: accentColor }}
                  >
                    Total volume lifted
                  </div>
                  {/* Exact full Indian-grouped numeral (never lakh/k) + diagonal shimmer once count-up finishes */}
                  <div className="relative inline-block overflow-hidden rounded-2xl px-3 py-1">
                    <div
                      className="font-bold tracking-tight leading-none tabular-nums whitespace-nowrap"
                      style={{ fontSize: 'clamp(2.25rem, 9.5vw, 4.9rem)' }}
                    >
                      {formatCountUpVolume(wrapped.totalVolumeKg, countProgress, unit)}
                    </div>
                    {countProgress >= 1 && !paused && (
                      <span
                        aria-hidden="true"
                        className="wa-wrapped-shimmer"
                        style={{ '--sh-delay': '40ms' } as React.CSSProperties}
                      />
                    )}
                  </div>
                  {wrapped.cardioMinutes > 0 && (
                    <div className="text-sm text-white/65 tabular-nums pt-1">
                      + {wrapped.cardioMinutes} min cardio logged
                    </div>
                  )}
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  // Skip entrance delay when paused so manual slide stepping shows full stats immediately.
                  transition={{ delay: paused ? 0 : 0.24, duration: paused ? 0.15 : 0.45, ease: BEAT_EASE }}
                  className="grid grid-cols-3 border-y border-white/15 divide-x divide-white/15 py-5 tabular-nums"
                >
                  <div className="px-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      Sessions
                    </div>
                    <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-white">
                      {animatedSessions}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      Sets
                    </div>
                    <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-white">
                      {animatedSets}
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                      PRs hit
                    </div>
                    <div
                      className="mt-1.5 text-2xl sm:text-3xl font-bold"
                      style={{ color: wrapped.prsBroken > 0 ? '#A3BE7C' : '#F8FAFC' }}
                    >
                      {animatedPrs}
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {safeBeat === 'streak' && (
              <motion.div
                key={`beat-streak-${replayToken}`}
                initial={{ opacity: 0, scale: 0.92, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.04, y: -18 }}
                transition={{ duration: paused ? 0.15 : 0.5, ease: BEAT_EASE }}
                className="text-center space-y-5"
              >
                <div className="relative mx-auto w-44 h-44 sm:w-52 sm:h-52 flex flex-col items-center justify-center">
                  {/* Soft rising gold embers floating upward inside the Best Streak ring */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
                    {streakEmbers.map((em) => (
                      <span
                        key={em.id}
                        className="wa-wrapped-ember absolute bottom-[18%] rounded-full"
                        style={
                          {
                            left: `${em.xPct}%`,
                            width: `${em.size}px`,
                            height: `${em.size}px`,
                            backgroundColor: em.color,
                            '--em-drift': `${em.driftX}px`,
                            '--em-delay': `${em.delayMs}ms`,
                            '--em-dur': `${em.durMs}ms`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>
                  {/* One-shot golden/accent expanding halo ring framing Best Streak */}
                  <span
                    aria-hidden="true"
                    className="wa-wrapped-ring-pulse absolute inset-0 rounded-full border-2"
                    style={{ borderColor: accentColor }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-2 rounded-full border"
                    style={{
                      borderColor: `${accentColor}55`,
                      background: `radial-gradient(circle, ${accentColor}24 0%, transparent 72%)`,
                    }}
                  />
                  <Flame
                    className="w-7 h-7 sm:w-8 sm:h-8 mb-1 relative"
                    style={{ color: accentColor }}
                    strokeWidth={1.8}
                  />
                  <div
                    className="relative font-bold tracking-tight leading-none tabular-nums"
                    style={{ fontSize: 'clamp(3.6rem, 12vw, 4.9rem)' }}
                  >
                    {animatedStreak}
                  </div>
                  <div className="relative text-xs font-semibold uppercase tracking-[0.2em] text-white/70 mt-1">
                    {wrapped.longestStreak === 1 ? 'Day' : 'Days'}
                  </div>
                </div>

                <div className="space-y-1">
                  <div
                    className="text-xs sm:text-sm font-semibold uppercase tracking-[0.24em]"
                    style={{ color: accentColor }}
                  >
                    Best streak
                  </div>
                </div>
              </motion.div>
            )}

            {safeBeat === 'growth' && (
              // Dedicated Start -> Best strength growth slide with animated climb track bars,
              // transparent earliest logged month label, and 3D glass cards.
              <motion.div
                key={`beat-growth-${replayToken}`}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: paused ? 0.15 : 0.45, ease: BEAT_EASE }}
                className="space-y-5 pointer-events-auto"
              >
                <div className="text-center space-y-1">
                  <div
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: accentColor }}
                  >
                    <TrendingUp className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Strength growth</span>
                  </div>
                  <div className="text-sm text-white/65">
                    Earliest logged vs best in {wrapped.scope === 'year' ? wrapped.periodKey : wrapped.title}
                  </div>
                </div>

                <div className="space-y-3">
                  {wrapped.muscleGrowth.slice(0, 4).map((g, idx) => {
                    const startRatio = getGrowthStartRatio(g);
                    const startPct = Math.round(startRatio * 100);
                    return (
                      <motion.div
                        key={`${g.category}-${g.exerciseId}`}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: paused ? 0 : 0.1 + idx * 0.12,
                          duration: paused ? 0.15 : 0.42,
                          ease: BEAT_EASE,
                        }}
                      >
                        <InteractiveTiltCard
                          size="compact"
                          sheenColor={festive ? '#E6C67A' : accentColor}
                          className="rounded-2xl border border-white/18 bg-[#111622]/82 px-4 py-3.5 space-y-2.5 tabular-nums shadow-lg shadow-black/25"
                        >
                          <span
                            aria-hidden="true"
                            className="wa-wrapped-shimmer"
                            style={{ '--sh-delay': `${280 + idx * 140}ms` } as React.CSSProperties}
                          />
                          <div className="relative flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div
                                className="text-[10px] font-bold uppercase tracking-wider"
                                style={{ color: accentColor }}
                              >
                                {g.category}
                              </div>
                              <div className="text-sm sm:text-base font-semibold text-white truncate">
                                {g.exerciseName}
                              </div>
                            </div>

                            <div className="text-right shrink-0 space-y-0.5">
                              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
                                <span className="text-white/65">
                                  {g.startLabel}
                                  {g.startMonthLabel ? (
                                    <span className="text-[11px] font-normal text-white/45 ml-1">
                                      ({g.startMonthLabel})
                                    </span>
                                  ) : null}
                                </span>
                                <ArrowRight className="w-3 h-3 text-white/45 shrink-0" />
                                <span>{g.bestLabel}</span>
                              </div>
                              <motion.div
                                initial={{ opacity: 0, scale: 0.78 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{
                                  delay: paused ? 0 : 0.42 + idx * 0.14,
                                  duration: paused ? 0.12 : 0.36,
                                  ease: BEAT_EASE,
                                }}
                                className="text-[11px] font-semibold text-[#A3BE7C] origin-right"
                              >
                                {g.deltaLabel}
                              </motion.div>
                            </div>
                          </div>

                          {/* Animated Start -> Best climb track with glowing tip dot */}
                          <div className="relative h-2 w-full rounded-full bg-white/10 overflow-hidden">
                            {/* Subtle start anchor segment showing baseline logged weight */}
                            <div
                              className="absolute inset-y-0 left-0 rounded-full bg-white/20"
                              style={{ width: `${startPct}%` }}
                            />
                            {/* Animated gain segment climbing cleanly from baseline to 100% best */}
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: 1 }}
                              transition={{
                                delay: paused ? 0 : 0.28 + idx * 0.12,
                                duration: paused ? 0.12 : 0.72,
                                ease: BEAT_EASE,
                              }}
                              className="absolute inset-y-0 rounded-full origin-left flex items-center justify-end"
                              style={{
                                left: `${startPct}%`,
                                right: 0,
                                background: festive
                                  ? 'linear-gradient(90deg, #A3BE7C 0%, #E6C67A 100%)'
                                  : `linear-gradient(90deg, #A3BE7C 0%, ${accentColor} 100%)`,
                              }}
                            >
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 rounded-full bg-white shrink-0 translate-x-[1px]"
                              />
                            </motion.div>
                          </div>
                        </InteractiveTiltCard>
                      </motion.div>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {safeBeat === 'muscles' && (
              <motion.div
                key={`beat-muscles-${replayToken}`}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -18 }}
                transition={{ duration: 0.45, ease: BEAT_EASE }}
                className="space-y-7 pointer-events-auto"
              >
                <div className="space-y-4">
                  <div
                    className="text-center text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: accentColor }}
                  >
                    Most trained
                  </div>
                  {wrapped.topMuscles.length === 0 ? (
                    <div className="text-center text-base text-white/65">No sets logged yet</div>
                  ) : (
                    <div className="space-y-4">
                      {wrapped.topMuscles.map((m, idx) => {
                        const widthPct = Math.max(10, Math.round((m.sets / topMuscleMax) * 100));
                        return (
                          <motion.div
                            key={m.category}
                            initial={{ opacity: 0, x: -16 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{
                              // Show bars immediately when paused while preserving staggered sweep during playback.
                              delay: paused ? 0 : 0.1 + idx * 0.12,
                              duration: paused ? 0.15 : 0.42,
                              ease: BEAT_EASE,
                            }}
                            className="space-y-1.5"
                          >
                            <div className="flex items-baseline justify-between text-sm tabular-nums">
                              <span
                                className={
                                  idx === 0
                                    ? 'text-base sm:text-lg font-bold text-white'
                                    : 'font-medium text-white/75'
                                }
                              >
                                {idx + 1}. {m.category}
                              </span>
                              <span className="text-xs sm:text-sm text-white/65">
                                {m.sets} {m.sets === 1 ? 'set' : 'sets'}
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: widthPct / 100 }}
                                transition={{
                                  delay: paused ? 0 : 0.2 + idx * 0.12,
                                  duration: paused ? 0.15 : 0.65,
                                  ease: BEAT_EASE,
                                }}
                                className="h-full w-full origin-left rounded-full"
                                style={{
                                  background:
                                    idx === 0 && festive
                                      ? 'linear-gradient(90deg, #D4A64E 0%, #FFF0C4 100%)'
                                      : accentColor,
                                  opacity: idx === 0 ? 1 : idx === 1 ? 0.72 : 0.48,
                                }}
                              />
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {(wrapped.topPRs.length > 0 || wrapped.biggestPR) && (
                  <motion.div
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    // Skip stagger when paused so the PR card appears right away; opaque dark tint keeps cannons behind readable text.
                    transition={{ delay: paused ? 0 : 0.52, duration: paused ? 0.15 : 0.5, ease: BEAT_EASE }}
                  >
                    <InteractiveTiltCard
                      size="medium"
                      sheenColor={festive ? '#E6C67A' : accentColor}
                      className="rounded-2xl border border-white/18 bg-[#111622]/88 px-5 py-4 space-y-2.5 shadow-xl shadow-black/30"
                    >
                      <span
                        aria-hidden="true"
                        className="wa-wrapped-shimmer"
                        style={{ '--sh-delay': '680ms' } as React.CSSProperties}
                      />
                      <div className="relative flex items-center gap-2">
                        <Trophy className="w-4 h-4 shrink-0" style={{ color: accentColor }} strokeWidth={1.9} />
                        <div
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: accentColor }}
                        >
                          {wrapped.topPRs.length > 1 ? 'Best PRs' : 'Latest PR highlight'}
                        </div>
                      </div>
                      <div className="relative space-y-2 tabular-nums">
                        {(wrapped.topPRs.length > 0
                          ? wrapped.topPRs.slice(0, 3)
                          : wrapped.biggestPR
                          ? [wrapped.biggestPR]
                          : []
                        ).map((pr, idx) => (
                          <div
                            key={`${pr.exerciseName}-${pr.date}-${idx}`}
                            className="flex items-baseline justify-between gap-3 text-sm"
                          >
                            <span className="font-semibold text-white truncate">
                              {pr.exerciseName}
                            </span>
                            <span className="text-xs sm:text-sm text-[#A3BE7C] font-semibold shrink-0 whitespace-nowrap">
                              {pr.valueLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </InteractiveTiltCard>
                  </motion.div>
                )}

                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  // Reveal the summary action right away when paused so keyboard/stepped users never wait on a fade.
                  transition={{ delay: paused ? 0 : 0.72, duration: paused ? 0.15 : 0.35 }}
                  className="flex justify-center pt-1"
                >
                  <button
                    type="button"
                    data-story-control="true"
                    onClick={onFinishToSummary}
                    className="h-11 px-6 rounded-xl text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: accentColor,
                      color: festive ? '#14110A' : '#0B0F15',
                    }}
                  >
                    View summary
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Bottom quiet navigation footer */}
      <div
        className={`relative z-20 w-full max-w-2xl mx-auto px-4 sm:px-6 pb-5 sm:pb-7 flex items-center justify-between transition-opacity duration-200 ${chromeFadeClass}`}
      >
        <button
          type="button"
          data-story-control="true"
          onClick={goPrev}
          aria-label="Previous story slide"
          className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/18 text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-30 disabled:pointer-events-none"
          disabled={safeBeat === 'opener'}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <span className="text-xs font-medium tabular-nums text-white/55">
          {holdPaused ? 'Paused' : `${beatIndex + 1} / ${activeBeats.length}`}
        </span>

        <button
          type="button"
          data-story-control="true"
          onClick={goNext}
          aria-label={safeBeat === 'muscles' ? 'Go to summary' : 'Next story slide'}
          className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/18 text-white flex items-center justify-center cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
};
