import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseWorkspaceSnapshot,
  serializeWorkspaceSnapshot,
} from './workspaceCache';

test('workspaceCache round-trips valid snapshots and enforces uid check', () => {
  const raw = serializeWorkspaceSnapshot({
    uid: 'user-123',
    savedAtMs: 1000,
    profile: null,
    settings: {
      uid: 'user-123',
      unit: 'kg',
      theme: 'dark',
      calorieTarget: 2200,
      proteinTarget: 140,
      waterTargetMl: 3000,
      updatedAt: '2026-12-19T00:00:00Z',
    },
    exercises: [],
    templates: {} as never,
    workouts: {},
    foods: [],
    foodLogs: {},
    bottles: [],
    waterLogs: {},
    sleepLogs: {},
    weightLogs: {},
    naamJapLogs: {},
  });

  const parsed = parseWorkspaceSnapshot(raw, 'user-123');
  assert.ok(parsed);
  assert.equal(parsed?.uid, 'user-123');
  assert.equal(parsed?.settings?.calorieTarget, 2200);

  // Wrong uid must be rejected so accounts never leak cached data
  assert.equal(parseWorkspaceSnapshot(raw, 'other-user'), null);
  assert.equal(parseWorkspaceSnapshot('{bad json', 'user-123'), null);
});
