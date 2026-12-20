import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';
import type { PushSubscription } from 'web-push';
import { getStaticCacheControl, shouldServeSpaFallback } from './src/utils/pwaAutoUpdate.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

// VAPID keys: prefer configured server environment variables, otherwise generate an in-memory pair
// so scheduled push notifications work immediately in preview/development without manual setup.
const envPublic = process.env.VAPID_PUBLIC_KEY?.trim() || '';
const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim() || '';
const vapidKeys =
  envPublic && envPrivate ? { publicKey: envPublic, privateKey: envPrivate } : webpush.generateVAPIDKeys();
const vapidSubject = process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@winterarc.app';

webpush.setVapidDetails(vapidSubject, vapidKeys.publicKey, vapidKeys.privateKey);

const ALLOWED_PUSH_HOST_PATTERNS: RegExp[] = [
  /^fcm\.googleapis\.com$/i,
  /^android\.googleapis\.com$/i,
  /^updates\.push\.services\.mozilla\.com$/i,
  /\.push\.services\.mozilla\.com$/i,
  /^web\.push\.apple\.com$/i,
  /\.notify\.windows\.com$/i,
  /\.push\.apple\.com$/i,
  /^jmt\d+\.google\.com$/i,
];

function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string' || endpoint.length < 16 || endpoint.length > 2048) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.port && parsed.port !== '443') return false;
    return ALLOWED_PUSH_HOST_PATTERNS.some((re) => re.test(parsed.hostname));
  } catch {
    return false;
  }
}

function isValidSubscriptionPayload(raw: unknown): raw is PushSubscription {
  if (!raw || typeof raw !== 'object') return false;
  const sub = raw as Partial<PushSubscription>;
  if (!isValidPushEndpoint(sub.endpoint)) return false;
  if (!sub.keys || typeof sub.keys !== 'object') return false;
  const { p256dh, auth } = sub.keys;
  if (typeof p256dh !== 'string' || p256dh.length < 20 || p256dh.length > 256) return false;
  if (typeof auth !== 'string' || auth.length < 8 || auth.length > 128) return false;
  return true;
}

const subscriptions = new Map<string, PushSubscription>();
const scheduledTimers = new Map<string, { handle: ReturnType<typeof setTimeout>; timerId: string; fireAtMs: number }>();

function clearScheduledForEndpoint(endpoint: string) {
  const existing = scheduledTimers.get(endpoint);
  if (existing) {
    clearTimeout(existing.handle);
    scheduledTimers.delete(endpoint);
  }
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/push/vapid-public-key', (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/push/subscribe', (req, res) => {
    const sub = req.body?.subscription;
    if (!isValidSubscriptionPayload(sub)) {
      res.status(400).json({ error: 'Invalid push subscription.' });
      return;
    }
    if (subscriptions.size >= 500 && !subscriptions.has(sub.endpoint)) {
      const oldestKey = subscriptions.keys().next().value;
      if (typeof oldestKey === 'string') {
        clearScheduledForEndpoint(oldestKey);
        subscriptions.delete(oldestKey);
      }
    }
    subscriptions.set(sub.endpoint, {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
    res.json({ ok: true });
  });

  app.post('/api/push/schedule', (req, res) => {
    const endpoint = req.body?.endpoint;
    const rawDuration = Number(req.body?.durationSeconds);
    const timerId = typeof req.body?.timerId === 'string' ? req.body.timerId.slice(0, 64) : 'default';
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 80)
        : 'Rest done — next set!';
    const body =
      typeof req.body?.body === 'string' && req.body.body.trim()
        ? req.body.body.trim().slice(0, 160)
        : 'Time to start your next set.';

    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({ error: 'Invalid endpoint.' });
      return;
    }
    const sub = subscriptions.get(endpoint);
    if (!sub) {
      res.status(404).json({ error: 'Subscription not registered.' });
      return;
    }
    if (!Number.isFinite(rawDuration)) {
      res.status(400).json({ error: 'Invalid duration.' });
      return;
    }

    const durationSeconds = Math.min(600, Math.max(10, Math.round(rawDuration)));
    clearScheduledForEndpoint(endpoint);

    const fireAtMs = Date.now() + durationSeconds * 1000;
    const handle = setTimeout(async () => {
      const active = scheduledTimers.get(endpoint);
      if (!active || active.timerId !== timerId) return;
      scheduledTimers.delete(endpoint);

      const targetSub = subscriptions.get(endpoint);
      if (!targetSub) return;
      try {
        await webpush.sendNotification(
          targetSub,
          JSON.stringify({
            title,
            body,
            tag: 'winterarc-rest-timer',
            url: '/?tab=workout',
          }),
          { TTL: 120, urgency: 'high' }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          subscriptions.delete(endpoint);
        }
      }
    }, durationSeconds * 1000);

    scheduledTimers.set(endpoint, { handle, timerId, fireAtMs });
    res.json({ ok: true, fireAtMs });
  });

  app.post('/api/push/cancel', (req, res) => {
    const endpoint = req.body?.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({ error: 'Invalid endpoint.' });
      return;
    }
    clearScheduledForEndpoint(endpoint);
    res.json({ ok: true });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, port: PORT, host: '0.0.0.0' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          const relPath = `/${path.relative(distDir, filePath).split(path.sep).join('/')}`;
          res.setHeader('Cache-Control', getStaticCacheControl(relPath));
        },
      })
    );
    app.get('*', (req, res) => {
      if (!shouldServeSpaFallback(req.path)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.status(404).type('text/plain').send('Not found');
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', getStaticCacheControl('/index.html'));
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WinterArc server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WinterArc server:', err);
  process.exit(1);
});
