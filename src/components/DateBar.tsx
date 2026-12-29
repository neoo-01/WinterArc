/**
 * @file src/components/DateBar.tsx
 * Shared horizontal date switcher bar (prev/next day, Today shortcut, optional ISO date, optional rightSlot).
 *
 * Links:
 * - Imports: src/utils/calculations.ts
 * - Imported by: src/components/BodyTab.tsx, src/components/DashboardTab.tsx, src/components/FoodTab.tsx, src/components/NaamJapTab.tsx, src/components/WaterTab.tsx, src/components/WorkoutTab.tsx
 * - Note: Used across Dashboard, Workout, Food, Water, Body, and Naam Jap. Hides ISO date below sm: so rightSlot (e.g. Wrapped) stays on one row on 390px screens.
 */
import React, { useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDaysToKey, formatDisplayDate, toLocalDateKey } from '../utils/calculations';

interface DateBarProps {
  selectedDate: string;
  onChangeDate: (next: string) => void;
  rightSlot?: React.ReactNode;
}

export const DateBar: React.FC<DateBarProps> = ({ selectedDate, onChangeDate, rightSlot }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const today = toLocalDateKey();
  const isToday = selectedDate === today;

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // fallback to focus/click
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 pb-4 mb-5 border-b border-[var(--border)]">
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => onChangeDate(addDaysToKey(selectedDate, -1))}
          aria-label="Previous day"
          className="glow-btn h-10 w-9 sm:h-11 sm:w-11 flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.6} />
        </button>

        <div className="relative min-w-0">
          <button
            type="button"
            onClick={openPicker}
            aria-label={`Select date, currently ${selectedDate}`}
            className="glow-btn h-10 sm:h-11 px-2.5 sm:px-3.5 flex items-center gap-1.5 sm:gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] cursor-pointer whitespace-nowrap"
          >
            <Calendar className="w-4 h-4 text-[var(--muted)] shrink-0" strokeWidth={1.6} />
            <span>{formatDisplayDate(selectedDate, today)}</span>
            <span className="hidden sm:inline text-xs text-[var(--muted)] tabular-nums">
              {selectedDate}
            </span>
          </button>
          <input
            ref={inputRef}
            type="date"
            aria-label="Calendar date picker"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) onChangeDate(e.target.value);
            }}
            className="sr-only"
          />
        </div>

        <button
          type="button"
          onClick={() => onChangeDate(addDaysToKey(selectedDate, 1))}
          aria-label="Next day"
          className="glow-btn h-10 w-9 sm:h-11 sm:w-11 flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] cursor-pointer shrink-0"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>

      {(!isToday || rightSlot) && (
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {!isToday && (
            <button
              type="button"
              onClick={() => onChangeDate(today)}
              className="glow-btn h-10 px-2.5 sm:px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--accent-ink)] cursor-pointer whitespace-nowrap"
            >
              <span className="sm:hidden">Today</span>
              <span className="hidden sm:inline">Jump to today</span>
            </button>
          )}
          {rightSlot}
        </div>
      )}
    </div>
  );
};
