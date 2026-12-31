/**
 * @file src/utils/wrappedStory.test.ts
 * Unit tests for src/utils/wrappedStory.ts covering New Year season gating, story launch rules,
 * deterministic beat navigation, count-up easing, and celebration particle/firework generators.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WRAPPED_BEAT_IDS,
  formatCountUpVolume,
  generateCannonParticles,
  generateCelebrationParticles,
  generateFireworkBursts,
  generateStreakEmbers,
  generateTwinkleSparks,
  getBeatAuroraPalette,
  getBeatDurationMs,
  getBeatIndex,
  getFeaturedWrappedYear,
  getNextBeat,
  getPrevBeat,
  getStoryBeatIds,
  getWrappedTriggerLabel,
  interpolateCountValue,
  isFestiveWrapped,
  isNewYearSeason,
  shouldPlayWrappedStory,
} from './wrappedStory';

test('isNewYearSeason highlights only December and January', () => {
  assert.equal(isNewYearSeason(new Date(2026, 11, 31)), true);
  assert.equal(isNewYearSeason(new Date(2027, 0, 1)), true);
  assert.equal(isNewYearSeason(new Date(2026, 10, 30)), false);
  assert.equal(isNewYearSeason(new Date(2026, 5, 15)), false);
});

test('getFeaturedWrappedYear and trigger label point to ending/just-ended year', () => {
  const dec2026 = new Date(2026, 11, 31);
  const jan2027 = new Date(2027, 0, 5);
  const jun2026 = new Date(2026, 5, 10);

  assert.equal(getFeaturedWrappedYear(dec2026), 2026);
  assert.equal(getFeaturedWrappedYear(jan2027), 2026);
  assert.equal(getWrappedTriggerLabel(dec2026), '2026 Wrapped');
  assert.equal(getWrappedTriggerLabel(jan2027), '2026 Wrapped');
  assert.equal(getWrappedTriggerLabel(jun2026), 'Wrapped');
});

test('isFestiveWrapped enables New Year theme only on relevant Year scope in Dec/Jan', () => {
  const dec2026 = new Date(2026, 11, 31);
  const jan2027 = new Date(2027, 0, 2);
  const may2026 = new Date(2026, 4, 10);

  assert.equal(isFestiveWrapped('year', 2026, dec2026), true);
  assert.equal(isFestiveWrapped('year', 2026, jan2027), true);
  assert.equal(isFestiveWrapped('year', 2027, jan2027), true);
  assert.equal(isFestiveWrapped('year', 2024, dec2026), false);
  assert.equal(isFestiveWrapped('month', 2026, dec2026), false);
  assert.equal(isFestiveWrapped('year', 2026, may2026), false);
});

test('shouldPlayWrappedStory respects low-GPU mode, reduced motion, and empty periods', () => {
  assert.equal(
    shouldPlayWrappedStory({ lowGpuMotion: false, prefersReducedMotion: false, workoutsCount: 12 }),
    true
  );
  assert.equal(
    shouldPlayWrappedStory({ lowGpuMotion: true, prefersReducedMotion: false, workoutsCount: 12 }),
    false
  );
  assert.equal(
    shouldPlayWrappedStory({ lowGpuMotion: false, prefersReducedMotion: true, workoutsCount: 12 }),
    false
  );
  assert.equal(
    shouldPlayWrappedStory({ lowGpuMotion: false, prefersReducedMotion: false, workoutsCount: 0 }),
    false
  );
});

test('beat navigation walks through all 5 beats into summary and steps back cleanly', () => {
  assert.equal(WRAPPED_BEAT_IDS.length, 5);
  assert.equal(getNextBeat('opener'), 'rhythm');
  assert.equal(getNextBeat('rhythm'), 'volume');
  assert.equal(getNextBeat('volume'), 'streak');
  assert.equal(getNextBeat('streak'), 'muscles');
  assert.equal(getNextBeat('muscles'), 'summary');
  assert.equal(getNextBeat('summary'), 'summary');

  assert.equal(getPrevBeat('opener'), 'opener');
  assert.equal(getPrevBeat('rhythm'), 'opener');
  assert.equal(getPrevBeat('summary'), 'muscles');

  assert.equal(getBeatIndex('opener'), 0);
  assert.equal(getBeatIndex('summary'), 5);
  assert.ok(getBeatDurationMs('rhythm', 'year') >= 10000);
  assert.ok(getBeatDurationMs('volume', 'year') >= 10000);
  assert.ok(getBeatDurationMs('opener', 'year', true) > getBeatDurationMs('opener', 'year', false));

  const withGrowth = getStoryBeatIds(true);
  assert.deepEqual(withGrowth, ['opener', 'rhythm', 'volume', 'streak', 'growth', 'muscles']);
  assert.equal(getNextBeat('streak', withGrowth), 'growth');
  assert.equal(getNextBeat('growth', withGrowth), 'muscles');
  assert.equal(getPrevBeat('muscles', withGrowth), 'growth');
  assert.equal(getBeatIndex('summary', withGrowth), 6);
  assert.deepEqual(getStoryBeatIds(false), WRAPPED_BEAT_IDS);
});

test('interpolateCountValue and formatCountUpVolume output exact Indian-grouped numbers', () => {
  assert.equal(interpolateCountValue(100, 0), 0);
  assert.equal(interpolateCountValue(100, 1), 100);
  assert.equal(interpolateCountValue(100, 1.5), 100);
  assert.equal(interpolateCountValue(-20, 0.5), 0);
  assert.ok(interpolateCountValue(100, 0.5) > 50, 'ease-out cubic should pass midpoint early');

  assert.equal(formatCountUpVolume(8480, 0, 'kg'), '0 kg');
  assert.equal(formatCountUpVolume(8480, 1, 'kg'), '8,480 kg');
  assert.equal(formatCountUpVolume(100_000, 1, 'kg'), '1,00,000 kg');
  assert.equal(formatCountUpVolume(142_300, 1, 'kg'), '1,42,300 kg');
  assert.equal(formatCountUpVolume(12_500_000, 1, 'kg'), '1,25,00,000 kg');
});

test('celebration particle, firework, cannon, ember, and aurora helpers are deterministic and bounded', () => {
  const a = generateCelebrationParticles(2026, 30);
  const b = generateCelebrationParticles(2026, 30);
  assert.deepEqual(a, b);
  assert.equal(a.length, 30);
  for (const p of a) {
    assert.ok(p.xPct >= 0 && p.xPct <= 100);
    assert.ok(p.durMs > 0);
    assert.ok(p.w > 0 && p.h > 0);
  }
  assert.equal(generateCelebrationParticles(2026, 999).length, 80);

  const bursts = generateFireworkBursts(2026);
  assert.equal(bursts.length, 4);
  assert.ok(bursts.every((fw) => fw.rayCount === 12 && fw.radiusPx > 0));

  const sparks = generateTwinkleSparks(2026, 12);
  assert.equal(sparks.length, 12);
  assert.ok(sparks.every((sp) => sp.xPct >= 0 && sp.xPct <= 100 && sp.yPct >= 0 && sp.yPct <= 100));

  const cannons = generateCannonParticles(2026, 14);
  assert.equal(cannons.length, 28);
  assert.ok(cannons.filter((c) => c.side === 'left').every((c) => c.dx > 0 && c.dy < 0));
  assert.ok(cannons.filter((c) => c.side === 'right').every((c) => c.dx < 0 && c.dy < 0));

  const embers = generateStreakEmbers(2026, 10);
  assert.equal(embers.length, 10);
  assert.ok(embers.every((e) => e.durMs > 0 && e.size > 0));

  const openerMood = getBeatAuroraPalette('opener', true);
  const growthMood = getBeatAuroraPalette('growth', true);
  assert.notEqual(openerMood.orbA, growthMood.orbA);
});
