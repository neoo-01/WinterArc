import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  PWA_INTRO_RELOAD_WINDOW_MS,
  closeIntroUpdateWindow,
  isIntroUpdateWindowOpen,
  markReloadingForPwaUpdate,
  shouldCheckUpdateOnResume,
  shouldTriggerIntroUpdateReload,
} from './utils/pwaAutoUpdate';
import { initTouchHoverBridge } from './utils/touchPointer';

initTouchHoverBridge();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
    let lastUpdateCheckMs = Date.now();
    let reloadingForUpdate = false;

    // Close the auto-reload window right after the 3-second intro window passes
    // so mid-session updates never interrupt an active workout or timer
    window.setTimeout(() => {
      closeIntroUpdateWindow();
    }, PWA_INTRO_RELOAD_WINDOW_MS);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadingForUpdate) return;
      if (
        shouldTriggerIntroUpdateReload({
          hadControllerAtBoot,
          introWindowOpen: isIntroUpdateWindowOpen(),
        })
      ) {
        reloadingForUpdate = true;
        markReloadingForPwaUpdate();
        window.location.reload();
      }
    });

    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, reg) {
        if (!reg) return;
        // Check for a fresh build immediately while the 3-second intro plays
        void reg.update().catch(() => {});

        // For installed phone PWAs kept in background, silently pre-download updates on resume
        // (applies cleanly on next launch without interrupting mid-session)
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
