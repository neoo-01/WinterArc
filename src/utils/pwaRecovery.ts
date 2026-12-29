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
  compareAppVersions,
  getCurrentAppBuiltAt,
  getCurrentAppVersion,
  isChunkLoadErrorMessage,
  markReloadingForPwaUpdate,
  parseVersionManifest,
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

export type AppUpdateCheckResult = {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  currentBuiltAt: string | null;
  latestVersion: string | null;
  latestBuiltAt: string | null;
  message?: string;
};

/**
 * Checks whether the live deployment has a newer build than the running client.
 * - Fetches `/version.json?t=<now>` with `cache: 'no-store'` so browser/SW caches never hide a new deploy.
 * - Also pings `reg.update()` on any registered Service Worker (best-effort) so a waiting SW activates cleanly.
 * - Link: invoked by `src/components/SettingsModal.tsx` ("Check for updates" button).
 */
export async function checkForAppUpdate(): Promise<AppUpdateCheckResult> {
  const currentVersion = getCurrentAppVersion();
  const currentBuiltAt = getCurrentAppBuiltAt();

  // Best-effort Service Worker refresh check (never blocks or fails the manifest comparison).
  let swHasWaiting = false;
  if (typeof window !== 'undefined') {
    swHasWaiting = Boolean(
      (window as unknown as { __winterArcUpdateReady?: boolean }).__winterArcUpdateReady
    );
    if ('serviceWorker' in navigator) {
      try {
        const reg = await Promise.race([
          navigator.serviceWorker.getRegistration(),
          new Promise<undefined>((resolve) => window.setTimeout(() => resolve(undefined), 1500)),
        ]);
        if (reg) {
          if (reg.waiting && navigator.serviceWorker.controller) {
            swHasWaiting = true;
          }
          await Promise.race([
            reg.update().catch(() => {}),
            new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
          ]);
          if (reg.waiting && navigator.serviceWorker.controller) {
            swHasWaiting = true;
          }
        }
      } catch {
        // Ignore SW errors in dev or restricted browsers
      }
    }
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId =
      typeof window !== 'undefined' && controller
        ? window.setTimeout(() => controller.abort(), 8000)
        : null;
    let res: Response;
    try {
      res = await fetch(`/version.json?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        signal: controller?.signal,
      });
    } finally {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    }

    if (!res.ok) {
      if (swHasWaiting) {
        return {
          status: 'update-available',
          currentVersion,
          currentBuiltAt,
          latestVersion: null,
          latestBuiltAt: null,
        };
      }
      return {
        status: 'error',
        currentVersion,
        currentBuiltAt,
        latestVersion: null,
        latestBuiltAt: null,
        message: 'Could not reach the server to check for updates.',
      };
    }

    const manifest = parseVersionManifest(await res.json());
    if (!manifest) {
      if (swHasWaiting) {
        return {
          status: 'update-available',
          currentVersion,
          currentBuiltAt,
          latestVersion: null,
          latestBuiltAt: null,
        };
      }
      return {
        status: 'error',
        currentVersion,
        currentBuiltAt,
        latestVersion: null,
        latestBuiltAt: null,
        message: 'Received an invalid version response from the server.',
      };
    }

    const comparison = compareAppVersions(currentVersion, manifest.version);
    if (comparison === 'update-available' || swHasWaiting) {
      return {
        status: 'update-available',
        currentVersion,
        currentBuiltAt,
        latestVersion: manifest.version,
        latestBuiltAt: manifest.builtAt,
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      currentBuiltAt,
      latestVersion: manifest.version,
      latestBuiltAt: manifest.builtAt,
    };
  } catch {
    if (swHasWaiting) {
      return {
        status: 'update-available',
        currentVersion,
        currentBuiltAt,
        latestVersion: null,
        latestBuiltAt: null,
      };
    }
    return {
      status: 'error',
      currentVersion,
      currentBuiltAt,
      latestVersion: null,
      latestBuiltAt: null,
      message: 'Unable to check for updates right now. Please check your connection and try again.',
    };
  }
}

/**
 * Applies the newest deployed version immediately: uses the waiting SW handoff from
 * `src/main.tsx` when available, otherwise clears stale Cache Storage / SW registrations
 * and performs a cache-busted reload.
 * Link: invoked by `src/components/SettingsModal.tsx` ("Update to latest" button).
 */
export function applyLatestAppUpdate(): void {
  if (typeof window === 'undefined') return;
  const apply = (window as unknown as { __winterArcApplyUpdate?: () => void })
    .__winterArcApplyUpdate;
  if (typeof apply === 'function') {
    apply();
    return;
  }
  void forceFreshPwaReload({
    unregisterServiceWorkers: true,
    bypassCooldown: true,
  });
}
