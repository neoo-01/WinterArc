/**
 * @file src/components/WorkoutRestTimer.tsx
 * Draggable floating rest timer dock with presets (1:00, 1:30, 2:00, 3:00), audible Web Audio alert presets, wake-lock-safe countdown, and background Web Push scheduling.
 *
 * Links:
 * - Imports: src/components/InteractiveTiltCard.tsx, src/utils/modalMotion.ts, src/utils/pushNotifications.ts, src/utils/restAlertSounds.ts, src/utils/restTimer.ts
 * - Imported by: src/components/WorkoutTab.tsx
 * - Note: Links to restTimer.ts, restAlertSounds.ts, and pushNotifications.ts (/api/push/schedule in server.ts).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { MODAL_CARD_STYLE, POPOVER_MOTION } from '../utils/modalMotion';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import {
  Bell,
  BellOff,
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
  REST_PRESET_SECONDS,
  type RestTimerSnapshot,
  adjustRestTimerState,
  clampRestSeconds,
  computeRemainingMs,
  computeRestProgress,
  formatRestClock,
  formatTimerOptionLabel,
  parseStoredRestTimerSnapshot,
  pauseRestTimerState,
  resolveVerticalDragPresetIndex,
  resumeRestTimerState,
  serializeRestTimerSnapshot,
  startRestTimerState,
} from '../utils/restTimer';
import {
  cancelRestPushAlert,
  ensurePushSubscription,
  getNotificationPermissionState,
  scheduleRestPushAlert,
  sendTestPushNotification,
  showLocalRestNotification,
  type PushSupportState,
} from '../utils/pushNotifications';
import {
  DEFAULT_REST_SOUND_PRESET,
  REST_SOUND_OPTIONS,
  playRestAlertSound,
  resolveRestSoundPreset,
  type RestSoundPreset,
} from '../utils/restAlertSounds';

const PREFS_KEY = 'winterarc_rest_timer_prefs_v2';
const ACTIVE_STATE_KEY = 'winterarc_rest_timer_active_v1';
const HOLD_THRESHOLD_MS = 500;
const HOLD_MOVE_CANCEL_PX = 10;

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
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  soundPreset: RestSoundPreset;
}

function readStoredPrefs(): StoredRestPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {
        soundEnabled: true,
        notificationsEnabled: true,
        soundPreset: DEFAULT_REST_SOUND_PRESET,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredRestPrefs>;
    return {
      soundEnabled: parsed.soundEnabled !== false,
      notificationsEnabled: parsed.notificationsEnabled !== false,
      soundPreset: resolveRestSoundPreset(parsed.soundPreset),
    };
  } catch {
    return {
      soundEnabled: true,
      notificationsEnabled: true,
      soundPreset: DEFAULT_REST_SOUND_PRESET,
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

function playRestCompleteChime(preset: RestSoundPreset) {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    playRestAlertSound(ctx, preset);
  } catch {
    // Audio playback unavailable
  }
}

function gentleHaptic(ms = 10) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore vibration restrictions
    }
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
  const [pushPermission, setPushPermission] = useState<PushSupportState>(() =>
    getNotificationPermissionState()
  );
  const initialRestoredRef = useRef<{ snapshot: RestTimerSnapshot; completed: boolean } | null | undefined>(
    undefined
  );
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [dragSelectedIdx, setDragSelectedIdx] = useState<number | null>(null);
  const [dockSlot, setDockSlot] = useState<HTMLElement | null>(null);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);
  const [soundPanelOpen, setSoundPanelOpen] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);

  const barRef = useRef<HTMLDivElement | null>(null);
  const dockWrapRef = useRef<HTMLDivElement | null>(null);
  const stackBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const completedHandledRef = useRef(Boolean(initialRestoredRef.current?.completed));
  const lastTriggerIdRef = useRef<number>(trigger?.id ?? 0);
  const snapshotRef = useRef<RestTimerSnapshot | null>(snapshot);
  snapshotRef.current = snapshot;
  const activeTimerIdRef = useRef<string | null>(null);
  const pushScheduledRef = useRef<boolean>(false);
  const noticeTimerRef = useRef<number | null>(null);

  // Pointer press-and-hold / vertical slide tracking refs
  const holdTimerRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const dragActiveRef = useRef<boolean>(false);
  const dragSelectedIdxRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const showNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    setAlertNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => setAlertNotice(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  useEffect(() => {
    writeStoredActiveState(snapshot);
  }, [snapshot]);

  useEffect(() => {
    const flushNow = () => writeStoredActiveState(snapshotRef.current);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
      else setPushPermission(getNotificationPermissionState());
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
    if (!quickMenuOpen && !pickerOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dockWrapRef.current && !dockWrapRef.current.contains(e.target as Node)) {
        setQuickMenuOpen(false);
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickMenuOpen(false);
        setPickerOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [quickMenuOpen, pickerOpen]);

  const updatePrefs = useCallback((patch: Partial<StoredRestPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeStoredPrefs(next);
      return next;
    });
  }, []);

  const handleToggleNotifications = useCallback(async () => {
    if (prefs.notificationsEnabled && pushPermission === 'granted') {
      updatePrefs({ notificationsEnabled: false });
      void cancelRestPushAlert();
      pushScheduledRef.current = false;
      showNotice('Background timer alerts muted');
      return;
    }

    const res = await ensurePushSubscription();
    setPushPermission(res.permission);
    if (res.ok && res.permission === 'granted') {
      updatePrefs({ notificationsEnabled: true });
      showNotice(res.endpoint ? 'Push alerts enabled' : res.error || 'Browser alerts enabled');
      const cur = snapshotRef.current;
      if (cur?.running) {
        const remSec = Math.ceil(computeRemainingMs(cur, Date.now()) / 1000);
        if (remSec >= 10) {
          const id = `t_${Date.now().toString(36)}`;
          activeTimerIdRef.current = id;
          pushScheduledRef.current = await scheduleRestPushAlert(remSec, id);
        }
      }
    } else if (res.permission === 'denied') {
      showNotice('Notifications blocked in browser settings');
    } else {
      showNotice(res.error || 'Notifications unavailable on this browser');
    }
  }, [prefs.notificationsEnabled, pushPermission, showNotice, updatePrefs]);

  const handleSelectSoundPreset = useCallback(
    (preset: RestSoundPreset) => {
      unlockRestAudioContext();
      updatePrefs({ soundEnabled: true, soundPreset: preset });
      playRestCompleteChime(preset);
      gentleHaptic(18);
    },
    [updatePrefs]
  );

  const handleTestPushAlert = useCallback(async () => {
    if (testingAlert) return;
    setTestingAlert(true);
    try {
      const res = await sendTestPushNotification();
      setPushPermission(getNotificationPermissionState());
      showNotice(res.message);
    } finally {
      setTestingAlert(false);
    }
  }, [showNotice, testingAlert]);

  const startTimer = useCallback(
    (seconds: number) => {
      unlockRestAudioContext();
      gentleHaptic(12);
      const clamped = clampRestSeconds(seconds);
      const now = Date.now();
      const nextSnap = startRestTimerState(clamped, now);
      const timerId = `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;

      activeTimerIdRef.current = timerId;
      completedHandledRef.current = false;
      pushScheduledRef.current = false;
      snapshotRef.current = nextSnap;
      writeStoredActiveState(nextSnap);
      setCompleted(false);
      setNowMs(now);
      setSnapshot(nextSnap);
      setPickerOpen(false);
      setQuickMenuOpen(false);

      if (prefs.notificationsEnabled && getNotificationPermissionState() === 'granted') {
        void scheduleRestPushAlert(clamped, timerId).then((ok) => {
          if (activeTimerIdRef.current === timerId) {
            pushScheduledRef.current = ok;
          }
        });
      }
    },
    [prefs.notificationsEnabled]
  );

  // Manual triggers only (never auto-start when adding sets or pressing Enter)
  useEffect(() => {
    if (!trigger || trigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = trigger.id;
    if (trigger.mode !== 'manual') return;
    if (trigger.seconds !== undefined) {
      startTimer(trigger.seconds);
    } else {
      setQuickMenuOpen(false);
      setPickerOpen(true);
    }
  }, [trigger, startTimer]);

  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setIsBarVisible(entry.isIntersecting),
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Zero-drift timestamp-based countdown ticker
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
          prev ? { ...prev, running: false, endTimeMs: null, pausedRemainingMs: 0 } : prev
        );
        if (prefs.soundEnabled) {
          playRestCompleteChime(prefs.soundPreset);
        }
        gentleHaptic(220);
        // Fire local SW notification as fallback if page is hidden and server push wasn't scheduled
        if (
          prefs.notificationsEnabled &&
          document.visibilityState === 'hidden' &&
          !pushScheduledRef.current
        ) {
          void showLocalRestNotification(Math.round(snapshot.totalDurationMs / 1000));
        }
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', tick);
      window.removeEventListener('focus', tick);
    };
  }, [snapshot, prefs.soundEnabled, prefs.soundPreset, prefs.notificationsEnabled]);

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
      void cancelRestPushAlert();
      pushScheduledRef.current = false;
    } else if (snapshot.pausedRemainingMs > 0) {
      const next = resumeRestTimerState(snapshot, now);
      const timerId = `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      activeTimerIdRef.current = timerId;
      snapshotRef.current = next;
      writeStoredActiveState(next);
      setSnapshot(next);
      if (prefs.notificationsEnabled && getNotificationPermissionState() === 'granted') {
        const remSec = Math.ceil(next.pausedRemainingMs / 1000);
        if (remSec >= 10) {
          void scheduleRestPushAlert(remSec, timerId).then((ok) => {
            if (activeTimerIdRef.current === timerId) pushScheduledRef.current = ok;
          });
        }
      }
    }
  };

  const handleAdjust = (deltaSeconds: number) => {
    if (!snapshot) return;
    unlockRestAudioContext();
    const now = Date.now();
    setNowMs(now);
    const next = adjustRestTimerState(snapshot, deltaSeconds, now);
    const nextRemMs = computeRemainingMs(next, now);
    if (nextRemMs > 0) {
      completedHandledRef.current = false;
      setCompleted(false);
      if (next.running && prefs.notificationsEnabled && getNotificationPermissionState() === 'granted') {
        const timerId = `t_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        activeTimerIdRef.current = timerId;
        void scheduleRestPushAlert(Math.ceil(nextRemMs / 1000), timerId).then((ok) => {
          if (activeTimerIdRef.current === timerId) pushScheduledRef.current = ok;
        });
      }
    } else {
      completedHandledRef.current = true;
      setCompleted(true);
      void cancelRestPushAlert();
      pushScheduledRef.current = false;
    }
    snapshotRef.current = next;
    writeStoredActiveState(next);
    setSnapshot(next);
  };

  const handleRestartSame = () => {
    if (!snapshot) {
      setPickerOpen(true);
      return;
    }
    startTimer(Math.round(snapshot.totalDurationMs / 1000));
  };

  const handleDismiss = () => {
    completedHandledRef.current = false;
    activeTimerIdRef.current = null;
    pushScheduledRef.current = false;
    void cancelRestPushAlert();
    snapshotRef.current = null;
    writeStoredActiveState(null);
    setCompleted(false);
    setSnapshot(null);
    setQuickMenuOpen(false);
    setPickerOpen(false);
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const activateVerticalDrag = useCallback(() => {
    dragActiveRef.current = true;
    dragSelectedIdxRef.current = null;
    suppressNextClickRef.current = true;
    setQuickMenuOpen(false);
    setPickerOpen(true);
    setDragSelectedIdx(null);
    setDragActive(true);
    gentleHaptic(12);
  }, []);

  const hitTestVerticalPreset = (clientX: number, clientY: number, originX: number, originY: number): number | null => {
    const deltaX = clientX - originX;
    const deltaY = clientY - originY;
    // Allow generous horizontal wobble while keeping an easy slide-aside cancel zone
    if (Math.abs(deltaX) > 130) return null;

    // Prefer exact hit-testing against the rendered vertical stack buttons
    let closestIdx: number | null = null;
    let closestDist = Infinity;
    let anyRectMeasured = false;
    for (let i = 0; i < REST_PRESET_SECONDS.length; i++) {
      const el = stackBtnRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) continue;
      anyRectMeasured = true;
      // Generous touch band extending slightly below bottom button up through top button
      if (clientY >= rect.top - 10 && clientY <= rect.bottom + 8) {
        return i;
      }
      const midY = rect.top + rect.height / 2;
      const dist = Math.abs(clientY - midY);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }

    if (anyRectMeasured) {
      // If pointer slid above the highest option, snap cleanly to longest preset (3:00)
      const topRect = stackBtnRefs.current[REST_PRESET_SECONDS.length - 1]?.getBoundingClientRect();
      if (topRect && clientY < topRect.top && clientY >= topRect.top - 96) {
        return REST_PRESET_SECONDS.length - 1;
      }
      // If pointer is back near or below the FAB, clear selection safely
      if (deltaY > -18) return null;
      return closestDist <= 42 ? closestIdx : null;
    }

    return resolveVerticalDragPresetIndex(deltaX, deltaY, REST_PRESET_SECONDS.length);
  };

  const handleFabPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    unlockRestAudioContext();
    suppressNextClickRef.current = false;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }

    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      activateVerticalDrag();
    }, HOLD_THRESHOLD_MS);
  };

  const handleFabPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const origin = pointerDownPosRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const deltaX = e.clientX - origin.x;
    const deltaY = e.clientY - origin.y;

    // Before the 500ms hold completes, any swipe/scroll movement cancels the hold cleanly
    // so scrolling or brushing past the timer button never opens it or starts a timer.
    if (!dragActiveRef.current) {
      if (holdTimerRef.current !== null && Math.hypot(deltaX, deltaY) > HOLD_MOVE_CANCEL_PX) {
        clearHoldTimer();
        suppressNextClickRef.current = true;
      }
      return;
    }

    const nextIdx = hitTestVerticalPreset(e.clientX, e.clientY, origin.x, origin.y);
    if (nextIdx !== dragSelectedIdxRef.current) {
      dragSelectedIdxRef.current = nextIdx;
      setDragSelectedIdx(nextIdx);
      if (nextIdx !== null) gentleHaptic(8);
    }
  };

  const endFabPointer = (cancelled: boolean) => {
    clearHoldTimer();
    const wasDragging = dragActiveRef.current;
    const chosenIdx = dragSelectedIdxRef.current;
    dragActiveRef.current = false;
    dragSelectedIdxRef.current = null;
    pointerDownPosRef.current = null;

    if (wasDragging) {
      setDragActive(false);
      setDragSelectedIdx(null);
      if (!cancelled && chosenIdx !== null && REST_PRESET_SECONDS[chosenIdx] !== undefined) {
        startTimer(REST_PRESET_SECONDS[chosenIdx]);
      } else if (cancelled) {
        setPickerOpen(false);
      }
      // If user held & released right on the FAB without sliding onto an option, leave the stack open to tap!
    }
  };

  const handleFloatingFabClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (!snapshot) {
      setQuickMenuOpen(false);
      setPickerOpen((prev) => !prev);
      return;
    }
    setPickerOpen(false);
    setQuickMenuOpen((prev) => !prev);
  };

  const remainingMs = snapshot ? computeRemainingMs(snapshot, nowMs) : 0;
  const remainingSec = remainingMs / 1000;
  const progressPct = snapshot
    ? Math.round(computeRestProgress(remainingMs, snapshot.totalDurationMs) * 100)
    : 0;
  const isActive = snapshot !== null;
  const showFloatingPill = isActive && !isBarVisible && !quickMenuOpen && !dragActive;
  const notifOn = prefs.notificationsEnabled && pushPermission === 'granted';

  const floatingQuickButton = (
    <div ref={dockWrapRef} className="relative flex flex-col items-end">
      {/* Unified vertical preset stack: works on tap OR hold/swipe straight up */}
      <AnimatePresence>
        {pickerOpen && (
          <motion.div
            key="rest-vertical-picker"
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 440, damping: 30, mass: 0.72 }}
            role={dragActive ? 'radiogroup' : 'dialog'}
            aria-label={dragActive ? 'Slide up to pick rest duration' : 'Choose rest duration'}
            data-timer-vertical-stack="true"
            className="mb-2 flex flex-col items-end gap-1.5"
          >
            <div className="text-[10px] font-medium text-[var(--muted)] px-2 py-0.5 rounded-full bg-[var(--surface)]/95 border border-[var(--border)] shadow-xs pointer-events-none">
              {dragActive
                ? dragSelectedIdx !== null
                  ? `Release for ${formatTimerOptionLabel(REST_PRESET_SECONDS[dragSelectedIdx])}`
                  : 'Slide up · or release to tap'
                : 'Tap or hold 0.5s & slide'}
            </div>
            {[...REST_PRESET_SECONDS].reverse().map((sec, visualIdx) => {
              const presetIdx = REST_PRESET_SECONDS.length - 1 - visualIdx;
              const isHighlighted = dragActive && dragSelectedIdx === presetIdx;
              return (
                <motion.button
                  key={sec}
                  ref={(el) => {
                    stackBtnRefs.current[presetIdx] = el;
                  }}
                  type="button"
                  data-timer-stack-option={sec}
                  data-timer-stack-selected={isHighlighted ? 'true' : 'false'}
                  aria-checked={dragActive ? isHighlighted : undefined}
                  role={dragActive ? 'radio' : undefined}
                  initial={{ opacity: 0, y: 10, scale: 0.92 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: isHighlighted ? 1.07 : dragActive ? 0.96 : 1,
                    x: isHighlighted ? -6 : 0,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 500,
                    damping: 30,
                    delay: dragActive ? 0 : visualIdx * 0.025,
                  }}
                  onClick={() => startTimer(sec)}
                  className={`h-10 min-w-[92px] px-3.5 rounded-xl border text-sm font-semibold tabular-nums flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    isHighlighted
                      ? 'border-transparent accent-fill text-[var(--accent-fg)] shadow-lg'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-md hover:border-[var(--accent-ink)] hover:text-[var(--accent-ink)] active:scale-95'
                  }`}
                >
                  <Timer
                    className={`w-3.5 h-3.5 ${
                      isHighlighted ? 'text-[var(--accent-fg)]' : 'text-[var(--accent-ink)]'
                    }`}
                    strokeWidth={1.85}
                  />
                  <span>{formatTimerOptionLabel(sec)}</span>
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active timer quick control popover */}
      <AnimatePresence>
        {quickMenuOpen && isActive && !dragActive && (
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

                <div className="grid grid-cols-4 gap-1.5">
                  {REST_PRESET_SECONDS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => startTimer(sec)}
                      className="h-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-semibold tabular-nums text-[var(--text)] hover:border-[var(--accent-ink)] hover:text-[var(--accent-ink)] cursor-pointer transition-colors"
                    >
                      {formatTimerOptionLabel(sec)}
                    </button>
                  ))}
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
                        handleRestartSame();
                        setQuickMenuOpen(false);
                      }}
                      className="h-8 flex-1 rounded-lg accent-fill text-[var(--accent-fg)] text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                      <span>Again</span>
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

      <button
        type="button"
        data-floating-rest-trigger="true"
        onPointerDown={handleFabPointerDown}
        onPointerMove={handleFabPointerMove}
        onPointerUp={() => endFabPointer(false)}
        onPointerCancel={() => endFabPointer(true)}
        onClick={handleFloatingFabClick}
        aria-label={
          isActive
            ? completed
              ? 'Rest timer finished — open quick controls'
              : `Rest timer ${formatRestClock(remainingSec)} — open quick controls`
            : 'Open rest timer options (1:00, 1:30, 2:00, 3:00)'
        }
        aria-expanded={isActive ? quickMenuOpen : pickerOpen}
        title="Tap to pick rest, or hold 0.5s & slide up"
        className={`wa-dock-btn relative h-11 w-11 md:h-10 md:w-10 rounded-2xl border shadow-sm flex items-center justify-center cursor-pointer touch-none select-none ${
          completed
            ? 'border-[#6B7F4E] bg-[#6B7F4E] text-white'
            : isActive
            ? 'border-transparent accent-fill text-[var(--accent-fg)]'
            : pickerOpen || dragActive
            ? 'border-[var(--accent-ink)] bg-[var(--bg)] text-[var(--accent-ink)]'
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
      </button>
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
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[var(--text)]">Rest timer</span>
                <div className="flex items-center gap-1">
                  {REST_PRESET_SECONDS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      data-rest-preset={sec}
                      onClick={() => startTimer(sec)}
                      className="h-7 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-semibold tabular-nums text-[var(--text)] hover:border-[var(--accent-ink)] hover:text-[var(--accent-ink)] cursor-pointer transition-colors"
                    >
                      {formatTimerOptionLabel(sec)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Active controls OR Sound + Push Alert toggles */}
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
                  onClick={handleRestartSame}
                  aria-label="Restart rest timer"
                  title="Restart"
                  className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                  <span>Again</span>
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
                  onClick={handleToggleNotifications}
                  aria-label={notifOn ? 'Disable background push alerts' : 'Enable background push alerts'}
                  title={notifOn ? 'Background alerts on' : 'Enable background alerts'}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    notifOn
                      ? 'border-[var(--accent-ink)] bg-[var(--bg)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {notifOn ? (
                    <Bell className="w-3 h-3" strokeWidth={1.8} />
                  ) : (
                    <BellOff className="w-3 h-3" strokeWidth={1.8} />
                  )}
                  <span>{notifOn ? 'Alerts on' : 'Alerts'}</span>
                </button>
                <button
                  type="button"
                  data-rest-sound-toggle="true"
                  onClick={() => setSoundPanelOpen((v) => !v)}
                  aria-expanded={soundPanelOpen}
                  aria-label="Rest timer sound options"
                  title="Choose rest alert sound"
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    soundPanelOpen
                      ? 'border-[var(--accent-ink)] bg-[var(--bg)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {prefs.soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" strokeWidth={1.7} />
                  )}
                  <span>
                    {prefs.soundEnabled
                      ? REST_SOUND_OPTIONS.find((o) => o.id === prefs.soundPreset)?.shortLabel || 'Sound'
                      : 'Muted'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        <AnimatePresence>
          {soundPanelOpen && (
            <motion.div
              key="rest-sound-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden"
            >
              <div className="pt-2.5 border-t border-[var(--border)]/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--muted)]">
                    Alert sound (cuts through music)
                  </span>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
                    className="text-[11px] font-medium text-[var(--accent-ink)] hover:underline cursor-pointer"
                  >
                    {prefs.soundEnabled ? 'Mute' : 'Unmute'}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {REST_SOUND_OPTIONS.map((opt) => {
                    const selected = prefs.soundEnabled && prefs.soundPreset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-rest-sound-preset={opt.id}
                        onClick={() => handleSelectSoundPreset(opt.id)}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                          selected
                            ? 'border-transparent accent-fill text-[var(--accent-fg)]'
                            : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--accent-ink)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      unlockRestAudioContext();
                      playRestCompleteChime(prefs.soundPreset);
                    }}
                    className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                    <span>Test sound</span>
                  </button>
                  <button
                    type="button"
                    disabled={testingAlert}
                    onClick={() => void handleTestPushAlert()}
                    className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent-ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Bell className="w-3.5 h-3.5" strokeWidth={1.7} />
                    <span>{testingAlert ? 'Sending…' : 'Test notification'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {alertNotice && (
          <div className="text-[11px] text-[var(--muted)]">{alertNotice}</div>
        )}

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
                    onClick={() => startTimer(sec)}
                    className="h-6 px-2 rounded-md border border-transparent hover:border-[var(--border)] hover:text-[var(--text)] text-[10px] font-medium tabular-nums cursor-pointer transition-colors"
                  >
                    {formatTimerOptionLabel(sec)}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  className="hover:text-[var(--text)] cursor-pointer inline-flex items-center gap-1"
                >
                  {notifOn ? (
                    <Bell className="w-3 h-3 text-[var(--accent-ink)]" strokeWidth={1.8} />
                  ) : (
                    <BellOff className="w-3 h-3" strokeWidth={1.8} />
                  )}
                  <span>{notifOn ? 'Alerts on' : 'Enable alerts'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSoundPanelOpen((v) => !v)}
                  aria-label="Rest timer sound options"
                  className="hover:text-[var(--text)] cursor-pointer inline-flex items-center gap-1"
                >
                  {prefs.soundEnabled ? (
                    <Volume2 className="w-3 h-3" strokeWidth={1.7} />
                  ) : (
                    <VolumeX className="w-3 h-3" strokeWidth={1.7} />
                  )}
                  <span className="hidden sm:inline">
                    {REST_SOUND_OPTIONS.find((o) => o.id === prefs.soundPreset)?.shortLabel || 'Sound'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Compact Countdown Pill */}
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

      {/* Dock-mounted Floating Quick Rest Timer button (hidden while inline bar is visible & idle to avoid duplicate controls) */}
      {(!isBarVisible || isActive || pickerOpen || dragActive || quickMenuOpen) &&
        (dockSlot
          ? createPortal(floatingQuickButton, dockSlot)
          : typeof document !== 'undefined'
          ? createPortal(
              <div className="fixed right-4 bottom-[calc(11.25rem+env(safe-area-inset-bottom))] md:bottom-[7.5rem] z-[40]">
                {floatingQuickButton}
              </div>,
              document.body
            )
          : null)}
    </>
  );
};
