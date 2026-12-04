import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { shouldCheckUpdateOnResume } from './utils/pwaAutoUpdate';
import { initTouchHoverBridge } from './utils/touchPointer';

initTouchHoverBridge();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    let lastUpdateCheckMs = Date.now();

    registerSW({
      immediate: true,
      onNeedRefresh() {
        // Never force-reload an active session; the waiting SW activates cleanly on the next fresh visit.
      },
      onOfflineReady() {},
      onRegisteredSW(_swUrl, reg) {
        if (!reg) return;
        // Silently check for updates in the background; never force-reload mid-boot
        // (updates apply cleanly on the user's next launch with zero double-loading).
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
