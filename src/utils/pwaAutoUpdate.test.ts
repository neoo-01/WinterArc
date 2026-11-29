import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PWA_RELOAD_COOLDOWN_MS,
  PWA_RESUME_CHECK_THROTTLE_MS,
  canReloadForPwaUpdate,
  consumeSkipIntroAfterPwaUpdate,
  markReloadingForPwaUpdate,
  shouldCheckUpdateOnResume,
  shouldTriggerIntroUpdateReload,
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

test('first-ever install (no prior controller) never triggers an update reload', () => {
  const storage = createMemoryStorage();
  assert.equal(
    shouldTriggerIntroUpdateReload({
      hadControllerAtBoot: false,
      introWindowOpen: true,
      nowMs: 10_000,
      storage,
    }),
    false
  );
});

test('returning visitor update during intro triggers reload once, skips second intro once, and blocks reload loops', () => {
  const storage = createMemoryStorage();
  const t0 = 100_000;

  assert.equal(
    shouldTriggerIntroUpdateReload({
      hadControllerAtBoot: true,
      introWindowOpen: true,
      nowMs: t0,
      storage,
    }),
    true
  );

  markReloadingForPwaUpdate(t0, storage);

  // Immediately after reload (within cooldown): cannot trigger another reload loop
  assert.equal(canReloadForPwaUpdate(t0 + 1500, storage), false);
  assert.equal(
    shouldTriggerIntroUpdateReload({
      hadControllerAtBoot: true,
      introWindowOpen: true,
      nowMs: t0 + 1500,
      storage,
    }),
    false
  );

  // Freshly reloaded page skips the second 3-second intro exactly once
  assert.equal(consumeSkipIntroAfterPwaUpdate(t0 + 1500, storage), true);
  assert.equal(consumeSkipIntroAfterPwaUpdate(t0 + 2000, storage), false);

  // Cooldown expires cleanly so future updates can reload again
  assert.equal(canReloadForPwaUpdate(t0 + PWA_RELOAD_COOLDOWN_MS + 1, storage), true);
});

test('mid-session update after intro finishes never forces a reload', () => {
  const storage = createMemoryStorage();
  assert.equal(
    shouldTriggerIntroUpdateReload({
      hadControllerAtBoot: true,
      introWindowOpen: false,
      nowMs: 50_000,
      storage,
    }),
    false
  );
});

test('resume background check is throttled to conserve battery and network', () => {
  assert.equal(shouldCheckUpdateOnResume(10_000, 10_000 + 60_000), false);
  assert.equal(shouldCheckUpdateOnResume(10_000, 10_000 + PWA_RESUME_CHECK_THROTTLE_MS), true);
});
