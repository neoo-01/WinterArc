import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSettingsPatchForEnabledTabs,
  buildSettingsPatchForTabToggle,
  getDashboardKpiGridColsClass,
  getDefaultEnabledOptionalTabIds,
  getEnabledOptionalTabIds,
  getMobileNavGridColsClass,
  isTabVisible,
  sanitizeHiddenTabs,
} from './tabPreferences';

test('sanitizeHiddenTabs filters invalid values, deduplicates, and preserves canonical order', () => {
  assert.deepEqual(sanitizeHiddenTabs(undefined), []);
  assert.deepEqual(sanitizeHiddenTabs('water'), []);
  assert.deepEqual(
    sanitizeHiddenTabs(['water', 'dashboard', 'workout', 'naamjap', 'water', 'food', 'invalid']),
    ['food', 'water']
  );
});

test('isTabVisible keeps dashboard, workout, and customize locked on and honors hiddenTabs + naamJapEnabled', () => {
  const legacySettings = { naamJapEnabled: false };
  assert.equal(isTabVisible(legacySettings, 'dashboard'), true);
  assert.equal(isTabVisible(legacySettings, 'workout'), true);
  assert.equal(isTabVisible(legacySettings, 'customize'), true);
  assert.equal(isTabVisible(legacySettings, 'food'), true);
  assert.equal(isTabVisible(legacySettings, 'water'), true);
  assert.equal(isTabVisible(legacySettings, 'naamjap'), false);

  const customSettings = {
    hiddenTabs: ['water', 'body'] as ('water' | 'body')[],
    naamJapEnabled: true,
  };
  assert.equal(isTabVisible(customSettings, 'dashboard'), true);
  assert.equal(isTabVisible(customSettings, 'workout'), true);
  assert.equal(isTabVisible(customSettings, 'food'), true);
  assert.equal(isTabVisible(customSettings, 'water'), false);
  assert.equal(isTabVisible(customSettings, 'body'), false);
  assert.equal(isTabVisible(customSettings, 'milestones'), true);
  assert.equal(isTabVisible(customSettings, 'consistency'), true);
  assert.equal(isTabVisible(customSettings, 'naamjap'), true);
});

test('buildSettingsPatchForEnabledTabs computes hiddenTabs and naamJapEnabled accurately', () => {
  const patch = buildSettingsPatchForEnabledTabs(['food', 'milestones', 'naamjap']);
  assert.deepEqual(patch, {
    hiddenTabs: ['water', 'body', 'consistency'],
    naamJapEnabled: true,
    naamJapPrompted: true,
    naamJapTargetMalas: 16,
  });

  const gymOnlyPatch = buildSettingsPatchForEnabledTabs([]);
  assert.deepEqual(gymOnlyPatch, {
    hiddenTabs: ['food', 'water', 'body', 'milestones', 'consistency'],
    naamJapEnabled: false,
    naamJapPrompted: true,
  });
});

test('buildSettingsPatchForTabToggle flips individual tabs without affecting others', () => {
  const initial = { hiddenTabs: ['water'] as 'water'[], naamJapEnabled: false };

  const afterEnableNaamJap = buildSettingsPatchForTabToggle(initial, 'naamjap', true);
  assert.deepEqual(afterEnableNaamJap.hiddenTabs, ['water']);
  assert.equal(afterEnableNaamJap.naamJapEnabled, true);
  assert.equal(afterEnableNaamJap.naamJapTargetMalas, 16);

  const afterRestoreWater = buildSettingsPatchForTabToggle(initial, 'water', true);
  assert.deepEqual(afterRestoreWater.hiddenTabs, []);
  assert.equal(afterRestoreWater.naamJapEnabled, false);

  const afterHideFood = buildSettingsPatchForTabToggle(initial, 'food', false);
  assert.deepEqual(afterHideFood.hiddenTabs, ['food', 'water']);
});

test('getEnabledOptionalTabIds and default selections stay aligned', () => {
  assert.deepEqual(getDefaultEnabledOptionalTabIds(), [
    'food',
    'water',
    'body',
    'milestones',
    'consistency',
  ]);
  assert.deepEqual(
    getEnabledOptionalTabIds({ hiddenTabs: ['water', 'milestones'], naamJapEnabled: true }),
    ['food', 'body', 'consistency', 'naamjap']
  );
});

test('responsive grid helpers return exact Tailwind classes for every valid count', () => {
  assert.equal(getMobileNavGridColsClass(2), 'grid-cols-2');
  assert.equal(getMobileNavGridColsClass(4), 'grid-cols-4');
  assert.equal(getMobileNavGridColsClass(5), 'grid-cols-5');
  assert.equal(getMobileNavGridColsClass(8), 'grid-cols-8');
  assert.equal(getDashboardKpiGridColsClass(1), 'grid-cols-1');
  assert.equal(getDashboardKpiGridColsClass(2), 'grid-cols-1 sm:grid-cols-2');
  assert.equal(getDashboardKpiGridColsClass(3), 'grid-cols-1 sm:grid-cols-3');
  assert.equal(getDashboardKpiGridColsClass(4), 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4');
});
