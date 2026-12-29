/**
 * @file src/utils/pwaRecovery.ts
 * Crash/stale-cache recovery helpers that clear Cache Storage, unregister stale SWs, and force a clean reload.
 *
 * Links:
 * - Imports: src/utils/pwaAutoUpdate.ts
 * - Imported by: src/AuthGateAndShell.tsx, src/components/ErrorBoundary.tsx, src/main.tsx
 * - Note: Wired into ErrorBoundary, main.tsx, and AuthGateAndShell.
 * - CLEANUP (internal-only export; keep code, optional un-export): clearPwaCachesAndUnregister
 */
import {
  buildCacheBustUrl,
  canReloadForPwaUpdate,
  isChunkLoadErrorMessage,
  markReloadingForPwaUpdate,
  stripCacheBustParam,
} from './pwaAutoUpdate';

let recoveryInFlight = false;

export async function clearPwaCachesAndUnregister(options?: {
  unregisterServiceWorkers?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
    }
  } catch {
    // Ignore cache access errors in restricted modes
  }

  if (options?.unregisterServiceWorkers && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
    } catch {
      // Ignore unregister errors
    }
  }
}

export async function forceFreshPwaReload(options?: {
  unregisterServiceWorkers?: boolean;
  bypassCooldown?: boolean;
}): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (recoveryInFlight) return false;
  if (!options?.bypassCooldown && !canReloadForPwaUpdate()) return false;

  recoveryInFlight = true;
  markReloadingForPwaUpdate();

  try {
    await Promise.race([
      clearPwaCachesAndUnregister({
        unregisterServiceWorkers: options?.unregisterServiceWorkers,
      }),
      new Promise<void>((resolve) => window.setTimeout(resolve, 900)),
    ]);
  } catch {
    // Proceed to reload even if cleanup fails
  }

  const nextUrl = buildCacheBustUrl(window.location.href);
  window.location.replace(nextUrl);
  return true;
}

export function cleanCacheBustParamFromUrl(): void {
  if (typeof window === 'undefined') return;
  const cleaned = stripCacheBustParam(window.location.href);
  if (cleaned) {
    try {
      window.history.replaceState(null, '', cleaned);
    } catch {
      // Ignore history API restrictions
    }
  }
}

export function installPwaCrashRecovery(): () => void {
  if (typeof window === 'undefined') return () => {};

  const onPreloadError = (event: Event) => {
    event.preventDefault();
    void forceFreshPwaReload({ unregisterServiceWorkers: false });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason as { message?: unknown } | string | undefined;
    const message = typeof reason === 'string' ? reason : reason?.message;
    if (isChunkLoadErrorMessage(message)) {
      void forceFreshPwaReload({ unregisterServiceWorkers: false });
    }
  };

  const onResourceOrRuntimeError = (event: ErrorEvent) => {
    if (isChunkLoadErrorMessage(event.message)) {
      void forceFreshPwaReload({ unregisterServiceWorkers: false });
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && target.tagName === 'SCRIPT') {
      const src = (target as HTMLScriptElement).src || '';
      if (src.includes('/assets/')) {
        void forceFreshPwaReload({ unregisterServiceWorkers: false });
      }
    }
  };

  window.addEventListener('vite:preloadError', onPreloadError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);
  window.addEventListener('error', onResourceOrRuntimeError, true);

  return () => {
    window.removeEventListener('vite:preloadError', onPreloadError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    window.removeEventListener('error', onResourceOrRuntimeError, true);
  };
}
