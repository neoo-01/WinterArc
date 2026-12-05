import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { MODAL_CARD_STYLE, POPOVER_MOTION } from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import {
  Check,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_REST_SECONDS,
  REST_PRESET_SECONDS,
  type RestTimerSnapshot,
  adjustRestTimerState,
  clampRestSeconds,
  computeRemainingMs,
  computeRestProgress,
  formatPresetLabel,
  formatRestClock,
  parseStoredRestTimerSnapshot,
  pauseRestTimerState,
  resumeRestTimerState,
  serializeRestTimerSnapshot,
  startRestTimerState,
} from '../utils/restTimer';

const PREFS_KEY = 'winterarc_rest_timer_prefs_v1';
const ACTIVE_STATE_KEY = 'winterarc_rest_timer_active_v1';

function readStoredActiveState(): { snapshot: RestTimerSnapshot; completed: boolean } | null {
  try {
    return parseStoredRestTimerSnapshot(localStorage.getItem(ACTIVE_STATE_KEY), Date.now());
  } catch {
    return null;
  }
}

function writeStoredActiveState(snapshot: RestTimerSnapshot | null) {
  try {
    const serialized = serializeRestTimerSnapshot(snapshot, Date.now());
    if (serialized === null) {
      localStorage.removeItem(ACTIVE_STATE_KEY);
    } else {
      localStorage.setItem(ACTIVE_STATE_KEY, serialized);
    }
  } catch {
    // Ignore storage errors
  }
}

interface StoredRestPrefs {
  defaultSeconds: number;
  autoStart: boolean;
  soundEnabled: boolean;
}

function readStoredPrefs(): StoredRestPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        defaultSeconds: DEFAULT_REST_SECONDS,
        autoStart: true,
        soundEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredRestPrefs>;
    return {
      defaultSeconds: clampRestSeconds(parsed.defaultSeconds ?? DEFAULT_REST_SECONDS),
      autoStart: parsed.autoStart !== false,
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return {
      defaultSeconds: DEFAULT_REST_SECONDS,
      autoStart: true,
      soundEnabled: true,
    };
  }
}

function writeStoredPrefs(prefs: StoredRestPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** Unlock AudioContext inside a direct user gesture so completion chime plays reliably on mobile & desktop */
function unlockRestAudioContext() {
  try {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // Audio unavailable
  }
}

function playRestCompleteChime() {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const scheduleNotes = () => {
      const now = ctx.currentTime;
      const playTone = (freq: number, startOffset: number, duration: number, peakGain: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      // Gentle, crisp two-note interval chime (A5 -> E6)
      playTone(880, 0, 0.22, 0.12);
      playTone(1318.5, 0.14, 0.32, 0.14);
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(scheduleNotes)
        .catch(() => {});
    } else {
      scheduleNotes();
    }
  } catch {
    // Audio playback unavailable
  }
}

export interface RestTimerTrigger {
  id: number;
  mode: 'auto' | 'manual';
  seconds?: number;
}

interface WorkoutRestTimerProps {
  trigger: RestTimerTrigger | null;
}

export const WorkoutRestTimer: React.FC<WorkoutRestTimerProps> = ({ trigger }) => {
  const [prefs, setPrefs] = useState<StoredRestPrefs>(() => readStoredPrefs());
  const initialRestoredRef = useRef<{ snapshot: RestTimerSnapshot; completed: boolean } | null | undefined>(undefined);
  if (initialRestoredRef.current === undefined) {
    initialRestoredRef.current = readStoredActiveState();
  }
  const [snapshot, setSnapshot] = useState<RestTimerSnapshot | null>(
    () => initialRestoredRef.current?.snapshot ?? null
  );
  const [completed, setCompleted] = useState<boolean>(
    () => initialRestoredRef.current?.completed ?? false
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isBarVisible, setIsBarVisible] = useState(true);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [dockSlot, setDockSlot] = useState<HTMLElement | null>(null);

  const barRef = useRef<HTMLDivElement | null>(null);
  const dockWrapRef = useRef<HTMLDivElement | null>(null);
  const completedHandledRef = useRef(Boolean(initialRestoredRef.current?.completed));
  const lastTriggerIdRef = useRef<number>(trigger?.id ?? 0);
  const snapshotRef = useRef<RestTimerSnapshot | null>(snapshot);
  snapshotRef.current = snapshot;

  // Persist active/paused/completed countdown so switching tabs or backgrounding never loses rest progress
  useEffect(() => {
    writeStoredActiveState(snapshot);
  }, [snapshot]);

  // Immediately flush timer state when page backgrounds, freezes, or enters bfcache
  useEffect(() => {
    const flushNow = () => {
      writeStoredActiveState(snapshotRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('freeze', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('freeze', flushNow);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    const resolveSlot = () => {
      const slot = document.getElementById('floating-dock-top-slot');
      if (slot) {
        setDockSlot(slot);
      } else {
        rafId = window.requestAnimationFrame(() => {
          setDockSlot(document.getElementById('floating-dock-top-slot'));
        });
      }
    };
    resolveSlot();
    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    if (!quickMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dockWrapRef.current && !dockWrapRef.current.contains(e.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [quickMenuOpen]);

  const updatePrefs = useCallback((patch: Partial<StoredRestPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeStoredPrefs(next);
      return next;
    });
  }, []);

  const startTimer = useCallback(
    (seconds: number, rememberDefault = true) => {
      unlockRestAudioContext();
      const clamped = clampRestSeconds(seconds);
      if (rememberDefault) {
        updatePrefs({ defaultSeconds: clamped });
      }
      const now = Date.now();
      const nextSnap = startRestTimerState(clamped, now);
      completedHandledRef.current = false;
      snapshotRef.current = nextSnap;
      writeStoredActiveState(nextSnap);
      setCompleted(false);
      setNowMs(now);
      setSnapshot(nextSnap);
    },
    [updatePrefs]
  );

  // React to external triggers from WorkoutTab (set added / Enter on reps / per-set Rest button)
  useEffect(() => {
    if (!trigger || trigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = trigger.id;
    if (trigger.mode === 'auto' && !prefs.autoStart) return;
    startTimer(trigger.seconds ?? prefs.defaultSeconds, trigger.seconds !== undefined);
  }, [trigger, prefs.autoStart, prefs.defaultSeconds, startTimer]);

  // Observe whether the inline rest bar is visible in viewport so we show the floating pill only when scrolled away
  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsBarVisible(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Tick smoothly aligned to whole-second changes; timestamp math guarantees zero drift when backgrounded
  useEffect(() => {
    if (!snapshot?.running) return;
    let lastWholeSec = -1;
    const tick = () => {
      const now = Date.now();
      const rem = computeRemainingMs(snapshot, now);
      const wholeSec = Math.ceil(rem / 1000);
      if (wholeSec === lastWholeSec && rem > 0) return;
      lastWholeSec = wholeSec;
      setNowMs(now);
      if (rem <= 0 && !completedHandledRef.current) {
        completedHandledRef.current = true;
        setCompleted(true);
        setSnapshot((prev) =>
          prev
            ? { ...prev, running: false, endTimeMs: null, pausedRemainingMs: 0 }
            : prev
        );
        if (prefs.soundEnabled) {
          playRestCompleteChime();
        }
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate([140, 80, 140]);
          } catch {
            // Ignore vibration restrictions
          }
        }
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    const onResume = () => tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [snapshot, prefs.soundEnabled]);

  const handleTogglePause = () => {
    if (!snapshot) return;
    unlockRestAudioContext();
    const now = Date.now();
    setNowMs(now);
    if (snapshot.running) {
      const next = pauseRestTimerState(snapshot, now);
      snapshotRef.current = next;
      writeStoredActiveState(next);
      setSnapshot(next);
    } else if (snapshot.pausedRemainingMs > 0) {
      const next = resumeRestTimerState(snapshot, now);
      snapshotRef.current = next;
      writeStoredActiveState(next);
      setSnapshot(next);
    }
  };

  const handleAdjust = (deltaSeconds: number) => {
    if (!snapshot) return;
    unlockRestAudioContext();
    const now = Date.now();
    setNowMs(now);
    const next = adjustRestTimerState(snapshot, deltaSeconds, now);
    if (computeRemainingMs(next, now) > 0) {
      completedHandledRef.current = false;
      setCompleted(false);
    } else {
      completedHandledRef.current = true;
      setCompleted(true);
    }
    snapshotRef.current = next;
    writeStoredActiveState(next);
    setSnapshot(next);
  };

  const handleReset = () => {
    startTimer(prefs.defaultSeconds, false);
  };

  const handleDismiss = () => {
    completedHandledRef.current = false;
    snapshotRef.current = null;
    writeStoredActiveState(null);
    setCompleted(false);
    setSnapshot(null);
    setQuickMenuOpen(false);
  };

  const handleFloatingFabClick = () => {
    if (!snapshot) {
      startTimer(prefs.defaultSeconds, false);
      return;
    }
    setQuickMenuOpen((prev) => !prev);
  };

  const remainingMs = snapshot ? computeRemainingMs(snapshot, nowMs) : 0;
  const remainingSec = remainingMs / 1000;
  const progressPct = snapshot
    ? Math.round(computeRestProgress(remainingMs, snapshot.totalDurationMs) * 100)
    : 0;
  const isActive = snapshot !== null;
  const showFloatingPill = isActive && !isBarVisible && !quickMenuOpen;

  const floatingQuickButton = (
    <div ref={dockWrapRef} className="relative flex flex-col items-end">
      <AnimatePresence>
        {quickMenuOpen && isActive && (
          <motion.div
            {...POPOVER_MOTION}
            style={MODAL_CARD_STYLE}
            className="mb-2 w-56"
          >
            <InteractiveTiltCard
              size="compact"
              role="dialog"
              aria-label="Quick rest timer controls"
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-lg p-3"
            >
              <div className="relative z-10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span
                  className={`text-lg font-semibold leading-none ${
                    completed ? 'text-[#6B7F4E]' : 'text-[var(--text)]'
                  }`}
                >
                  {completed ? '0:00' : formatRestClock(remainingSec)}
                </span>
                <span className="text-[11px] text-[var(--muted)]">
                  {completed ? 'Done' : snapshot.running ? 'Resting' : 'Paused'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQuickMenuOpen(false)}
                aria-label="Close quick timer controls"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {REST_PRESET_SECONDS.map((sec) => {
                const isDefault = prefs.defaultSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      startTimer(sec, true);
                      setQuickMenuOpen(false);
                    }}
                    className={`h-7 rounded-lg border text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
                      isDefault
                        ? 'border-[var(--accent-ink)] bg-[var(--bg)] text-[var(--text)]'
                        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]'
                    }`}
                  >
                    {formatPresetLabel(sec)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              {!completed ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleAdjust(-15)}
                    className="h-8 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium tabular-nums text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjust(15)}
                    className="h-8 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium tabular-nums text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    aria-label={snapshot.running ? 'Pause rest timer' : 'Resume rest timer'}
                    className="h-8 w-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer shrink-0"
                  >
                    {snapshot.running ? (
                      <Pause className="w-3.5 h-3.5" strokeWidth={1.8} />
                    ) : (
                      <Play className="w-3.5 h-3.5" strokeWidth={1.8} />
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    handleReset();
                    setQuickMenuOpen(false);
                  }}
                  className="h-8 flex-1 rounded-lg accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                  <span>Restart</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Stop rest timer"
                title="Stop timer"
                className="h-8 px-2.5 rounded-lg border border-[#B5523B]/35 bg-[var(--bg)] text-[11px] font-medium text-[#B5523B] hover:bg-[#B5523B]/10 cursor-pointer shrink-0"
              >
                Stop
              </button>
            </div>
              </div>
            </InteractiveTiltCard>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        data-floating-rest-trigger="true"
        whileTap={{ scale: 0.92 }}
        onClick={handleFloatingFabClick}
        aria-label={
          isActive
            ? completed
              ? 'Rest timer finished — open quick controls'
              : `Rest timer ${formatRestClock(remainingSec)} — open quick controls`
            : `Start rest timer (${formatPresetLabel(prefs.defaultSeconds)})`
        }
        aria-expanded={isActive ? quickMenuOpen : undefined}
        title={
          isActive
            ? 'Rest timer controls'
            : `Start ${formatPresetLabel(prefs.defaultSeconds)} rest timer`
        }
        className={`relative h-11 w-11 md:h-10 md:w-10 rounded-2xl border shadow-sm flex items-center justify-center cursor-pointer transition-colors ${
          completed
            ? 'border-[#6B7F4E] bg-[#6B7F4E] text-white'
            : isActive
            ? 'border-transparent accent-fill text-[var(--accent-fg)]'
            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--bg)] hover:border-[var(--accent-ink)] hover:text-[var(--accent-ink)]'
        }`}
      >
        {isActive && !completed && (
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
          >
            <circle
              cx="20"
              cy="20"
              r="16.5"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeWidth="2"
            />
            <circle
              cx="20"
              cy="20"
              r="16.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={103.67}
              strokeDashoffset={103.67 * (progressPct / 100)}
              className="transition-[stroke-dashoffset] duration-300 ease-linear"
            />
          </svg>
        )}
        {completed ? (
          <Check className="w-4 h-4 relative z-10" strokeWidth={2.2} />
        ) : (
          <Timer className="w-4 h-4 relative z-10" strokeWidth={1.85} />
        )}
      </motion.button>
    </div>
  );

  return (
    <>
      <div
        ref={barRef}
        data-rest-timer="true"
        className={`surface-card border px-4 py-3 space-y-2.5 transition-colors ${
          completed
            ? 'border-[#6B7F4E] bg-[#6B7F4E]/8'
            : isActive
            ? 'border-[var(--accent-ink)]'
            : 'border-[var(--border)]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Timer Icon + Status / Live Countdown */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                completed
                  ? 'bg-[#6B7F4E]/15 text-[#6B7F4E]'
                  : isActive
                  ? 'accent-fill text-[var(--accent-fg)]'
                  : 'bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)]'
              }`}
            >
              {completed ? (
                <Check className="w-4 h-4" strokeWidth={2} />
              ) : (
                <Timer className="w-4 h-4" strokeWidth={1.7} />
              )}
            </div>

            {isActive ? (
              <div className="flex items-baseline gap-2.5 tabular-nums">
                <span
                  data-rest-clock="true"
                  className={`text-xl font-semibold tracking-tight leading-none ${
                    completed ? 'text-[#6B7F4E]' : 'text-[var(--text)]'
                  }`}
                >
                  {completed ? '0:00' : formatRestClock(remainingSec)}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {completed
                    ? 'Rest done · ready for next set'
                    : snapshot.running
                    ? 'Resting'
                    : 'Paused'}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--text)]">Rest timer</span>
                <div className="flex items-center gap-1">
                  {REST_PRESET_SECONDS.map((sec) => {
                    const isDefault = prefs.defaultSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        data-rest-preset={sec}
                        onClick={() => startTimer(sec, true)}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
                          isDefault
                            ? 'border-[var(--accent-ink)] bg-[var(--bg)] text-[var(--text)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--accent-ink)]'
                        }`}
                      >
                        {formatPresetLabel(sec)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right: Active controls OR Auto-start & Sound toggles */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {isActive ? (
              <>
                {!completed && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAdjust(-15)}
                      aria-label="Subtract 15 seconds"
                      className="h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium tabular-nums text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      -15s
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjust(15)}
                      aria-label="Add 15 seconds"
                      className="h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium tabular-nums text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      +15s
                    </button>
                    <button
                      type="button"
                      onClick={handleTogglePause}
                      aria-label={snapshot.running ? 'Pause rest timer' : 'Resume rest timer'}
                      className="h-8 w-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] hover:border-[var(--accent-ink)] cursor-pointer"
                    >
                      {snapshot.running ? (
                        <Pause className="w-3.5 h-3.5" strokeWidth={1.8} />
                      ) : (
                        <Play className="w-3.5 h-3.5" strokeWidth={1.8} />
                      )}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Restart rest timer"
                  title="Restart"
                  className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                  <span>{completed ? 'Again' : 'Reset'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss rest timer"
                  title="Dismiss"
                  className="h-8 w-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.7} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.autoStart}
                  onClick={() => updatePrefs({ autoStart: !prefs.autoStart })}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    prefs.autoStart
                      ? 'border-[var(--accent-ink)] bg-[var(--bg)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      prefs.autoStart ? 'bg-[var(--accent-ink)]' : 'bg-[var(--muted)]/50'
                    }`}
                  />
                  <span>Auto</span>
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
                  aria-label={prefs.soundEnabled ? 'Mute rest chime' : 'Enable rest chime'}
                  title={prefs.soundEnabled ? 'Chime on' : 'Chime muted'}
                  className="h-7 w-7 rounded-lg border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {prefs.soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" strokeWidth={1.7} />
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Hairline countdown progress bar while active */}
        {isActive && (
          <div className="space-y-2">
            <div className="h-1.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)]/70 overflow-hidden">
              <div
                style={{ transform: `scaleX(${(completed ? 100 : progressPct) / 100})` }}
                className={`h-full w-full rounded-full origin-left transition-transform duration-200 ease-linear ${
                  completed ? 'bg-[#6B7F4E]' : 'accent-fill'
                }`}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
              <div className="flex items-center gap-1">
                {REST_PRESET_SECONDS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => startTimer(sec, true)}
                    className={`h-6 px-2 rounded-md border text-[10px] font-medium tabular-nums cursor-pointer transition-colors ${
                      prefs.defaultSeconds === sec
                        ? 'border-[var(--accent-ink)] text-[var(--text)] bg-[var(--bg)]'
                        : 'border-transparent hover:border-[var(--border)] hover:text-[var(--text)]'
                    }`}
                  >
                    {formatPresetLabel(sec)}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updatePrefs({ autoStart: !prefs.autoStart })}
                  className="hover:text-[var(--text)] cursor-pointer"
                >
                  Auto: {prefs.autoStart ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
                  aria-label={prefs.soundEnabled ? 'Mute rest chime' : 'Enable rest chime'}
                  className="hover:text-[var(--text)] cursor-pointer inline-flex items-center"
                >
                  {prefs.soundEnabled ? (
                    <Volume2 className="w-3 h-3" strokeWidth={1.7} />
                  ) : (
                    <VolumeX className="w-3 h-3" strokeWidth={1.7} />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Compact Countdown Pill portaled to document.body so ancestor transitions never clip or offset it */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showFloatingPill && (
              <motion.div
                key="floating-rest-pill-bar"
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.96 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none fixed inset-x-0 md:pl-60 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-[44] flex justify-center px-4"
              >
                <div
                  role="status"
                  aria-label="Active rest timer"
                  className={`pointer-events-auto rounded-full border px-3.5 py-2 shadow-lg flex items-center gap-2.5 bg-[var(--surface)] ${
                    completed ? 'border-[#6B7F4E]' : 'border-[var(--accent-ink)]'
                  }`}
                >
                  <Timer
                    className={`w-3.5 h-3.5 shrink-0 ${
                      completed ? 'text-[#6B7F4E]' : 'text-[var(--accent-ink)]'
                    }`}
                    strokeWidth={1.8}
                  />
                  <span
                    data-floating-rest-clock="true"
                    className={`text-sm font-semibold tabular-nums ${
                      completed ? 'text-[#6B7F4E]' : 'text-[var(--text)]'
                    }`}
                  >
                    {completed ? 'Rest done' : formatRestClock(remainingSec)}
                  </span>
                  {!completed && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAdjust(15)}
                        className="h-6 px-2 rounded-full border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium tabular-nums cursor-pointer hover:border-[var(--accent-ink)] transition-colors"
                      >
                        +15s
                      </button>
                      <button
                        type="button"
                        onClick={handleTogglePause}
                        aria-label={snapshot?.running ? 'Pause rest timer' : 'Resume rest timer'}
                        className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center cursor-pointer hover:border-[var(--accent-ink)] transition-colors"
                      >
                        {snapshot?.running ? (
                          <Pause className="w-3 h-3" strokeWidth={1.9} />
                        ) : (
                          <Play className="w-3 h-3" strokeWidth={1.9} />
                        )}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Dismiss floating rest timer"
                    className="h-6 w-6 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" strokeWidth={1.8} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Always-available Quick Rest Timer button anchored at top of floating dock (Workout tab only) */}
      {dockSlot
        ? createPortal(floatingQuickButton, dockSlot)
        : typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed right-4 bottom-[calc(11.25rem+env(safe-area-inset-bottom))] md:bottom-[7.5rem] z-[45]">
              {floatingQuickButton}
            </div>,
            document.body
          )
        : null}
    </>
  );
};
