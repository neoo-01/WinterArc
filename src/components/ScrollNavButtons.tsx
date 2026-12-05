import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react';
import type { TabId } from '../types';
import {
  DEFAULT_EXERCISE_SCROLL_OFFSET_PX,
  computeExerciseScrollTop,
  resolveNextExerciseJump,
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
}

export const ScrollNavButtons: React.FC<ScrollNavButtonsProps> = ({ activeTab }) => {
  const [state, setState] = useState({
    scrollable: false,
    atTop: true,
    atBottom: false,
  });
  const [exerciseCount, setExerciseCount] = useState(0);
  const [jumpPulse, setJumpPulse] = useState(0);
  const [jumpFeedback, setJumpFeedback] = useState<JumpFeedback | null>(null);

  const lastJumpRef = useRef<{ index: number; timestamp: number } | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const pulseCleanupRef = useRef<{ el: HTMLElement; timer: number } | null>(null);

  const getExerciseCards = useCallback((): HTMLElement[] => {
    if (typeof document === 'undefined') return [];
    return Array.from(document.querySelectorAll<HTMLElement>('[data-exercise-card]'));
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
        setExerciseCount((prev) => (prev === count ? prev : count));
      } else {
        setExerciseCount((prev) => (prev === 0 ? prev : 0));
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
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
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

  const handleNextExercise = () => {
    const cards = getExerciseCards();
    if (cards.length === 0) return;

    const now = Date.now();
    const tops = cards.map((card) => card.getBoundingClientRect().top);
    const target = resolveNextExerciseJump(
      tops,
      lastJumpRef.current,
      now,
      DEFAULT_EXERCISE_SCROLL_OFFSET_PX
    );
    if (!target) return;

    const targetEl = cards[target.targetIndex];
    if (!targetEl) return;

    lastJumpRef.current = { index: target.targetIndex, timestamp: now };
    setJumpPulse((prev) => prev + 1);

    const targetScrollY = computeExerciseScrollTop(
      window.scrollY,
      tops[target.targetIndex],
      DEFAULT_EXERCISE_SCROLL_OFFSET_PX
    );
    scrollToPos(targetScrollY);

    // Trigger clean arrival focus pulse on the destination exercise card
    if (pulseCleanupRef.current) {
      window.clearTimeout(pulseCleanupRef.current.timer);
      pulseCleanupRef.current.el.classList.remove('wa-exercise-focus-pulse');
      pulseCleanupRef.current = null;
    }
    // Force reflow if re-triggering on the same card
    void targetEl.offsetWidth;
    targetEl.classList.add('wa-exercise-focus-pulse');
    const cleanupTimer = window.setTimeout(() => {
      targetEl.classList.remove('wa-exercise-focus-pulse');
      if (pulseCleanupRef.current?.el === targetEl) {
        pulseCleanupRef.current = null;
      }
    }, 860);
    pulseCleanupRef.current = { el: targetEl, timer: cleanupTimer };

    // Show brief kinetic label to the left of the button confirming destination
    const rawName = targetEl.getAttribute('aria-label')?.trim() || `Exercise ${target.targetIndex + 1}`;
    const nextFeedbackId = now;
    setJumpFeedback({
      id: nextFeedbackId,
      index: target.targetIndex + 1,
      total: target.total,
      name: rawName,
      wrapped: target.wrapped,
    });
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setJumpFeedback((prev) => (prev?.id === nextFeedbackId ? null : prev));
    }, 1600);
  };

  const showNextExerciseBtn = activeTab === 'workout' && exerciseCount >= 2;

  return (
    <div
      data-floating-dock="true"
      className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-[45] flex flex-col items-end gap-2.5 pointer-events-none"
    >
      <div
        id="floating-dock-top-slot"
        className="pointer-events-auto flex flex-col items-end gap-2"
      />

      <AnimatePresence>
        {showNextExerciseBtn && (
          <motion.div
            key="next-exercise-control"
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.9 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto relative flex items-center"
          >
            <AnimatePresence>
              {jumpFeedback && (
                <motion.div
                  key="next-exercise-hud"
                  data-next-exercise-feedback="true"
                  initial={{ opacity: 0, x: 10, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 6, scale: 0.97 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  aria-live="polite"
                  className="pointer-events-none absolute right-[calc(100%+0.5rem)] flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm px-2.5 py-1.5 shadow-sm"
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

            <motion.button
              type="button"
              data-next-exercise-btn="true"
              onClick={handleNextExercise}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 460, damping: 28 }}
              aria-label="Next exercise"
              title="Next exercise"
              className="group relative h-11 w-11 md:h-10 md:w-10 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-sm glow-btn hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] hover:border-[var(--accent)] flex items-center justify-center cursor-pointer overflow-hidden"
            >
              <AnimatePresence>
                {jumpPulse > 0 && (
                  <motion.span
                    key={`ring-${jumpPulse}`}
                    initial={{ scale: 0.4, opacity: 0.45 }}
                    animate={{ scale: 1.85, opacity: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl bg-[var(--accent)]"
                  />
                )}
              </AnimatePresence>
              <motion.span
                key={`arrow-${jumpPulse}`}
                initial={jumpPulse > 0 ? { x: -10, opacity: 0 } : false}
                animate={{ x: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                className="relative z-10 flex items-center justify-center transition-transform duration-150 group-hover:translate-x-0.5"
              >
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </motion.span>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {state.scrollable && (
          <motion.div
            data-scroll-nav-group="true"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="group"
            aria-label="Page scroll shortcuts"
            className="pointer-events-auto flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm overflow-hidden divide-y divide-[var(--border)]"
          >
            <button
              type="button"
              disabled={state.atTop}
              onClick={() => scrollToPos(0)}
              aria-label="Scroll to top"
              title="Back to top"
              className="h-11 w-11 md:h-10 md:w-10 flex items-center justify-center text-[var(--text)] hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              disabled={state.atBottom}
              onClick={() => scrollToPos(document.documentElement.scrollHeight)}
              aria-label="Scroll to bottom"
              title="Jump to bottom"
              className="h-11 w-11 md:h-10 md:w-10 flex items-center justify-center text-[var(--text)] hover:bg-[var(--bg)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
            >
              <ArrowDown className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
