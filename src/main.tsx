/**
 * Browser entry point for WinterArc (mounted by `index.html`).
 *
 * Startup sequence (keep order intact):
 * 1. `initTouchHoverBridge()` — mirrors single-finger touch gestures into hover states on mobile.
 * 2. `cleanCacheBustParamFromUrl()` — strips `_wa_r` cache-bust query param after a PWA reload.
 * 3. `installPwaCrashRecovery()` — guards against stale chunk-load failures after deploys.
 * 4. In production, registers the Workbox Service Worker in prompt mode and emits
 *    `winterarc:sw-update-ready` instead of interrupting an active workout with a forced reload.
 * 5. In development, unregisters any stale SW so dev mode never hits reload loops.
 *
 * Linked to: `src/App.tsx`, `src/index.css`, `src/utils/pwaAutoUpdate.ts`,
 * `src/utils/pwaRecovery.ts`, `src/utils/touchPointer.ts`, `vite.config.ts`.
 */
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  SW_UPDATE_READY_EVENT,
  buildCacheBustUrl,
  getCurrentAppVersion,
  hasRecentPwaUpdateHandoff,
  markReloadingForPwaUpdate,
  shouldCheckUpdateOnResume,
  shouldShowSwUpdateBanner,
} from './utils/pwaAutoUpdate';
import {
  cleanCacheBustParamFromUrl,
  clearSwUpdateReadyFlag,
  fetchLiveVersionManifest,
  forceFreshPwaReload,
  installPwaCrashRecovery,
} from './utils/pwaRecovery';
import { initTouchHoverBridge } from './utils/touchPointer';

type WinterArcWindow = Window & {
  __winterArcApplyUpdate?: () => void;
  __winterArcUpdateReady?: boolean;
};

initTouchHoverBridge();
cleanCacheBustParamFromUrl();
installPwaCrashRecovery();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const win = window as WinterArcWindow;

  if (import.meta.env.PROD) {
    let lastUpdateCheckMs = Date.now();
    let activeReg: ServiceWorkerRegistration | undefined;
    let applyingUpdate = false;
    let didReload = false;
    // Incremented on each notifyUpdateReady call so stale async /version.json checks are ignored.
    let notifyGeneration = 0;

    const triggerReloadOnce = () => {
      if (didReload) return;
      didReload = true;
      markReloadingForPwaUpdate();
      window.location.replace(buildCacheBustUrl(window.location.href));
    };

    const notifyUpdateReady = (updateSW: (reloadPage?: boolean) => Promise<void>) => {
      win.__winterArcApplyUpdate = () => {
        if (applyingUpdate) return;
        applyingUpdate = true;

        let fallbackTimer: number | null = null;
        const onControllerChange = () => {
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          triggerReloadOnce();
        };

        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

        fallbackTimer = window.setTimeout(() => {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          if (!didReload) {
            void forceFreshPwaReload({
              unregisterServiceWorkers: true,
              bypassCooldown: true,
            });
          }
        }, 1800);

        const activateWaiting = (reg?: ServiceWorkerRegistration) => {
          try {
            reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
          } catch {
            // Ignore postMessage errors; fallbackTimer will recover cleanly
          }
        };

        activateWaiting(activeReg);
        void navigator.serviceWorker
          .getRegistration()
          .then((reg) => {
            if (reg) {
              activeReg = reg;
              activateWaiting(reg);
            }
          })
          .catch(() => {});

        void updateSW(true).catch(() => {
          if (fallbackTimer !== null) {
            window.clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          void forceFreshPwaReload({
            unregisterServiceWorkers: true,
            bypassCooldown: true,
          });
        });
      };

      // Store the apply callback even before deciding whether to show the banner so manual
      // "Update to latest" clicks in SettingsModal always have a fast SW handoff ready.
      // Verify against live /version.json and the post-reload cooldown before surfacing the
      // dashboard pop-up so already-installed updates never re-appear as "New update ready".
      const checkGeneration = ++notifyGeneration;
      if (hasRecentPwaUpdateHandoff()) {
        clearSwUpdateReadyFlag();
        return;
      }

      void fetchLiveVersionManifest(5000).then((manifest) => {
        if (checkGeneration !== notifyGeneration) return;
        const allowBanner = shouldShowSwUpdateBanner({
          hasRecentHandoff: hasRecentPwaUpdateHandoff(),
          currentVersion: getCurrentAppVersion(),
          remoteVersion: manifest?.version ?? null,
        });
        if (!allowBanner) {
          clearSwUpdateReadyFlag();
          return;
        }
        win.__winterArcUpdateReady = true;
        window.dispatchEvent(new CustomEvent(SW_UPDATE_READY_EVENT));
      });
    };

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        // Never force-reload an active gym session; notify the shell with a quiet opt-in banner.
        notifyUpdateReady(updateSW);
      },
      onOfflineReady() {},
      onRegisteredSW(_swUrl, reg) {
        if (!reg) return;
        activeReg = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyUpdateReady(updateSW);
        }
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible') return;
          const now = Date.now();
          if (!shouldCheckUpdateOnResume(lastUpdateCheckMs, now)) return;
          lastUpdateCheckMs = now;
          void reg.update().catch(() => {});
        });
      },
    });
  } else {
    // Clean up any previously registered dev service worker so it never triggers reload loops
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((reg) => {
          void reg.unregister();
        });
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(<App />);
