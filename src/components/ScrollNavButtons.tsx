import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { TabId } from '../types';

interface ScrollNavButtonsProps {
  activeTab: TabId;
}

export const ScrollNavButtons: React.FC<ScrollNavButtonsProps> = ({ activeTab }) => {
  const [state, setState] = useState({
    scrollable: false,
    atTop: true,
    atBottom: false,
  });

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
    };

    const scheduleMeasure = () => {
      if (rafId !== 0) return;
      rafId = requestAnimationFrame(measureNow);
    };

    scheduleMeasure();
    const timer = window.setTimeout(scheduleMeasure, 320);

    window.addEventListener('scroll', scheduleMeasure, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleMeasure) : null;
    resizeObserver?.observe(document.documentElement);

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', scheduleMeasure);
      window.removeEventListener('resize', scheduleMeasure);
      resizeObserver?.disconnect();
    };
  }, [activeTab]);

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
        {state.scrollable && (
          <motion.div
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
