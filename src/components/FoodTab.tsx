/**
 * @file src/components/FoodTab.tsx
 * Lazy-loaded Food tab for meal-grouped macro tracking, fuzzy food search, default-gram tuning, and custom foods.
 *
 * Links:
 * - Imports: src/components/DateBar.tsx, src/components/DayTransitionStage.tsx, src/components/HighlightText.tsx, src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/calculations.ts (+3 more)
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Loaded dynamically by AuthGateAndShell. Uses search.ts for fuzzy matching & HighlightText for matched spans.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Edit2, Pin, Plus, Scale, Search, Trash2, X } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { FoodEntry, FoodItem, MealType } from '../types';
import {
  calculateNutritionFromPerGram,
  formatPerGramValue,
  getFoodPerGramRates,
  parseGramsFromServing,
  searchFoods,
  sumFoodTotals,
} from '../utils/calculations';
import {
  buildFoodWithDefaultGrams,
  hasChangedDefaultGrams,
  normalizeDefaultGrams,
  resolveInitialLogGrams,
} from '../utils/foodDefaults';
import { DateBar } from './DateBar';
import { DayTransitionStage } from './DayTransitionStage';
import { HighlightText } from './HighlightText';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';
import type { DayDirection } from '../utils/dayTransition';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';

const MEALS: MealType[] = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];

interface FoodTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (d: string) => void;
}

function roundTo4(num: number): number {
  return Math.round(num * 10000) / 10000;
}

export const FoodTab: React.FC<FoodTabProps> = ({
  selectedDate,
  dateDirection = 0,
  onChangeDate,
}) => {
  const { settings, foods, foodLogs, saveFoodItem, deleteFoodItem, saveFoodDayLog } = useGymData();

  const calTarget = settings?.calorieTarget ?? 2700;
  const protTarget = settings?.proteinTarget ?? 104;
  const dayLog = foodLogs[selectedDate];
  const entries = dayLog?.entries ?? [];
  const totals = sumFoodTotals(dayLog);

  const latestEntriesRef = useRef<FoodEntry[]>(entries);
  latestEntriesRef.current = entries;

  const [activeMeal, setActiveMeal] = useState<MealType>('Lunch');
  const [query, setQuery] = useState('');

  // Log food / Edit logged entry modal
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logFood, setLogFood] = useState<FoodItem | null>(null);
  const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);
  const [logGrams, setLogGrams] = useState('');
  const [logMeal, setLogMeal] = useState<MealType>('Lunch');
  // Fallback direct edit fields only for legacy logged entries whose food has no per-1g rate
  const [legacyCalories, setLegacyCalories] = useState('');
  const [legacyProtein, setLegacyProtein] = useState('');

  // Add / edit custom food modal (calories per 1g, protein per 1g, optional fixed weight)
  const [foodFormOpen, setFoodFormOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [fName, setFName] = useState('');
  const [fCalPerGram, setFCalPerGram] = useState('');
  const [fProtPerGram, setFProtPerGram] = useState('');
  const [fDefaultGrams, setFDefaultGrams] = useState('');
  // If user clicked "Set per-1g values" while trying to log a legacy food, reopen log modal right after saving
  const [reopenLogAfterSave, setReopenLogAfterSave] = useState(false);

  useEffect(() => {
    if (!logModalOpen && !foodFormOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLogModalOpen(false);
        setFoodFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [logModalOpen, foodFormOpen]);

  const foodById = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);

  // Recent & frequent foods derived from all logged days
  const frequentFoods = useMemo(() => {
    const counts = new Map<string, { count: number; last: string }>();
    for (const log of Object.values(foodLogs)) {
      for (const e of log.entries) {
        const cur = counts.get(e.foodId) || { count: 0, last: '' };
        cur.count += 1;
        if (e.loggedAt > cur.last) cur.last = e.loggedAt;
        counts.set(e.foodId, cur);
      }
    }
    const ranked = Array.from(counts.entries())
      .sort((a, b) => b[1].count - a[1].count || b[1].last.localeCompare(a[1].last))
      .map(([id]) => foodById.get(id))
      .filter((f): f is FoodItem => Boolean(f))
      .slice(0, 6);

    if (ranked.length > 0) return ranked;
    return foods.slice(0, 6);
  }, [foodLogs, foods, foodById]);

  const foodSearchRef = useRef<HTMLInputElement>(null);
  const [highlightedFoodIdx, setHighlightedFoodIdx] = useState(0);

  const searchResults = useMemo(() => {
    return searchFoods(foods, query).slice(0, 60);
  }, [foods, query]);

  useEffect(() => {
    setHighlightedFoodIdx(0);
  }, [query]);

  const activeLogFood = useMemo(
    () => (logFood ? foodById.get(logFood.id) ?? logFood : null),
    [logFood, foodById]
  );

  const openLogModalForFood = (food: FoodItem) => {
    setEditingEntry(null);
    setLogFood(food);
    setLogGrams(resolveInitialLogGrams(food));
    setLogMeal(activeMeal);
    setLegacyCalories('');
    setLegacyProtein('');
    setLogModalOpen(true);
  };

  const openEditLoggedEntryModal = (entry: FoodEntry) => {
    const linkedFood = foodById.get(entry.foodId) ?? null;
    const baseGrams = parseGramsFromServing(entry.servingSize);
    const parsedGrams =
      baseGrams !== null ? Math.round(baseGrams * entry.quantity * 10) / 10 : null;
    const totalCal = Math.round(entry.caloriesPerServing * entry.quantity);
    const totalProt = Math.round(entry.proteinPerServing * entry.quantity * 10) / 10;

    setEditingEntry(linkedFood ? { ...entry, name: linkedFood.name } : entry);
    setLogFood(linkedFood);
    setLogGrams(parsedGrams !== null ? String(parsedGrams) : '');
    setLogMeal(entry.meal);
    setLegacyCalories(String(totalCal));
    setLegacyProtein(String(totalProt));
    setLogModalOpen(true);
  };

  const openCustomFoodModal = (
    existing?: FoodItem,
    prefillName?: string,
    returnToLog = false
  ) => {
    setEditingFood(existing ?? null);
    setFName(existing?.name ?? prefillName ?? '');
    const rates = existing ? getFoodPerGramRates(existing) : null;
    if (rates) {
      setFCalPerGram(formatPerGramValue(rates.caloriesPerGram));
      setFProtPerGram(formatPerGramValue(rates.proteinPerGram));
    } else {
      setFCalPerGram('');
      setFProtPerGram('');
    }
    setFDefaultGrams(resolveInitialLogGrams(existing));
    setReopenLogAfterSave(returnToLog);
    setLogModalOpen(false);
    setFoodFormOpen(true);
  };

  const handleSaveFoodItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim()) return;
    const id =
      editingFood?.id ||
      `food_${fName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40)}_${Date.now().toString(36)}`;

    const calPerGram = Math.min(5000, Math.max(0, roundTo4(Number(fCalPerGram) || 0)));
    const protPerGram = Math.min(500, Math.max(0, roundTo4(Number(fProtPerGram) || 0)));
    const normalizedDefault = normalizeDefaultGrams(fDefaultGrams);

    const saved: Omit<FoodItem, 'uid'> = {
      id,
      name: fName.trim(),
      servingSize: '1g',
      calories: calPerGram,
      protein: protPerGram,
      category: editingFood?.category || 'Custom',
      ...(normalizedDefault !== undefined ? { defaultGrams: normalizedDefault } : {}),
      isCustom: true,
    };
    await saveFoodItem(saved);
    setFoodFormOpen(false);

    if (reopenLogAfterSave) {
      setReopenLogAfterSave(false);
      openLogModalForFood({ ...saved, uid: editingFood?.uid || '' });
    }
  };

  const activePerGramRates = useMemo(
    () => (activeLogFood ? getFoodPerGramRates(activeLogFood) : null),
    [activeLogFood]
  );

  const parsedLogGrams = useMemo(() => {
    const val = parseFloat(logGrams);
    return Number.isFinite(val) && val > 0 ? Math.round(val * 10) / 10 : null;
  }, [logGrams]);

  const savedDefaultGrams = useMemo(
    () => normalizeDefaultGrams(activeLogFood?.defaultGrams),
    [activeLogFood]
  );

  const weightDiffersFromSaved = useMemo(
    () => hasChangedDefaultGrams(savedDefaultGrams, parsedLogGrams),
    [savedDefaultGrams, parsedLogGrams]
  );

  const handleSaveFixedWeight = async () => {
    if (!activeLogFood || parsedLogGrams === null) return;
    const updated = buildFoodWithDefaultGrams(activeLogFood, parsedLogGrams);
    await saveFoodItem(updated);
    setLogFood({ ...updated, uid: activeLogFood.uid });
  };

  const handleClearFixedWeight = async () => {
    if (!activeLogFood) return;
    const updated = buildFoodWithDefaultGrams(activeLogFood, undefined);
    await saveFoodItem(updated);
    setLogFood({ ...updated, uid: activeLogFood.uid });
  };

  const calculatedTotals = useMemo(() => {
    if (!activePerGramRates || parsedLogGrams === null) return null;
    return calculateNutritionFromPerGram({
      caloriesPerGram: activePerGramRates.caloriesPerGram,
      proteinPerGram: activePerGramRates.proteinPerGram,
      grams: parsedLogGrams,
    });
  }, [activePerGramRates, parsedLogGrams]);

  const handleConfirmLog = async (e: React.FormEvent) => {
    e.preventDefault();

    if (editingEntry) {
      const resolvedName = activeLogFood?.name ?? foodById.get(editingEntry.foodId)?.name ?? editingEntry.name;
      if (activePerGramRates && parsedLogGrams !== null && calculatedTotals) {
        const updatedEntry: FoodEntry = {
          ...editingEntry,
          name: resolvedName,
          servingSize: `${parsedLogGrams}g`,
          quantity: 1,
          caloriesPerServing: calculatedTotals.calories,
          proteinPerServing: calculatedTotals.protein,
          meal: logMeal,
        };
        const nextEntries = latestEntriesRef.current.map((en) =>
          en.id === editingEntry.id ? updatedEntry : en
        );
        latestEntriesRef.current = nextEntries;
        await saveFoodDayLog({
          date: selectedDate,
          entries: nextEntries,
        });
      } else if (!activePerGramRates) {
        const parsedCal = Math.max(0, Math.round(parseFloat(legacyCalories) || 0));
        const parsedProt = Math.max(0, Math.round((parseFloat(legacyProtein) || 0) * 10) / 10);
        const updatedEntry: FoodEntry = {
          ...editingEntry,
          name: resolvedName,
          servingSize: parsedLogGrams ? `${parsedLogGrams}g` : editingEntry.servingSize,
          quantity: 1,
          caloriesPerServing: parsedCal,
          proteinPerServing: parsedProt,
          meal: logMeal,
        };
        const nextEntries = latestEntriesRef.current.map((en) =>
          en.id === editingEntry.id ? updatedEntry : en
        );
        latestEntriesRef.current = nextEntries;
        await saveFoodDayLog({
          date: selectedDate,
          entries: nextEntries,
        });
      } else {
        return;
      }
    } else if (activeLogFood && activePerGramRates && parsedLogGrams !== null && calculatedTotals) {
      const newEntry: FoodEntry = {
        id: `fe_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        foodId: activeLogFood.id,
        name: activeLogFood.name,
        servingSize: `${parsedLogGrams}g`,
        quantity: 1,
        caloriesPerServing: calculatedTotals.calories,
        proteinPerServing: calculatedTotals.protein,
        meal: logMeal,
        loggedAt: new Date().toISOString(),
      };
      const nextEntries = [...latestEntriesRef.current, newEntry];
      latestEntriesRef.current = nextEntries;
      await saveFoodDayLog({
        date: selectedDate,
        entries: nextEntries,
      });
    } else {
      return;
    }

    setLogModalOpen(false);
    setEditingEntry(null);
    setLogFood(null);
  };

  const deleteEntry = async (entryId: string) => {
    const nextEntries = latestEntriesRef.current.filter((en) => en.id !== entryId);
    latestEntriesRef.current = nextEntries;
    await saveFoodDayLog({
      date: selectedDate,
      entries: nextEntries,
    });
  };

  const calPct = Math.min(100, Math.round((totals.calories / Math.max(1, calTarget)) * 100));
  const protPct = Math.min(100, Math.round((totals.protein / Math.max(1, protTarget)) * 100));

  return (
    <div className="space-y-6">
      <DateBar selectedDate={selectedDate} onChangeDate={onChangeDate} />

      <DayTransitionStage dateKey={selectedDate} direction={dateDirection} className="space-y-6">
      {/* Daily Totals Bar */}
      <section className="surface-card border border-[var(--border)] p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">Calories</span>
            <span className="tabular-nums">
              <strong>{totals.calories}</strong>{' '}
              <span className="text-[var(--muted)]">/ {calTarget} kcal</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
            <div
              className="h-full w-full accent-fill rounded-full origin-left transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${calPct / 100})` }}
            />
          </div>
          <div className="text-xs text-[var(--muted)] tabular-nums">
            {totals.calories <= calTarget
              ? `${calTarget - totals.calories} kcal remaining`
              : `${totals.calories - calTarget} kcal over target`}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">Protein</span>
            <span className="tabular-nums">
              <strong>{totals.protein} g</strong>{' '}
              <span className="text-[var(--muted)]">/ {protTarget} g</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
            <div
              className="h-full w-full bg-[#6B7F4E] rounded-full origin-left transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${protPct / 100})` }}
            />
          </div>
          <div className="text-xs text-[var(--muted)] tabular-nums">
            {totals.protein <= protTarget
              ? `${Math.round((protTarget - totals.protein) * 10) / 10} g remaining`
              : `${Math.round((totals.protein - protTarget) * 10) / 10} g above target`}
          </div>
        </div>
      </section>

      {/* Meal Selector + Add Custom Food */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
          {MEALS.map((m) => {
            const active = activeMeal === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setActiveMeal(m)}
                className={`relative h-9 px-3.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  active ? 'text-[var(--accent-fg)]' : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="food-meal-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    className="absolute inset-0 rounded-lg accent-fill"
                  />
                )}
                <span className="relative z-10">{m}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => openCustomFoodModal()}
          className="h-10 px-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={1.6} />
          <span>Add custom food</span>
        </button>
      </div>

      {/* Quick Log Strip */}
      {frequentFoods.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium text-[var(--muted)] px-1">
            Quick log to {activeMeal}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {frequentFoods.map((f) => {
              const rates = getFoodPerGramRates(f);
              const fixedGrams = normalizeDefaultGrams(f.defaultGrams);
              const fixedTotals =
                rates && fixedGrams !== undefined
                  ? calculateNutritionFromPerGram({
                      caloriesPerGram: rates.caloriesPerGram,
                      proteinPerGram: rates.proteinPerGram,
                      grams: fixedGrams,
                    })
                  : null;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => openLogModalForFood(f)}
                  className="text-left rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="text-xs font-medium truncate">{f.name}</div>
                    {fixedGrams !== undefined && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--accent-ink)] tabular-nums shrink-0"
                        title={`Fixed weight: ${fixedGrams}g`}
                      >
                        <Pin className="w-2.5 h-2.5" strokeWidth={2} />
                        {fixedGrams}g
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--muted)] tabular-nums truncate">
                    {fixedTotals
                      ? `${fixedTotals.calories} kcal · ${fixedTotals.protein} g protein`
                      : rates
                      ? `Per 1g: ${formatPerGramValue(rates.caloriesPerGram)} kcal · ${formatPerGramValue(rates.proteinPerGram)} g`
                      : 'Set per-1g values'}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Custom Food Library */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5 text-xs text-[var(--muted)] px-0.5">
          <Scale className="w-3.5 h-3.5" strokeWidth={1.7} />
          <span>Select a food and enter how many grams you had</span>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.6}
          />
          <input
            ref={foodSearchRef}
            type="text"
            inputMode="search"
            autoComplete="off"
            spellCheck={false}
            aria-label="Search your foods"
            placeholder="Search your foods..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                if (searchResults.length === 0) return;
                e.preventDefault();
                setHighlightedFoodIdx((prev) => (prev + 1) % searchResults.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                if (searchResults.length === 0) return;
                e.preventDefault();
                setHighlightedFoodIdx((prev) => (prev - 1 + searchResults.length) % searchResults.length);
                return;
              }
              if (e.key !== 'Enter') return;
              e.preventDefault();
              const target = searchResults[highlightedFoodIdx] ?? searchResults[0];
              if (target) {
                openLogModalForFood(target);
              } else if (query.trim()) {
                openCustomFoodModal(undefined, query.trim());
              }
            }}
            className="w-full h-11 pl-10 pr-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                foodSearchRef.current?.focus();
              }}
              aria-label="Clear food search"
              className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.8} />
            </button>
          )}
        </div>

        {query.trim() && (
          <div className="text-[11px] text-[var(--muted)] px-0.5 tabular-nums">
            {searchResults.length} {searchResults.length === 1 ? 'match' : 'matches'}
          </div>
        )}

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)] max-h-72 overflow-y-auto">
          {foods.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-medium">No foods added yet</p>
                <p className="text-xs text-[var(--muted)]">
                  Add a food with calories and protein per 1 gram — then just enter how many grams
                  you ate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCustomFoodModal()}
                className="h-10 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Add your first food</span>
              </button>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-medium">No matching food found</p>
              <button
                type="button"
                onClick={() => openCustomFoodModal(undefined, query.trim())}
                className="text-xs text-[var(--accent-ink)] underline cursor-pointer"
              >
                Add &ldquo;{query}&rdquo; as a custom food
              </button>
            </div>
          ) : (
            searchResults.map((f, idx) => {
              const rates = getFoodPerGramRates(f);
              const fixedGrams = normalizeDefaultGrams(f.defaultGrams);
              const fixedTotals =
                rates && fixedGrams !== undefined
                  ? calculateNutritionFromPerGram({
                      caloriesPerGram: rates.caloriesPerGram,
                      proteinPerGram: rates.proteinPerGram,
                      grams: fixedGrams,
                    })
                  : null;
              const isHighlighted = Boolean(query.trim()) && idx === highlightedFoodIdx;
              return (
                <div
                  key={f.id}
                  onMouseEnter={() => setHighlightedFoodIdx(idx)}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                    isHighlighted ? 'bg-[var(--bg)]' : 'hover:bg-[var(--bg)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openLogModalForFood(f)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-medium truncate">
                        <HighlightText text={f.name} query={query} />
                      </span>
                      {fixedGrams !== undefined && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent-ink)] tabular-nums shrink-0"
                          title={`Fixed weight: ${fixedGrams}g`}
                        >
                          <Pin className="w-3 h-3" strokeWidth={2} />
                          {fixedGrams}g
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--muted)] tabular-nums truncate">
                      {fixedTotals && fixedGrams !== undefined && rates
                        ? `Usual ${fixedGrams}g: ${fixedTotals.calories} kcal · ${fixedTotals.protein} g · (1g = ${formatPerGramValue(rates.caloriesPerGram)} kcal)`
                        : rates
                        ? `1g = ${formatPerGramValue(rates.caloriesPerGram)} kcal · ${formatPerGramValue(rates.proteinPerGram)} g protein`
                        : 'Edit to set calories & protein per 1g'}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openCustomFoodModal(f)}
                      aria-label={`Edit ${f.name} per-gram values`}
                      title="Edit per-1g values"
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFoodItem(f.id)}
                      aria-label={`Remove ${f.name} from saved foods`}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openLogModalForFood(f)}
                      aria-label={`Log ${f.name}`}
                      className="h-9 px-3 rounded-lg border border-[var(--border)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                    >
                      Log
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Logged Meals */}
      <section className="space-y-4">
        <h2 className="text-sm font-semibold">Logged today</h2>
        {entries.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
            Nothing logged for this date yet. Select a food above and enter how many grams you had.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MEALS.map((meal) => {
              const mealEntries = entries.filter((e) => e.meal === meal);
              if (mealEntries.length === 0) return null;
              const mealCal = Math.round(
                mealEntries.reduce((s, e) => s + e.caloriesPerServing * e.quantity, 0)
              );
              const mealProt =
                Math.round(
                  mealEntries.reduce((s, e) => s + e.proteinPerServing * e.quantity, 0) * 10
                ) / 10;

              return (
                <div
                  key={meal}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                    <h3 className="text-sm font-semibold">{meal}</h3>
                    <span className="text-xs text-[var(--muted)] tabular-nums">
                      {mealCal} kcal · {mealProt} g
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {mealEntries.map((en) => {
                      const entryCal = Math.round(en.caloriesPerServing * en.quantity);
                      const entryProt =
                        Math.round(en.proteinPerServing * en.quantity * 10) / 10;
                      const displayName = foodById.get(en.foodId)?.name ?? en.name;
                      const portionText =
                        en.quantity > 1 ? `${en.quantity} × ${en.servingSize}` : en.servingSize;
                      return (
                        <div key={en.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium truncate">{displayName}</div>
                            <div className="text-xs text-[var(--muted)] tabular-nums">
                              {portionText} · {entryCal} kcal · {entryProt} g
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditLoggedEntryModal(en)}
                              aria-label={`Edit ${displayName}`}
                              title="Edit grams"
                              className="h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium inline-flex items-center gap-1 text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteEntry(en.id)}
                              aria-label={`Delete ${displayName}`}
                              className="h-9 w-9 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </DayTransitionStage>

      {/* Grams-Only Log Modal (No calculation animations) */}
      <ModalPortal>
        <AnimatePresence>
          {logModalOpen && (activeLogFood || editingEntry) && (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={() => setLogModalOpen(false)}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                className="w-full max-w-sm"
                onClick={(e) => e.stopPropagation()}
              >
                <InteractiveTiltCard
                  as="form"
                  size="compact"
                  role="dialog"
                  aria-modal="true"
                  aria-label={
                    editingEntry
                      ? `Edit ${activeLogFood?.name ?? editingEntry.name}`
                      : `Log ${activeLogFood?.name || 'food'}`
                  }
                  onSubmit={handleConfirmLog}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl"
                >
                  <div className="relative z-10 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[var(--muted)]">
                    {editingEntry ? 'Edit logged food' : 'Log food'}
                  </div>
                  <h3 className="text-base font-semibold truncate">
                    {activeLogFood?.name ?? editingEntry?.name}
                  </h3>
                  {activePerGramRates && (
                    <p className="text-xs text-[var(--muted)] tabular-nums mt-0.5">
                      Per 1g: {formatPerGramValue(activePerGramRates.caloriesPerGram)} kcal ·{' '}
                      {formatPerGramValue(activePerGramRates.proteinPerGram)} g protein
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
                  aria-label="Close"
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>

              {/* Case 1: Food has per-1g values -> ONLY ask how many grams */}
              {activePerGramRates ? (
                <>
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="log-grams" className="block text-xs font-medium mb-1">
                        How many grams did you have?
                      </label>
                      <div className="relative">
                        <input
                          id="log-grams"
                          type="number"
                          step="any"
                          min={0.1}
                          max={10000}
                          inputMode="decimal"
                          required
                          autoFocus
                          placeholder="e.g. 100"
                          value={logGrams}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setLogGrams(e.target.value)}
                          className="w-full h-11 pl-3 pr-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted)]">
                          g
                        </span>
                      </div>

                      {activeLogFood && (
                        <div className="mt-2">
                          {savedDefaultGrams !== undefined ? (
                            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 text-[var(--text)] min-w-0">
                                <Pin
                                  className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                                  strokeWidth={1.8}
                                />
                                <span className="truncate">
                                  Fixed weight:{' '}
                                  <strong className="tabular-nums">{savedDefaultGrams}g</strong>
                                </span>
                              </span>
                              <div className="flex items-center gap-2.5 shrink-0">
                                {weightDiffersFromSaved && parsedLogGrams !== null && (
                                  <button
                                    type="button"
                                    onClick={handleSaveFixedWeight}
                                    className="font-medium text-[var(--accent-ink)] hover:underline cursor-pointer tabular-nums"
                                  >
                                    Update to {parsedLogGrams}g
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={handleClearFixedWeight}
                                  className="text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                                >
                                  Clear
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={parsedLogGrams === null}
                              onClick={handleSaveFixedWeight}
                              className="w-full h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] disabled:opacity-55 disabled:hover:border-[var(--border)] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                            >
                              <Pin
                                className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0"
                                strokeWidth={1.7}
                              />
                              <span className="tabular-nums">
                                {parsedLogGrams !== null
                                  ? `Keep ${parsedLogGrams}g as fixed weight`
                                  : 'Enter grams to save a fixed weight'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Instant static calculated summary (no animations) */}
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                      {calculatedTotals && parsedLogGrams !== null ? (
                        <div className="space-y-1.5">
                          <div className="text-[11px] text-[var(--muted)] tabular-nums">
                            For {parsedLogGrams} g:
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="text-lg font-semibold tabular-nums">
                                {calculatedTotals.calories} kcal
                              </div>
                              <div className="text-[11px] text-[var(--muted)]">Calories</div>
                            </div>
                            <div>
                              <div className="text-lg font-semibold tabular-nums text-[#6B7F4E]">
                                {calculatedTotals.protein} g
                              </div>
                              <div className="text-[11px] text-[var(--muted)]">Protein</div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--muted)]">
                          Enter grams above to see calories and protein.
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="log-meal" className="block text-xs font-medium mb-1">
                        Meal
                      </label>
                      <select
                        id="log-meal"
                        value={logMeal}
                        onChange={(e) => setLogMeal(e.target.value as MealType)}
                        className="w-full h-11 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                      >
                        {MEALS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!calculatedTotals}
                    className="w-full h-11 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium cursor-pointer disabled:opacity-50"
                  >
                    {editingEntry ? 'Save changes' : `Log to ${logMeal}`}
                  </button>
                </>
              ) : editingEntry ? (
                /* Case 2: Editing a legacy logged entry whose food no longer has per-1g rates */
                <>
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="legacy-grams" className="block text-xs font-medium mb-1">
                        Weight (g, optional)
                      </label>
                      <input
                        id="legacy-grams"
                        type="number"
                        step="any"
                        min={0}
                        max={10000}
                        inputMode="decimal"
                        placeholder="e.g. 150"
                        value={logGrams}
                        onChange={(e) => setLogGrams(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="legacy-cal" className="block text-xs font-medium mb-1">
                          Calories (kcal)
                        </label>
                        <input
                          id="legacy-cal"
                          type="number"
                          min={0}
                          max={10000}
                          required
                          value={legacyCalories}
                          onChange={(e) => setLegacyCalories(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="legacy-prot" className="block text-xs font-medium mb-1">
                          Protein (g)
                        </label>
                        <input
                          id="legacy-prot"
                          type="number"
                          step="0.1"
                          min={0}
                          max={500}
                          value={legacyProtein}
                          onChange={(e) => setLegacyProtein(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="legacy-meal" className="block text-xs font-medium mb-1">
                        Meal
                      </label>
                      <select
                        id="legacy-meal"
                        value={logMeal}
                        onChange={(e) => setLogMeal(e.target.value as MealType)}
                        className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                      >
                        {MEALS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium cursor-pointer"
                  >
                    Save changes
                  </button>
                </>
              ) : (
                /* Case 3: Legacy custom food needs its 2 per-1g values set once */
                <div className="space-y-4">
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    Set calories and protein per <strong>1 gram</strong> for{' '}
                    <strong>{activeLogFood?.name}</strong> first — then you&apos;ll only need to enter
                    how many grams you had.
                  </p>
                  <button
                    type="button"
                    onClick={() => activeLogFood && openCustomFoodModal(activeLogFood, undefined, true)}
                    className="w-full h-11 rounded-xl accent-fill text-[var(--accent-fg)] text-sm font-medium cursor-pointer"
                  >
                    Set per-1g values
                  </button>
                </div>
              )}
                  </div>
                </InteractiveTiltCard>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Add / Edit Custom Food Modal — asks ONLY for Food name + Calories per 1g + Protein per 1g */}
      <ModalPortal>
        <AnimatePresence>
          {foodFormOpen && (
            <motion.div
              {...MODAL_BACKDROP_MOTION}
              style={MODAL_BACKDROP_STYLE}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
              onClick={() => setFoodFormOpen(false)}
            >
              <motion.div
                {...MODAL_CARD_MOTION}
                style={MODAL_CARD_STYLE}
                className="w-full max-w-sm"
                onClick={(e) => e.stopPropagation()}
              >
                <InteractiveTiltCard
                  as="form"
                  size="compact"
                  role="dialog"
                  aria-modal="true"
                  aria-label={editingFood ? 'Edit food item' : 'Add custom food'}
                  onSubmit={handleSaveFoodItem}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl"
                >
                  <div className="relative z-10 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  {editingFood ? 'Edit food' : 'Add custom food'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFoodFormOpen(false)}
                  aria-label="Close"
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label htmlFor="cf-name" className="block text-xs font-medium mb-1">
                    Food name
                  </label>
                  <input
                    id="cf-name"
                    type="text"
                    required
                    autoFocus={!editingFood}
                    placeholder="e.g. Cooked Rice, Paneer, Chicken Breast"
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="cf-cal-1g" className="block text-xs font-medium mb-1">
                    Calories for 1 gram (kcal)
                  </label>
                  <input
                    id="cf-cal-1g"
                    type="number"
                    step="any"
                    min={0}
                    max={5000}
                    inputMode="decimal"
                    required
                    autoFocus={Boolean(editingFood)}
                    placeholder="e.g. 1.3"
                    value={fCalPerGram}
                    onChange={(e) => setFCalPerGram(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cf-prot-1g" className="block text-xs font-medium mb-1">
                    Protein in 1 gram (g)
                  </label>
                  <input
                    id="cf-prot-1g"
                    type="number"
                    step="any"
                    min={0}
                    max={500}
                    inputMode="decimal"
                    required
                    placeholder="e.g. 0.1"
                    value={fProtPerGram}
                    onChange={(e) => setFProtPerGram(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="cf-default-grams" className="block text-xs font-medium mb-1">
                    Fixed / usual weight (g, optional)
                  </label>
                  <div className="relative">
                    <input
                      id="cf-default-grams"
                      type="number"
                      step="any"
                      min={0.1}
                      max={10000}
                      inputMode="decimal"
                      placeholder="e.g. 40 — pre-filled when logging"
                      value={fDefaultGrams}
                      onChange={(e) => setFDefaultGrams(e.target.value)}
                      className="w-full h-10 pl-3 pr-9 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted)]">
                      g
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--muted)]">
                    Pre-fills grams every time you open this food. Leave blank if it varies.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFoodFormOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[var(--border)] text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                >
                  Save food
                </button>
              </div>
                  </div>
                </InteractiveTiltCard>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
};
