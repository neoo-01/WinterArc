import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BOTTLES, DEFAULT_EXERCISES, DEFAULT_TEMPLATES } from './defaultExercises';
import { DEFAULT_FOODS } from './defaultFoods';

test('default food database starts empty so users add their own accurate dishes', () => {
  assert.equal(DEFAULT_FOODS.length, 0);
});

test('default exercises include 105+ items, Hammer Curls, Seated Bicep Curl Machine, and valid templates', () => {
  assert.ok(DEFAULT_EXERCISES.length >= 105, `Expected >= 105 exercises, got ${DEFAULT_EXERCISES.length}`);
  const exIds = new Set(DEFAULT_EXERCISES.map((e) => e.id));
  assert.equal(exIds.size, DEFAULT_EXERCISES.length);
  for (const ex of DEFAULT_EXERCISES) {
    assert.match(ex.id, /^[a-zA-Z0-9_-]+$/, `Invalid Firestore ID: ${ex.id}`);
    assert.ok(ex.name.length >= 1 && ex.name.length <= 120);
    assert.ok((ex.machineName || '').length <= 120);
    assert.ok((ex.notes || '').length <= 500);
  }
  const hammer = DEFAULT_EXERCISES.find((e) => e.id === 'hammer_curl');
  assert.ok(hammer, 'Hammer Curls should exist');
  assert.equal(hammer.name, 'Hammer Curls');

  const bicepMachine = DEFAULT_EXERCISES.find((e) => e.id === 'seated_bicep_curl_machine');
  assert.ok(bicepMachine, 'Seated Bicep Curl Machine should exist');
  assert.equal(bicepMachine.category, 'Biceps');
  assert.equal(bicepMachine.type, 'Machine');

  assert.equal(DEFAULT_TEMPLATES.length, 7);
  for (const t of DEFAULT_TEMPLATES) {
    for (const id of t.exerciseIds) {
      assert.ok(exIds.has(id), `Template ${t.id} references missing exercise ${id}`);
    }
  }
  assert.equal(DEFAULT_BOTTLES.length, 3);
});
