/**
 * @file src/components/NaamJapTab.tsx
 * Lazy-loaded optional Naam Jap tracker with luminous mala orb, tap/quick-add logging, Brahma Muhurat timer, and mantra picker.
 *
 * Links:
 * - Imports: src/components/BrahmaSunIcon.tsx, src/components/DateBar.tsx, src/components/DayTransitionStage.tsx, src/components/NaamSelectionModal.tsx, src/components/SacredMalaOrb.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/brahmaMuhurat.ts (+3 more)
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Loaded dynamically by AuthGateAndShell when enabled in UserSettings.naamJapEnabled.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Pause, Pencil, Play, RotateCcw, Undo2 } from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import type { BrahmaMuhuratStatus } from '../types';
import { toLocalDateKey } from '../utils/calculations';
import {
  BEADS_PER_MALA,
  MANTRA_PRESETS,
  addCompletedMalas,
  buildRecentNaamJapDays,
  computeDayProgress,
  computeNaamJapStats,
  createEmptyNaamJapDayLog,
  hasChosenMantra,
  normalizeMantra,
  normalizeTargetMalas,
  removeOneMala,
  resetDayMalas,
  sanitizeMantraInput,
} from '../utils/naamJap';
import {
  BRAHMA_DURATION_PRESETS,
  computeBrahmaMuhuratStats,
  computeBrahmaProgress,
  computeBrahmaRemainingMs,
  createIdleBrahmaTimer,
  formatBrahmaClock,
  isBrahmaMuhuratFeatureActive,
  normalizeBrahmaMuhuratMinutes,
  pauseBrahmaTimer,
  reconcileBrahmaTimer,
  resumeBrahmaTimer,
  setBrahmaMuhuratStatus,
  startBrahmaTimer,
  type BrahmaTimerSnapshot,
} from '../utils/brahmaMuhurat';
import { BrahmaSunIcon } from './BrahmaSunIcon';
import { DateBar } from './DateBar';
import { DayTransitionStage } from './DayTransitionStage';
import { NaamSelectionModal } from './NaamSelectionModal';
import { SacredMalaOrb, type TapCeremony } from './SacredMalaOrb';
import type { DayDirection } from '../utils/dayTransition';

const BRAHMA_TIMER_STORAGE_KEY = 'winterarc_brahma_timer_v1';

function loadStoredBrahmaTimer(defaultMinutes: number): BrahmaTimerSnapshot {
  try {
    const raw = window.localStorage.getItem(BRAHMA_TIMER_STORAGE_KEY);
    if (!raw) return createIdleBrahmaTimer(defaultMinutes);
    const parsed = JSON.parse(raw) as Partial<BrahmaTimerSnapshot>;
    if (
      (parsed.status === 'running' || parsed.status === 'paused' || parsed.status === 'completed') &&
      typeof parsed.durationMs === 'number' &&
      parsed.durationMs > 0
    ) {
      const snap: BrahmaTimerSnapshot = {
        status: parsed.status,
        durationMs: parsed.durationMs,
        endTimeMs: typeof parsed.endTimeMs === 'number' ? parsed.endTimeMs : null,
        pausedRemainingMs:
          typeof parsed.pausedRemainingMs === 'number' ? parsed.pausedRemainingMs : 0,
      };
      return reconcileBrahmaTimer(snap, Date.now());
    }
  } catch {
    // Ignore storage parse failures
  }
  return createIdleBrahmaTimer(defaultMinutes);
}

let sharedBrahmaAudioCtx: AudioContext | null = null;

function getOrCreateBrahmaAudioCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedBrahmaAudioCtx || sharedBrahmaAudioCtx.state === 'closed') {
      sharedBrahmaAudioCtx = new AudioCtx();
    }
    return sharedBrahmaAudioCtx;
  } catch {
    return null;
  }
}

function unlockBrahmaAudioContext(): void {
  try {
    const ctx = getOrCreateBrahmaAudioCtx();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore audio unlock errors
  }
}

function saveStoredBrahmaTimer(snap: BrahmaTimerSnapshot): void {
  try {
    if (snap.status === 'idle') {
      window.localStorage.removeItem(BRAHMA_TIMER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(BRAHMA_TIMER_STORAGE_KEY, JSON.stringify(snap));
    }
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

function playGentleBrahmaChime(): void {
  try {
    const ctx = getOrCreateBrahmaAudioCtx();
    if (!ctx) return;
    const schedule = () => {
      const now = ctx.currentTime;
      const notes = [528, 660];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.28);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.28);
        gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.28 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.28 + 1.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.28);
        osc.stop(now + idx * 0.28 + 1.35);
      });
    };
    if (ctx.state === 'suspended') {
      void ctx.resume().then(schedule).catch(() => {});
    } else {
      schedule();
    }
  } catch {
    // Ignore autoplay-blocked audio contexts
  }
}

interface NaamJapTabProps {
  selectedDate: string;
  dateDirection?: DayDirection;
  onChangeDate: (next: string) => void;
}

/** Organic drifting embers rising gently around the luminous orb (100% GPU CSS keyframes) */
const RISING_EMBERS = [
  { id: 'e1', left: '16%', top: '68%', size: 4.5, dx: '8px', dy: '-46px', dur: '5.8s', delay: '0s' },
  { id: 'e2', left: '84%', top: '62%', size: 4, dx: '-9px', dy: '-52px', dur: '6.4s', delay: '0.9s' },
  { id: 'e3', left: '24%', top: '34%', size: 3.5, dx: '6px', dy: '-38px', dur: '5.3s', delay: '2.1s' },
  { id: 'e4', left: '76%', top: '32%', size: 3.5, dx: '-7px', dy: '-42px', dur: '6.0s', delay: '1.2s' },
] as const;

export const NaamJapTab: React.FC<NaamJapTabProps> = ({
  selectedDate,
  dateDirection = 0,
  onChangeDate,
}) => {
  const { user, settings, naamJapLogs, saveNaamJapDayLog, saveSettings } = useGymData();

  const targetMalas = normalizeTargetMalas(settings?.naamJapTargetMalas);
  const hasMantra = hasChosenMantra(settings?.naamJapMantra);
  const mantra = normalizeMantra(settings?.naamJapMantra);
  const brahmaActive = isBrahmaMuhuratFeatureActive(settings);
  const defaultBrahmaMinutes = normalizeBrahmaMuhuratMinutes(settings?.brahmaMuhuratMinutes);

  const dayLog = useMemo(
    () => naamJapLogs[selectedDate] ?? createEmptyNaamJapDayLog(selectedDate, user?.uid || 'guest'),
    [naamJapLogs, selectedDate, user?.uid]
  );

  // Synchronous ref ensures rapid taps/undo never read stale closure counts before state commits
  const latestDayLogRef = useRef(dayLog);
  latestDayLogRef.current = dayLog;

  const progress = useMemo(
    () => computeDayProgress({ completedMalas: dayLog.completedMalas, currentBeads: 0 }, targetMalas),
    [dayLog.completedMalas, targetMalas]
  );

  const todayKey = toLocalDateKey();
  const stats = useMemo(
    () => computeNaamJapStats(naamJapLogs, targetMalas, todayKey),
    [naamJapLogs, targetMalas, todayKey]
  );

  const brahmaStats = useMemo(
    () => computeBrahmaMuhuratStats(naamJapLogs, todayKey),
    [naamJapLogs, todayKey]
  );

  const recentDays = useMemo(
    () => buildRecentNaamJapDays(naamJapLogs, targetMalas, todayKey, 14),
    [naamJapLogs, targetMalas, todayKey]
  );

  const [ceremonies, setCeremonies] = useState<TapCeremony[]>([]);
  const [pulseCount, setPulseCount] = useState(0);
  const nextCeremonyId = useRef(1);
  const cleanupTimers = useRef<number[]>([]);

  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(targetMalas));
  const [editingMantra, setEditingMantra] = useState(false);
  const [mantraDraft, setMantraDraft] = useState(hasMantra ? mantra : '');
  const [mantraPromptDismissed, setMantraPromptDismissed] = useState(false);
  const showFirstNaamModal = settings !== null && !hasMantra && !mantraPromptDismissed;

  // Brahma Muhurat flexible session timer (persisted across tab switches & phone lock)
  const [sessionMins, setSessionMins] = useState<number>(defaultBrahmaMinutes);
  const [brahmaTimer, setBrahmaTimer] = useState<BrahmaTimerSnapshot>(() =>
    loadStoredBrahmaTimer(defaultBrahmaMinutes)
  );
  const [timerNowMs, setTimerNowMs] = useState<number>(() => Date.now());
  const prevTimerStatusRef = useRef(brahmaTimer.status);

  useEffect(() => {
    setSessionMins(defaultBrahmaMinutes);
    setBrahmaTimer((prev) =>
      prev.status === 'idle' ? createIdleBrahmaTimer(defaultBrahmaMinutes) : prev
    );
  }, [defaultBrahmaMinutes]);

  const brahmaTimerRef = useRef(brahmaTimer);
  brahmaTimerRef.current = brahmaTimer;

  useEffect(() => {
    saveStoredBrahmaTimer(brahmaTimer);
  }, [brahmaTimer]);

  useEffect(() => {
    const flushTimer = () => {
      saveStoredBrahmaTimer(brahmaTimerRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushTimer();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushTimer);
    document.addEventListener('freeze', flushTimer);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushTimer);
      document.removeEventListener('freeze', flushTimer);
    };
  }, []);

  useEffect(() => {
    if (brahmaTimer.status === 'completed' && prevTimerStatusRef.current === 'running') {
      playGentleBrahmaChime();
    }
    prevTimerStatusRef.current = brahmaTimer.status;
  }, [brahmaTimer.status]);

  useEffect(() => {
    if (brahmaTimer.status !== 'running') return;
    let lastWholeSec = -1;
    const sync = () => {
      const now = Date.now();
      const remSec = brahmaTimer.endTimeMs !== null ? Math.ceil(Math.max(0, brahmaTimer.endTimeMs - now) / 1000) : 0;
      if (remSec === lastWholeSec && remSec > 0) return;
      lastWholeSec = remSec;
      setTimerNowMs(now);
      if (remSec <= 0) {
        setBrahmaTimer((prev) => {
          const reconciled = reconcileBrahmaTimer(prev, now);
          brahmaTimerRef.current = reconciled;
          saveStoredBrahmaTimer(reconciled);
          return reconciled;
        });
      }
    };
    sync();
    const interval = window.setInterval(sync, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    const onResume = () => sync();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [brahmaTimer.status, brahmaTimer.endTimeMs]);

  useEffect(() => {
    setGoalDraft(String(targetMalas));
  }, [targetMalas]);

  useEffect(() => {
    setMantraDraft(hasMantra ? mantra : '');
  }, [hasMantra, mantra]);

  useEffect(() => {
    return () => {
      cleanupTimers.current.forEach((id) => window.clearTimeout(id));
      cleanupTimers.current = [];
    };
  }, []);

  const persistDayLog = useCallback(
    (nextLog: typeof dayLog) => {
      saveNaamJapDayLog({
        date: nextLog.date,
        completedMalas: nextLog.completedMalas,
        currentBeads: nextLog.currentBeads,
        totalBeads: nextLog.completedMalas * BEADS_PER_MALA + nextLog.currentBeads,
        entries: nextLog.entries,
        ...(nextLog.brahmaMuhurat ? { brahmaMuhurat: nextLog.brahmaMuhurat } : {}),
      });
    },
    [saveNaamJapDayLog]
  );

  // 1 tap on the luminous orb immediately logs +1 completed mala and launches the ascending mantra ceremony
  const handleLogOneMala = useCallback(() => {
    const nextLog = addCompletedMalas(latestDayLogRef.current, 1, mantra);
    latestDayLogRef.current = nextLog;
    const id = nextCeremonyId.current++;
    const driftPattern = [0, -14, 14, -9, 11, -6];
    const driftX = driftPattern[id % driftPattern.length];
    const tilt = driftX * 0.14;

    setPulseCount((c) => c + 1);
    setCeremonies((prev) => [...prev.slice(-4), { id, mantra, driftX, tilt }]);

    const timer = window.setTimeout(() => {
      setCeremonies((prev) => prev.filter((item) => item.id !== id));
    }, 1550);
    cleanupTimers.current.push(timer);

    persistDayLog({ ...nextLog, currentBeads: 0 });
  }, [mantra, persistDayLog]);

  const handleUndoMala = () => {
    const current = latestDayLogRef.current;
    if (current.completedMalas <= 0) return;
    const nextLog = removeOneMala(current);
    latestDayLogRef.current = nextLog;
    persistDayLog({ ...nextLog, currentBeads: 0 });
  };

  const handleResetDay = () => {
    const current = latestDayLogRef.current;
    if (current.completedMalas === 0 && current.entries.length === 0) return;
    const nextLog = resetDayMalas(current);
    latestDayLogRef.current = nextLog;
    persistDayLog({ ...nextLog, currentBeads: 0 });
  };

  const handleSetBrahmaStatus = useCallback(
    (status: BrahmaMuhuratStatus | undefined) => {
      const nextLog = setBrahmaMuhuratStatus(latestDayLogRef.current, status);
      latestDayLogRef.current = nextLog;
      persistDayLog(nextLog);
    },
    [persistDayLog]
  );

  const handleStartBrahmaSession = () => {
    unlockBrahmaAudioContext();
    const now = Date.now();
    const nextSnap = startBrahmaTimer(sessionMins, now);
    brahmaTimerRef.current = nextSnap;
    saveStoredBrahmaTimer(nextSnap);
    setTimerNowMs(now);
    setBrahmaTimer(nextSnap);
    // Starting a live session on today automatically marks today as Yes so you don't tap twice
    if (selectedDate === todayKey && latestDayLogRef.current.brahmaMuhurat !== 'yes') {
      handleSetBrahmaStatus('yes');
    }
  };

  const handlePauseOrResumeBrahma = () => {
    unlockBrahmaAudioContext();
    const now = Date.now();
    setTimerNowMs(now);
    setBrahmaTimer((prev) => {
      const next =
        prev.status === 'running' ? pauseBrahmaTimer(prev, now) : resumeBrahmaTimer(prev, now);
      brahmaTimerRef.current = next;
      saveStoredBrahmaTimer(next);
      return next;
    });
  };

  const handleResetBrahmaTimer = () => {
    const next = createIdleBrahmaTimer(sessionMins);
    brahmaTimerRef.current = next;
    saveStoredBrahmaTimer(next);
    setTimerNowMs(Date.now());
    setBrahmaTimer(next);
  };

  const brahmaRemainingMs = computeBrahmaRemainingMs(brahmaTimer, timerNowMs);
  const brahmaProgress = computeBrahmaProgress(brahmaTimer, timerNowMs);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextGoal = normalizeTargetMalas(Number(goalDraft));
    setGoalDraft(String(nextGoal));
    setEditingGoal(false);
    await saveSettings({ naamJapTargetMalas: nextGoal });
  };

  const handleSaveMantra = async (nextValue: string) => {
    const clean = sanitizeMantraInput(nextValue);
    if (!clean) return;
    setMantraDraft(clean);
    setEditingMantra(false);
    setMantraPromptDismissed(true);
    await saveSettings({ naamJapMantra: clean });
  };

  // Spacebar shortcut logs +1 mala cleanly
  useEffect(() => {
    if (showFirstNaamModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        if (
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[role="dialog"]')
        ) {
          return;
        }
        if (
          target.tagName === 'BUTTON' &&
          !target.closest('nav') &&
          !target.hasAttribute('data-mala-tap')
        ) {
          return;
        }
      }
      e.preventDefault();
      handleLogOneMala();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleLogOneMala, showFirstNaamModal]);

  return (
    <div className="space-y-5">
      <DateBar selectedDate={selectedDate} onChangeDate={onChangeDate} />

      <DayTransitionStage dateKey={selectedDate} direction={dateDirection} className="space-y-5">
      {/* Minimal Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Naam Jap</h1>
          <span aria-hidden="true" className="text-[var(--muted)]">·</span>
          <button
            type="button"
            onClick={() => {
              if (!hasMantra) {
                setMantraPromptDismissed(false);
              } else {
                setEditingMantra((v) => !v);
              }
            }}
            style={{ color: 'var(--nj-ink, #A95F1D)' }}
            className="text-sm font-medium hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{hasMantra ? mantra : 'Choose your Naam'}</span>
            <Pencil className="w-3 h-3 opacity-75" strokeWidth={1.7} />
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
          {editingGoal ? (
            <form onSubmit={handleSaveGoal} className="flex items-center gap-1.5">
              <label htmlFor="nj-goal-input" className="sr-only">
                Daily mala goal
              </label>
              <input
                id="nj-goal-input"
                type="number"
                min={1}
                max={108}
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                className="w-16 h-9 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] tabular-nums"
                autoFocus
              />
              <button
                type="submit"
                aria-label="Save daily mala goal"
                style={{ backgroundColor: 'var(--nj-bar-fill, #B86A24)' }}
                className="h-9 px-2.5 rounded-lg text-white dark:text-[#141210] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Save</span>
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setEditingGoal(true)}
              className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text)] hover:border-[var(--nj-selected-border,#C2762E)] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="text-[var(--muted)]">Goal</span>
              <strong className="font-semibold">{targetMalas}</strong>
            </button>
          )}
        </div>
      </div>

      {/* Inline Mantra Customizer */}
      <AnimatePresence initial={false}>
        {editingMantra && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="surface-card border border-[var(--border)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text)]">Naam / Mantra</span>
                <button
                  type="button"
                  onClick={() => setEditingMantra(false)}
                  className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {MANTRA_PRESETS.map((preset) => {
                  const active = mantra.toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSaveMantra(preset)}
                      style={
                        active
                          ? {
                              borderColor: 'var(--nj-selected-border, #C2762E)',
                              backgroundColor: 'var(--nj-selected-bg, rgba(194,118,46,0.1))',
                              color: 'var(--nj-ink, #A95F1D)',
                            }
                          : undefined
                      }
                      className={`h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? ''
                          : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--nj-selected-border,#C2762E)]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveMantra(mantraDraft);
                }}
                className="flex items-center gap-2"
              >
                <label htmlFor="custom-mantra-input" className="sr-only">
                  Custom mantra name
                </label>
                <input
                  id="custom-mantra-input"
                  type="text"
                  maxLength={60}
                  value={mantraDraft}
                  onChange={(e) => setMantraDraft(e.target.value)}
                  placeholder="Custom Naam..."
                  className="flex-1 h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
                />
                <button
                  type="submit"
                  style={{ backgroundColor: 'var(--nj-bar-fill, #B86A24)' }}
                  className="h-10 px-4 rounded-xl text-white dark:text-[#141210] text-xs font-medium cursor-pointer shrink-0"
                >
                  Save
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Single-Screen Balanced 2-Column Sanctuary (Mala Orb + Today & 14-Day Rhythm at top) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: 60fps Hardware-Accelerated Luminous Levitating Sacred Orb */}
        <section
          aria-label="Mala counter"
          className="nj-stage-contain lg:col-span-7 surface-card border border-[var(--border)] px-6 py-8 sm:px-8 sm:py-10 flex flex-col items-center justify-between gap-6 relative overflow-hidden min-h-[480px] select-none"
        >
          {/* Breathing sacred aura (pure GPU CSS animation) */}
          <div
            aria-hidden="true"
            className="nj-aura-breathe pointer-events-none absolute inset-0"
            style={{
              background: progress.goalReached
                ? 'var(--nj-aura-goal-bg, radial-gradient(circle at 50% 47%, rgba(232,168,90,0.26) 0%, transparent 72%))'
                : 'var(--nj-aura-bg, radial-gradient(circle at 50% 47%, rgba(224,146,58,0.18) 0%, transparent 70%))',
            }}
          />

          {/* Tap Sanctuary Illumination Flare */}
          <AnimatePresence>
            {pulseCount > 0 && (
              <motion.div
                key={`flare-${pulseCount}`}
                aria-hidden="true"
                initial={{ opacity: 0.45, scale: 0.72 }}
                animate={{ opacity: 0, scale: 1.38 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'var(--nj-flare-bg, radial-gradient(circle at 50% 47%, rgba(246,201,121,0.34) 0%, transparent 66%))',
                }}
              />
            )}
          </AnimatePresence>

          {/* Rising Embers (100% GPU compositor CSS keyframes, zero JS loop overhead) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {RISING_EMBERS.map((ember) => (
              <span
                key={ember.id}
                className="nj-ember absolute rounded-full"
                style={
                  {
                    left: ember.left,
                    top: ember.top,
                    width: ember.size,
                    height: ember.size,
                    backgroundColor: 'var(--nj-ember-bg, #D98B32)',
                    '--ember-dx': ember.dx,
                    '--ember-dy': ember.dy,
                    '--ember-dur': ember.dur,
                    '--ember-delay': ember.delay,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          {/* 60fps Hardware-Accelerated Levitating Sacred Vessel Assembly */}
          <SacredMalaOrb
            variant="full"
            completedMalas={progress.completedMalas}
            targetMalas={targetMalas}
            mantra={mantra}
            goalReached={progress.goalReached}
            pulseCount={pulseCount}
            ceremonies={ceremonies}
            onTap={handleLogOneMala}
            resetKey={selectedDate}
            ariaLabel={`Log completed mala, currently ${progress.completedMalas} of ${targetMalas}`}
          />

          {/* Quiet Undo & Reset Controls */}
          <div className="flex items-center justify-center gap-2 relative z-10">
            <button
              type="button"
              disabled={progress.completedMalas === 0}
              onClick={handleUndoMala}
              className="h-9 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--nj-selected-border,#C2762E)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={progress.completedMalas === 0}
              onClick={handleResetDay}
              className="h-9 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Reset</span>
            </button>
          </div>
        </section>

        {/* Right: Clean Today Progress + Last 14 Days Rhythm */}
        <section
          aria-label="Naam Jap rhythm and summary"
          className="lg:col-span-5 surface-card border border-[var(--border)] p-5 sm:p-6 flex flex-col justify-between gap-6"
        >
          {/* Today Summary + Hairline Progress Bar */}
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {selectedDate === todayKey ? 'Today' : selectedDate}
                </div>
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-3xl font-semibold tracking-tight text-[var(--text)]">
                    {progress.completedMalas}
                  </span>
                  <span className="text-sm text-[var(--muted)]">
                    / {progress.targetMalas} {progress.targetMalas === 1 ? 'mala' : 'malas'}
                  </span>
                </div>
                <div className="text-xs text-[var(--muted)] tabular-nums">
                  {progress.goalReached ? (
                    <span className="font-medium" style={{ color: 'var(--nj-ink, #A95F1D)' }}>
                      {progress.extraMalas > 0
                        ? `Goal complete · +${progress.extraMalas} extra`
                        : 'Goal complete'}
                    </span>
                  ) : (
                    <span>{progress.remainingMalas} remaining</span>
                  )}
                </div>
              </div>
              <span
                className="text-lg font-semibold tabular-nums"
                style={{ color: 'var(--nj-ink, #A95F1D)' }}
              >
                {progress.progressPct}%
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)]/80 overflow-hidden">
              <div
                style={{
                  background:
                    'linear-gradient(90deg, var(--nj-arc-end, #C16A1D) 0%, var(--nj-arc-mid, #E3973B) 55%, var(--nj-arc-start, #F8D48B) 100%)',
                  transform: `scaleX(${progress.progressPct / 100})`,
                }}
                className="h-full w-full rounded-full origin-left transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
            </div>
          </div>

          {/* Last 14 Days Rhythm (2 crisp 7-day rows, generous touch targets) */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xs font-medium text-[var(--text)]">Last 14 days</h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                Best · {stats.bestStreak}d
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {recentDays.map((day) => {
                const isSelected = day.date === selectedDate;
                const barHeightPct =
                  day.completedMalas > 0 ? Math.max(18, Math.round(day.fillRatio * 100)) : 0;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => onChangeDate(day.date)}
                    aria-label={`${day.date}: ${day.completedMalas} malas${
                      brahmaActive && day.brahmaMuhurat === 'yes' ? ', Brahma Muhurat' : ''
                    }`}
                    aria-pressed={isSelected}
                    style={
                      isSelected
                        ? {
                            borderColor: 'var(--nj-selected-border, #C2762E)',
                            backgroundColor: 'var(--nj-selected-bg, rgba(194,118,46,0.08))',
                          }
                        : undefined
                    }
                    className={`flex flex-col items-center gap-1 py-2 px-0.5 rounded-xl border transition-colors cursor-pointer min-h-[76px] ${
                      isSelected
                        ? ''
                        : 'border-transparent hover:border-[var(--border)] hover:bg-[var(--bg)]/70'
                    }`}
                  >
                    <span className="text-[10px] font-medium text-[var(--muted)] tabular-nums leading-none">
                      {day.completedMalas > 0 ? day.completedMalas : '·'}
                    </span>
                    <div className="h-9 w-2.5 rounded-full bg-[var(--bg)] border border-[var(--border)]/70 flex items-end overflow-hidden my-0.5">
                      {barHeightPct > 0 && (
                        <div
                          style={{
                            backgroundColor: day.goalReached
                              ? 'var(--nj-bar-fill, #B86A24)'
                              : 'var(--nj-bar-soft, rgba(194,118,46,0.52))',
                            transform: `scaleY(${barHeightPct / 100})`,
                          }}
                          className="w-full h-full rounded-full origin-bottom transition-transform duration-300 ease-out"
                        />
                      )}
                    </div>
                    <span
                      style={day.isToday ? { color: 'var(--nj-ink, #A95F1D)' } : undefined}
                      className={`text-[10px] tabular-nums leading-none ${
                        day.isToday ? 'font-semibold' : 'text-[var(--muted)]'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                    {brahmaActive && (
                      <span className="h-3.5 flex items-center justify-center">
                        {day.brahmaMuhurat === 'yes' ? (
                          <BrahmaSunIcon size="xs" title="Woke up at Brahma Muhurat" />
                        ) : null}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quiet Summary Footer */}
          <div
            className={`pt-4 border-t border-[var(--border)] grid gap-3 tabular-nums ${
              brahmaActive ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
            }`}
          >
            <div>
              <div className="text-[11px] text-[var(--muted)]">Streak</div>
              <div className="mt-0.5 text-base font-semibold">{stats.currentStreak}d</div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--muted)]">Goal days</div>
              <div className="mt-0.5 text-base font-semibold">{stats.goalDaysCount}</div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--muted)]">Total</div>
              <div className="mt-0.5 text-base font-semibold">
                {stats.lifetimeMalas.toLocaleString()}
              </div>
            </div>
            {brahmaActive && (
              <div title={`Best: ${brahmaStats.bestStreak}d · Total: ${brahmaStats.totalYesDays} days`}>
                <div className="text-[11px] text-[var(--muted)]">Brahma</div>
                <div className="mt-0.5 text-base font-semibold">
                  {brahmaStats.currentStreak}d
                  <span className="ml-1 text-[11px] font-normal text-[var(--muted)]">
                    ({brahmaStats.totalYesDays})
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Optional Brahma Muhurat Check-In + Flexible Session Timer (placed last since checked once daily) */}
      {brahmaActive && (
        <section
          aria-label="Brahma Muhurat check-in and timer"
          className="surface-card border border-[var(--border)] px-4 py-3.5 sm:px-5 relative overflow-hidden"
        >
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            {/* Left: Daily Yes / Not today Check-In */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
              <div className="inline-flex items-center gap-2.5 min-w-0">
                <BrahmaSunIcon size="md" lit={dayLog.brahmaMuhurat !== 'no'} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text)]">
                    Brahma Muhurat
                  </div>
                  <div className="text-[11px] text-[var(--muted)]">
                    {dayLog.brahmaMuhurat === 'yes'
                      ? 'Woke up at Brahma Muhurat'
                      : dayLog.brahmaMuhurat === 'no'
                      ? selectedDate === todayKey
                        ? 'Missed today — tomorrow is fresh'
                        : 'Missed on this day'
                      : selectedDate === todayKey
                      ? 'Did you wake up at Brahma Muhurat today?'
                      : 'Did you wake up at Brahma Muhurat on this day?'}
                  </div>
                </div>
              </div>

              {dayLog.brahmaMuhurat === undefined ? (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetBrahmaStatus('yes')}
                    style={{ backgroundColor: 'var(--nj-bar-fill, #B86A24)' }}
                    className="h-8 px-3 rounded-lg text-white dark:text-[#141210] text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                    <span>Yes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetBrahmaStatus('no')}
                    className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
                  >
                    Not today
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 shrink-0">
                  {dayLog.brahmaMuhurat === 'yes' && (
                    <span
                      style={{ color: 'var(--nj-ink, #A95F1D)' }}
                      className="inline-flex items-center gap-1 text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                      <span>Done</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSetBrahmaStatus(undefined)}
                    className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] underline underline-offset-2 cursor-pointer"
                  >
                    Undo
                  </button>
                </div>
              )}
            </div>

            {/* Right: Flexible 30m / 45m / 60m Session Timer */}
            <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2.5 border-t border-[var(--border)] md:pt-0 md:border-t-0">
              {brahmaTimer.status === 'idle' ? (
                <>
                  <div
                    role="group"
                    aria-label="Session timer length"
                    className="inline-flex rounded-lg border border-[var(--border)] p-0.5 bg-[var(--bg)]"
                  >
                    {BRAHMA_DURATION_PRESETS.map((mins) => {
                      const active = sessionMins === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setSessionMins(mins);
                            setBrahmaTimer(createIdleBrahmaTimer(mins));
                            saveSettings({ brahmaMuhuratMinutes: mins });
                          }}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {mins}m
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={handleStartBrahmaSession}
                    className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--nj-selected-border,#C2762E)] text-xs font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors tabular-nums"
                  >
                    <Play className="w-3 h-3 fill-current" strokeWidth={1.8} />
                    <span>Start {sessionMins}m</span>
                  </button>
                </>
              ) : brahmaTimer.status === 'completed' ? (
                <div className="inline-flex items-center gap-2.5">
                  <span
                    style={{ color: 'var(--nj-ink, #A95F1D)' }}
                    className="text-xs font-semibold"
                  >
                    Session complete
                  </span>
                  <button
                    type="button"
                    onClick={handleResetBrahmaTimer}
                    className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] hover:border-[var(--nj-selected-border,#C2762E)] cursor-pointer transition-colors"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2">
                  <span
                    aria-live="off"
                    style={{ color: 'var(--nj-ink, #A95F1D)' }}
                    className="text-base font-semibold tabular-nums tracking-tight min-w-[52px]"
                  >
                    {formatBrahmaClock(brahmaRemainingMs)}
                  </span>
                  <button
                    type="button"
                    onClick={handlePauseOrResumeBrahma}
                    aria-label={brahmaTimer.status === 'running' ? 'Pause session timer' : 'Resume session timer'}
                    className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--nj-selected-border,#C2762E)] text-xs font-medium text-[var(--text)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    {brahmaTimer.status === 'running' ? (
                      <>
                        <Pause className="w-3 h-3" strokeWidth={2} />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 fill-current" strokeWidth={1.8} />
                        <span>Resume</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetBrahmaTimer}
                    aria-label="Reset session timer"
                    className="h-8 w-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)] inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Hairline session progress bar when active */}
          {brahmaTimer.status !== 'idle' && (
            <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[var(--border)]/45 overflow-hidden">
              <div
                style={{
                  backgroundColor: 'var(--nj-bar-fill, #B86A24)',
                  transform: `scaleX(${brahmaProgress})`,
                }}
                className="h-full w-full origin-left transition-transform duration-300 ease-out"
              />
            </div>
          )}
        </section>
      )}
      </DayTransitionStage>

      <NaamSelectionModal
        open={showFirstNaamModal}
        onConfirm={handleSaveMantra}
        onDismiss={() => setMantraPromptDismissed(true)}
      />
    </div>
  );
};
