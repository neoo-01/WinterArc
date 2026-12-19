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

export async function ensurePushSubscription(): Promise<{
  ok: boolean;
  permission: PushSupportState;
  endpoint: string | null;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, permission: 'unsupported', endpoint: null };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { ok: false, permission: 'default', endpoint: null };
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
      // Backend push key unavailable; local SW notification fallback can still run
      return { ok: true, permission: 'granted', endpoint: null };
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
      return { ok: true, permission: 'granted', endpoint: null };
    }

    const subRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: json }),
    });
    if (!subRes.ok) {
      return { ok: true, permission: 'granted', endpoint: null };
    }

    cachedEndpoint = json.endpoint;
    return { ok: true, permission: 'granted', endpoint: json.endpoint };
  } catch {
    return { ok: true, permission: 'granted', endpoint: null };
  }
}

export async function scheduleRestPushAlert(durationSeconds: number, timerId: string): Promise<boolean> {
  if (!isWebPushSupported() || Notification.permission !== 'granted') return false;
  try {
    if (!cachedEndpoint) {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        const json = existing.toJSON();
        if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
          await fetch('/api/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subscription: json }),
          });
          cachedEndpoint = json.endpoint;
        }
      }
    }
    if (!cachedEndpoint) return false;

    const res = await fetch('/api/push/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: cachedEndpoint,
        timerId,
        durationSeconds: Math.round(durationSeconds),
        title: 'Rest done — next set!',
        body: `Your ${formatRestClock(durationSeconds)} rest is up.`,
      }),
    });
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

export async function showLocalRestNotification(totalDurationSeconds?: number): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  const body =
    typeof totalDurationSeconds === 'number' && totalDurationSeconds > 0
      ? `Your ${formatRestClock(totalDurationSeconds)} rest is up.`
      : 'Time to start your next set.';
  const opts: NotificationOptions = {
    body,
    tag: 'winterarc-rest-timer',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    silent: false,
    data: { url: '/?tab=workout' },
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification('Rest done — next set!', opts);
        return;
      }
    }
    new Notification('Rest done — next set!', opts);
  } catch {
    // Ignore browser notification restrictions
  }
}
