import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REST_SECONDS,
  adjustRestTimerState,
  clampRestSeconds,
  computeRemainingMs,
  computeRestProgress,
  formatRestClock,
  parseStoredRestTimerSnapshot,
  pauseRestTimerState,
  resolveVerticalDragPresetIndex,
  resumeRestTimerState,
  serializeRestTimerSnapshot,
  startRestTimerState,
} from './restTimer.ts';

describe('restTimer utilities', () => {
  it('clamps invalid and out-of-range durations safely', () => {
    assert.equal(clampRestSeconds(NaN), DEFAULT_REST_SECONDS);
    assert.equal(clampRestSeconds(3), 10);
    assert.equal(clampRestSeconds(999), 600);
    assert.equal(clampRestSeconds(90.4), 90);
  });

  it('formats countdown clocks and preset labels cleanly', () => {
    assert.equal(formatRestClock(90), '1:30');
    assert.equal(formatRestClock(5), '0:05');
    assert.equal(formatRestClock(0), '0:00');
    assert.equal(formatRestClock(-4), '0:00');
    assert.equal(formatRestClock(60.2), '1:01');
  });

  it('tracks accurate timestamp-based countdown across background pauses without drift', () => {
    const t0 = 1_000_000;
    const started = startRestTimerState(90, t0);
    assert.equal(computeRemainingMs(started, t0), 90_000);
    // Simulate 37.5 seconds passing while phone screen was locked
    assert.equal(computeRemainingMs(started, t0 + 37_500), 52_500);
    // Simulate exceeding target time
    assert.equal(computeRemainingMs(started, t0 + 120_000), 0);

    const paused = pauseRestTimerState(started, t0 + 30_000);
    assert.equal(paused.running, false);
    assert.equal(computeRemainingMs(paused, t0 + 80_000), 60_000);

    const resumed = resumeRestTimerState(paused, t0 + 80_000);
    assert.equal(resumed.running, true);
    assert.equal(computeRemainingMs(resumed, t0 + 95_000), 45_000);
  });

  it('adjusts running and paused timers with +15s / -15s and clamps cleanly', () => {
    const t0 = 500_000;
    const started = startRestTimerState(60, t0);
    const extended = adjustRestTimerState(started, 15, t0 + 10_000);
    assert.equal(computeRemainingMs(extended, t0 + 10_000), 65_000);
    assert.equal(extended.totalDurationMs, 65_000);

    const shortenedToZero = adjustRestTimerState(started, -90, t0 + 10_000);
    assert.equal(shortenedToZero.running, false);
    assert.equal(computeRemainingMs(shortenedToZero, t0 + 10_000), 0);
  });

  it('computes normalized elapsed progress from 0 to 1', () => {
    assert.equal(computeRestProgress(90_000, 90_000), 0);
    assert.equal(computeRestProgress(45_000, 90_000), 0.5);
    assert.equal(computeRestProgress(0, 90_000), 1);
    assert.equal(computeRestProgress(10_000, 0), 0);
  });

  it('persists and reconciles running, paused, recently-finished, and stale timers across tab switches', () => {
    const t0 = 2_000_000;
    const running = startRestTimerState(90, t0);
    const rawRunning = serializeRestTimerSnapshot(running, t0);

    // Returning 25s later keeps running with 65s left
    const restoredLive = parseStoredRestTimerSnapshot(rawRunning, t0 + 25_000);
    assert.ok(restoredLive);
    assert.equal(restoredLive.completed, false);
    assert.equal(restoredLive.snapshot.running, true);
    assert.equal(computeRemainingMs(restoredLive.snapshot, t0 + 25_000), 65_000);

    // Returning 10s after timer ended surfaces the completed state
    const restoredDone = parseStoredRestTimerSnapshot(rawRunning, t0 + 100_000);
    assert.ok(restoredDone);
    assert.equal(restoredDone.completed, true);
    assert.equal(restoredDone.snapshot.running, false);

    // Returning 10 minutes after timer ended discards stale state
    const expired = parseStoredRestTimerSnapshot(rawRunning, t0 + 90_000 + 10 * 60_000);
    assert.equal(expired, null);

    // Paused timer survives tab switch
    const paused = pauseRestTimerState(running, t0 + 20_000);
    const rawPaused = serializeRestTimerSnapshot(paused, t0 + 20_000);
    const restoredPaused = parseStoredRestTimerSnapshot(rawPaused, t0 + 80_000);
    assert.ok(restoredPaused);
    assert.equal(restoredPaused.completed, false);
    assert.equal(restoredPaused.snapshot.running, false);
    assert.equal(computeRemainingMs(restoredPaused.snapshot, t0 + 80_000), 70_000);

    // Null or corrupt JSON returns null safely
    assert.equal(serializeRestTimerSnapshot(null, t0), null);
    assert.equal(parseStoredRestTimerSnapshot('not-json', t0), null);
  });

  it('maps upward vertical drag offsets from bottom preset (1:30) to top preset (3:00) and cancels safely', () => {
    assert.equal(resolveVerticalDragPresetIndex(0, -5, 3), null);
    assert.equal(resolveVerticalDragPresetIndex(0, -28, 3), 0);
    assert.equal(resolveVerticalDragPresetIndex(0, -76, 3), 1);
    assert.equal(resolveVerticalDragPresetIndex(0, -124, 3), 2);
    assert.equal(resolveVerticalDragPresetIndex(0, -180, 3), 2);
    // 4-preset stack (1:00, 1:30, 2:00, 3:00)
    assert.equal(resolveVerticalDragPresetIndex(0, -28, 4), 0);
    assert.equal(resolveVerticalDragPresetIndex(0, -76, 4), 1);
    assert.equal(resolveVerticalDragPresetIndex(0, -124, 4), 2);
    assert.equal(resolveVerticalDragPresetIndex(0, -172, 4), 3);
    assert.equal(resolveVerticalDragPresetIndex(0, -240, 4), 3);
    // Cancel when dragged too far sideways, downward, or past the top
    assert.equal(resolveVerticalDragPresetIndex(-140, -80, 4), null);
    assert.equal(resolveVerticalDragPresetIndex(140, -80, 4), null);
    assert.equal(resolveVerticalDragPresetIndex(0, 48, 4), null);
    assert.equal(resolveVerticalDragPresetIndex(0, -340, 4), null);
    assert.equal(resolveVerticalDragPresetIndex(0, -80, 0), null);
  });
});
