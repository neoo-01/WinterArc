/**
 * @file src/utils/planParser.ts
 * Heuristic parser converting pasted plain-text workout plans into structured WorkoutExercise arrays.
 *
 * Links:
 * - Imports: src/types.ts, src/utils/weightLoading.ts
 * - Imported by: src/components/PastePlanModal.tsx
 * - Tests: src/utils/planParser.test.ts
 * - Note: Matches exercise names against user library; feeds PastePlanModal.
 * - CLEANUP (internal-only export; keep code, optional un-export): matchExerciseFromLibrary
 */
import type {
  ExerciseCategory,
  ExerciseItem,
  ExerciseType,
  WeightInputMode,
  WorkoutDrop,
  WorkoutExercise,
  WorkoutSet,
} from '../types';
import { computeTotalKgFromPerSide } from './weightLoading';

export interface ParsedPlanSet {
  weightKg: number;
  reps: number;
  loadMode?: WeightInputMode;
  perSideKg?: number;
  barWeightKg?: number;
  drops?: Array<{
    weightKg: number;
    reps: number;
    loadMode?: WeightInputMode;
    perSideKg?: number;
  }>;
}

export interface ParsedPlanExercise {
  id: string;
  rawLine: string;
  rawName: string;
  matchedExerciseId: string | null;
  matchedName: string;
  category: ExerciseCategory;
  type: ExerciseType;
  weightInputMode?: WeightInputMode;
  sets: ParsedPlanSet[];
  targetNote?: string;
  confidence: 'exact' | 'fuzzy' | 'new';
}

const DEFAULT_CATEGORY: ExerciseCategory = 'Chest';
const DEFAULT_TYPE: ExerciseType = 'Machine';
const LBS_TO_KG = 0.45359237;

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(raw: string): string[] {
  const stopWords = new Set(['the', 'with', 'on', 'of', 'and', 'a', 'an', 'for', 'to', 'machine']);
  return normalizeText(raw)
    .split(' ')
    .filter((t) => t.length > 0 && !stopWords.has(t));
}

function guessCategoryAndType(name: string): { category: ExerciseCategory; type: ExerciseType } {
  const lower = name.toLowerCase();
  let category: ExerciseCategory = DEFAULT_CATEGORY;
  if (/(squat|leg|lunge|calf|hamstring|quad|rdl|deadlift|hip thrust|glute)/.test(lower)) {
    category = 'Legs';
  } else if (/(pulldown|pull down|pullup|pull up|chin up|row|lat|back|shrug|face pull)/.test(lower)) {
    category = 'Back';
  } else if (/(shoulder|ohp|overhead|lateral|rear delt|front raise|military|arnold)/.test(lower)) {
    category = 'Shoulders';
  } else if (/(curl|bicep|hammer|preacher)/.test(lower)) {
    category = 'Biceps';
  } else if (/(tricep|pushdown|push down|skull|dip|extension|kickback)/.test(lower)) {
    category = 'Triceps';
  } else if (/(wrist|forearm|grip)/.test(lower)) {
    category = 'Forearms';
  } else if (/(plank|crunch|ab|core|leg raise|russian twist)/.test(lower)) {
    category = 'Core';
  } else if (/(treadmill|run|walk|bike|cycle|cardio|row erg|elliptical|stair)/.test(lower)) {
    category = 'Cardio';
  } else if (/(chest|bench|pec|fly|press|pushup|push up)/.test(lower)) {
    category = 'Chest';
  }

  let type: ExerciseType = DEFAULT_TYPE;
  if (/(cable|pulldown|pushdown|crossover|face pull|rope)/.test(lower)) {
    type = 'Cable';
  } else if (/(dumbbell|db|barbell|bb|kettlebell|kb|ez bar|free)/.test(lower)) {
    type = 'Free weight';
  } else if (/(bodyweight|bw|pullup|pull up|chin up|pushup|push up|plank|crunch|dip)/.test(lower)) {
    type = 'Bodyweight';
  } else if (/(machine|smith|leg press|hack|pec deck|chest press)/.test(lower)) {
    type = 'Machine';
  }

  return { category, type };
}

export function matchExerciseFromLibrary(
  rawName: string,
  library: Array<Omit<ExerciseItem, 'uid'> | ExerciseItem>
): { exercise: (Omit<ExerciseItem, 'uid'> | ExerciseItem) | null; confidence: 'exact' | 'fuzzy' | 'new' } {
  const norm = normalizeText(rawName);
  if (!norm) return { exercise: null, confidence: 'new' };

  const active = library.filter((e) => !e.hidden);
  const pool = active.length > 0 ? active : library;

  // 1. Exact normalized match
  for (const ex of pool) {
    if (normalizeText(ex.name) === norm) {
      return { exercise: ex, confidence: 'exact' };
    }
  }

  // 2. Synonym / substring / token-overlap match
  const rawTokens = tokenize(rawName);
  if (rawTokens.length === 0) return { exercise: null, confidence: 'new' };

  // Expand common gym abbreviations
  const expand = (tokens: string[]) =>
    tokens.map((t) => {
      if (t === 'db') return 'dumbbell';
      if (t === 'bb') return 'barbell';
      if (t === 'inc') return 'incline';
      if (t === 'dec') return 'decline';
      if (t === 'ext') return 'extension';
      if (t === 'lat') return 'lateral';
      if (t === 'ohp') return 'overhead';
      if (t === 'rdl') return 'romanian';
      return t;
    });

  const qTokens = new Set(expand(rawTokens));
  let bestEx: (Omit<ExerciseItem, 'uid'> | ExerciseItem) | null = null;
  let bestScore = 0;

  for (const ex of pool) {
    const exNorm = normalizeText(ex.name);
    const exTokens = expand(tokenize(ex.name));
    if (exTokens.length === 0) continue;

    let overlap = 0;
    for (const t of exTokens) {
      if (qTokens.has(t)) overlap += 1;
      else {
        // partial match for singular/plural (e.g. raises/raise, curls/curl)
        for (const qt of qTokens) {
          if (qt.length >= 4 && t.length >= 4 && (qt.startsWith(t) || t.startsWith(qt))) {
            overlap += 0.85;
            break;
          }
        }
      }
    }

    if (overlap === 0) continue;
    const precision = overlap / exTokens.length;
    const recall = overlap / qTokens.size;
    let score = (precision + recall) / 2;

    if (exNorm.includes(norm) || norm.includes(exNorm)) {
      score = Math.max(score, 0.82);
    }

    // Prefer exact normalized match when machine keyword differs only slightly
    if (score > bestScore) {
      bestScore = score;
      bestEx = ex;
    }
  }

  if (bestEx && bestScore >= 0.58) {
    return { exercise: bestEx, confidence: bestScore >= 0.92 ? 'exact' : 'fuzzy' };
  }
  return { exercise: null, confidence: 'new' };
}

function toKg(value: number, unit: 'kg' | 'lbs'): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  const converted = unit === 'lbs' ? value * LBS_TO_KG : value;
  return Math.round(converted * 100) / 100;
}

function parseWeightToken(
  token: string,
  defaultUnit: 'kg' | 'lbs'
): { weightKg: number; perSideKg?: number; isPlates: boolean; unit: 'kg' | 'lbs' } | null {
  const m = token.match(
    /(\d+(?:\.\d+)?)\s*(kg|kgs|kilo|kilos|lb|lbs|pound|pounds)?\s*(\/\s*side|per\s*side|each\s*side|a\s*side|per\s*hand|each)?/i
  );
  if (!m) return null;
  const num = parseFloat(m[1]);
  if (!Number.isFinite(num) || num < 0 || num > 1000) return null;
  const unitRaw = (m[2] || '').toLowerCase();
  const unit: 'kg' | 'lbs' = unitRaw.startsWith('lb') || unitRaw.startsWith('pound')
    ? 'lbs'
    : unitRaw.startsWith('k')
    ? 'kg'
    : defaultUnit;
  const sideText = (m[3] || '').toLowerCase();
  const isPlates = /side|each\s*side/.test(sideText);
  const kgVal = toKg(num, unit);
  if (isPlates) {
    return {
      weightKg: computeTotalKgFromPerSide(kgVal, 0),
      perSideKg: kgVal,
      isPlates: true,
      unit,
    };
  }
  return { weightKg: kgVal, isPlates: false, unit };
}

function parseRepsValue(raw: string): number {
  const rangeMatch = raw.match(/(\d+)\s*-\s*(\d+)/);
  if (rangeMatch) {
    const low = parseInt(rangeMatch[1], 10);
    const high = parseInt(rangeMatch[2], 10);
    if (Number.isFinite(low) && Number.isFinite(high)) {
      return Math.max(1, Math.min(500, low));
    }
  }
  const single = parseInt(raw, 10);
  if (Number.isFinite(single) && single > 0) return Math.min(500, single);
  return 10;
}

function buildSetFromSpec(
  weightInfo: ReturnType<typeof parseWeightToken>,
  reps: number
): ParsedPlanSet {
  if (weightInfo && weightInfo.isPlates && weightInfo.perSideKg !== undefined) {
    return {
      weightKg: weightInfo.weightKg,
      perSideKg: weightInfo.perSideKg,
      loadMode: 'plates',
      reps,
    };
  }
  return {
    weightKg: weightInfo ? weightInfo.weightKg : 0,
    reps,
  };
}

function parseSetsFromSpec(
  specText: string,
  defaultUnit: 'kg' | 'lbs'
): { sets: ParsedPlanSet[]; isPlates: boolean } {
  const cleaned = specText.replace(/×/g, 'x').trim();
  const sets: ParsedPlanSet[] = [];
  let isPlates = /\b(\/\s*side|per\s*side|each\s*side|a\s*side|plates?)\b/i.test(cleaned);

  // Pattern A: explicit comma-separated set pairs e.g. "12x50, 10x55, 8x60" or "50kg x 10, 55kg x 8"
  const pairSegments = cleaned.split(/\s*,\s*/);
  if (pairSegments.length >= 2) {
    const parsedPairs: ParsedPlanSet[] = [];
    for (const seg of pairSegments) {
      const sideFlag = /\b(\/\s*side|per\s*side|each\s*side|a\s*side)\b/i.test(seg) || isPlates;
      // Weight x reps: "50kg x 10" or "15/side x 8-10"
      const wByR = seg.match(
        /(\d+(?:\.\d+)?)\s*(kg|kgs|lbs?|\/side|per\s*side|each\s*side)?\s*x\s*(\d+(?:\s*-\s*\d+)?)/i
      );
      if (wByR) {
        const a = parseFloat(wByR[1]);
        const unitOrSide = (wByR[2] || '').trim();
        const bText = wByR[3];
        // Heuristic: if unitOrSide exists (kg/lbs/side) OR a is clearly a weight (decimal or >= 25), treat as weight x reps
        if (unitOrSide || wByR[1].includes('.') || a > parseRepsValue(bText) + 8) {
          const wInfo = parseWeightToken(
            `${wByR[1]}${unitOrSide ? ` ${unitOrSide}` : ''}${sideFlag && !/side/i.test(unitOrSide) ? '/side' : ''}`,
            defaultUnit
          );
          if (wInfo?.isPlates) isPlates = true;
          parsedPairs.push(buildSetFromSpec(wInfo, parseRepsValue(bText)));
          continue;
        }
        // Otherwise treat as reps x weight: "12 x 50" or "10 x 15/side"
        const afterX = seg.slice(seg.toLowerCase().indexOf('x') + 1).trim();
        const wInfo = parseWeightToken(
          `${afterX}${sideFlag && !/side/i.test(afterX) ? '/side' : ''}`,
          defaultUnit
        );
        if (wInfo?.isPlates) isPlates = true;
        parsedPairs.push(buildSetFromSpec(wInfo, parseRepsValue(wByR[1])));
        continue;
      }
      // Weight @ reps: "15/side @ 10"
      const wAtR = seg.match(
        /(\d+(?:\.\d+)?\s*(?:kg|kgs|lbs?)?\s*(?:\/\s*side|per\s*side|each\s*side)?)\s*(?:for|@)\s*(\d+(?:\s*-\s*\d+)?)\s*(?:reps?|s|sec)?/i
      );
      if (wAtR) {
        const wInfo = parseWeightToken(
          `${wAtR[1]}${sideFlag && !/side/i.test(wAtR[1]) ? '/side' : ''}`,
          defaultUnit
        );
        if (wInfo?.isPlates) isPlates = true;
        parsedPairs.push(buildSetFromSpec(wInfo, parseRepsValue(wAtR[2])));
      }
    }
    if (parsedPairs.length >= 2) {
      return { sets: parsedPairs, isPlates };
    }
  }

  // Pattern B: "3x8-10 @ 15kg/side" or "4 sets x 12 reps @ 40 kg" or "3x10 60kg" or "3x60s"
  const setsByReps = cleaned.match(
    /(\d+)\s*(?:sets?)?\s*x\s*(\d+(?:\s*-\s*\d+)?)\s*(?:reps?|s|sec|secs|seconds?)?/i
  );
  if (setsByReps) {
    const setCount = Math.min(12, Math.max(1, parseInt(setsByReps[1], 10) || 1));
    const reps = parseRepsValue(setsByReps[2]);
    // Search for weight after "@" or "at" or after the setsByReps match
    const afterMatch = cleaned.slice((setsByReps.index ?? 0) + setsByReps[0].length).trim();
    const weightCandidateMatch = afterMatch.match(
      /(?:@|at|with)?\s*(\d+(?:\.\d+)?\s*(?:kg|kgs|lbs?)?\s*(?:\/\s*side|per\s*side|each\s*side|a\s*side)?)/i
    );
    let wInfo: ReturnType<typeof parseWeightToken> = null;
    if (weightCandidateMatch && /\d/.test(weightCandidateMatch[1])) {
      const rawCandidate = weightCandidateMatch[1].trim();
      wInfo = parseWeightToken(
        `${rawCandidate}${isPlates && !/side/i.test(rawCandidate) ? '/side' : ''}`,
        defaultUnit
      );
      if (wInfo?.isPlates) isPlates = true;
    }
    for (let i = 0; i < setCount; i++) {
      sets.push(buildSetFromSpec(wInfo, reps));
    }
    return { sets, isPlates };
  }

  // Pattern C: "1x12 @ 40kg" already caught above; try "60s" or single weight "@ 20kg"
  const timedOnly = cleaned.match(/(\d+)\s*(?:s|sec|secs|seconds)\b/i);
  if (timedOnly) {
    const secs = Math.min(3600, Math.max(5, parseInt(timedOnly[1], 10) || 60));
    sets.push({ weightKg: 0, reps: secs });
    return { sets, isPlates };
  }

  const singleWeight = parseWeightToken(cleaned, defaultUnit);
  if (singleWeight) {
    if (singleWeight.isPlates) isPlates = true;
    sets.push(buildSetFromSpec(singleWeight, 10));
    return { sets, isPlates };
  }

  return { sets: [{ weightKg: 0, reps: 10 }], isPlates };
}

function splitExerciseNameAndSpec(line: string): {
  namePart: string;
  specPart: string;
  notePart: string;
} {
  // Strip markdown bullets, numbering, bold markers
  let working = line
    .trim()
    .replace(/^(?:[-*•]+|\d+[.)])\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .trim();

  // Extract trailing note after em-dash/en-dash/" - " / parenthetical tip / "note:"
  let notePart = '';
  const noteSepMatch = working.match(/\s+(?:—|–|-\s+(?=[a-zA-Z])|\|\s*|\/\/\s*)(.+)$/);
  if (noteSepMatch && noteSepMatch.index !== undefined) {
    const afterSep = noteSepMatch[1].trim();
    // Only treat as coaching note if it doesn't start directly with a set spec like "3x10"
    if (!/^\d+\s*(?:sets?)?\s*[x×]\s*\d+/i.test(afterSep) && !/^\d+(?:\.\d+)?\s*(?:kg|lb)/i.test(afterSep)) {
      notePart = afterSep;
      working = working.slice(0, noteSepMatch.index).trim();
    }
  }

  // Split name from spec at ":" first
  const colonIdx = working.indexOf(':');
  if (colonIdx > 1) {
    const left = working.slice(0, colonIdx).trim();
    const right = working.slice(colonIdx + 1).trim();
    if (/\d/.test(right)) {
      return { namePart: left, specPart: right, notePart };
    }
  }

  // Otherwise split at the first numeric set spec ("3x8", "4 sets", "12x50", "@ 15")
  const specStart = working.search(
    /\s+(?:[-–—]\s*)?(?:\d+\s*(?:sets?)?\s*[x×]\s*\d|\d+(?:\.\d+)?\s*(?:kg|lbs?)\b|@\s*\d)/i
  );
  if (specStart > 1) {
    return {
      namePart: working.slice(0, specStart).replace(/[:\-–—]+$/, '').trim(),
      specPart: working.slice(specStart).replace(/^[\s\-–—:]+/, '').trim(),
      notePart,
    };
  }

  return { namePart: working.replace(/[:\-–—]+$/, '').trim(), specPart: '', notePart };
}

function isIgnoredHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(warm[\s-]?up|cool[\s-]?down|notes?|tips?|summary|next session|target|plan|day\s*\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|push|pull|legs|upper|lower|chest|back)\b.*:?$/i.test(trimmed) && !/\d\s*[x×]\s*\d/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function parseWorkoutPlanText(
  rawText: string,
  library: Array<Omit<ExerciseItem, 'uid'> | ExerciseItem>,
  defaultUnit: 'kg' | 'lbs' = 'kg'
): ParsedPlanExercise[] {
  if (!rawText || !rawText.trim()) return [];
  const lines = rawText.split(/\r?\n/);
  const results: ParsedPlanExercise[] = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine || isIgnoredHeadingLine(rawLine)) continue;

    // Attach standalone follow-up coaching note lines to the previous exercise
    if (
      results.length > 0 &&
      (/^(?:note|tip|cue|focus|aim|goal|target|rest|tempo)\s*:/i.test(rawLine) ||
        (/^(?:aim\s+for|focus\s+on|keep\s+the|keep\s+your|control\s+the|pause\s+at|try\s+to|slow\s+eccentric|rest\s+\d)/i.test(
          rawLine
        ) &&
          !/\d+\s*[x×]\s*\d+/i.test(rawLine)))
    ) {
      const prev = results[results.length - 1];
      prev.targetNote = prev.targetNote ? `${prev.targetNote} · ${rawLine}` : rawLine;
      continue;
    }

    const { namePart, specPart, notePart } = splitExerciseNameAndSpec(rawLine);
    if (!namePart || namePart.length < 2) continue;

    // Skip lines that look purely like prose sentences without any set spec or library match
    const match = matchExerciseFromLibrary(namePart, library);
    if (!specPart && !match.exercise && namePart.split(/\s+/).length > 5) {
      continue;
    }

    const { sets, isPlates } = specPart
      ? parseSetsFromSpec(specPart, defaultUnit)
      : { sets: [{ weightKg: 0, reps: 10 }], isPlates: false };

    const guessed = guessCategoryAndType(namePart);
    const hasDropKeyword = /\bdrop\s*set\b/i.test(rawLine);
    const cleanNote = [
      notePart,
      specPart ? specPart.replace(/×/g, 'x') : '',
      hasDropKeyword ? 'Drop set' : '',
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 260);

    results.push({
      id: `plan_${i}_${Math.random().toString(36).slice(2, 6)}`,
      rawLine,
      rawName: namePart,
      matchedExerciseId: match.exercise?.id ?? null,
      matchedName: match.exercise?.name ?? namePart,
      category: match.exercise?.category ?? guessed.category,
      type: match.exercise?.type ?? guessed.type,
      ...(isPlates ? { weightInputMode: 'plates' as const } : {}),
      sets: sets.length > 0 ? sets : [{ weightKg: 0, reps: 10 }],
      ...(cleanNote ? { targetNote: cleanNote } : {}),
      confidence: match.confidence,
    });
  }

  return results;
}

export function buildWorkoutExercisesFromParsedPlan(
  parsed: ParsedPlanExercise[],
  library: Array<Omit<ExerciseItem, 'uid'> | ExerciseItem>
): WorkoutExercise[] {
  const byId = new Map<string, Omit<ExerciseItem, 'uid'> | ExerciseItem>();
  for (const ex of library) byId.set(ex.id, ex);

  const stamp = Date.now().toString(36);
  return parsed.map((item, exIdx) => {
    const matched = item.matchedExerciseId ? byId.get(item.matchedExerciseId) : undefined;
    const isPlates = item.weightInputMode === 'plates';
    const isBodyweight = (matched?.type ?? item.type) === 'Bodyweight';
    const sets: WorkoutSet[] = item.sets.map((s, setIdx) => {
      const drops: WorkoutDrop[] | undefined =
        Array.isArray(s.drops) && s.drops.length > 0
          ? s.drops.map((d, dIdx) => ({
              id: `d_${stamp}_${exIdx}_${setIdx}_${dIdx}`,
              weightType: isBodyweight && d.weightKg === 0 ? 'bodyweight' : 'weight',
              weightKg: d.weightKg,
              reps: d.reps,
              ...(d.loadMode ? { loadMode: d.loadMode } : {}),
              ...(d.perSideKg !== undefined ? { perSideKg: d.perSideKg } : {}),
            }))
          : undefined;
      return {
        id: `s_${stamp}_${exIdx}_${setIdx}_${Math.random().toString(36).slice(2, 5)}`,
        weightType: isBodyweight && s.weightKg === 0 ? 'bodyweight' : 'weight',
        weightKg: s.weightKg,
        reps: s.reps,
        ...(s.loadMode ? { loadMode: s.loadMode } : isPlates && !isBodyweight ? { loadMode: 'plates' as const } : {}),
        ...(s.perSideKg !== undefined ? { perSideKg: s.perSideKg } : {}),
        ...(s.barWeightKg !== undefined && s.barWeightKg > 0 ? { barWeightKg: s.barWeightKg } : {}),
        ...(drops ? { drops } : {}),
      };
    });

    const slugId =
      matched?.id ||
      `plan_${item.matchedName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || exIdx}`;

    return {
      exerciseId: slugId,
      name: matched?.name ?? item.matchedName,
      category: matched?.category ?? item.category,
      type: matched?.type ?? item.type,
      ...(matched?.imageUrl ? { imageUrl: matched.imageUrl } : {}),
      ...(item.targetNote ? { targetNote: item.targetNote } : {}),
      ...(isPlates && !isBodyweight ? { weightInputMode: 'plates' as const } : {}),
      sets: sets.length > 0 ? sets : [{ id: `s_${stamp}_${exIdx}_0`, weightType: isBodyweight ? 'bodyweight' : 'weight', weightKg: 0, reps: 10 }],
    };
  });
}
