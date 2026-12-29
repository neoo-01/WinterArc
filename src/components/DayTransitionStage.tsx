/**
 * @file src/components/DayTransitionStage.tsx
 * Direction-aware slide transition wrapper for switching dates inside day-scoped tabs.
 *
 * Links:
 * - Imports: src/utils/dayTransition.ts
 * - Imported by: src/components/BodyTab.tsx, src/components/DashboardTab.tsx, src/components/FoodTab.tsx, src/components/NaamJapTab.tsx, src/components/WaterTab.tsx, src/components/WorkoutTab.tsx
 * - Note: Paired with DateBar and compareDateDirection/getDaySlideOffsets from src/utils/dayTransition.ts.
 */
import React from 'react';
import { motion } from 'motion/react';
import { getDaySlideOffsets, type DayDirection } from '../utils/dayTransition';

interface DayTransitionStageProps {
  dateKey: string;
  direction: DayDirection;
  className?: string;
  children: React.ReactNode;
}

const DAY_SLIDE_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1] as const,
};

/**
 * Slides day-specific tab content horizontally when switching between dates
 * (Yesterday -> previous day glides in from left;
 *  Tomorrow -> next day glides in from right),
 * while keeping navigation tabs and DateBar completely anchored in place.
 */
export const DayTransitionStage: React.FC<DayTransitionStageProps> = ({
  dateKey,
  direction,
  className = 'space-y-6',
  children,
}) => {
  const { enterX } = getDaySlideOffsets(direction, 22);

  return (
    <motion.div
      key={dateKey}
      initial={direction === 0 ? false : { opacity: 0, x: enterX }}
      animate={{ opacity: 1, x: 0 }}
      transition={DAY_SLIDE_TRANSITION}
      className={className}
    >
      {children}
    </motion.div>
  );
};
