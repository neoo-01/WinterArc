/**
 * @file src/utils/pushNotifications.ts
 * Client Web Push subscription manager and API wrapper calling server.ts /api/push/* routes for background rest alerts.
 *
 * Links:
 * - Imports: src/utils/restTimer.ts
 * - Imported by: src/components/WorkoutRestTimer.tsx
 * - Note: Linked directly to server.ts and public/push-sw.js. Falls back to local Notification when push is unavailable.
 * - CLEANUP (internal-only export; keep code, optional un-export): isWebPushSupported
 */
import { formatRestClock } from './restTimer';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type PushSupportState = 'unsupported' | 'denied' | 'granted' | 'default';

export function getNotificationPermissionState(): PushSupportState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

let cachedSubscriptionKey: string | null = null;
let cachedEndpoint: string | null = null;

async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/vapid-public-key', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const data = (await res.json()) as { publicKey?: unknown };
    return typeof data.publicKey === 'string' && data.publicKey.length > 20 ? data.publicKey : null;
  } catch {
    return null;
  }
}

async function registerExistingSubscription(): Promise<string | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (!existing) return null;
    const json = existing.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
    const subRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: json }),
    });
    if (!subRes.ok) return null;
    cachedEndpoint = json.endpoint;
    return json.endpoint;
  } catch {
    return null;
  }
}

export async function ensurePushSubscription(): Promise<{
  ok: boolean;
  permission: PushSupportState;
  endpoint: string | null;
  error?: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, permission: 'unsupported', endpoint: null, error: 'Notifications unsupported.' };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { ok: false, permission: 'default', endpoint: null, error: 'Permission prompt dismissed.' };
    }
  }
  if (permission !== 'granted') {
    return { ok: false, permission, endpoint: null };
  }

  if (!isWebPushSupported()) {
    return { ok: true, permission: 'granted', endpoint: null };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const publicKey = cachedSubscriptionKey || (await fetchVapidPublicKey());
    if (!publicKey) {
      return {
        ok: true,
        permission: 'granted',
        endpoint: null,
        error: 'Push server key unavailable; using local browser alerts.',
      };
    }
    cachedSubscriptionKey = publicKey;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return {
        ok: false,
        permission: 'granted',
        endpoint: null,
        error: 'Incomplete push subscription keys.',
      };
    }

    const subRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: json }),
    });
    if (!subRes.ok) {
      return {
        ok: false,
        permission: 'granted',
        endpoint: null,
        error: 'Could not register push subscription with server.',
      };
    }

    cachedEndpoint = json.endpoint;
    return { ok: true, permission: 'granted', endpoint: json.endpoint };
  } catch (err) {
    return {
      ok: false,
      permission: 'granted',
      endpoint: null,
      error: err instanceof Error ? err.message : 'Push setup failed.',
    };
  }
}

export async function scheduleRestPushAlert(durationSeconds: number, timerId: string): Promise<boolean> {
  if (!isWebPushSupported() || Notification.permission !== 'granted') return false;
  try {
    if (!cachedEndpoint) {
      await registerExistingSubscription();
    }
    if (!cachedEndpoint) {
      const ensured = await ensurePushSubscription();
      if (!ensured.endpoint) return false;
    }

    const payload = {
      endpoint: cachedEndpoint,
      timerId,
      durationSeconds: Math.round(durationSeconds),
      title: 'Rest done — next set!',
      body: `Your ${formatRestClock(durationSeconds)} rest is up.`,
    };

    let res = await fetch('/api/push/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.status === 404) {
      // Server lost in-memory registration; re-register once and retry
      const reregistered = await registerExistingSubscription();
      if (!reregistered) return false;
      res = await fetch('/api/push/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, endpoint: reregistered }),
      });
    }

    return res.ok;
  } catch {
    return false;
  }
}

export async function cancelRestPushAlert(): Promise<void> {
  if (!cachedEndpoint) return;
  try {
    await fetch('/api/push/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: cachedEndpoint }),
    });
  } catch {
    // Best-effort cancellation
  }
}

export async function sendTestPushNotification(): Promise<{ ok: boolean; via: 'push' | 'local' | 'none'; message: string }> {
  const ensured = await ensurePushSubscription();
  if (!ensured.ok && ensured.permission === 'denied') {
    return { ok: false, via: 'none', message: 'Notifications are blocked in browser settings.' };
  }
  if (!ensured.ok && ensured.permission !== 'granted') {
    return { ok: false, via: 'none', message: 'Allow notifications to test alerts.' };
  }

  if (ensured.endpoint) {
    try {
      const res = await fetch('/api/push/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: ensured.endpoint }),
      });
      if (res.ok) {
        return { ok: true, via: 'push', message: 'Test push sent — check notifications.' };
      }
    } catch {
      // Fall back to local notification below
    }
  }

  const shown = await showLocalRestNotification(undefined, {
    title: 'WinterArc alerts active',
    body: 'Browser notification test succeeded.',
    tag: 'winterarc-rest-timer-test',
  });
  if (shown) {
    return { ok: true, via: 'local', message: 'Test notification shown.' };
  }
  return { ok: false, via: 'none', message: 'Could not display notification on this device.' };
}

export async function showLocalRestNotification(
  totalDurationSeconds?: number,
  override?: { title?: string; body?: string; tag?: string }
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  const title = override?.title || 'Rest done — next set!';
  const body =
    override?.body ||
    (typeof totalDurationSeconds === 'number' && totalDurationSeconds > 0
      ? `Your ${formatRestClock(totalDurationSeconds)} rest is up.`
      : 'Time to start your next set.');
  const opts: NotificationOptions = {
    body,
    tag: override?.tag || 'winterarc-rest-timer',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    silent: false,
    data: { url: '/?tab=workout' },
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return true;
      }
    }
    new Notification(title, opts);
    return true;
  } catch {
    return false;
  }
}
