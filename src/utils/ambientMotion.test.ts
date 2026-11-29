import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAmbientMotionUserStorageKey,
  hasChosenAmbientMotion,
  isDeleteConfirmationValid,
  parseAmbientMotionPreference,
  shouldStopIdleWaterLoop,
} from './ambientMotion';

test('defaults ambient motion to ON unless explicitly stored as off', () => {
  assert.equal(parseAmbientMotionPreference(null), true);
  assert.equal(parseAmbientMotionPreference(undefined), true);
  assert.equal(parseAmbientMotionPreference('on'), true);
  assert.equal(parseAmbientMotionPreference('unexpected'), true);
  assert.equal(parseAmbientMotionPreference('off'), false);
});

test('detects whether the user has already chosen an animation preference on this device', () => {
  assert.equal(hasChosenAmbientMotion(null), false);
  assert.equal(hasChosenAmbientMotion(undefined), false);
  assert.equal(hasChosenAmbientMotion(''), false);
  assert.equal(hasChosenAmbientMotion('on'), true);
  assert.equal(hasChosenAmbientMotion('off'), true);
  assert.equal(getAmbientMotionUserStorageKey('uid-123'), 'winterarc_ambient_motion_v2:uid-123');
});

test('validates DELETE confirmation phrase safely against accidental input', () => {
  assert.equal(isDeleteConfirmationValid(''), false);
  assert.equal(isDeleteConfirmationValid('DEL'), false);
  assert.equal(isDeleteConfirmationValid('DELETE ACCOUNT'), false);
  assert.equal(isDeleteConfirmationValid('DELETE'), true);
  assert.equal(isDeleteConfirmationValid('  delete  '), true);
});

test('keeps Water canvas loop running continuously when ambient motion is ON and bottle has water', () => {
  assert.equal(
    shouldStopIdleWaterLoop({
      ambientMotionEnabled: true,
      pos: 0.5,
      targetRatio: 0.5,
      vel: 0,
      slosh: 0,
      displayMl: 1500,
      targetMl: 1500,
      activeBubbles: 0,
    }),
    false
  );
});

test('pauses Water canvas loop when completely empty regardless of ambient motion setting', () => {
  assert.equal(
    shouldStopIdleWaterLoop({
      ambientMotionEnabled: true,
      pos: 0,
      targetRatio: 0,
      vel: 0,
      slosh: 0,
      displayMl: 0,
      targetMl: 0,
      activeBubbles: 0,
    }),
    true
  );
});

test('runs Water canvas loop while filling/sloshing in low-GPU mode, then stops cleanly once settled', () => {
  // Active fill in progress -> keep animating
  assert.equal(
    shouldStopIdleWaterLoop({
      ambientMotionEnabled: false,
      pos: 0.35,
      targetRatio: 0.5,
      vel: 0.12,
      slosh: 0.4,
      displayMl: 1050,
      targetMl: 1500,
      activeBubbles: 3,
    }),
    false
  );

  // Level reached but wave still sloshing -> keep animating until calm
  assert.equal(
    shouldStopIdleWaterLoop({
      ambientMotionEnabled: false,
      pos: 0.5,
      targetRatio: 0.5,
      vel: 0,
      slosh: 0.08,
      displayMl: 1500,
      targetMl: 1500,
      activeBubbles: 0,
    }),
    false
  );

  // Settled -> stop RAF loop for 0% idle GPU
  assert.equal(
    shouldStopIdleWaterLoop({
      ambientMotionEnabled: false,
      pos: 0.5,
      targetRatio: 0.5,
      vel: 0.0001,
      slosh: 0.004,
      displayMl: 1500,
      targetMl: 1500,
      activeBubbles: 0,
    }),
    true
  );
});
