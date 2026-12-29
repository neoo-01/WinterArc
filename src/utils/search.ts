/**
 * @file src/utils/search.ts
 * Fuzzy exercise and food search engine with normalization, stemming, Damerau-Levenshtein scoring, and highlight spans.
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/HighlightText.tsx, src/utils/calculations.ts, src/utils/milestones.ts
 * - Tests: src/utils/search.test.ts
 * - Note: Feeds WorkoutTab, FoodTab, and HighlightText.
 * - CLEANUP (internal-only export; keep code, optional un-export): normalizeSearchText, tokenizeSearchText
 */
export interface SearchableExercise {
  id?: string;
  exerciseId?: string;
  name: string;
  category: string;
  type?: string;
  machineName?: string;
  notes?: string;
}

export interface SearchableFood {
  id?: string;
  name: string;
  category?: string;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

const IRREGULAR_STEMS: Record<string, string> = {
  flies: 'fly',
  flyes: 'fly',
  flys: 'fly',
  calves: 'calf',
  abs: 'ab',
  pecs: 'pec',
  delts: 'delt',
  quads: 'quad',
  hams: 'ham',
  hamstrings: 'hamstring',
  traps: 'trap',
  glutes: 'glute',
  biceps: 'bicep',
  triceps: 'tricep',
  forearms: 'forearm',
  arms: 'arm',
  tris: 'tricep',
  bis: 'bicep',
  dec: 'deck',
  dumbell: 'dumbbell',
  dumbells: 'dumbbell',
  barbel: 'barbell',
  barbels: 'barbell',
  situps: 'situp',
  pushups: 'pushup',
  pullups: 'pullup',
  chinups: 'chinup',
  pulldowns: 'pulldown',
  pushdowns: 'pushdown',
  running: 'run',
  walking: 'walk',
  jogging: 'jog',
  cycling: 'cycle',
  skipping: 'skip',
  rowing: 'row',
};

const EXERCISE_PHRASE_EXPANSIONS: Record<string, string[]> = {
  rdl: ['romanian', 'deadlift'],
  sldl: ['stiff', 'leg', 'deadlift'],
};

const EXERCISE_TOKEN_ALIASES: Record<string, string[]> = {
  db: ['dumbbell'],
  bb: ['barbell'],
  bw: ['bodyweight'],
  pec: ['chest'],
  delt: ['shoulder'],
  ab: ['core'],
  tri: ['tricep'],
  bi: ['bicep'],
  ham: ['hamstring'],
  hiit: ['cardio'],
  fly: ['flye'],
  deck: ['dec'],
  ohp: ['overhead', 'shoulder'],
  military: ['overhead', 'shoulder'],
  glute: ['hip'],
};

// Maps single-word muscle group queries to the canonical exercise category(s) they own,
// so searching "chest" ranks Chest exercises above "Chest-Supported Machine Row" (Back),
// and searching "legs" ranks Legs exercises above "Leg Raises" (Core).
const MUSCLE_CATEGORY_OWNERS: Record<string, string[]> = {
  chest: ['chest'],
  pec: ['chest'],
  back: ['back'],
  lats: ['back'],
  shoulder: ['shoulder'],
  delt: ['shoulder'],
  bicep: ['bicep'],
  bi: ['bicep'],
  tricep: ['tricep'],
  tri: ['tricep'],
  forearm: ['forearm'],
  arm: ['bicep', 'tricep', 'forearm'],
  leg: ['leg'],
  core: ['core'],
  ab: ['core'],
  cardio: ['cardio'],
};

const FOOD_TOKEN_ALIASES: Record<string, string[]> = {
  chapati: ['roti'],
  chapatti: ['roti'],
  phulka: ['roti'],
  roti: ['chapati'],
  dahi: ['curd', 'yogurt'],
  curd: ['dahi', 'yogurt'],
  yogurt: ['curd', 'dahi'],
  yoghurt: ['yogurt', 'curd', 'dahi'],
  dal: ['daal', 'lentil'],
  daal: ['dal', 'lentil'],
  lentil: ['dal', 'daal'],
  chawal: ['rice'],
  anda: ['egg'],
  doodh: ['milk'],
  chana: ['chickpea'],
  chole: ['chickpea', 'chana'],
  protein: ['whey'],
  whey: ['protein'],
};

// Stop-words that must never match inside prose notes
const NOTE_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'in',
  'on',
  'at',
  'of',
  'for',
  'with',
  'and',
  'or',
  'by',
  'from',
  'up',
  'down',
  'out',
  'off',
  'as',
  'is',
  'be',
  'it',
  'into',
  'over',
  'under',
  'your',
  'you',
  'keep',
  'use',
  'per',
  'each',
  'side',
  'top',
  'bottom',
  'full',
  'high',
  'low',
  'slow',
  'arm',
  'hand',
  'body',
  'straight',
]);

// Core muscle/equipment/movement taxonomy words that commonly appear in exercise
// form cues ("lower bar to chest", "sit on bench", "keep back straight", "brace core",
// "without shrugging traps"). When a query consists purely of taxonomy/stop words,
// we scope matching to structured fields + semantic tags so prose notes never pollute results.
const EXERCISE_TAXONOMY_WORDS = new Set([
  'chest',
  'pec',
  'back',
  'lat',
  'lats',
  'shoulder',
  'delt',
  'bicep',
  'bi',
  'tricep',
  'tri',
  'forearm',
  'arm',
  'leg',
  'quad',
  'ham',
  'hamstring',
  'glute',
  'calf',
  'trap',
  'core',
  'ab',
  'cardio',
  'bench',
  'bar',
  'barbell',
  'bb',
  'dumbbell',
  'db',
  'cable',
  'machine',
  'smith',
  'bodyweight',
  'bw',
  'free',
  'weight',
  'incline',
  'decline',
  'flat',
  'seated',
  'standing',
  'press',
  'curl',
  'row',
  'squat',
  'deadlift',
  'lunge',
  'pull',
  'push',
  'raise',
  'fly',
  'dip',
  'crunch',
  'situp',
  'plank',
  'shrug',
  'extension',
  'thrust',
  'hold',
  'pulldown',
  'pushdown',
  'pullup',
  'pushup',
  'chinup',
  'kickback',
  'overhead',
  'ohp',
  'military',
  'lateral',
  'front',
  'rear',
  'upper',
  'lower',
  'single',
  'double',
  'wide',
  'close',
  'narrow',
  'reverse',
  'hammer',
  'run',
  'walk',
  'jog',
  'bike',
]);

export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function stemSearchToken(rawToken: string): string {
  const token = rawToken.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!token) return '';

  // Keep "lats" distinct from "lat" so searching "lats" targets lat exercises rather than "Lateral Raise"
  if (token === 'lats') return 'lats';

  const irregular = IRREGULAR_STEMS[token];
  if (irregular) return irregular;

  if (token.length <= 3) return token;

  // Protect words naturally ending in ss/us/is (press, cross, pass, focus, basis)
  if (token.endsWith('ss') || token.endsWith('us') || token.endsWith('is')) {
    return token;
  }

  // -ies -> -y (curries -> curry, berries -> berry)
  if (token.length > 4 && token.endsWith('ies')) {
    return `${token.slice(0, -3)}y`;
  }

  // -ches / -shes / -xes / -zes -> strip -es (crunches -> crunch, pushes -> push, boxes -> box)
  if (
    token.length > 4 &&
    (token.endsWith('ches') ||
      token.endsWith('shes') ||
      token.endsWith('xes') ||
      token.endsWith('zes'))
  ) {
    return token.slice(0, -2);
  }

  // Generic plural trailing 's'
  if (token.endsWith('s')) {
    const stripped = token.slice(0, -1);
    return IRREGULAR_STEMS[stripped] ?? stripped;
  }

  return token;
}

export function tokenizeSearchText(raw: string): string[] {
  const normalized = normalizeSearchText(raw);
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .map(stemSearchToken)
    .filter(Boolean);
}

/**
 * Bounded Optimal String Alignment (Damerau-Levenshtein) distance.
 * Adjacent transpositions (e.g. "becnh" -> "bench", "panner" -> "paneer") count as 1 edit.
 */
export function damerauLevenshtein(a: string, b: string, maxDist = 2): number {
  const lenA = a.length;
  const lenB = b.length;
  if (a === b) return 0;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () => new Array<number>(lenB + 1).fill(0));

  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[lenA][lenB];
}

function isFuzzyTokenMatch(queryToken: string, targetWord: string): { matched: boolean; dist: number } {
  const qLen = queryToken.length;
  if (qLen < 4 || targetWord.length < 4) return { matched: false, dist: 99 };

  // Require matching first letter OR a transposition of the first two characters.
  // Prevents unrelated 1-edit neighbors like "back" <-> "hack" or "bar" <-> "car".
  const sameStart = queryToken[0] === targetWord[0];
  const transposedStart =
    qLen >= 2 &&
    targetWord.length >= 2 &&
    queryToken[0] === targetWord[1] &&
    queryToken[1] === targetWord[0];
  if (!sameStart && !transposedStart) return { matched: false, dist: 99 };

  const maxDist = qLen >= 7 ? 2 : 1;
  const dist = damerauLevenshtein(queryToken, targetWord, maxDist);
  if (dist <= maxDist) {
    return { matched: true, dist };
  }

  // Typo-tolerant prefix when typing longer words (e.g. "shoudler" vs "shoulders")
  if (qLen >= 5 && targetWord.length > qLen) {
    const prefixSlice = targetWord.slice(0, qLen);
    const prefixDist = damerauLevenshtein(queryToken, prefixSlice, 1);
    if (prefixDist <= 1) {
      return { matched: true, dist: prefixDist + 0.5 };
    }
  }

  return { matched: false, dist: 99 };
}

interface FieldTokens {
  normalized: string;
  words: string[];
  joinedPairs: string[];
  joinedFull: string;
}

function buildFieldTokens(raw?: string): FieldTokens {
  const normalized = normalizeSearchText(raw || '');
  if (!normalized) {
    return { normalized: '', words: [], joinedPairs: [], joinedFull: '' };
  }
  const words = normalized
    .split(/\s+/)
    .map(stemSearchToken)
    .filter(Boolean);
  const joinedPairs: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    joinedPairs.push(words[i] + words[i + 1]);
  }
  return {
    normalized,
    words,
    joinedPairs,
    joinedFull: words.join(''),
  };
}

/**
 * Derives domain-accurate semantic tags for any exercise (default or custom)
 * so real-world gym queries ("db bench", "cable fly", "barbell squat", "quads",
 * "hamstrings", "glutes", "traps", "lats", "ohp", "military press", "tris",
 * "bis", "arms", "running", "situps") always return intuitive exercises.
 */
function buildExerciseSemanticTags(ex: SearchableExercise): FieldTokens {
  const nameNorm = normalizeSearchText(ex.name);
  const catNorm = normalizeSearchText(ex.category);
  const typeNorm = normalizeSearchText(ex.type || '');
  const tags = new Set<string>();

  // Category-level natural anatomy terms
  if (catNorm === 'chest') {
    tags.add('pec');
  } else if (catNorm === 'shoulders') {
    tags.add('delt');
  } else if (catNorm === 'biceps') {
    tags.add('bi');
    tags.add('arm');
  } else if (catNorm === 'triceps') {
    tags.add('tri');
    tags.add('arm');
  } else if (catNorm === 'forearms') {
    tags.add('arm');
    tags.add('grip');
    tags.add('wrist');
  } else if (catNorm === 'core') {
    tags.add('ab');
  }

  // Chest dumbbell/barbell presses are universally searched as "db bench" / "incline db bench"
  if (
    catNorm === 'chest' &&
    nameNorm.includes('press') &&
    (nameNorm.includes('dumbbell') || nameNorm.includes('barbell'))
  ) {
    tags.add('bench');
  }

  // Cable Crossover is universally searched as "cable fly"
  if (nameNorm.includes('cable crossover')) {
    tags.add('fly');
    tags.add('chest');
  }

  // Classic squats & quad/glute/hamstring/calf anatomy mapping
  if (nameNorm === 'squats' || nameNorm === 'squat') {
    tags.add('barbell');
    tags.add('back');
    tags.add('quad');
    tags.add('glute');
  }
  if (
    nameNorm.includes('squat') ||
    nameNorm.includes('leg press') ||
    nameNorm.includes('leg extension') ||
    nameNorm.includes('lunge')
  ) {
    tags.add('quad');
  }
  if (
    nameNorm.includes('squat') ||
    nameNorm.includes('lunge') ||
    nameNorm.includes('hip thrust') ||
    nameNorm.includes('hip abductor') ||
    nameNorm.includes('romanian deadlift') ||
    nameNorm.includes('sumo deadlift') ||
    nameNorm.includes('back extension')
  ) {
    tags.add('glute');
  }
  if (nameNorm.includes('hip thrust')) {
    tags.add('glute');
    tags.add('bridge');
  }
  if (
    nameNorm.includes('leg curl') ||
    nameNorm.includes('romanian deadlift') ||
    nameNorm.includes('deadlift')
  ) {
    tags.add('hamstring');
    tags.add('ham');
  }
  if (nameNorm.includes('calf')) {
    tags.add('calf');
  }

  // Traps
  if (
    nameNorm.includes('shrug') ||
    nameNorm.includes('rack pull') ||
    nameNorm.includes('upright row') ||
    nameNorm.includes('farmers carry')
  ) {
    tags.add('trap');
  }

  // Lats (distinct from lateral raises!)
  if (
    nameNorm.includes('lat pulldown') ||
    nameNorm.includes('pulldown') ||
    nameNorm.includes('pullup') ||
    nameNorm.includes('pull up') ||
    nameNorm.includes('chin up') ||
    nameNorm.includes('chinup') ||
    (catNorm === 'back' && nameNorm.includes('row'))
  ) {
    tags.add('lats');
    tags.add('lat');
  }

  // Overhead / Shoulder Press <-> OHP / Military Press
  if (
    catNorm === 'shoulders' &&
    (nameNorm.includes('press') || nameNorm.includes('overhead'))
  ) {
    tags.add('ohp');
    tags.add('overhead');
    tags.add('military');
  }

  // Core crunches <-> sit-ups
  if (nameNorm.includes('crunch')) {
    tags.add('situp');
  }

  // Cardio intuitive verbs/equipment
  if (nameNorm.includes('treadmill')) {
    tags.add('run');
    tags.add('walk');
    tags.add('jog');
    tags.add('sprint');
  }
  if (nameNorm.includes('cycling') || nameNorm.includes('bike')) {
    tags.add('bike');
    tags.add('bicycle');
    tags.add('spin');
  }
  if (nameNorm.includes('skipping')) {
    tags.add('jump');
    tags.add('rope');
    tags.add('jumprope');
  }
  if (nameNorm.includes('stair')) {
    tags.add('stepper');
    tags.add('stairmaster');
  }
  if (nameNorm.includes('rowing')) {
    tags.add('rower');
    tags.add('erg');
  }

  // Equipment shorthand tags
  if (typeNorm.includes('bodyweight')) {
    tags.add('bw');
    tags.add('calisthenics');
  }

  return buildFieldTokens(Array.from(tags).join(' '));
}

interface BuiltExerciseIndex {
  sig: string;
  name: FieldTokens;
  category: FieldTokens;
  machine: FieldTokens;
  type: FieldTokens;
  semantic: FieldTokens;
  notes: FieldTokens;
}

interface BuiltFoodIndex {
  sig: string;
  name: FieldTokens;
  category: FieldTokens;
}

const exerciseIndexCache = new WeakMap<object, BuiltExerciseIndex>();
const foodIndexCache = new WeakMap<object, BuiltFoodIndex>();

function getExerciseIndex(ex: SearchableExercise): BuiltExerciseIndex {
  const sig = `${ex.name}|${ex.category}|${ex.type || ''}|${ex.machineName || ''}|${ex.notes || ''}`;
  const cached = exerciseIndexCache.get(ex);
  if (cached && cached.sig === sig) {
    return cached;
  }
  const built: BuiltExerciseIndex = {
    sig,
    name: buildFieldTokens(ex.name),
    category: buildFieldTokens(ex.category),
    machine: buildFieldTokens(ex.machineName),
    type: buildFieldTokens(ex.type),
    semantic: buildExerciseSemanticTags(ex),
    notes: buildFieldTokens(ex.notes),
  };
  exerciseIndexCache.set(ex, built);
  return built;
}

function getFoodIndex(food: SearchableFood): BuiltFoodIndex {
  const sig = `${food.name}|${food.category || ''}`;
  const cached = foodIndexCache.get(food);
  if (cached && cached.sig === sig) {
    return cached;
  }
  const built: BuiltFoodIndex = {
    sig,
    name: buildFieldTokens(food.name),
    category: buildFieldTokens(food.category),
  };
  foodIndexCache.set(food, built);
  return built;
}

interface TokenMatchResult {
  score: number;
  inName: boolean;
}

function matchSingleVariantInField(
  variant: string,
  field: FieldTokens,
  weights: {
    exact: number;
    firstWordBonus: number;
    prefix: number;
    compound: number;
    substring: number;
    fuzzy: number;
  },
  allowSubstring: boolean,
  allowFuzzy: boolean
): number {
  if (!variant || field.words.length === 0) return 0;

  let best = 0;

  for (let i = 0; i < field.words.length; i++) {
    const w = field.words[i];
    const firstBonus = i === 0 ? weights.firstWordBonus : 0;

    if (w === variant) {
      best = Math.max(best, weights.exact + firstBonus);
      continue;
    }

    if (w.startsWith(variant)) {
      best = Math.max(best, weights.prefix + firstBonus);
      continue;
    }

    if (allowSubstring && variant.length >= 3 && w.includes(variant)) {
      best = Math.max(best, weights.substring);
      continue;
    }

    if (allowFuzzy) {
      const fuzzy = isFuzzyTokenMatch(variant, w);
      if (fuzzy.matched) {
        best = Math.max(best, Math.max(10, weights.fuzzy - Math.round(fuzzy.dist * 10)));
      }
    }
  }

  // Compound match: user typed "pullup" / "tbar" / "ezbar" / "pecdeck" matching adjacent field words
  if (weights.compound > 0 && variant.length >= 4 && field.joinedPairs.length > 0) {
    for (let i = 0; i < field.joinedPairs.length; i++) {
      const pair = field.joinedPairs[i];
      if (pair === variant) {
        best = Math.max(best, weights.compound + (i === 0 ? weights.firstWordBonus : 0));
      } else if (pair.startsWith(variant)) {
        best = Math.max(
          best,
          weights.compound - 15 + (i === 0 ? Math.round(weights.firstWordBonus / 2) : 0)
        );
      } else if (allowFuzzy) {
        const fuzzy = isFuzzyTokenMatch(variant, pair);
        if (fuzzy.matched) {
          best = Math.max(best, Math.max(15, weights.fuzzy - Math.round(fuzzy.dist * 10)));
        }
      }
    }
  }

  return best;
}

function expandExerciseQueryTokens(rawTokens: string[]): string[] {
  const expanded: string[] = [];
  for (const token of rawTokens) {
    const phrase = EXERCISE_PHRASE_EXPANSIONS[token];
    if (phrase) {
      expanded.push(...phrase);
    } else {
      expanded.push(token);
    }
  }
  return expanded;
}

function getExerciseTokenVariants(token: string): Array<{ term: string; isAlias: boolean }> {
  const variants: Array<{ term: string; isAlias: boolean }> = [{ term: token, isAlias: false }];
  const aliases = EXERCISE_TOKEN_ALIASES[token];
  if (aliases) {
    for (const alias of aliases) {
      variants.push({ term: alias, isAlias: true });
    }
  }
  return variants;
}

function getFoodTokenVariants(token: string): Array<{ term: string; isAlias: boolean }> {
  const variants: Array<{ term: string; isAlias: boolean }> = [{ term: token, isAlias: false }];
  const aliases = FOOD_TOKEN_ALIASES[token];
  if (aliases) {
    for (const alias of aliases) {
      variants.push({ term: alias, isAlias: true });
    }
  }
  return variants;
}

const NAME_WEIGHTS = {
  exact: 145,
  firstWordBonus: 30,
  prefix: 108,
  compound: 122,
  substring: 55,
  fuzzy: 46,
};

const CATEGORY_WEIGHTS = {
  exact: 92,
  firstWordBonus: 0,
  prefix: 68,
  compound: 0,
  substring: 0,
  fuzzy: 32,
};

const SEMANTIC_WEIGHTS = {
  exact: 86,
  firstWordBonus: 0,
  prefix: 62,
  compound: 70,
  substring: 0,
  fuzzy: 30,
};

const MACHINE_WEIGHTS = {
  exact: 75,
  firstWordBonus: 0,
  prefix: 55,
  compound: 60,
  substring: 35,
  fuzzy: 26,
};

const TYPE_WEIGHTS = {
  exact: 50,
  firstWordBonus: 0,
  prefix: 38,
  compound: 45,
  substring: 0,
  fuzzy: 22,
};

const NOTES_WEIGHTS = {
  exact: 18,
  firstWordBonus: 0,
  prefix: 12,
  compound: 14,
  substring: 0,
  fuzzy: 0,
};

function scoreExerciseToken(
  token: string,
  fields: BuiltExerciseIndex,
  allowNotes: boolean
): TokenMatchResult {
  const variants = getExerciseTokenVariants(token);
  let bestScore = 0;
  let inName = false;

  for (const { term, isAlias } of variants) {
    const aliasPenalty = isAlias ? 10 : 0;

    const nameScore = matchSingleVariantInField(term, fields.name, NAME_WEIGHTS, true, !isAlias);
    if (nameScore > 0) {
      const adjusted = Math.max(1, nameScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = true;
      }
    }

    const catScore = matchSingleVariantInField(term, fields.category, CATEGORY_WEIGHTS, false, !isAlias);
    if (catScore > 0) {
      const adjusted = Math.max(1, catScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = false;
      }
    }

    const semScore = matchSingleVariantInField(term, fields.semantic, SEMANTIC_WEIGHTS, false, !isAlias);
    if (semScore > 0) {
      const adjusted = Math.max(1, semScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = false;
      }
    }

    const machineScore = matchSingleVariantInField(term, fields.machine, MACHINE_WEIGHTS, true, !isAlias);
    if (machineScore > 0) {
      const adjusted = Math.max(1, machineScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = false;
      }
    }

    const typeScore = matchSingleVariantInField(term, fields.type, TYPE_WEIGHTS, false, !isAlias);
    if (typeScore > 0) {
      const adjusted = Math.max(1, typeScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = false;
      }
    }

    if (allowNotes && !isAlias && term.length >= 3 && !NOTE_STOP_WORDS.has(term)) {
      const notesScore = matchSingleVariantInField(term, fields.notes, NOTES_WEIGHTS, false, false);
      if (notesScore > bestScore) {
        bestScore = notesScore;
        inName = false;
      }
    }
  }

  return { score: bestScore, inName };
}

/**
 * Scores how well an exercise matches a search query.
 * Returns 0 if the exercise does NOT match, or a positive relevance score (higher = better match).
 */
export function scoreExerciseMatch(ex: SearchableExercise, rawQuery: string): number {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) return 1;

  const rawTokens = tokenizeSearchText(normalizedQuery);
  if (rawTokens.length === 0) return 1;

  const queryTokens = expandExerciseQueryTokens(rawTokens);
  const fields = getExerciseIndex(ex);

  // Allow matching prose `notes` ONLY when the query includes at least one descriptive
  // cue token (not a generic muscle/equipment taxonomy word or stop-word).
  const allowNotes = queryTokens.some(
    (t) => t.length >= 3 && !NOTE_STOP_WORDS.has(t) && !EXERCISE_TAXONOMY_WORDS.has(t)
  );

  // Match all query tokens, allowing adjacent tokens to merge into a compound word
  // (e.g. "push ups" -> "pushup", "pull down" -> "pulldown", "sit ups" -> "situp").
  let totalTokenScore = 0;
  let allInName = true;
  let i = 0;

  while (i < queryTokens.length) {
    const token = queryTokens[i];
    const directMatch = scoreExerciseToken(token, fields, allowNotes);

    let mergedMatch: TokenMatchResult | null = null;
    if (i + 1 < queryTokens.length) {
      const merged = stemSearchToken(token + queryTokens[i + 1]);
      if (merged.length >= 4) {
        const candidate = scoreExerciseToken(merged, fields, allowNotes);
        if (candidate.score > 0) {
          const nextDirect = scoreExerciseToken(queryTokens[i + 1], fields, allowNotes);
          if (
            directMatch.score === 0 ||
            nextDirect.score === 0 ||
            (candidate.inName && candidate.score >= 100 && (!directMatch.inName || !nextDirect.inName))
          ) {
            mergedMatch = candidate;
          }
        }
      }
    }

    if (mergedMatch) {
      totalTokenScore += mergedMatch.score * 1.6;
      if (!mergedMatch.inName) allInName = false;
      i += 2;
      continue;
    }

    if (directMatch.score === 0) {
      return 0;
    }

    totalTokenScore += directMatch.score;
    if (!directMatch.inName) allInName = false;
    i += 1;
  }

  let score = totalTokenScore;

  // Whole-query name bonuses for crystal-clear top-result ranking
  const joinedQuery = queryTokens.join('');
  const stemmedName = fields.name.words.join(' ');
  const stemmedQuery = queryTokens.join(' ');

  if (fields.name.normalized === normalizedQuery || stemmedName === stemmedQuery) {
    score += 1000;
  } else if (fields.name.joinedFull === joinedQuery && joinedQuery.length >= 3) {
    score += 900;
  } else if (
    fields.name.normalized.startsWith(normalizedQuery) ||
    stemmedName.startsWith(stemmedQuery)
  ) {
    score += 480;
  } else if (joinedQuery.length >= 4 && fields.name.joinedFull.startsWith(joinedQuery)) {
    score += 400;
  } else if (
    fields.name.normalized.includes(` ${normalizedQuery}`) ||
    stemmedName.includes(` ${stemmedQuery}`)
  ) {
    score += 320;
  } else if (normalizedQuery.length >= 3 && fields.name.normalized.includes(normalizedQuery)) {
    score += 180;
  }

  // Category-ownership boost when a single-word query is a muscle group
  // Ensures Chest exercises outrank "Chest-Supported Machine Row" (Back) for "chest",
  // and Legs exercises outrank "Leg Raises" (Core) for "legs".
  if (queryTokens.length === 1) {
    const ownedCategories = MUSCLE_CATEGORY_OWNERS[queryTokens[0]];
    if (ownedCategories && fields.category.words.some((cw) => ownedCategories.includes(cw))) {
      score += 900;
    }
  }

  // Strong bonus when every single query term matched directly inside the exercise name
  if (allInName) {
    score += 180;
  }

  // Mild conciseness bonus so "Squats" ranks ahead of "Bulgarian Split Squat" for query "squat"
  score += Math.max(0, 32 - fields.name.words.length * 4);

  return Math.round(score);
}

export function matchesExerciseSearch(ex: SearchableExercise, rawQuery: string): boolean {
  return scoreExerciseMatch(ex, rawQuery) > 0;
}

/**
 * Filters and ranks exercises by search relevance (highest relevance first, alphabetical tie-break).
 * When query is empty, returns all exercises sorted alphabetically.
 */
export function searchExercises<T extends SearchableExercise>(items: readonly T[], rawQuery: string): T[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) {
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
  }

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = scoreExerciseMatch(item, normalized);
    if (score > 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return scored.map((entry) => entry.item);
}

function scoreFoodToken(token: string, fields: BuiltFoodIndex): TokenMatchResult {
  const variants = getFoodTokenVariants(token);
  let bestScore = 0;
  let inName = false;

  for (const { term, isAlias } of variants) {
    const aliasPenalty = isAlias ? 10 : 0;

    const nameScore = matchSingleVariantInField(term, fields.name, NAME_WEIGHTS, true, !isAlias);
    if (nameScore > 0) {
      const adjusted = Math.max(1, nameScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = true;
      }
    }

    const catScore = matchSingleVariantInField(term, fields.category, CATEGORY_WEIGHTS, false, !isAlias);
    if (catScore > 0) {
      const adjusted = Math.max(1, catScore - aliasPenalty);
      if (adjusted > bestScore) {
        bestScore = adjusted;
        inName = false;
      }
    }
  }

  return { score: bestScore, inName };
}

/**
 * Scores how well a food item matches a search query.
 * Supports multi-word out-of-order queries ("oats whey", "roti paneer"), singular/plural,
 * punctuation stripping ("Chicken & Rice" <-> "chicken rice"), regional aliases
 * ("chapati" <-> "roti", "dahi" <-> "yogurt"), compound words, and typos.
 */
export function scoreFoodMatch(food: SearchableFood, rawQuery: string): number {
  const normalizedQuery = normalizeSearchText(rawQuery);
  if (!normalizedQuery) return 1;

  const queryTokens = tokenizeSearchText(normalizedQuery);
  if (queryTokens.length === 0) return 1;

  const fields = getFoodIndex(food);

  let totalTokenScore = 0;
  let allInName = true;
  let i = 0;

  while (i < queryTokens.length) {
    const token = queryTokens[i];
    const direct = scoreFoodToken(token, fields);

    let merged: TokenMatchResult | null = null;
    if (i + 1 < queryTokens.length) {
      const joined = stemSearchToken(token + queryTokens[i + 1]);
      if (joined.length >= 4) {
        const candidate = scoreFoodToken(joined, fields);
        if (candidate.score > 0) {
          const nextDirect = scoreFoodToken(queryTokens[i + 1], fields);
          if (direct.score === 0 || nextDirect.score === 0) {
            merged = candidate;
          }
        }
      }
    }

    if (merged) {
      totalTokenScore += merged.score * 1.6;
      if (!merged.inName) allInName = false;
      i += 2;
      continue;
    }

    if (direct.score === 0) return 0;

    totalTokenScore += direct.score;
    if (!direct.inName) allInName = false;
    i += 1;
  }

  let score = totalTokenScore;
  const stemmedName = fields.name.words.join(' ');
  const stemmedQuery = queryTokens.join(' ');
  const joinedQuery = queryTokens.join('');

  if (fields.name.normalized === normalizedQuery || stemmedName === stemmedQuery) {
    score += 1000;
  } else if (fields.name.joinedFull === joinedQuery && joinedQuery.length >= 3) {
    score += 900;
  } else if (
    fields.name.normalized.startsWith(normalizedQuery) ||
    stemmedName.startsWith(stemmedQuery)
  ) {
    score += 500;
  } else if (
    fields.name.normalized.includes(` ${normalizedQuery}`) ||
    stemmedName.includes(` ${stemmedQuery}`)
  ) {
    score += 320;
  } else if (normalizedQuery.length >= 3 && fields.name.normalized.includes(normalizedQuery)) {
    score += 180;
  }

  if (allInName) {
    score += 180;
  }

  score += Math.max(0, 32 - fields.name.words.length * 4);
  return Math.round(score);
}

/**
 * Filters and ranks foods by search relevance (highest relevance first, alphabetical tie-break).
 * When query is empty, preserves the original array order.
 */
export function searchFoods<T extends SearchableFood>(items: readonly T[], rawQuery: string): T[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [...items];

  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = scoreFoodMatch(item, normalized);
    if (score > 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return scored.map((entry) => entry.item);
}

/**
 * Splits display text into safe matched/unmatched segments for highlighting
 * user query tokens (including aliases like "db" -> "Dumbbell") without innerHTML.
 */
export function getHighlightSegments(text: string, rawQuery: string): HighlightSegment[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized || !text) return [{ text, match: false }];

  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const terms = new Set<string>();
  for (const t of rawTokens) {
    terms.add(t);
    const stemmed = stemSearchToken(t);
    if (stemmed.length >= 2) terms.add(stemmed);
    const phrase = EXERCISE_PHRASE_EXPANSIONS[stemmed];
    if (phrase) phrase.forEach((p) => terms.add(p));
    const exAliases = EXERCISE_TOKEN_ALIASES[stemmed];
    if (exAliases) exAliases.forEach((a) => terms.add(a));
    const foodAliases = FOOD_TOKEN_ALIASES[stemmed];
    if (foodAliases) foodAliases.forEach((a) => terms.add(a));
  }

  const sortedTerms = Array.from(terms)
    .filter((t) => t.length >= 2 || rawTokens.length === 1)
    .sort((a, b) => b.length - a.length);

  if (sortedTerms.length === 0) return [{ text, match: false }];

  const lower = text.toLowerCase();
  const mask = new Array<boolean>(text.length).fill(false);

  for (const term of sortedTerms) {
    let idx = lower.indexOf(term);
    while (idx !== -1) {
      // Only highlight at word boundaries or for tokens >= 3 chars
      const atBoundary = idx === 0 || !/[a-z0-9]/i.test(lower[idx - 1]);
      if (atBoundary || term.length >= 3) {
        for (let k = idx; k < idx + term.length; k++) {
          mask[k] = true;
        }
      }
      idx = lower.indexOf(term, idx + 1);
    }
  }

  const segments: HighlightSegment[] = [];
  let start = 0;
  let currentMatch = mask[0];
  for (let i = 1; i <= text.length; i++) {
    if (i === text.length || mask[i] !== currentMatch) {
      segments.push({ text: text.slice(start, i), match: currentMatch });
      start = i;
      if (i < text.length) currentMatch = mask[i];
    }
  }
  return segments;
}
