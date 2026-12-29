/**
 * @file src/hooks/useOnlineStatus.ts
 * Lightweight React hook tracking browser network connectivity (`online` / `offline`).
 *
 * Links:
 * - Imports: `react` only.
 * - Imported by: `src/AuthGateAndShell.tsx` (shows offline indicator/banner state).
 * - Invariant: SSR-safe fallback returns `true` when `navigator` is undefined.
 */
import { useEffect, useState } from 'react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
