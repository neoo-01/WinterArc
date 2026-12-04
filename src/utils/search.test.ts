import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_EXERCISES } from '../data/defaultExercises.ts';
import { DEFAULT_FOODS } from '../data/defaultFoods.ts';
import {
  damerauLevenshtein,
  matchesExerciseSearch,
  scoreExerciseMatch,
  scoreFoodMatch,
  searchExercises,
  searchFoods,
  stemSearchToken,
} from './search.ts';

test('stemSearchToken handles plurals, irregular gym terms, and words ending in ss', () => {
  assert.equal(stemSearchToken('press'), 'press');
  assert.equal(stemSearchToken('cross'), 'cross');
  assert.equal(stemSearchToken('flies'), 'fly');
  assert.equal(stemSearchToken('flyes'), 'fly');
  assert.equal(stemSearchToken('calves'), 'calf');
  assert.equal(stemSearchToken('crunches'), 'crunch');
  assert.equal(stemSearchToken('curls'), 'curl');
  assert.equal(stemSearchToken('biceps'), 'bicep');
  assert.equal(stemSearchToken('triceps'), 'tricep');
  assert.equal(stemSearchToken('abs'), 'ab');
  assert.equal(stemSearchToken('dec'), 'deck');
});

test('damerauLevenshtein treats adjacent transpositions as 1 edit', () => {
  assert.equal(damerauLevenshtein('becnh', 'bench'), 1);
  assert.equal(damerauLevenshtein('shoudler', 'shoulder'), 1);
  assert.equal(damerauLevenshtein('panner', 'paneer'), 1);
  assert.equal(damerauLevenshtein('chiken', 'chicken'), 1);
  assert.equal(damerauLevenshtein('squat', 'bench', 2), 3);
});

test('searchExercises eliminates false positives across all default exercises', () => {
  // Previously, "banana" matched dozens of exercises because notes contained "a"
  assert.deepEqual(searchExercises(DEFAULT_EXERCISES, 'banana'), []);
  assert.deepEqual(searchExercises(DEFAULT_EXERCISES, 'zzzzzz'), []);

  // Previously, "squat" matched 40+ unrelated exercises because notes contained "at"
  const squatResults = searchExercises(DEFAULT_EXERCISES, 'squat');
  assert.ok(squatResults.length >= 3, 'Should match actual squat exercises');
  for (const ex of squatResults) {
    assert.ok(
      ex.name.toLowerCase().includes('squat'),
      `Unexpected non-squat match for "squat": ${ex.name}`
    );
  }
  assert.equal(squatResults[0].name, 'Squats');

  // Previously, "incline" matched 30+ unrelated exercises because notes contained "in"
  const inclineResults = searchExercises(DEFAULT_EXERCISES, 'incline');
  assert.ok(inclineResults.length >= 3, 'Should match actual incline exercises');
  for (const ex of inclineResults) {
    const combined = `${ex.name} ${ex.machineName || ''}`.toLowerCase();
    assert.ok(
      combined.includes('incline'),
      `Unexpected non-incline match for "incline": ${ex.name}`
    );
  }

  // Previously, "chest" matched Goblet Squat, Lat Pulldown, Mountain Climbers, Shoulder Press via notes
  const chestResults = searchExercises(DEFAULT_EXERCISES, 'chest');
  assert.ok(chestResults.length >= 8, 'Should match Chest exercises');
  for (const ex of chestResults) {
    const structured = `${ex.name} ${ex.machineName || ''}`.toLowerCase();
    assert.ok(
      ex.category === 'Chest' || structured.includes('chest'),
      `Unexpected non-chest match for "chest": ${ex.name} (${ex.category})`
    );
  }
  // Every Chest category exercise must rank ahead of a Back exercise with "Chest-Supported" in machineName
  const tBarIdx = chestResults.findIndex((e) => e.name === 'T Bar Row');
  const lastChestCatIdx = chestResults.map((e) => e.category).lastIndexOf('Chest');
  if (tBarIdx !== -1) {
    assert.ok(lastChestCatIdx < tBarIdx, 'Chest category exercises should rank ahead of Chest-Supported T Bar Row');
  }

  // Previously, "bench" matched wrist curls, rows, and preacher curls via notes
  const benchResults = searchExercises(DEFAULT_EXERCISES, 'bench');
  assert.ok(benchResults.length >= 5);
  for (const ex of benchResults) {
    const combined = `${ex.name} ${ex.machineName || ''}`.toLowerCase();
    const isChestDumbbellPress = ex.category === 'Chest' && combined.includes('dumbbell press');
    assert.ok(
      combined.includes('bench') || isChestDumbbellPress,
      `Unexpected non-bench match for "bench": ${ex.name}`
    );
  }
  assert.ok(!benchResults.some((e) => e.name === 'Forearm Curls' || e.name === 'Dumbbell Row'));
});

test('searchExercises ranks exact, prefix, and name matches ahead of category or indirect matches', () => {
  const benchResults = searchExercises(DEFAULT_EXERCISES, 'bench press');
  assert.ok(benchResults.length >= 2);
  assert.ok(
    benchResults[0].name.toLowerCase().includes('bench press'),
    `Expected a Bench Press variant first, got ${benchResults[0].name}`
  );

  const curlResults = searchExercises(DEFAULT_EXERCISES, 'hammer curl');
  assert.equal(curlResults[0].name, 'Hammer Curls');

  const lateralResults = searchExercises(DEFAULT_EXERCISES, 'lateral raise');
  assert.equal(lateralResults[0].name, 'Lateral Raise');

  const deadliftResults = searchExercises(DEFAULT_EXERCISES, 'deadlift');
  assert.equal(deadliftResults[0].name, 'Deadlift');
});

test('searchExercises handles compound words, hyphens, and punctuation bi-directionally', () => {
  // "push ups" / "push-ups" / "pushups" should all find Pushups
  for (const q of ['push ups', 'push-ups', 'pushups', 'push up']) {
    const results = searchExercises(DEFAULT_EXERCISES, q);
    assert.ok(
      results.some((e) => e.name === 'Pushups'),
      `Query "${q}" should match Pushups`
    );
    assert.equal(results[0].name, 'Pushups', `Query "${q}" should rank Pushups first`);
  }

  // "pullups" / "pull ups" / "pull-ups" should all find Pull-Ups
  for (const q of ['pullups', 'pull ups', 'pull-ups', 'pullup']) {
    const results = searchExercises(DEFAULT_EXERCISES, q);
    assert.ok(
      results.some((e) => e.name.toLowerCase().replace(/[^a-z]/g, '') === 'pullups'),
      `Query "${q}" should match Pull-Ups`
    );
  }

  // "pec deck" should match "Pec Dec (Chest Fly)" first
  const pecDeck = searchExercises(DEFAULT_EXERCISES, 'pec deck');
  assert.ok(pecDeck.length > 0 && pecDeck[0].name === 'Pec Dec (Chest Fly)');

  // "lat pull down" should match "Lat Pulldown"
  const latPullDown = searchExercises(DEFAULT_EXERCISES, 'lat pull down');
  assert.ok(latPullDown.length > 0 && latPullDown[0].name === 'Lat Pulldown');

  // "ez bar" / "ezbar" should match EZ-Bar exercises
  const ezBar = searchExercises(DEFAULT_EXERCISES, 'ezbar');
  assert.ok(ezBar.some((e) => e.name.toLowerCase().includes('ez')));
});

test('searchExercises supports gym abbreviations and muscle synonyms', () => {
  const dbPress = searchExercises(DEFAULT_EXERCISES, 'db press');
  assert.ok(dbPress.length >= 2);
  assert.ok(
    dbPress.every((e) => e.name.toLowerCase().includes('dumbbell') && e.name.toLowerCase().includes('press'))
  );

  const bbBench = searchExercises(DEFAULT_EXERCISES, 'bb bench');
  assert.ok(bbBench.length >= 1);
  assert.ok(bbBench[0].name.toLowerCase().includes('barbell'));

  const rdl = searchExercises(DEFAULT_EXERCISES, 'rdl');
  assert.ok(rdl.length >= 1 && rdl[0].name.toLowerCase().includes('romanian deadlift'));

  const ohp = searchExercises(DEFAULT_EXERCISES, 'ohp');
  assert.ok(ohp.length >= 1 && ohp[0].name.toLowerCase().includes('overhead'));

  const abs = searchExercises(DEFAULT_EXERCISES, 'abs');
  assert.ok(abs.length >= 5);
  assert.ok(abs.every((e) => e.category === 'Core' || e.name.toLowerCase().includes('ab')));

  const flies = searchExercises(DEFAULT_EXERCISES, 'cable flies');
  assert.ok(flies.some((e) => e.name.toLowerCase().includes('fly')));
});

test('searchExercises tolerates realistic typos without false positives', () => {
  const becnh = searchExercises(DEFAULT_EXERCISES, 'becnh press');
  assert.ok(becnh.length >= 1 && becnh[0].name.toLowerCase().includes('bench'));

  const dumbell = searchExercises(DEFAULT_EXERCISES, 'dumbell curl');
  assert.ok(dumbell.length >= 1 && dumbell[0].name.toLowerCase().includes('dumbbell'));

  const shoudler = searchExercises(DEFAULT_EXERCISES, 'shoudler press');
  assert.ok(shoudler.length >= 1 && shoudler[0].name.toLowerCase().includes('shoulder'));

  // First-character guard prevents "back" from fuzzy-matching "Hack Squat"
  const backResults = searchExercises(DEFAULT_EXERCISES, 'back');
  assert.ok(!backResults.some((e) => e.name === 'Hack Squat'));
});

test('searchExercises still finds exercises by specific descriptive notes cues', () => {
  assert.equal(
    matchesExerciseSearch(
      {
        name: 'Seated Bicep Curl Machine',
        category: 'Biceps',
        type: 'Machine',
        notes: 'Sit on the bench, rest forearms on the pad',
      },
      'forearm pad'
    ),
    true
  );

  const jumpRope = searchExercises(DEFAULT_EXERCISES, 'jump rope');
  assert.ok(jumpRope.some((e) => e.name === 'Skipping'));

  const obliques = searchExercises(DEFAULT_EXERCISES, 'obliques');
  assert.ok(obliques.some((e) => e.name === 'Side Plank'));

  // Direct name match should always outrank a notes-only match
  const scoreDirect = scoreExerciseMatch(
    { name: 'Jump Rope', category: 'Cardio', type: 'Bodyweight' },
    'jump rope'
  );
  const scoreNotesOnly = scoreExerciseMatch(
    { name: 'Skipping', category: 'Cardio', type: 'Bodyweight', notes: 'Jump rope.' },
    'jump rope'
  );
  assert.ok(scoreDirect > scoreNotesOnly);
});

test('searchFoods handles multi-word out-of-order queries, punctuation, plurals, typos, and ranking', () => {
  // Multi-word across punctuation ("&") and out of order
  const sampleFoods = [
    ...DEFAULT_FOODS,
    { id: 'f_test_1', name: 'Oats & Whey Bowl', category: 'Breakfast' },
    { id: 'f_test_2', name: 'Paneer Bhurji & Roti', category: 'Lunch' },
    { id: 'f_test_3', name: 'Chicken & Rice', category: 'Dinner' },
    { id: 'f_test_4', name: 'Boiled Egg', category: 'Protein' },
    { id: 'f_test_5', name: 'Greek Yogurt', category: 'Snack' },
  ];

  const oatsWhey = searchFoods(sampleFoods, 'oats whey');
  assert.equal(oatsWhey[0].name, 'Oats & Whey Bowl');

  const rotiPaneer = searchFoods(sampleFoods, 'roti paneer');
  assert.equal(rotiPaneer[0].name, 'Paneer Bhurji & Roti');

  const riceChicken = searchFoods(sampleFoods, 'rice chicken');
  assert.equal(riceChicken[0].name, 'Chicken & Rice');

  // Plurals
  const eggs = searchFoods(sampleFoods, 'eggs');
  assert.ok(eggs.some((f) => f.name === 'Boiled Egg'));

  // Typos
  const panner = searchFoods(sampleFoods, 'panner');
  assert.ok(panner.some((f) => f.name.toLowerCase().includes('paneer')));

  const chiken = searchFoods(sampleFoods, 'chiken');
  assert.ok(chiken.some((f) => f.name.toLowerCase().includes('chicken')));

  // Non-matching gibberish returns empty
  assert.deepEqual(searchFoods(sampleFoods, 'xyznonexistent'), []);

  // Exact match ranks above partial match
  const exactScore = scoreFoodMatch({ name: 'Paneer', category: 'Protein' }, 'paneer');
  const partialScore = scoreFoodMatch({ name: 'Paneer Bhurji & Roti', category: 'Lunch' }, 'paneer');
  assert.ok(exactScore > partialScore);

  // Regional / dietary aliases ("chapati" -> "Roti", "dahi" -> "Yogurt")
  const chapati = searchFoods(sampleFoods, 'chapati');
  assert.ok(chapati.some((f) => f.name.toLowerCase().includes('roti')));
  const dahi = searchFoods(sampleFoods, 'dahi');
  assert.ok(dahi.some((f) => f.name.toLowerCase().includes('yogurt')));
});

test('searchExercises handles real-world gym queries, anatomy tags, and category-ownership ranking', () => {
  // "dumbbell bench" / "db bench" must find Flat/Incline/Decline Dumbbell Press
  for (const q of ['dumbbell bench', 'db bench', 'incline db bench']) {
    const res = searchExercises(DEFAULT_EXERCISES, q);
    assert.ok(
      res.some((e) => e.name.includes('Dumbbell Press')),
      `Query "${q}" should match Dumbbell Press exercises`
    );
  }

  // "cable fly" must surface Cable Crossover
  const cableFly = searchExercises(DEFAULT_EXERCISES, 'cable fly');
  assert.ok(cableFly.some((e) => e.name === 'Cable Crossover'));

  // "barbell squat" and "back squat" must surface Squats
  assert.equal(searchExercises(DEFAULT_EXERCISES, 'barbell squat')[0]?.name, 'Squats');
  assert.equal(searchExercises(DEFAULT_EXERCISES, 'back squat')[0]?.name, 'Squats');

  // Anatomy queries: quads, hamstrings, glutes, traps, tris, bis, arms, lats
  const quads = searchExercises(DEFAULT_EXERCISES, 'quads');
  assert.ok(quads.some((e) => e.name === 'Squats'));
  assert.ok(quads.some((e) => e.name === 'Leg Extension'));

  const hams = searchExercises(DEFAULT_EXERCISES, 'hamstrings');
  assert.ok(hams.some((e) => e.name === 'Leg Curl'));
  assert.ok(hams.some((e) => e.name === 'Romanian Deadlift'));

  const traps = searchExercises(DEFAULT_EXERCISES, 'traps');
  assert.ok(traps.some((e) => e.name === 'Shrugs'));
  assert.ok(!traps.some((e) => e.name === 'Rear Delt Fly'), 'traps must not match Rear Delt Fly notes');

  const tris = searchExercises(DEFAULT_EXERCISES, 'tris');
  assert.ok(tris.length >= 5 && tris.every((e) => e.category === 'Triceps'));

  const bis = searchExercises(DEFAULT_EXERCISES, 'bis');
  assert.ok(bis.length >= 5 && bis.every((e) => e.category === 'Biceps'));

  const lats = searchExercises(DEFAULT_EXERCISES, 'lats');
  assert.ok(lats.some((e) => e.name === 'Lat Pulldown'));
  assert.ok(lats[0].category === 'Back', `Expected Back exercise first for "lats", got ${lats[0].name}`);

  // Category ownership: "chest" must rank Chest category exercises ahead of "Chest-Supported Machine Row" (Back)
  const chest = searchExercises(DEFAULT_EXERCISES, 'chest');
  const firstBackIdx = chest.findIndex((e) => e.category === 'Back');
  const lastChestIdx = chest.map((e) => e.category).lastIndexOf('Chest');
  assert.ok(firstBackIdx === -1 || lastChestIdx < firstBackIdx, 'All Chest exercises must outrank Back exercises for "chest"');

  // Category ownership: "legs" must rank Legs category exercises ahead of "Leg Raises" (Core)
  const legs = searchExercises(DEFAULT_EXERCISES, 'legs');
  const firstCoreIdx = legs.findIndex((e) => e.category === 'Core');
  const lastLegsIdx = legs.map((e) => e.category).lastIndexOf('Legs');
  assert.ok(firstCoreIdx === -1 || lastLegsIdx < firstCoreIdx, 'All Legs exercises must outrank Core exercises for "legs"');

  // Cardio intuitive queries: "running" -> Treadmill, "situps" -> Crunches
  assert.ok(searchExercises(DEFAULT_EXERCISES, 'running').some((e) => e.name === 'Treadmill'));
  assert.ok(searchExercises(DEFAULT_EXERCISES, 'situps').some((e) => e.name === 'Crunches'));
});

