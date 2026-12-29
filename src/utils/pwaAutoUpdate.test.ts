import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PWA_RELOAD_COOLDOWN_MS,
  PWA_RESUME_CHECK_THROTTLE_MS,
  buildCacheBustUrl,
  canReloadForPwaUpdate,
  compareAppVersions,
  consumeSkipIntroAfterPwaUpdate,
  formatBuiltAtLabel,
  getStaticCacheControl,
  isChunkLoadErrorMessage,
  markReloadingForPwaUpdate,
  parseVersionManifest,
  shouldCheckUpdateOnResume,
  shouldServeSpaFallback,
  shouldShowSwUpdateBanner,
  stripCacheBustParam,
  type StorageLike,
} from './pwaAutoUpdate';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('update handoff skips second intro once and blocks reload loops during cooldown', () => {
  const storage = createMemoryStorage();
  const t0 = 100_000;

  assert.equal(canReloadForPwaUpdate(t0, storage), true);
  markReloadingForPwaUpdate(t0, storage);

  // Immediately after reload (within cooldown): cannot trigger another reload loop
  assert.equal(canReloadForPwaUpdate(t0 + 1500, storage), false);

  // Freshly reloaded page skips the second 3-second intro exactly once
  assert.equal(consumeSkipIntroAfterPwaUpdate(t0 + 1500, storage), true);
  assert.equal(consumeSkipIntroAfterPwaUpdate(t0 + 2000, storage), false);

  // Cooldown expires cleanly so future updates can reload again
  assert.equal(canReloadForPwaUpdate(t0 + PWA_RELOAD_COOLDOWN_MS + 1, storage), true);
});

test('resume background check is throttled to conserve battery and network', () => {
  assert.equal(shouldCheckUpdateOnResume(10_000, 10_000 + 60_000), false);
  assert.equal(shouldCheckUpdateOnResume(10_000, 10_000 + PWA_RESUME_CHECK_THROTTLE_MS), true);
});

test('shouldServeSpaFallback blocks missing assets, API paths, and static files', () => {
  assert.equal(shouldServeSpaFallback('/'), true);
  assert.equal(shouldServeSpaFallback('/index.html'), true);
  assert.equal(shouldServeSpaFallback('/workout?tab=workout'), true);
  assert.equal(shouldServeSpaFallback('/assets/index-abc123.js'), false);
  assert.equal(shouldServeSpaFallback('/assets/missing.css'), false);
  assert.equal(shouldServeSpaFallback('/api/push/vapid-public-key'), false);
  assert.equal(shouldServeSpaFallback('/missing-icon.png'), false);
  assert.equal(shouldServeSpaFallback('/old-chunk.mjs'), false);
});

test('getStaticCacheControl disables caching for app shell/SW and caches hashed assets', () => {
  assert.equal(getStaticCacheControl('/'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/index.html'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/sw.js'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/push-sw.js'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/workbox-2fbc6a65.js'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/manifest.webmanifest'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/version.json'), 'no-cache, no-store, must-revalidate');
  assert.equal(getStaticCacheControl('/assets/index-abc.js'), 'public, max-age=31536000, immutable');
  assert.equal(getStaticCacheControl('/pwa-192x192.png'), 'public, max-age=3600');
});

test('isChunkLoadErrorMessage matches cross-browser dynamic import and MIME errors', () => {
  assert.equal(isChunkLoadErrorMessage('Failed to fetch dynamically imported module: /assets/Foo.js'), true);
  assert.equal(isChunkLoadErrorMessage('Importing a module script failed.'), true);
  assert.equal(isChunkLoadErrorMessage('Loading chunk 42 failed.'), true);
  assert.equal(isChunkLoadErrorMessage('Unable to preload CSS for /assets/index.css'), true);
  assert.equal(
    isChunkLoadErrorMessage('Expected a JavaScript module script but the server responded with a MIME type of "text/html".'),
    true
  );
  assert.equal(isChunkLoadErrorMessage('Network request timed out'), false);
  assert.equal(isChunkLoadErrorMessage(''), false);
});

test('buildCacheBustUrl and stripCacheBustParam round-trip cleanly preserving query and hash', () => {
  const busted = buildCacheBustUrl('https://winterarc.app/?tab=workout#top', 123456);
  assert.equal(busted, 'https://winterarc.app/?tab=workout&_wa_r=123456#top');
  assert.equal(stripCacheBustParam(busted), 'https://winterarc.app/?tab=workout#top');
  assert.equal(stripCacheBustParam('https://winterarc.app/?tab=workout'), null);
});

// Protects Settings -> "Check for updates" manifest parsing (vite.config.ts -> pwaAutoUpdate.ts -> pwaRecovery.ts).
test('parseVersionManifest validates /version.json payloads safely', () => {
  assert.deepEqual(
    parseVersionManifest({ version: ' 20261229-a1b2c3d4 ', builtAt: '2026-12-29T14:00:00.000Z' }),
    { version: '20261229-a1b2c3d4', builtAt: '2026-12-29T14:00:00.000Z' }
  );
  assert.deepEqual(parseVersionManifest({ version: '20261229-abc' }), {
    version: '20261229-abc',
    builtAt: null,
  });
  assert.equal(parseVersionManifest({ version: '   ' }), null);
  assert.equal(parseVersionManifest(null), null);
  assert.equal(parseVersionManifest('bad'), null);
});

// Protects version mismatch detection used by SettingsModal to decide between "No updates available" and "Update to latest".
test('compareAppVersions flags any mismatch and treats matching or missing versions as up-to-date', () => {
  assert.equal(compareAppVersions('20261229-aaa', '20261229-aaa'), 'up-to-date');
  assert.equal(compareAppVersions(' 20261229-aaa ', '20261229-aaa'), 'up-to-date');
  assert.equal(compareAppVersions('20261229-aaa', '20261229-bbb'), 'update-available');
  assert.equal(compareAppVersions('', '20261229-bbb'), 'up-to-date');
  assert.equal(compareAppVersions('20261229-aaa', ''), 'up-to-date');
});

// Ensures malformed build timestamps in /version.json never render "Invalid Date" in SettingsModal.
test('formatBuiltAtLabel formats valid ISO timestamps and ignores invalid ones', () => {
  assert.equal(formatBuiltAtLabel(null), '');
  assert.equal(formatBuiltAtLabel('not-a-date'), '');
  assert.ok(formatBuiltAtLabel('2026-12-29T14:00:00.000Z').length > 0);
});

// Protects against the duplicate "New update ready" pop-up after a user has already updated:
// blocks banners during the post-reload cooldown and whenever live /version.json matches the running build.
test('shouldShowSwUpdateBanner suppresses cooldown and same-version re-prompts while allowing real updates', () => {
  // Always suppress right after an update reload, even if versions differ momentarily.
  assert.equal(
    shouldShowSwUpdateBanner({
      hasRecentHandoff: true,
      currentVersion: '20261229-aaa',
      remoteVersion: '20261229-bbb',
    }),
    false
  );
  // Suppress when live /version.json matches the already-installed build (fixes duplicate pop-up).
  assert.equal(
    shouldShowSwUpdateBanner({
      hasRecentHandoff: false,
      currentVersion: '20261229-bbb',
      remoteVersion: '20261229-bbb',
    }),
    false
  );
  // Allow the pop-up when live /version.json genuinely differs and cooldown has passed.
  assert.equal(
    shouldShowSwUpdateBanner({
      hasRecentHandoff: false,
      currentVersion: '20261229-aaa',
      remoteVersion: '20261229-bbb',
    }),
    true
  );
  // Allow fallback when /version.json is unreachable (offline SW refresh) or client version is unknown.
  assert.equal(
    shouldShowSwUpdateBanner({
      hasRecentHandoff: false,
      currentVersion: '20261229-aaa',
      remoteVersion: null,
    }),
    true
  );
  assert.equal(
    shouldShowSwUpdateBanner({
      hasRecentHandoff: false,
      currentVersion: 'unknown',
      remoteVersion: '20261229-bbb',
    }),
    true
  );
});
