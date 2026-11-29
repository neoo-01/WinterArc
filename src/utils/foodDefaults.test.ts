import assert from 'node:assert/strict';
import test from 'node:test';
import type { FoodItem } from '../types';
import {
  MAX_DEFAULT_GRAMS,
  MIN_DEFAULT_GRAMS,
  buildFoodWithDefaultGrams,
  hasChangedDefaultGrams,
  normalizeDefaultGrams,
  resolveInitialLogGrams,
} from './foodDefaults';

test('normalizeDefaultGrams handles valid integers, decimals, clamping, and empty values', () => {
  assert.equal(normalizeDefaultGrams(40), 40);
  assert.equal(normalizeDefaultGrams('35.5'), 35.5);
  assert.equal(normalizeDefaultGrams(' 24.46 '), 24.5);
  assert.equal(normalizeDefaultGrams(0.2), MIN_DEFAULT_GRAMS);
  assert.equal(normalizeDefaultGrams(25000), MAX_DEFAULT_GRAMS);

  assert.equal(normalizeDefaultGrams(''), undefined);
  assert.equal(normalizeDefaultGrams(null), undefined);
  assert.equal(normalizeDefaultGrams(undefined), undefined);
  assert.equal(normalizeDefaultGrams(0), undefined);
  assert.equal(normalizeDefaultGrams(-15), undefined);
  assert.equal(normalizeDefaultGrams('abc'), undefined);
});

test('resolveInitialLogGrams pre-fills saved weight or returns empty string when unset', () => {
  assert.equal(resolveInitialLogGrams({ defaultGrams: 35 }), '35');
  assert.equal(resolveInitialLogGrams({ defaultGrams: 24.5 }), '24.5');
  assert.equal(resolveInitialLogGrams({ defaultGrams: undefined }), '');
  assert.equal(resolveInitialLogGrams({ defaultGrams: 0 }), '');
  assert.equal(resolveInitialLogGrams(null), '');
});

test('buildFoodWithDefaultGrams sets and cleanly omits defaultGrams when cleared', () => {
  const baseFood: FoodItem = {
    id: 'food_roti',
    uid: 'u1',
    name: 'Roti',
    servingSize: '1g',
    calories: 2.97,
    protein: 0.08,
    category: 'Custom',
    isCustom: true,
  };

  const withDefault = buildFoodWithDefaultGrams(baseFood, 35);
  assert.equal(withDefault.defaultGrams, 35);
  assert.equal('uid' in withDefault, false);
  assert.equal(withDefault.category, 'Custom');

  const cleared = buildFoodWithDefaultGrams({ ...baseFood, defaultGrams: 35 }, undefined);
  assert.equal('defaultGrams' in cleared, false);
  assert.equal(cleared.defaultGrams, undefined);
});

test('hasChangedDefaultGrams detects when entered grams differ from saved usual weight', () => {
  assert.equal(hasChangedDefaultGrams(undefined, 40), true);
  assert.equal(hasChangedDefaultGrams(40, 40), false);
  assert.equal(hasChangedDefaultGrams(40, 70), true);
  assert.equal(hasChangedDefaultGrams(40, null), false);
  assert.equal(hasChangedDefaultGrams(40, 0), false);
});
