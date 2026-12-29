/**
 * @file src/components/HighlightText.tsx
 * Renders text with highlighted query-match segments returned by src/utils/search.ts.
 *
 * Links:
 * - Imports: src/utils/search.ts
 * - Imported by: src/components/FoodTab.tsx, src/components/MilestonesTab.tsx, src/components/SettingsModal.tsx, src/components/WorkoutTab.tsx
 * - Note: Pure presentational helper used in exercise and food search dropdowns.
 */
import React from 'react';
import { getHighlightSegments } from '../utils/search';

interface HighlightTextProps {
  text: string;
  query: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({ text, query }) => {
  if (!query.trim()) return <>{text}</>;
  const segments = getHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="bg-[var(--accent)]/45 text-inherit rounded-[3px] px-[1px] font-semibold"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};
