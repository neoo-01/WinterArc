import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESUME_SESSION_MAX_AGE_MS,
  parseResumeSessionState,
  serializeResumeSessionState,
} from './sessionKeepAlive.ts';

test('serializeResumeSessionState and parseResumeSessionState round-trip fresh session state cleanly', () => {
  const now = 1_750_000_000_000;
  const serialized = serializeResumeSessionState({
    activeTab: 'workout',
    selectedDate: '2026-12-05',
    scrollY: 482.7,
    updatedAtMs: now - 30_000,
  });

  const parsed = parseResumeSessionState(serialized, now);
  assert.deepEqual(parsed, {
    activeTab: 'workout',
    selectedDate: '2026-12-05',
    scrollY: 483,
    updatedAtMs: now - 30_000,
  });
});

test('parseResumeSessionState discards expired, malformed, or invalid tab/date payloads safely', () => {
  const now = 1_750_000_000_000;

  // Expired beyond maxAge
  const expired = serializeResumeSessionState({
    activeTab: 'naamjap',
    selectedDate: '2026-12-05',
    scrollY: 120,
    updatedAtMs: now - RESUME_SESSION_MAX_AGE_MS - 1000,
  });
  assert.equal(parseResumeSessionState(expired, now), null);

  // Invalid tab id
  assert.equal(
    parseResumeSessionState(
      JSON.stringify({
        activeTab: 'unknown_tab',
        selectedDate: '2026-12-05',
        scrollY: 0,
        updatedAtMs: now - 1000,
      }),
      now
    ),
    null
  );

  // Invalid date format
  assert.equal(
    parseResumeSessionState(
      JSON.stringify({
        activeTab: 'workout',
        selectedDate: '12/05/2026',
        scrollY: 0,
        updatedAtMs: now - 1000,
      }),
      now
    ),
    null
  );

  // Malformed JSON
  assert.equal(parseResumeSessionState('{broken', now), null);
  assert.equal(parseResumeSessionState(null, now), null);
});
