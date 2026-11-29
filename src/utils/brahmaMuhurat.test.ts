import assert from 'node:assert/strict';
import test from 'node:test';
import type { NaamJapDayLog } from '../types';
import {
  DEFAULT_BRAHMA_MINUTES,
  computeBrahmaMuhuratStats,
  computeBrahmaProgress,
  computeBrahmaRemainingMs,
  createIdleBrahmaTimer,
  formatBrahmaClock,
  isBrahmaMuhuratFeatureActive,
  normalizeBrahmaMuhuratMinutes,
  pauseBrahmaTimer,
  reconcileBrahmaTimer,
  resumeBrahmaTimer,
  setBrahmaMuhuratStatus,
  startBrahmaTimer,
} from './brahmaMuhurat';

function makeLog(date: string, brahmaMuhurat?: 'yes' | 'no', malas = 0): NaamJapDayLog {
  return {
    date,
    uid: 'u1',
    completedMalas: malas,
    currentBeads: 0,
    totalBeads: malas * 108,
    entries: [],
    ...(brahmaMuhurat ? { brahmaMuhurat } : {}),
    updatedAt: '2026-11-28T05:00:00.000Z',
  };
}

test('isBrahmaMuhuratFeatureActive strictly requires both naamJapEnabled and brahmaMuhuratEnabled', () => {
  assert.equal(isBrahmaMuhuratFeatureActive(null), false);
  assert.equal(isBrahmaMuhuratFeatureActive({ naamJapEnabled: false, brahmaMuhuratEnabled: true }), false);
  assert.equal(isBrahmaMuhuratFeatureActive({ naamJapEnabled: true, brahmaMuhuratEnabled: false }), false);
  assert.equal(isBrahmaMuhuratFeatureActive({ naamJapEnabled: true, brahmaMuhuratEnabled: undefined }), false);
  assert.equal(isBrahmaMuhuratFeatureActive({ naamJapEnabled: true, brahmaMuhuratEnabled: true }), true);
});

test('normalizeBrahmaMuhuratMinutes clamps and falls back to 60 minutes safely', () => {
  assert.equal(normalizeBrahmaMuhuratMinutes(30), 30);
  assert.equal(normalizeBrahmaMuhuratMinutes(45), 45);
  assert.equal(normalizeBrahmaMuhuratMinutes(60), 60);
  assert.equal(normalizeBrahmaMuhuratMinutes(undefined), DEFAULT_BRAHMA_MINUTES);
  assert.equal(normalizeBrahmaMuhuratMinutes(5), DEFAULT_BRAHMA_MINUTES);
  assert.equal(normalizeBrahmaMuhuratMinutes(200), 120);
});

test('setBrahmaMuhuratStatus sets yes/no and cleanly omits key on undo without touching malas', () => {
  const base = makeLog('2026-11-28', undefined, 8);
  const yesLog = setBrahmaMuhuratStatus(base, 'yes');
  assert.equal(yesLog.brahmaMuhurat, 'yes');
  assert.equal(yesLog.completedMalas, 8);

  const noLog = setBrahmaMuhuratStatus(yesLog, 'no');
  assert.equal(noLog.brahmaMuhurat, 'no');
  assert.equal(noLog.completedMalas, 8);

  const undone = setBrahmaMuhuratStatus(noLog, undefined);
  assert.equal('brahmaMuhurat' in undone, false);
  assert.equal(undone.completedMalas, 8);
});

test('computeBrahmaMuhuratStats computes streaks accurately and respects explicit miss today', () => {
  const logs: Record<string, NaamJapDayLog> = {
    '2026-11-24': makeLog('2026-11-24', 'yes'),
    '2026-11-25': makeLog('2026-11-25', 'yes'),
    '2026-11-26': makeLog('2026-11-26', 'yes'),
    '2026-11-27': makeLog('2026-11-27', 'yes'),
  };

  // Today unanswered preserves streak through yesterday
  const unansweredToday = computeBrahmaMuhuratStats(logs, '2026-11-28');
  assert.equal(unansweredToday.currentStreak, 4);
  assert.equal(unansweredToday.bestStreak, 4);
  assert.equal(unansweredToday.totalYesDays, 4);

  // Marking today yes extends streak to 5
  const yesToday = computeBrahmaMuhuratStats(
    { ...logs, '2026-11-28': makeLog('2026-11-28', 'yes') },
    '2026-11-28'
  );
  assert.equal(yesToday.currentStreak, 5);
  assert.equal(yesToday.bestStreak, 5);
  assert.equal(yesToday.totalYesDays, 5);

  // Marking today explicitly 'no' resets current streak to 0 while keeping bestStreak = 4
  const noToday = computeBrahmaMuhuratStats(
    { ...logs, '2026-11-28': makeLog('2026-11-28', 'no') },
    '2026-11-28'
  );
  assert.equal(noToday.currentStreak, 0);
  assert.equal(noToday.bestStreak, 4);
  assert.equal(noToday.totalYesDays, 4);
});

test('Brahma Muhurat timestamp timer tracks start, pause, resume, completion, and clock formatting without drift', () => {
  const t0 = 1_700_000_000_000;
  const idle = createIdleBrahmaTimer(60);
  assert.equal(formatBrahmaClock(computeBrahmaRemainingMs(idle, t0)), '60:00');
  assert.equal(computeBrahmaProgress(idle, t0), 0);

  const running = startBrahmaTimer(45, t0);
  assert.equal(running.status, 'running');
  assert.equal(formatBrahmaClock(computeBrahmaRemainingMs(running, t0 + 65_000)), '43:55');

  const paused = pauseBrahmaTimer(running, t0 + 15 * 60_000);
  assert.equal(paused.status, 'paused');
  assert.equal(formatBrahmaClock(computeBrahmaRemainingMs(paused, t0 + 99 * 60_000)), '30:00');

  const resumed = resumeBrahmaTimer(paused, t0 + 20 * 60_000);
  assert.equal(resumed.status, 'running');
  assert.equal(formatBrahmaClock(computeBrahmaRemainingMs(resumed, t0 + 35 * 60_000)), '15:00');

  const completed = reconcileBrahmaTimer(resumed, t0 + 50 * 60_000);
  assert.equal(completed.status, 'completed');
  assert.equal(formatBrahmaClock(computeBrahmaRemainingMs(completed, t0 + 50 * 60_000)), '00:00');
  assert.equal(computeBrahmaProgress(completed, t0 + 50 * 60_000), 1);
});
