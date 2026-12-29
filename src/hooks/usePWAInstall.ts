/**
 * @file src/hooks/usePWAInstall.ts
 * Manages PWA installation prompt state across the app lifecycle.
 *
 * Why module-level listeners:
 * Chromium fires `beforeinstallprompt` very early during page load — often
 * before Settings or Install buttons mount. Capturing it immediately at module
 * import time guarantees no prompt event is missed during the startup intro.
 *
 * Links:
 * - Imports: `react` only.
 * - Imported by: `src/components/PWAInstallButton.tsx` (used in Settings/Sign-in).
 * - Detects standalone display mode (desktop/Android + iOS `navigator.standalone`)
 *   and iframe context so embedded previews show accurate install instructions.
 */
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Capture beforeinstallprompt at module load so we never miss early events during app intro
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((fn) => fn());
}

function initGlobalListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    cachedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    cachedDeferredPrompt = null;
    notifySubscribers();
  });
}

initGlobalListeners();

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => cachedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });

  const userAgent =
    typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';
  const isIOS = /iphone|ipad|ipod/.test(userAgent);
  const isAndroid = /android/.test(userAgent);
  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  useEffect(() => {
    initGlobalListeners();

    const sync = () => {
      setDeferredPrompt(cachedDeferredPrompt);
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);
    };

    subscribers.add(sync);
    sync();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    mediaQuery.addEventListener?.('change', sync);

    return () => {
      subscribers.delete(sync);
      mediaQuery.removeEventListener?.('change', sync);
    };
  }, []);

  const install = async () => {
    const promptEvent = cachedDeferredPrompt ?? deferredPrompt;
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      cachedDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      notifySubscribers();
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    install,
  };
}
