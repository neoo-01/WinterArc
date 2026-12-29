/**
 * @file src/components/ScrollNavButtons.tsx
 * Floating contextual scroll/jump controls (top/bottom + next/prev exercise navigation inside WorkoutTab).
 *
 * Links:
 * - Imports: src/types.ts, src/utils/exerciseNavigation.ts
 * - Imported by: src/AuthGateAndShell.tsx
 * - Note: Coordinates jump targeting with src/utils/exerciseNavigation.ts.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus } from 'lucide-react';
import type { TabId } from '../types';
import {
  DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  INSERT_EXERCISE_AFTER_EVENT,
  type InsertExerciseAfterDetail,
  type LastExerciseJump,
  computeExerciseScrollTop,
  findCurrentExerciseIndex,
  resolveNextExerciseJump,
  resolvePrevExerciseJump,
} from '../utils/exerciseNavigation';

interface ScrollNavButtonsProps {
  activeTab: TabId;
}

interface JumpFeedback {
  id: number;
  index: number;
  total: number;
  name: string;
  wrapped: boolean;
  direction: 'next' | 'prev';
}

const DOCK_EASE = [0.22, 1, 0.36, 1] as const;

export const ScrollNavButtons: React.FC<ScrollNavButtonsProps> = ({ activeTab }) => {
  const [state, setState] = useState({
    scrollable: false,
    atTop: true,
    atBottom: false,
  });
  const [exerciseCount, setExerciseCount] = useState(0);
  const [hasActiveWorkout, setHasActiveWorkout] = useState(false);
  const [jumpFeedback, setJumpFeedback] = useState<JumpFeedback | null>(null);
  const [nextRippleId, setNextRippleId] = useState(0);
  const [prevRippleId, setPrevRippleId] = useState(0);
  const [addRippleId, setAddRippleId] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const lastJumpRef = useRef<LastExerciseJump | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  // Tracks auto-clear timers for transient dock click ripples (Next/Prev/Add) so the accent span unmounts cleanly.
  const rippleTimersRef = useRef<{ next: number | null; prev: number | null; add: number | null }>({
    next: null,
    prev: null,
    add: null,
  });
  const pulseCleanupRef = useRef<{ el: HTMLElement; timer: number } | null>(null);
  const nextIconRef = useRef<HTMLSpanElement | null>(null);
  const prevIconRef = useRef<HTMLSpanElement | null>(null);
  const addIconRef = useRef<HTMLSpanElement | null>(null);

  // Respects both WinterArc's low-GPU toggle (`data-ambient-motion="off"`) and OS reduced-motion before mounting ripples.
  const isDockMotionDisabled = useCallback((): boolean => {
    if (typeof document !== 'undefined' && document.documentElement.dataset.ambientMotion === 'off') {
      return true;
    }
    return (
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  }, []);

  // Fires a one-shot ripple and resets its id back to 0 after the 380ms CSS animation finishes so the element unmounts.
  const triggerDockRipple = useCallback(
    (kind: 'next' | 'prev' | 'add') => {
      const setter =
        kind === 'next' ? setNextRippleId : kind === 'prev' ? setPrevRippleId : setAddRippleId;
      const existing = rippleTimersRef.current[kind];
      if (existing !== null) {
        window.clearTimeout(existing);
        rippleTimersRef.current[kind] = null;
      }
      if (isDockMotionDisabled()) {
        setter(0);
        return;
      }
      setter((prev) => prev + 1);
      rippleTimersRef.current[kind] = window.setTimeout(() => {
        rippleTimersRef.current[kind] = null;
        setter(0);
      }, 420);
    },
    [isDockMotionDisabled]
  );

  const getExerciseCards = useCallback((): HTMLElement[] => {
    if (typeof document === 'undefined') return [];
    return Array.from(document.querySelectorAll<HTMLElement>('[data-exercise-card]'));
  }, []);

  const triggerIconAnimation = useCallback((el: HTMLElement | null, className: string) => {
    if (!el) return;
    el.classList.remove(className);
    window.requestAnimationFrame(() => {
      el.classList.add(className);
    });
  }, []);

  useEffect(() => {
    let rafId = 0;

    const measureNow = () => {
      rafId = 0;
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      const nextScrollable = maxScroll > 140;
      const nextAtTop = y <= 24;
      const nextAtBottom = y >= maxScroll - 24;

      setState((prev) =>
        prev.scrollable === nextScrollable &&
        prev.atTop === nextAtTop &&
        prev.atBottom === nextAtBottom
          ? prev
          : {
              scrollable: nextScrollable,
              atTop: nextAtTop,
              atBottom: nextAtBottom,
            }
      );

      if (activeTab === 'workout') {
        const count = document.querySelectorAll('[data-exercise-card]').length;
        const activeSessionPresent = Boolean(
          document.querySelector('[data-workout-active-session="true"]')
        );
        setExerciseCount((prev) => (prev === count ? prev : count));
        setHasActiveWorkout((prev) => (prev === activeSessionPresent ? prev : activeSessionPresent));
      } else {
        setExerciseCount((prev) => (prev === 0 ? prev : 0));
        setHasActiveWorkout((prev) => (prev ? false : prev));
      }
    };

    const scheduleMeasure = () => {
      if (rafId !== 0) return;
      rafId = requestAnimationFrame(measureNow);
    };

    const resetJumpChain = () => {
      lastJumpRef.current = null;
    };

    lastJumpRef.current = null;
    setJumpFeedback(null);
    scheduleMeasure();
    const timer = window.setTimeout(scheduleMeasure, 320);

    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('wheel', resetJumpChain, { passive: true });
    window.addEventListener('touchmove', resetJumpChain, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleMeasure) : null;
    resizeObserver?.observe(document.documentElement);

    const mutationObserver =
      activeTab === 'workout' && typeof MutationObserver !== 'undefined'
        ? new MutationObserver(scheduleMeasure)
        : null;
    if (mutationObserver) {
      const mainEl = document.querySelector('main') ?? document.body;
      mutationObserver.observe(mainEl, { childList: true, subtree: true });
    }

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('wheel', resetJumpChain);
      window.removeEventListener('touchmove', resetJumpChain);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [activeTab]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncDialogState = () => {
      const hasModal = Boolean(
        document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]')
      );
      setDialogOpen((prev) => (prev === hasModal ? prev : hasModal));
    };
    syncDialogState();
    const obs =
      typeof MutationObserver !== 'undefined' ? new MutationObserver(syncDialogState) : null;
    obs?.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs?.disconnect();
    };
  }, []);

  useEffect(() => {
    const timers = rippleTimersRef.current;
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      (['next', 'prev', 'add'] as const).forEach((k) => {
        if (timers[k] !== null) {
          window.clearTimeout(timers[k]!);
          timers[k] = null;
        }
      });
      if (pulseCleanupRef.current) {
        window.clearTimeout(pulseCleanupRef.current.timer);
        pulseCleanupRef.current.el.classList.remove('wa-exercise-focus-pulse');
      }
    };
  }, []);

  const scrollToPos = (top: number) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  };

  const focusExerciseCard = useCallback((targetEl: HTMLElement) => {
    if (pulseCleanupRef.current) {
      window.clearTimeout(pulseCleanupRef.current.timer);
      pulseCleanupRef.current.el.classList.remove('wa-exercise-focus-pulse');
      pulseCleanupRef.current = null;
    }
    // Schedule focus class on next animation frame so smooth scrolling begins with zero forced reflow
    window.requestAnimationFrame(() => {
      targetEl.classList.add('wa-exercise-focus-pulse');
      const cleanupTimer = window.setTimeout(() => {
        targetEl.classList.remove('wa-exercise-focus-pulse');
        if (pulseCleanupRef.current?.el === targetEl) {
          pulseCleanupRef.current = null;
        }
      }, 820);
      pulseCleanupRef.current = { el: targetEl, timer: cleanupTimer };
    });
  }, []);

  const jumpExercise = (direction: 'next' | 'prev') => {
    const cards = getExerciseCards();
    if (cards.length === 0) return;

    const now = Date.now();
    const tops = cards.map((card) => card.getBoundingClientRect().top);
    const target =
      direction === 'next'
        ? resolveNextExerciseJump(
            tops,
            lastJumpRef.current,
            now,
            DEFAULT_EXERCISE_SCROLL_OFFSET_PX
          )
        : resolvePrevExerciseJump(
            tops,
            lastJumpRef.current,
            now,
            DEFAULT_EXERCISE_SCROLL_OFFSET_PX
          );
    if (!target) return;

    const targetEl = cards[target.targetIndex];
    if (!targetEl) return;

    lastJumpRef.current = { index: target.targetIndex, timestamp: now };
    if (direction === 'next') {
      triggerDockRipple('next');
      triggerIconAnimation(nextIconRef.current, 'wa-anim-nudge-right');
    } else {
      triggerDockRipple('prev');
      triggerIconAnimation(prevIconRef.current, 'wa-anim-nudge-left');
    }

    const targetScrollY = computeExerciseScrollTop(
      window.scrollY,
      tops[target.targetIndex],
      DEFAULT_EXERCISE_SCROLL_OFFSET_PX
    );
    scrollToPos(targetScrollY);
    focusExerciseCard(targetEl);

    const rawName =
      targetEl.getAttribute('aria-label')?.trim() || `Exercise ${target.targetIndex + 1}`;
    const nextFeedbackId = now;
    setJumpFeedback({
      id: nextFeedbackId,
      index: target.targetIndex + 1,
      total: target.total,
      name: rawName,
      wrapped: target.wrapped,
      direction,
    });
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setJumpFeedback((prev) => (prev?.id === nextFeedbackId ? null : prev));
    }, 1500);
  };

  const handleAddExerciseAfterSelected = () => {
    triggerDockRipple('add');
    triggerIconAnimation(addIconRef.current, 'wa-anim-plus-pop');
    const cards = getExerciseCards();
    const now = Date.now();
    const tops = cards.map((card) => card.getBoundingClientRect().top);
    const currentIndex = findCurrentExerciseIndex(
      tops,
      lastJumpRef.current,
      now,
      DEFAULT_EXERCISE_SCROLL_OFFSET_PX
    );
    const currentName =
      currentIndex !== null
        ? cards[currentIndex]?.getAttribute('aria-label')?.trim() ||
          `Exercise ${currentIndex + 1}`
        : null;

    const detail: InsertExerciseAfterDetail = {
      afterIndex: currentIndex,
      afterName: currentName,
    };
    window.dispatchEvent(
      new CustomEvent<InsertExerciseAfterDetail>(INSERT_EXERCISE_AFTER_EVENT, { detail })
    );
  };

  const showExerciseNavBtns = activeTab === 'workout' && exerciseCount >= 2 && !dialogOpen;
  const showAddExerciseBtn = activeTab === 'workout' && hasActiveWorkout && !dialogOpen;

  return (
    <>
      {/* Left Floating Dock: Unified Page Scroll-to-Top / Scroll-to-Bottom capsule on both mobile and desktop.
          Why changed: previously `hidden md:flex` hid the Scroll-to-Bottom button on mobile (<768px) and only showed a
          compact Scroll-to-Top button, leaving no quick jump to the bottom of long Workout sessions on phones.
          Links to: `state.scrollable`, `state.atTop`, `state.atBottom` (measured in the scroll/ResizeObserver effect above)
          and `scrollToPos()` (respects `prefers-reduced-motion`). Mirrors the right-hand exercise navigation capsule. */}
      {!dialogOpen && (
        <div
          data-floating-scroll-dock="true"
          className="fixed left-4 md:left-[16rem] bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-30 flex flex-col items-start pointer-events-none"
        >
          <AnimatePresence>
            {state.scrollable && (
              <motion.div
                key="scroll-nav-capsule"
                data-scroll-nav-group="true"
                initial={{ opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ duration: 0.22, ease: DOCK_EASE }}
                role="group"
                aria-label="Page scroll shortcuts"
                className="pointer-events-auto flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm overflow-hidden divide-y divide-[var(--border)]"
              >
                {/* Jump smoothly to the very top of the page. Keep the button background solid and dim only the
                    inner arrow icon when disabled so text behind the capsule never bleeds through on mobile. */}
                <button
                  type="button"
                  disabled={state.atTop}
                  onClick={() => scrollToPos(0)}
                  aria-label="Scroll to top"
                  title="Back to top"
                  className="wa-dock-capsule-btn group h-10 w-10 flex items-center justify-center bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] cursor-pointer disabled:cursor-default disabled:hover:bg-[var(--surface)] disabled:hover:text-[var(--text)]"
                >
                  <span className="wa-dock-icon inline-flex items-center justify-center group-hover:-translate-y-0.5 group-disabled:opacity-30 group-disabled:translate-y-0">
                    <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
                  </span>
                </button>
                {/* Jump smoothly to the bottom of the page. Dim only the inner arrow icon when already at bottom. */}
                <button
                  type="button"
                  disabled={state.atBottom}
                  onClick={() => scrollToPos(document.documentElement.scrollHeight)}
                  aria-label="Scroll to bottom"
                  title="Jump to bottom"
                  className="wa-dock-capsule-btn group h-10 w-10 flex items-center justify-center bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] cursor-pointer disabled:cursor-default disabled:hover:bg-[var(--surface)] disabled:hover:text-[var(--text)]"
                >
                  <span className="wa-dock-icon inline-flex items-center justify-center group-hover:translate-y-0.5 group-disabled:opacity-30 group-disabled:translate-y-0">
                    <ArrowDown className="w-4 h-4" strokeWidth={1.8} />
                  </span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Right Floating Dock: Focused Workout Controls (Quick Timer -> Next/Prev Exercise -> Add After) */}
      <div
        data-floating-dock="true"
        className={`fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-30 flex flex-col items-end gap-2.5 pointer-events-none ${
          dialogOpen ? 'hidden' : ''
        }`}
      >
        <div
          id="floating-dock-top-slot"
          className="pointer-events-auto flex flex-col items-end gap-2"
        />

        <AnimatePresence>
          {showExerciseNavBtns && (
            <motion.div
              key="exercise-jump-controls"
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              transition={{ duration: 0.22, ease: DOCK_EASE }}
              className="pointer-events-auto relative flex flex-col items-end"
            >
              {/* Single unified HUD label gliding cleanly beside Next (→) or Previous (←) */}
              <AnimatePresence>
                {jumpFeedback && (
                  <motion.div
                    key="next-exercise-hud"
                    data-next-exercise-feedback="true"
                    initial={{
                      opacity: 0,
                      x: 8,
                      y: jumpFeedback.direction === 'prev' ? 46 : 4,
                      scale: 0.96,
                    }}
                    animate={{
                      opacity: 1,
                      x: 0,
                      y: jumpFeedback.direction === 'prev' ? 46 : 4,
                      scale: 1,
                    }}
                    exit={{ opacity: 0, x: 6, scale: 0.97 }}
                    transition={{ duration: 0.22, ease: DOCK_EASE }}
                    aria-live="polite"
                    className="pointer-events-none absolute top-0 right-[calc(100%+0.5rem)] flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 shadow-sm"
                  >
                    <span className="text-[11px] font-semibold tabular-nums text-[var(--accent-ink)]">
                      {jumpFeedback.index}/{jumpFeedback.total}
                    </span>
                    <span className="max-w-[140px] sm:max-w-[180px] truncate text-xs font-medium text-[var(--text)]">
                      {jumpFeedback.name}
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Unified Next (→) / Previous (←) capsule mirroring the left scroll capsule */}
              <div
                role="group"
                aria-label="Exercise navigation shortcuts"
                className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm overflow-hidden divide-y divide-[var(--border)]"
              >
                <button
                  type="button"
                  data-next-exercise-btn="true"
                  onClick={() => jumpExercise('next')}
                  aria-label="Next exercise"
                  title="Next exercise"
                  className="wa-dock-capsule-btn group relative h-11 w-11 md:h-10 md:w-10 flex items-center justify-center text-[var(--text)] hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] cursor-pointer overflow-hidden"
                >
                  {nextRippleId > 0 && (
                    <span
                      key={nextRippleId}
                      aria-hidden="true"
                      className="wa-anim-dock-ripple pointer-events-none absolute inset-0 rounded-full bg-[var(--accent)]"
                    />
                  )}
                  <span
                    ref={nextIconRef}
                    className="wa-dock-icon relative z-10 inline-flex items-center justify-center group-hover:translate-x-0.5"
                  >
                    <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </span>
                </button>

                <button
                  type="button"
                  data-prev-exercise-btn="true"
                  onClick={() => jumpExercise('prev')}
                  aria-label="Previous exercise"
                  title="Previous exercise"
                  className="wa-dock-capsule-btn group relative h-11 w-11 md:h-10 md:w-10 flex items-center justify-center text-[var(--text)] hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] cursor-pointer overflow-hidden"
                >
                  {prevRippleId > 0 && (
                    <span
                      key={prevRippleId}
                      aria-hidden="true"
                      className="wa-anim-dock-ripple pointer-events-none absolute inset-0 rounded-full bg-[var(--accent)]"
                    />
                  )}
                  <span
                    ref={prevIconRef}
                    className="wa-dock-icon relative z-10 inline-flex items-center justify-center group-hover:-translate-x-0.5"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={2} />
                  </span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Add New Exercise After Selected (+) directly below Next & Previous */}
        <AnimatePresence>
          {showAddExerciseBtn && (
            <motion.div
              key="add-exercise-after-control"
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              transition={{ duration: 0.22, ease: DOCK_EASE }}
              className="pointer-events-auto"
            >
              <button
                type="button"
                data-add-exercise-after-btn="true"
                onClick={handleAddExerciseAfterSelected}
                aria-label="Add exercise after current"
                title="Add exercise after current"
                className="wa-dock-btn group relative h-11 w-11 md:h-10 md:w-10 rounded-2xl border border-[var(--accent-ink)]/40 bg-[var(--surface)] text-[var(--accent-ink)] shadow-sm hover:bg-[var(--bg)] hover:border-[var(--accent-ink)] flex items-center justify-center cursor-pointer overflow-hidden"
              >
                {addRippleId > 0 && (
                  <span
                    key={addRippleId}
                    aria-hidden="true"
                    className="wa-anim-dock-ripple pointer-events-none absolute inset-0 rounded-full bg-[var(--accent)]"
                  />
                )}
                <span
                  ref={addIconRef}
                  className="wa-dock-icon relative z-10 inline-flex items-center justify-center group-hover:rotate-90"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.2} />
                </span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};
