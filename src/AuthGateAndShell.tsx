/**
 * @file src/AuthGateAndShell.tsx
 * Root auth gate, onboarding orchestrator, app navigation shell, and lazy-chunk host.
 *
 * Role:
 * - Renders `WinterArcIntro` on startup, `SignInScreen` when signed out,
 *   `OnboardingScreen` / `ThemeOnboardingModal` / `TabSetupModal` /
 *   `AmbientMotionOptInModal` in strict sequence during first-run setup, and
 *   finally the authenticated app shell (sidebar/top bar, mobile bottom dock,
 *   online status banner, active tab viewport, and Settings modal).
 * - Persists resume tab/date via `src/utils/sessionKeepAlive.ts` and keeps the
 *   screen awake while the workout tab is active.
 * - Dynamically lazy-loads 9 heavy feature chunks so initial boot stays fast:
 *   `WorkoutTab`, `FoodTab`, `WaterTab`, `NaamJapTab`, `BodyTab`,
 *   `ConsistencyTab`, `CustomizeTab`, `MilestonesTab`, and `SettingsModal`.
 *   (These files have `dynamic` import edges — NEVER flag them as orphans!)
 *
 * Links:
 * - Imported by: `src/App.tsx`.
 * - Consumes state from: `src/context/GymDataContext.tsx` (`useGymData`, `applyThemeToDom`).
 * - Eager components: `DashboardTab`, `AuthAndOnboarding`, `WinterArcIntro`,
 *   `WelcomeRevealStage`, `ThemeOnboardingModal`, `TabSetupModal`,
 *   `AmbientMotionOptInModal`, `ScrollNavButtons`.
 * - Invariant: `pwaAutoUpdate` uses `prompt` mode; shell never forces mid-workout reloads.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Activity,
  CalendarCheck2,
  Droplets,
  Dumbbell,
  Flower2,
  LayoutDashboard,
  Moon,
  Palette,
  Salad,
  Settings,
  Sun,
  Trophy,
  Wind,
} from 'lucide-react';
import {
  AMBIENT_MOTION_EVENT,
  applyAmbientMotionToDom,
  getAmbientMotionEnabled,
  hasAmbientMotionChoice,
} from './utils/ambientMotion';
// Reuse shared update helpers so the dashboard banner and Settings modal share identical
// post-update cooldown stamping, live /version.json verification, and stale-flag clearing.
import {
  applyLatestAppUpdate,
  clearSwUpdateReadyFlag,
  fetchLiveVersionManifest,
} from './utils/pwaRecovery';
import { AmbientMotionOptInModal } from './components/AmbientMotionOptInModal';
import { OnboardingScreen, SignInScreen } from './components/AuthAndOnboarding';
import { DashboardTab } from './components/DashboardTab';
import { ScrollNavButtons } from './components/ScrollNavButtons';
import { TabSetupModal } from './components/TabSetupModal';
import { ThemeOnboardingModal } from './components/ThemeOnboardingModal';
import {
  OnboardingStageBackdrop,
  WelcomeRevealCurtain,
  WelcomeRevealPill,
} from './components/WelcomeRevealStage';
import { WinterArcIntro } from './components/WinterArcIntro';
import { applyThemeToDom, useGymData } from './context/GymDataContext';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type { CustomizableTabId, TabId } from './types';
import { toLocalDateKey } from './utils/calculations';
import { compareDateDirection, type DayDirection } from './utils/dayTransition';
import {
  SW_UPDATE_CLEARED_EVENT,
  SW_UPDATE_READY_EVENT,
  getCurrentAppVersion,
  hasRecentPwaUpdateHandoff,
  shouldShowSwUpdateBanner,
} from './utils/pwaAutoUpdate';
import { getBrowserLocalPreviewMode } from './utils/previewAuth';
import {
  hasFreshResumeSession,
  readStoredResumeSession,
  startScreenWakeLockKeepAlive,
  writeStoredResumeSession,
} from './utils/sessionKeepAlive';
import {
  buildSettingsPatchForEnabledTabs,
  getMobileNavGridColsClass,
  isTabVisible,
} from './utils/tabPreferences';
import {
  resolveAccentPair,
  resolveGradientPreset,
  resolveNaamJapGlow,
} from './utils/themePalette';
import {
  WELCOME_REVEAL_DELAYS,
  getNavItemRevealDelay,
  getRevealTimelineMs,
  getShellChromeRevealMotion,
  getSubItemRevealMotion,
  hasCompletedThemeOnboarding,
  markThemeOnboardingDone,
  resolveActiveOnboardingStep,
  shouldSealWorkspaceBehindOnboarding,
  type WelcomeRevealPhase,
} from './utils/welcomeFlow';

type WorkoutTabModule = typeof import('./components/WorkoutTab');
type FoodTabModule = typeof import('./components/FoodTab');
type WaterTabModule = typeof import('./components/WaterTab');
type NaamJapTabModule = typeof import('./components/NaamJapTab');
type BodyTabModule = typeof import('./components/BodyTab');
type ConsistencyTabModule = typeof import('./components/ConsistencyTab');
type CustomizeTabModule = typeof import('./components/CustomizeTab');
type MilestonesTabModule = typeof import('./components/MilestonesTab');
type SettingsModalModule = typeof import('./components/SettingsModal');

interface LoadedChunkRegistry {
  WorkoutTab?: WorkoutTabModule['WorkoutTab'];
  FoodTab?: FoodTabModule['FoodTab'];
  WaterTab?: WaterTabModule['WaterTab'];
  NaamJapTab?: NaamJapTabModule['NaamJapTab'];
  BodyTab?: BodyTabModule['BodyTab'];
  ConsistencyTab?: ConsistencyTabModule['ConsistencyTab'];
  CustomizeTab?: CustomizeTabModule['CustomizeTab'];
  MilestonesTab?: MilestonesTabModule['MilestonesTab'];
  SettingsModal?: SettingsModalModule['SettingsModal'];
}

const loadedChunks: LoadedChunkRegistry = {};

const loadWorkoutChunk = () =>
  import('./components/WorkoutTab').then((m) => {
    loadedChunks.WorkoutTab = m.WorkoutTab;
  });
const loadFoodChunk = () =>
  import('./components/FoodTab').then((m) => {
    loadedChunks.FoodTab = m.FoodTab;
  });
const loadWaterChunk = () =>
  import('./components/WaterTab').then((m) => {
    loadedChunks.WaterTab = m.WaterTab;
  });
const loadBodyChunk = () =>
  import('./components/BodyTab').then((m) => {
    loadedChunks.BodyTab = m.BodyTab;
  });
const loadMilestonesChunk = () =>
  import('./components/MilestonesTab').then((m) => {
    loadedChunks.MilestonesTab = m.MilestonesTab;
  });
const loadConsistencyChunk = () =>
  import('./components/ConsistencyTab').then((m) => {
    loadedChunks.ConsistencyTab = m.ConsistencyTab;
  });
const loadNaamJapChunk = () =>
  import('./components/NaamJapTab').then((m) => {
    loadedChunks.NaamJapTab = m.NaamJapTab;
  });
const loadCustomizeChunk = () =>
  import('./components/CustomizeTab').then((m) => {
    loadedChunks.CustomizeTab = m.CustomizeTab;
  });
const loadSettingsChunk = () =>
  import('./components/SettingsModal').then((m) => {
    loadedChunks.SettingsModal = m.SettingsModal;
  });

const CHUNK_BATCHES: Array<Array<() => Promise<void>>> = [
  [loadWorkoutChunk, loadFoodChunk],
  [loadWaterChunk, loadBodyChunk],
  [loadMilestonesChunk, loadConsistencyChunk],
  [loadNaamJapChunk, loadCustomizeChunk, loadSettingsChunk],
];

let preloadPromise: Promise<void> | null = null;
let allChunksLoaded = false;

function waitBatchGap(ms: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }
    window.setTimeout(resolve, ms);
  });
}

function isIntroSkippedViaUrl(): boolean {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('skipIntro') === '1' || getBrowserLocalPreviewMode() !== 'none';
}

/**
 * Loads all tab chunks in small staggered batches during the 3-second intro so
 * initial paint stays instant and CPU/GPU never spikes, while every tab switch
 * afterwards renders synchronously with zero "Loading..." screen.
 */
function preloadAllChunksInBatches(): Promise<void> {
  if (allChunksLoaded) return Promise.resolve();
  if (!preloadPromise) {
    const gapMs =
      isIntroSkippedViaUrl() || hasRecentPwaUpdateHandoff() || hasFreshResumeSession() ? 0 : 420;
    preloadPromise = (async () => {
      if (gapMs > 0) await waitBatchGap(120);
      for (let i = 0; i < CHUNK_BATCHES.length; i += 1) {
        await Promise.allSettled(CHUNK_BATCHES[i].map((fn) => fn()));
        if (gapMs > 0 && i < CHUNK_BATCHES.length - 1) {
          await waitBatchGap(gapMs);
        }
      }
      allChunksLoaded = true;
    })();
  }
  return preloadPromise;
}

const ensureTabChunkLoaded = (tab: TabId, onReady: () => void) => {
  const loader =
    tab === 'workout'
      ? !loadedChunks.WorkoutTab && loadWorkoutChunk
      : tab === 'food'
      ? !loadedChunks.FoodTab && loadFoodChunk
      : tab === 'water'
      ? !loadedChunks.WaterTab && loadWaterChunk
      : tab === 'body'
      ? !loadedChunks.BodyTab && loadBodyChunk
      : tab === 'milestones'
      ? !loadedChunks.MilestonesTab && loadMilestonesChunk
      : tab === 'consistency'
      ? !loadedChunks.ConsistencyTab && loadConsistencyChunk
      : tab === 'naamjap'
      ? !loadedChunks.NaamJapTab && loadNaamJapChunk
      : tab === 'customize'
      ? !loadedChunks.CustomizeTab && loadCustomizeChunk
      : false;
  if (loader) {
    void loader().then(onReady);
  }
};

const BASE_NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  mobileLabel: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Today', Icon: LayoutDashboard },
  { id: 'workout', label: 'Workout', mobileLabel: 'Workout', Icon: Dumbbell },
  { id: 'food', label: 'Food', mobileLabel: 'Food', Icon: Salad },
  { id: 'water', label: 'Water', mobileLabel: 'Water', Icon: Droplets },
  { id: 'body', label: 'Body', mobileLabel: 'Body', Icon: Activity },
  { id: 'milestones', label: 'Milestones', mobileLabel: 'PRs', Icon: Trophy },
  { id: 'consistency', label: 'Consistency', mobileLabel: 'Streak', Icon: CalendarCheck2 },
];

const NAAM_JAP_NAV_ITEM: {
  id: TabId;
  label: string;
  mobileLabel: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
} = { id: 'naamjap', label: 'Naam Jap', mobileLabel: 'Jap', Icon: Flower2 };

const TAB_LABELS: Record<TabId, string> = {
  dashboard: 'Dashboard',
  workout: 'Workout',
  food: 'Food',
  water: 'Water',
  body: 'Body',
  milestones: 'Milestones',
  consistency: 'Consistency',
  naamjap: 'Naam Jap',
  customize: 'Customize',
};

const TAB_ORDER: Record<TabId, number> = {
  dashboard: 0,
  workout: 1,
  food: 2,
  water: 3,
  body: 4,
  milestones: 5,
  consistency: 6,
  naamjap: 7,
  customize: 8,
};

const TAB_ENTER_TRANSITION = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const AuthGateAndShell: React.FC = () => {
  const { user, authReady, dataReady, profile, settings, syncNote, saveSettings } = useGymData();
  const isOnline = useOnlineStatus();

  const initialResumeRef = useRef(readStoredResumeSession());
  const scrollRestoredRef = useRef(false);

  const [activeTab, setActiveTab] = useState<TabId>(
    () => initialResumeRef.current?.activeTab ?? 'dashboard'
  );
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const [navDirection, setNavDirection] = useState<number>(0);
  const [selectedDate, setSelectedDate] = useState<string>(
    () => initialResumeRef.current?.selectedDate ?? toLocalDateKey()
  );
  const selectedDateRef = useRef<string>(selectedDate);
  selectedDateRef.current = selectedDate;
  const [dateDirection, setDateDirection] = useState<DayDirection>(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [introPhase, setIntroPhase] = useState<'assemble' | 'zoom' | 'done'>(() =>
    initialResumeRef.current !== null || isIntroSkippedViaUrl() ? 'done' : 'assemble'
  );
  const [chunksReady, setChunksReady] = useState<boolean>(() => allChunksLoaded);
  // Never initialize the banner during the post-update cooldown; async verification below
  // confirms live /version.json actually differs before revealing "New update ready".
  const [swUpdateReady, setSwUpdateReady] = useState<boolean>(false);
  const [swUpdating, setSwUpdating] = useState<boolean>(false);
  const [, setChunkTick] = useState<number>(0);

  // Validates incoming SW update signals against the post-reload cooldown and live /version.json
  // so finishing an update never causes the exact same "New update ready" pop-up to reappear.
  // Also hides the banner immediately when Settings -> "Check for updates" confirms up-to-date.
  useEffect(() => {
    let cancelled = false;
    let verifySeq = 0;

    const verifyAndShowBanner = () => {
      if (hasRecentPwaUpdateHandoff()) {
        clearSwUpdateReadyFlag();
        setSwUpdateReady(false);
        return;
      }
      const seq = ++verifySeq;
      void fetchLiveVersionManifest(5000).then((manifest) => {
        if (cancelled || seq !== verifySeq) return;
        const shouldShow = shouldShowSwUpdateBanner({
          hasRecentHandoff: hasRecentPwaUpdateHandoff(),
          currentVersion: getCurrentAppVersion(),
          remoteVersion: manifest?.version ?? null,
        });
        if (shouldShow) {
          setSwUpdateReady(true);
        } else {
          clearSwUpdateReadyFlag();
          setSwUpdateReady(false);
        }
      });
    };

    const onSwCleared = () => {
      verifySeq += 1;
      setSwUpdateReady(false);
      setSwUpdating(false);
    };

    if ((window as unknown as { __winterArcUpdateReady?: boolean }).__winterArcUpdateReady) {
      verifyAndShowBanner();
    }
    window.addEventListener(SW_UPDATE_READY_EVENT, verifyAndShowBanner);
    window.addEventListener(SW_UPDATE_CLEARED_EVENT, onSwCleared);
    return () => {
      cancelled = true;
      window.removeEventListener(SW_UPDATE_READY_EVENT, verifyAndShowBanner);
      window.removeEventListener(SW_UPDATE_CLEARED_EVENT, onSwCleared);
    };
  }, []);

  // Keep screen awake while the app is open & visible so mobile OS does not sleep or discard active sessions/timers
  useEffect(() => {
    return startScreenWakeLockKeepAlive();
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (activeTabRef.current !== 'dashboard') {
      ensureTabChunkLoaded(activeTabRef.current, () => {
        if (!cancelled) setChunkTick((n) => n + 1);
      });
    }
    void preloadAllChunksInBatches().then(() => {
      if (!cancelled) {
        setChunksReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist active tab, date, and scroll position so backgrounded mobile tabs resume seamlessly without losing place
  useEffect(() => {
    if (!authReady || !user || !dataReady) return;
    const persistNow = () => {
      writeStoredResumeSession({
        activeTab: activeTabRef.current,
        selectedDate: selectedDateRef.current,
        scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
        updatedAtMs: Date.now(),
      });
    };

    persistNow();

    let scrollTimer: number | null = null;
    const onScroll = () => {
      if (scrollTimer !== null) return;
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        persistNow();
      }, 300);
    };
    const onHide = () => {
      if (scrollTimer !== null) {
        window.clearTimeout(scrollTimer);
        scrollTimer = null;
      }
      persistNow();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        onHide();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('freeze', onHide);

    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('freeze', onHide);
    };
  }, [authReady, user, dataReady, activeTab, selectedDate]);

  // Restore saved scroll position once after a background discard/reload finishes mounting
  useEffect(() => {
    if (scrollRestoredRef.current) return;
    const saved = initialResumeRef.current;
    if (!saved || saved.scrollY <= 0) {
      scrollRestoredRef.current = true;
      return;
    }
    if (!authReady || !user || !dataReady) return;
    scrollRestoredRef.current = true;
    const targetY = saved.scrollY;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    });
  }, [authReady, user, dataReady]);

  const handleChangeDate = (nextDate: string) => {
    const current = selectedDateRef.current;
    if (!nextDate || nextDate === current) return;
    selectedDateRef.current = nextDate;
    setDateDirection(compareDateDirection(current, nextDate));
    setSelectedDate(nextDate);
  };

  const selectTab = (tab: TabId) => {
    ensureTabChunkLoaded(tab, () => setChunkTick((n) => n + 1));
    if (tab !== activeTab) {
      const prevIdx = TAB_ORDER[activeTab] ?? 0;
      const nextIdx = TAB_ORDER[tab] ?? 0;
      setNavDirection(nextIdx >= prevIdx ? 1 : -1);
      setDateDirection(0);
      setActiveTab(tab);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const localPreviewMode = getBrowserLocalPreviewMode();
  const isDirectDashboardPreview = localPreviewMode === 'dashboard';

  // Track effective dark state for the header toggle icon
  const [isDarkDom, setIsDarkDom] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );
  const [ambientMotionOn, setAmbientMotionOn] = useState<boolean>(() =>
    isDirectDashboardPreview ? true : getAmbientMotionEnabled(user?.uid)
  );
  const [ambientMotionPrompted, setAmbientMotionPrompted] = useState<boolean>(() =>
    isDirectDashboardPreview ? true : hasAmbientMotionChoice(user?.uid)
  );
  const [themeOnboardingDone, setThemeOnboardingDone] = useState<boolean>(() =>
    isDirectDashboardPreview ? true : hasCompletedThemeOnboarding(user?.uid)
  );
  const [welcomeRevealKey, setWelcomeRevealKey] = useState<number>(0);
  const [welcomeRevealPhase, setWelcomeRevealPhase] = useState<WelcomeRevealPhase>('idle');
  const [welcomeRevealLowGpu, setWelcomeRevealLowGpu] = useState<boolean>(false);
  const [revealFromSealed, setRevealFromSealed] = useState<boolean>(false);
  const revealTimersRef = useRef<number[]>([]);

  const clearRevealTimers = () => {
    revealTimersRef.current.forEach((id) => window.clearTimeout(id));
    revealTimersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearRevealTimers();
    };
  }, []);

  const startWelcomeReveal = (overrideLowGpu?: boolean, fromSealed = false) => {
    clearRevealTimers();
    const useLowGpu = overrideLowGpu ?? !ambientMotionOn;
    setRevealFromSealed(fromSealed);
    setWelcomeRevealLowGpu(useLowGpu);
    setNavDirection(0);
    setDateDirection(0);
    setActiveTab('dashboard');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }

    // Beat 1: Sealed preparation curtain ("Applying your palette…" -> "Getting your space ready…")
    setWelcomeRevealPhase('preparing');

    const { curtainLiftMs, readyMorphMs, finishClearMs } = getRevealTimelineMs(
      Boolean(settings?.naamJapEnabled),
      useLowGpu
    );

    // Beat 2: Lift curtain & freshly assemble the entire workspace tile-by-tile
    const tAssemble = window.setTimeout(() => {
      setWelcomeRevealKey((k) => k + 1);
      setWelcomeRevealPhase('assembling');
    }, curtainLiftMs);

    // Beat 3: Morph floating pill into drawn SVG checkmark "You're ready to go"
    const tReady = window.setTimeout(() => {
      setWelcomeRevealPhase('ready');
    }, readyMorphMs);

    // Finish: Glide pill away cleanly without remounting or flashing any Dashboard tiles
    const tFinish = window.setTimeout(() => {
      setWelcomeRevealPhase('idle');
      setRevealFromSealed(false);
    }, finishClearMs);

    revealTimersRef.current.push(tAssemble, tReady, tFinish);
  };

  useEffect(() => {
    const sync = () => {
      setIsDarkDom(document.documentElement.classList.contains('dark'));
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Re-evaluate per-account onboarding & ambient motion choices whenever user signs in, switches account, or deletes account
  useEffect(() => {
    const uid = user?.uid ?? null;
    if (!uid) {
      setSettingsOpen(false);
    }
    clearRevealTimers();
    setWelcomeRevealPhase('idle');
    setRevealFromSealed(false);
    setThemeOnboardingDone(isDirectDashboardPreview ? true : hasCompletedThemeOnboarding(uid));

    const chosen = isDirectDashboardPreview ? true : hasAmbientMotionChoice(uid);
    const enabled = isDirectDashboardPreview ? true : chosen ? getAmbientMotionEnabled(uid) : false;
    setAmbientMotionPrompted(chosen);
    setAmbientMotionOn(enabled);
    applyAmbientMotionToDom(enabled, false, uid);

    const onAmbientChange = () => {
      const nextChosen = isDirectDashboardPreview ? true : hasAmbientMotionChoice(uid);
      setAmbientMotionPrompted(nextChosen);
      setAmbientMotionOn(nextChosen ? getAmbientMotionEnabled(uid) : false);
    };
    window.addEventListener(AMBIENT_MOTION_EVENT, onAmbientChange);
    return () => window.removeEventListener(AMBIENT_MOTION_EVENT, onAmbientChange);
  }, [user?.uid, isDirectDashboardPreview]);

  const toggleAmbientMotion = () => {
    const next = !ambientMotionOn;
    setAmbientMotionOn(next);
    setAmbientMotionPrompted(true);
    applyAmbientMotionToDom(next, true, user?.uid);
  };

  const handleThemeOnboardingContinue = () => {
    markThemeOnboardingDone(user?.uid);
    setThemeOnboardingDone(true);
  };

  const handleAmbientMotionPromptChoice = (enableFull: boolean) => {
    setAmbientMotionOn(enableFull);
    setAmbientMotionPrompted(true);
    applyAmbientMotionToDom(enableFull, true, user?.uid);
    // Seamlessly hand off from the sealed onboarding canvas into Beat 1 preparation curtain (zero Dashboard spoiler!)
    startWelcomeReveal(!enableFull, true);
  };

  // Pause decorative infinite CSS animations when the browser tab is hidden
  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.classList.toggle('page-hidden', document.hidden);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      document.documentElement.classList.remove('page-hidden');
    };
  }, []);

  const toggleTheme = async () => {
    const next = isDarkDom ? 'light' : 'dark';
    applyThemeToDom(next, {
      accentHex: settings?.accentHex,
      gradientPreset: settings?.gradientPreset,
      gradientStrength: settings?.gradientStrength,
      cardRadius: settings?.cardRadius,
      naamJapGlow: settings?.naamJapGlow,
      uiGlow: settings?.uiGlow,
    });
    setIsDarkDom(next === 'dark');
    if (user) {
      await saveSettings({ theme: next });
    }
  };

  const naamJapEnabled = isTabVisible(settings, 'naamjap');
  const foodEnabled = isTabVisible(settings, 'food');
  const waterEnabled = isTabVisible(settings, 'water');
  const bodyEnabled = isTabVisible(settings, 'body');
  const milestonesEnabled = isTabVisible(settings, 'milestones');
  const consistencyEnabled = isTabVisible(settings, 'consistency');

  const allNavItems = [...BASE_NAV_ITEMS, NAAM_JAP_NAV_ITEM];
  const visibleNavItems = allNavItems.filter((item) => isTabVisible(settings, item.id));

  // Redirect back to Dashboard if the currently active tab is hidden from Settings
  useEffect(() => {
    if (!settings) return;
    if (!isTabVisible(settings, activeTab)) {
      setActiveTab('dashboard');
    }
  }, [settings, activeTab]);

  const handleTabSetupSave = async (enabledTabs: CustomizableTabId[]) => {
    await saveSettings(
      buildSettingsPatchForEnabledTabs(enabledTabs, settings?.naamJapTargetMalas)
    );
  };

  const isAppReady = authReady && (!user || dataReady) && chunksReady;

  const isShellEligible =
    introPhase !== 'assemble' &&
    Boolean(user) &&
    dataReady &&
    Boolean(profile?.onboarded) &&
    settings !== null;

  const activeOnboardingStep = resolveActiveOnboardingStep({
    isShellEligible,
    naamJapPrompted: settings?.naamJapPrompted === true,
    themeOnboardingDone,
    ambientMotionPrompted,
  });

  const workspaceSealed = shouldSealWorkspaceBehindOnboarding(activeOnboardingStep);
  const welcomeRevealActive = welcomeRevealPhase === 'assembling' || welcomeRevealPhase === 'ready';
  const hideWorkspaceForCurtain = workspaceSealed || welcomeRevealPhase === 'preparing';

  const resolvedAccent = resolveAccentPair(settings?.accentHex);
  const resolvedGradient = resolveGradientPreset(settings?.gradientPreset);
  const resolvedOrbGlow = resolveNaamJapGlow(settings?.naamJapGlow);
  const curtainAccentHex = isDarkDom ? resolvedAccent.darkHex : resolvedAccent.lightHex;
  const curtainSurfaceHex = isDarkDom
    ? resolvedGradient.darkSurfaceHex
    : resolvedGradient.lightSurfaceHex;
  const curtainOrbGlowHex = resolvedOrbGlow.swatchRing;

  const renderContent = () => {
    if (!authReady) return null;
    if (!user) return <SignInScreen introDone={introPhase === 'done'} />;
    if (!dataReady) {
      if (introPhase !== 'done') return null;
      return (
        <div className="min-h-viewport flex items-center justify-center bg-[var(--bg)] [background-image:var(--bg-gradient)]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-6 w-6 rounded-full border-2 border-[var(--border)] border-t-[var(--accent-ink)] animate-spin" />
            <span className="text-xs font-medium text-[var(--muted)]">Preparing your workspace…</span>
          </div>
        </div>
      );
    }
    if (!profile || !profile.onboarded) return <OnboardingScreen />;

    return (
      <>
        {workspaceSealed && <OnboardingStageBackdrop accentHex={curtainAccentHex} />}

        {!hideWorkspaceForCurtain && (
          <>
            <div className="min-h-viewport text-[var(--text)] flex flex-col md:flex-row">
            {/* Desktop Left Sidebar */}
            <motion.aside
              key={`aside-${welcomeRevealKey}`}
              {...getShellChromeRevealMotion(
                welcomeRevealActive,
                'x',
                -42,
                welcomeRevealLowGpu,
                WELCOME_REVEAL_DELAYS.sidebar
              )}
              className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:border-r md:border-[var(--border)] md:bg-[var(--surface)] [background-image:var(--surface-gradient)] md:sticky md:top-0 md:h-screen"
            >
              <div className="h-16 px-5 flex items-center border-b border-[var(--border)]">
                <span className="text-base font-semibold tracking-tight whitespace-nowrap">WinterArc</span>
              </div>

              <nav aria-label="Primary navigation" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
                {visibleNavItems.map(({ id, label, Icon }, navIdx) => {
                  const active = activeTab === id;
                  return (
                    <motion.button
                      key={id}
                      {...getSubItemRevealMotion(
                        welcomeRevealActive,
                        getNavItemRevealDelay(navIdx),
                        welcomeRevealLowGpu,
                        'x',
                        -18
                      )}
                      type="button"
                      onClick={() => selectTab(id)}
                      className={`nav-tab-btn group relative w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium cursor-pointer whitespace-nowrap ${
                        active
                          ? 'text-[var(--accent-ink)]'
                          : 'text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="desktop-nav-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.75 }}
                          className="nav-tab-active-pill absolute inset-0 rounded-xl bg-[var(--bg)] border"
                        />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 relative z-10 transition-colors ${
                          active ? 'text-[var(--accent-ink)]' : 'group-hover:text-[var(--ui-glow)]'
                        }`}
                        strokeWidth={1.65}
                      />
                      <span className="relative z-10">{label}</span>
                    </motion.button>
                  );
                })}
              </nav>

              <div className="p-3 border-t border-[var(--border)]">
                <div className="px-2 py-1 text-xs text-[var(--muted)] truncate">
                  {user.displayName || user.email || 'Account'}
                </div>
              </div>
            </motion.aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0">
              {/* Top Header */}
              <motion.header
                key={`header-${welcomeRevealKey}`}
                {...getShellChromeRevealMotion(
                  welcomeRevealActive,
                  'y',
                  -28,
                  welcomeRevealLowGpu,
                  WELCOME_REVEAL_DELAYS.header
                )}
                className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-[var(--border)] bg-[var(--surface)] [background-image:var(--surface-gradient)]"
              >
            <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="md:hidden text-base font-semibold tracking-tight whitespace-nowrap">
                  WinterArc
                </span>
                <span className="hidden md:inline text-sm font-medium text-[var(--muted)] whitespace-nowrap">
                  {TAB_LABELS[activeTab]}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(!isOnline || syncNote) && (
                  <span className="text-xs text-[var(--muted)] mr-1 whitespace-nowrap">
                    {syncNote || 'Offline · will retry when online'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => selectTab('customize')}
                  aria-label="Customize"
                  aria-pressed={activeTab === 'customize'}
                  title="Customize theme & palette"
                  className={`h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'customize'
                      ? 'glow-btn-primary border-[var(--accent)] accent-fill text-[var(--accent-fg)]'
                      : 'glow-btn border-[var(--border)] bg-[var(--bg)] text-[var(--text)]'
                  }`}
                >
                  <Palette className="w-4 h-4" strokeWidth={1.6} />
                  <span className="hidden sm:inline">Theme</span>
                </button>

                <button
                  type="button"
                  onClick={toggleAmbientMotion}
                  aria-label={
                    ambientMotionOn
                      ? 'Turn off ambient animations'
                      : 'Turn on ambient animations'
                  }
                  aria-pressed={ambientMotionOn}
                  title={
                    ambientMotionOn
                      ? 'Ambient animations: On (click for low-GPU mode)'
                      : 'Ambient animations: Off (low-GPU mode — click to restore)'
                  }
                  className={`glow-btn relative h-10 w-10 rounded-xl border flex items-center justify-center cursor-pointer overflow-hidden transition-colors ${
                    ambientMotionOn
                      ? 'border-[var(--border)] bg-[var(--bg)] text-[var(--accent-ink)]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)]'
                  }`}
                >
                  <Wind
                    className={`w-4 h-4 transition-opacity ${ambientMotionOn ? 'opacity-100' : 'opacity-45'}`}
                    strokeWidth={1.65}
                  />
                  {!ambientMotionOn && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute w-5 h-[1.5px] bg-current rotate-45 rounded-full"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDarkDom ? 'Switch to light mode' : 'Switch to dark mode'}
                  title={isDarkDom ? 'Light mode' : 'Dark mode'}
                  className="glow-btn h-10 w-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] cursor-pointer overflow-hidden"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={isDarkDom ? 'sun' : 'moon'}
                      initial={{ opacity: 0, rotate: -65, scale: 0.7 }}
                      animate={{ opacity: 1, rotate: 0, scale: 1 }}
                      exit={{ opacity: 0, rotate: 65, scale: 0.7 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="inline-flex items-center justify-center"
                    >
                      {isDarkDom ? (
                        <Sun className="w-4 h-4" strokeWidth={1.6} />
                      ) : (
                        <Moon className="w-4 h-4" strokeWidth={1.6} />
                      )}
                    </motion.span>
                  </AnimatePresence>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!loadedChunks.SettingsModal) {
                      void loadSettingsChunk().then(() => setChunkTick((n) => n + 1));
                    }
                    setSettingsOpen(true);
                  }}
                  aria-label="Open settings"
                  title="Settings"
                  className="glow-btn h-10 w-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center text-[var(--text)] cursor-pointer"
                >
                  <Settings className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            </div>
          </motion.header>

          {/* Active Tab Viewport with Instant, Zero-Deadlock Directional GPU Slide */}
          <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8 overflow-x-clip">
            <motion.div
              key={activeTab}
              initial={
                navDirection === 0
                  ? false
                  : { opacity: 0, x: navDirection > 0 ? 10 : -10 }
              }
              animate={{ opacity: 1, x: 0 }}
              transition={TAB_ENTER_TRANSITION}
            >
              {activeTab === 'dashboard' && (
                <DashboardTab
                  selectedDate={selectedDate}
                  dateDirection={dateDirection}
                  onChangeDate={handleChangeDate}
                  onNavigate={selectTab}
                  welcomeRevealKey={welcomeRevealKey}
                  welcomeRevealActive={welcomeRevealActive}
                  // Honor the live ambient-motion toggle in addition to any active welcome-reveal snapshot so Wrapped & festive styling respond immediately.
                  lowGpuMotion={welcomeRevealLowGpu || !ambientMotionOn}
                />
              )}
              {activeTab === 'workout' && loadedChunks.WorkoutTab && (
                <loadedChunks.WorkoutTab
                  selectedDate={selectedDate}
                  dateDirection={dateDirection}
                  onChangeDate={handleChangeDate}
                />
              )}
              {activeTab === 'food' && foodEnabled && loadedChunks.FoodTab && (
                <loadedChunks.FoodTab
                  selectedDate={selectedDate}
                  dateDirection={dateDirection}
                  onChangeDate={handleChangeDate}
                />
              )}
              {activeTab === 'water' && waterEnabled && loadedChunks.WaterTab && (
                <loadedChunks.WaterTab
                  selectedDate={selectedDate}
                  dateDirection={dateDirection}
                  onChangeDate={handleChangeDate}
                />
              )}
              {activeTab === 'body' && bodyEnabled && loadedChunks.BodyTab && (
                <loadedChunks.BodyTab
                  selectedDate={selectedDate}
                  dateDirection={dateDirection}
                  onChangeDate={handleChangeDate}
                />
              )}
              {activeTab === 'milestones' && milestonesEnabled && loadedChunks.MilestonesTab && (
                <loadedChunks.MilestonesTab
                  onOpenWorkoutDate={(dateKey) => {
                    setDateDirection(0);
                    setSelectedDate(dateKey);
                    selectTab('workout');
                  }}
                  onStartWorkout={() => selectTab('workout')}
                />
              )}
              {activeTab === 'consistency' && consistencyEnabled && loadedChunks.ConsistencyTab && (
                <loadedChunks.ConsistencyTab
                  onOpenWorkoutDate={(dateKey) => {
                    setDateDirection(0);
                    setSelectedDate(dateKey);
                    selectTab('workout');
                  }}
                  onOpenFoodDate={
                    foodEnabled
                      ? (dateKey) => {
                          setDateDirection(0);
                          setSelectedDate(dateKey);
                          selectTab('food');
                        }
                      : undefined
                  }
                  onOpenNaamJapDate={
                    naamJapEnabled
                      ? (dateKey) => {
                          setDateDirection(0);
                          setSelectedDate(dateKey);
                          selectTab('naamjap');
                        }
                      : undefined
                  }
                />
              )}
              {activeTab === 'naamjap' && naamJapEnabled && loadedChunks.NaamJapTab && (
                <loadedChunks.NaamJapTab
                  selectedDate={selectedDate}
                  dateDirection={dateDirection}
                  onChangeDate={handleChangeDate}
                />
              )}
              {activeTab === 'customize' && loadedChunks.CustomizeTab && (
                <loadedChunks.CustomizeTab />
              )}
            </motion.div>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar — extends seamlessly behind system gesture navigation bar */}
      <motion.nav
        key={`mobile-nav-${welcomeRevealKey}`}
        {...getShellChromeRevealMotion(
          welcomeRevealActive,
          'y',
          26,
          welcomeRevealLowGpu,
          WELCOME_REVEAL_DELAYS.header
        )}
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] [background-image:var(--surface-gradient)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className={`h-16 grid ${getMobileNavGridColsClass(visibleNavItems.length)}`}>
          {visibleNavItems.map(({ id, label, mobileLabel, Icon }) => {
            const active = activeTab === id;
            const iconClass =
              visibleNavItems.length <= 5
                ? 'w-5 h-5'
                : visibleNavItems.length === 6
                ? 'w-[18px] h-[18px]'
                : 'w-4 h-4';
            const labelClass =
              visibleNavItems.length <= 5
                ? 'text-[11px]'
                : visibleNavItems.length === 6
                ? 'text-[10px]'
                : 'text-[9px]';
            return (
              <motion.button
                key={id}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => selectTab(id)}
                aria-label={label}
                className={`relative flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[var(--accent-ink)]' : 'text-[var(--muted)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-bar"
                    transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.75 }}
                    className="nav-mobile-active-bar absolute top-0 left-1 right-1 h-0.5 rounded-full bg-[var(--accent-ink)]"
                  />
                )}
                <Icon className={iconClass} strokeWidth={1.65} />
                <span className={`${labelClass} font-medium truncate max-w-full px-0.5`}>
                  {mobileLabel}
                </span>
              </motion.button>
            );
          })}
        </div>
      </motion.nav>

        <ScrollNavButtons activeTab={activeTab} />
          </>
        )}

        {settingsOpen && loadedChunks.SettingsModal && (
          <loadedChunks.SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            onReplayWelcome={() => startWelcomeReveal(!ambientMotionOn, false)}
          />
        )}
        <TabSetupModal
          open={activeOnboardingStep === 'naam_jap'}
          onSave={handleTabSetupSave}
        />
        <ThemeOnboardingModal
          open={activeOnboardingStep === 'theme'}
          onContinue={handleThemeOnboardingContinue}
        />
        <AmbientMotionOptInModal
          open={activeOnboardingStep === 'ambient_motion'}
          onChoose={handleAmbientMotionPromptChoice}
        />
        <WelcomeRevealCurtain
          phase={welcomeRevealPhase}
          lowGpu={welcomeRevealLowGpu}
          accentHex={curtainAccentHex}
          surfacePreviewHex={curtainSurfaceHex}
          naamJapEnabled={naamJapEnabled}
          naamJapGlowHex={curtainOrbGlowHex}
          fromSealedStage={revealFromSealed}
        />
        <WelcomeRevealPill phase={welcomeRevealPhase} />
        <AnimatePresence>
          {swUpdateReady && (
            <motion.div
              key="sw-update-banner"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              role="status"
              className="fixed left-4 right-4 md:left-auto md:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6 z-50 md:max-w-xs surface-card border border-[var(--accent-ink)] px-3.5 py-2.5 shadow-lg flex items-center justify-between gap-3 text-xs"
            >
              <span className="font-medium text-[var(--text)]">
                {swUpdating ? 'Updating app…' : 'New update ready'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={swUpdating}
                  onClick={() => {
                    // Shared helper (pwaRecovery.ts) stamps the post-update cooldown handoff
                    // before activating the waiting SW or doing a cache-busted reload.
                    setSwUpdating(true);
                    applyLatestAppUpdate();
                  }}
                  className="h-7 px-2.5 rounded-lg accent-fill text-[var(--accent-fg)] font-semibold cursor-pointer disabled:opacity-70"
                >
                  {swUpdating ? 'Updating…' : 'Update'}
                </button>
                <button
                  type="button"
                  disabled={swUpdating}
                  onClick={() => setSwUpdateReady(false)}
                  className="h-7 px-2 rounded-lg text-[var(--muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                >
                  Later
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  };

  return (
    /* Link: ambientMotionOn mirrors html[data-ambient-motion="on"|"off"] (src/utils/ambientMotion.ts & src/index.css).
     * Switching reducedMotion to "always" in low-GPU mode immediately disables all Motion springs, layout shifts,
     * and tab/modal transitions so idle & navigation CPU/GPU usage stays minimal on desktop GPUs and mobile phones. */
    <MotionConfig reducedMotion={ambientMotionOn ? 'user' : 'always'}>
      <WinterArcIntro
        ready={isAppReady}
        onPhaseChange={setIntroPhase}
      />
      {renderContent()}
    </MotionConfig>
  );
};
