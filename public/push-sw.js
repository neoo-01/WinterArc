/**
 * @file public/push-sw.js
 * Web Push & notification-click handler loaded inside the generated Workbox Service Worker.
 *
 * Links:
 * - Referenced by: `vite.config.ts` via Workbox `workbox.importScripts: ['/push-sw.js']`.
 * - Triggered by: `server.ts` `/api/push/schedule` jobs sent via Web Push (VAPID)
 *   from `src/utils/pushNotifications.ts` when a rest timer ends in the background.
 * - Notification click routes back into `/?tab=workout`, focusing an existing
 *   client window when available or opening a new window otherwise.
 * - Invariant: Keep `payload.url.startsWith('/')` check to prevent open redirects.
 */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Rest done — next set!',
    body: 'Time to get back under the bar.',
    tag: 'winterarc-rest-timer',
    url: '/?tab=workout',
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.title === 'string' && parsed.title.trim()) payload.title = parsed.title.trim().slice(0, 80);
        if (typeof parsed.body === 'string' && parsed.body.trim()) payload.body = parsed.body.trim().slice(0, 160);
        if (typeof parsed.tag === 'string' && parsed.tag.trim()) payload.tag = parsed.tag.trim().slice(0, 64);
        if (typeof parsed.url === 'string' && parsed.url.startsWith('/')) payload.url = parsed.url;
      }
    }
  } catch {
    try {
      const txt = event.data ? event.data.text() : '';
      if (txt && txt.trim()) payload.body = txt.trim().slice(0, 160);
    } catch {
      // Keep default copy
    }
  }

  const options = {
    body: payload.body,
    tag: payload.tag,
    renotify: true,
    requireInteraction: false,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    vibrate: [200, 100, 200, 100, 260],
    silent: false,
    data: { url: payload.url },
    actions: [{ action: 'open', title: 'Back to workout' }],
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && typeof event.notification.data.url === 'string' && event.notification.data.url.startsWith('/'))
      ? event.notification.data.url
      : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if ('navigate' in client && typeof client.url === 'string' && !client.url.includes('tab=workout')) {
          try {
            await client.navigate(targetUrl);
          } catch {
            // Focus existing client even if navigate is blocked
          }
        }
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
