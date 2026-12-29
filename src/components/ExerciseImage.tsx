/**
 * @file src/components/ExerciseImage.tsx
 * Resilient exercise thumbnail renderer with graceful fallback when an image URL is missing or fails to load.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/WorkoutExerciseCard.tsx, src/components/WorkoutTab.tsx
 * - Note: Used across workout cards, library pickers, and reorder lists.
 */
import React, { useEffect, useState } from 'react';
import { Dumbbell } from 'lucide-react';

interface ExerciseImageProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ExerciseImage: React.FC<ExerciseImageProps> = ({ src, alt, size = 'sm' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dims =
    size === 'lg'
      ? 'w-full h-56 sm:h-64 rounded-xl'
      : size === 'md'
      ? 'w-14 h-14 rounded-xl'
      : 'w-10 h-10 rounded-xl';

  if (!src || !src.trim() || failed) {
    return (
      <div
        className={`${dims} shrink-0 border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--muted)]`}
        aria-label={`${alt} placeholder`}
      >
        <Dumbbell className={size === 'lg' ? 'w-10 h-10' : 'w-4 h-4'} strokeWidth={1.4} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} shrink-0 object-cover border border-[var(--border)] bg-[var(--bg)]`}
    />
  );
};
