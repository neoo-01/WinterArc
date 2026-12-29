import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearSessionTimer,
  computeSessionElapsedMs,
  ensureSessionTimerStarted,
  formatElapsedDuration,
  freezeSessionTimer,
  getLegacySessionStartKey,
  readSessionTimerRecord,
  type StorageLike,
} from './sessionTimer';

function makeMemoryStorage(): StorageLike {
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

test('session timer persists startMs across reload and session ID change for primary session', () => {
  const storage = makeMemoryStorage();
  const t0 = 1_767_000_000_000;
  const started = ensureSessionTimerStarted(storage, '2026-12-29', 'session_1', 0, t0);
  assert.equal(started.startMs, t0);

  // Simulate upgrading single session -> multi-session with a new sessionId at index 0
  const afterReload = ensureSessionTimerStarted(
    storage,
    '2026-12-29',
    'sess_abc123',
    0,
    t0 + 25 * 60_000
  );
  assert.equal(afterReload.startMs, t0);
  assert.equal(computeSessionElapsedMs(afterReload, 'in_progress', t0 + 25 * 60_000), 25 * 60_000);
});

test('session timer migrates legacy v1 timestamp keys without resetting', () => {
  const storage = makeMemoryStorage();
  const t0 = 1_767_000_000_000;
  storage.setItem(getLegacySessionStartKey('2026-12-29', 'session_1'), String(t0));

  const read = readSessionTimerRecord(storage, '2026-12-29', 'new_id', 0, t0 + 18 * 60_000);
  assert.ok(read);
  assert.equal(read.startMs, t0);
});

test('session timer freezes duration when done and resumes from original startMs when reopened', () => {
  const storage = makeMemoryStorage();
  const t0 = 1_767_000_000_000;
  ensureSessionTimerStarted(storage, '2026-12-29', 'session_1', 0, t0);

  const frozen = freezeSessionTimer(storage, '2026-12-29', 'session_1', 0, t0 + 42 * 60_000);
  assert.ok(frozen);
  assert.equal(computeSessionElapsedMs(frozen, 'done', t0 + 90 * 60_000), 42 * 60_000);
  assert.equal(formatElapsedDuration(42 * 60_000), '42m');
  assert.equal(formatElapsedDuration(75 * 60_000), '1h 15m');

  // Reopen the workout later -> preserves original startMs
  const resumed = ensureSessionTimerStarted(storage, '2026-12-29', 'session_1', 0, t0 + 50 * 60_000);
  assert.equal(resumed.startMs, t0);
  assert.equal(resumed.stoppedAtMs, undefined);
  assert.equal(computeSessionElapsedMs(resumed, 'in_progress', t0 + 50 * 60_000), 50 * 60_000);
});

test('clearing session timer removes stored start time', () => {
  const storage = makeMemoryStorage();
  const t0 = 1_767_000_000_000;
  ensureSessionTimerStarted(storage, '2026-12-29', 'session_1', 0, t0);
  clearSessionTimer(storage, '2026-12-29', 'session_1', 0);
  assert.equal(readSessionTimerRecord(storage, '2026-12-29', 'session_1', 0, t0 + 1000), null);
});
