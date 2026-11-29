import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDragTargetIndex,
  computeEdgeScrollSpeed,
  moveItem,
  type ItemRect,
} from './exerciseReorder';

test('moveItem moves items cleanly and clamps invalid indices without mutating input', () => {
  const original = ['A', 'B', 'C', 'D'];
  assert.deepEqual(moveItem(original, 0, 2), ['B', 'C', 'A', 'D']);
  assert.deepEqual(moveItem(original, 3, 0), ['D', 'A', 'B', 'C']);
  assert.deepEqual(moveItem(original, 1, 1), ['A', 'B', 'C', 'D']);
  assert.deepEqual(moveItem(original, -5, 99), ['B', 'C', 'D', 'A']);
  assert.deepEqual(original, ['A', 'B', 'C', 'D']);
});

test('computeDragTargetIndex uses hysteresis to prevent oscillation on variable-height cards', () => {
  const rects: ItemRect[] = [
    { top: 0, height: 100 }, // 0..100 (up threshold 42, down threshold 58)
    { top: 112, height: 400 }, // 112..512 (up threshold 280, down threshold 344)
    { top: 524, height: 100 }, // 524..624 (up threshold 566, down threshold 582)
  ];

  // Dragging item 0 downward: stays at 0 inside deadzone (pointerY = 330), swaps to 1 past 344
  assert.equal(computeDragTargetIndex(rects, 0, 330), 0);
  assert.equal(computeDragTargetIndex(rects, 0, 350), 1);

  // Dragging item 2 upward: stays at 2 inside deadzone (pointerY = 295), swaps to 1 above 280
  assert.equal(computeDragTargetIndex(rects, 2, 295), 2);
  assert.equal(computeDragTargetIndex(rects, 2, 270), 1);

  // Dragging item 2 all the way to the top crosses item 0's upper threshold -> lands at 0
  assert.equal(computeDragTargetIndex(rects, 2, 30), 0);

  // Dragging item 0 all the way to the bottom crosses item 2's lower threshold -> lands at 2
  assert.equal(computeDragTargetIndex(rects, 0, 600), 2);
});

test('computeEdgeScrollSpeed accelerates smoothly near viewport edges and stays 0 in middle', () => {
  assert.equal(computeEdgeScrollSpeed(450, 900), 0);
  assert.equal(computeEdgeScrollSpeed(100, 900), 0);
  assert.equal(computeEdgeScrollSpeed(800, 900), 0);

  const slowUp = computeEdgeScrollSpeed(60, 900, 88, 18);
  const fastUp = computeEdgeScrollSpeed(5, 900, 88, 18);
  assert.ok(slowUp < 0, 'scrolling up should produce negative delta');
  assert.ok(fastUp < slowUp, 'closer to top edge should scroll faster');

  const slowDown = computeEdgeScrollSpeed(840, 900, 88, 18);
  const fastDown = computeEdgeScrollSpeed(895, 900, 88, 18);
  assert.ok(slowDown > 0, 'scrolling down should produce positive delta');
  assert.ok(fastDown > slowDown, 'closer to bottom edge should scroll faster');
});
