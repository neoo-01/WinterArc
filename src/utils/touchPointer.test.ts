import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SINGLE_FINGER_STATE,
  isPointInsideRect,
  reduceSingleFingerTouch,
} from './touchPointer';

test('single finger start -> move -> end tracks pointer cleanly and resets on lift', () => {
  const s1 = reduceSingleFingerTouch(INITIAL_SINGLE_FINGER_STATE, 'start', [
    { id: 1, x: 120, y: 240 },
  ]);
  assert.equal(s1.active, true);
  assert.equal(s1.x, 120);
  assert.equal(s1.y, 240);
  assert.equal(s1.primaryTouchId, 1);
  assert.equal(s1.suppressedByMultiTouch, false);

  const s2 = reduceSingleFingerTouch(s1, 'move', [{ id: 1, x: 185, y: 310 }]);
  assert.equal(s2.active, true);
  assert.equal(s2.x, 185);
  assert.equal(s2.y, 310);

  const s3 = reduceSingleFingerTouch(s2, 'end', []);
  assert.equal(s3.active, false);
  assert.equal(s3.primaryTouchId, null);
  assert.equal(s3.suppressedByMultiTouch, false);
});

test('adding a second finger immediately cancels hover and suppresses until all fingers lift', () => {
  const s1 = reduceSingleFingerTouch(INITIAL_SINGLE_FINGER_STATE, 'start', [
    { id: 10, x: 100, y: 100 },
  ]);
  assert.equal(s1.active, true);

  // Second finger touches down (pinch or accidental multi-touch)
  const s2 = reduceSingleFingerTouch(s1, 'start', [
    { id: 10, x: 100, y: 100 },
    { id: 11, x: 220, y: 180 },
  ]);
  assert.equal(s2.active, false);
  assert.equal(s2.primaryTouchId, null);
  assert.equal(s2.suppressedByMultiTouch, true);

  // Moving with 2 fingers stays cancelled
  const s3 = reduceSingleFingerTouch(s2, 'move', [
    { id: 10, x: 95, y: 105 },
    { id: 11, x: 240, y: 190 },
  ]);
  assert.equal(s3.active, false);
  assert.equal(s3.suppressedByMultiTouch, true);

  // Lifting 1 finger (1 remains) MUST stay suppressed so pinch-release doesn't snap hover
  const s4 = reduceSingleFingerTouch(s3, 'end', [{ id: 10, x: 95, y: 105 }]);
  assert.equal(s4.active, false);
  assert.equal(s4.suppressedByMultiTouch, true);

  const s5 = reduceSingleFingerTouch(s4, 'move', [{ id: 10, x: 110, y: 120 }]);
  assert.equal(s5.active, false);
  assert.equal(s5.suppressedByMultiTouch, true);

  // Once ALL fingers lift, suppression clears and the next single-finger touch works again
  const s6 = reduceSingleFingerTouch(s5, 'end', []);
  assert.equal(s6.active, false);
  assert.equal(s6.suppressedByMultiTouch, false);

  const s7 = reduceSingleFingerTouch(s6, 'start', [{ id: 12, x: 50, y: 75 }]);
  assert.equal(s7.active, true);
  assert.equal(s7.x, 50);
  assert.equal(s7.y, 75);
});

test('two-finger simultaneous touchstart is immediately rejected', () => {
  const s1 = reduceSingleFingerTouch(INITIAL_SINGLE_FINGER_STATE, 'start', [
    { id: 1, x: 10, y: 20 },
    { id: 2, x: 60, y: 80 },
  ]);
  assert.equal(s1.active, false);
  assert.equal(s1.suppressedByMultiTouch, true);
});

test('touchcancel cleanly resets active and suppressed states', () => {
  const active = reduceSingleFingerTouch(INITIAL_SINGLE_FINGER_STATE, 'start', [
    { id: 5, x: 40, y: 40 },
  ]);
  const cancelled = reduceSingleFingerTouch(active, 'cancel', []);
  assert.equal(cancelled.active, false);
  assert.equal(cancelled.primaryTouchId, null);
  assert.equal(cancelled.suppressedByMultiTouch, false);
});

test('isPointInsideRect accurately bounds hit checks and rejects empty rects', () => {
  const rect = { left: 10, top: 20, right: 110, bottom: 70, width: 100, height: 50 };
  assert.equal(isPointInsideRect(10, 20, rect), true);
  assert.equal(isPointInsideRect(60, 45, rect), true);
  assert.equal(isPointInsideRect(110, 70, rect), true);
  assert.equal(isPointInsideRect(9, 45, rect), false);
  assert.equal(isPointInsideRect(60, 71, rect), false);
  assert.equal(
    isPointInsideRect(0, 0, { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    false
  );
});
