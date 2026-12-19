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

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        // Never force-reload an active gym session; notify the shell with a quiet opt-in banner.
        (window as unknown as { __winterArcApplyUpdate?: () => void }).__winterArcApplyUpdate = () => {
          void updateSW(true);
        };
        window.dispatchEvent(new CustomEvent('winterarc:sw-update-ready'));
      },
      onOfflineReady() {},
      onRegisteredSW(_swUrl, reg) {
        if (!reg) return;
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
