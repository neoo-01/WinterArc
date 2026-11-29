import test from 'node:test';
import assert from 'node:assert/strict';
import { compareDateDirection, getDaySlideOffsets } from './dayTransition';

test('compareDateDirection returns -1 for earlier days, +1 for later days, and 0 for same/invalid', () => {
  assert.equal(compareDateDirection('2026-11-26', '2026-11-25'), -1);
  assert.equal(compareDateDirection('2026-11-26', '2026-11-23'), -1);
  assert.equal(compareDateDirection('2026-11-26', '2026-11-27'), 1);
  assert.equal(compareDateDirection('2026-11-26', '2026-12-01'), 1);
  assert.equal(compareDateDirection('2026-11-26', '2026-11-26'), 0);
  assert.equal(compareDateDirection('invalid', '2026-11-26'), 0);
});

test('getDaySlideOffsets slides current page RIGHT when going to yesterday (-1) and LEFT for tomorrow (+1)', () => {
  const toYesterday = getDaySlideOffsets(-1, 48);
  assert.equal(toYesterday.exitX, 48);
  assert.equal(toYesterday.enterX, -48);

  const toTomorrow = getDaySlideOffsets(1, 48);
  assert.equal(toTomorrow.exitX, -48);
  assert.equal(toTomorrow.enterX, 48);

  const neutral = getDaySlideOffsets(0, 48);
  assert.equal(neutral.exitX, 0);
  assert.equal(neutral.enterX, 0);
});
