import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');

test('firestore.rules includes global deny-all catch-all and strict owner isolation', () => {
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('allow read, write: if false;'));
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('request.auth.uid == uid'));
  assert.ok(rulesText.includes('resource.data.uid == request.auth.uid'));
});

test('firestore.rules covers all 11 user subcollections with validation helpers', () => {
  const requiredPaths = [
    '/users/{uid}/profile/{profileId}',
    '/users/{uid}/settings/{settingsId}',
    '/users/{uid}/exercises/{exerciseId}',
    '/users/{uid}/templates/{dayKey}',
    '/users/{uid}/workouts/{dateKey}',
    '/users/{uid}/customFoods/{foodId}',
    '/users/{uid}/foodLogs/{dateKey}',
    '/users/{uid}/bottles/{bottleId}',
    '/users/{uid}/waterLogs/{dateKey}',
    '/users/{uid}/sleep/{dateKey}',
    '/users/{uid}/weights/{dateKey}',
  ];
  for (const p of requiredPaths) {
    assert.ok(rulesText.includes(p), `Missing rule block for ${p}`);
  }
});

test('firestore.rules gradientPreset allowlist includes light sky presets and excludes terracotta/clay', () => {
  for (const preset of ['flat', 'sky_white', 'morning_mist', 'cloud_linen', 'mint_breeze', 'warm_sand']) {
    assert.ok(rulesText.includes(`'${preset}'`), `Missing gradientPreset '${preset}'`);
  }
  assert.ok(!rulesText.includes('terracotta_dusk'));
  assert.ok(!rulesText.includes('sunlit_clay'));
});
