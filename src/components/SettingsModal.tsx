/**
 * @file src/components/SettingsModal.tsx
 * Lazy-loaded global Settings modal covering profile/targets, units, rest alert sound presets, push notifications, PWA install/update, backup export/import, and account deletion.
 *
 * Links:
 * - Imports: src/components/HighlightText.tsx, src/components/InteractiveTiltCard.tsx, src/components/ModalPortal.tsx, src/components/PWAInstallButton.tsx, src/context/GymDataContext.tsx, src/types.ts, src/utils/ambientMotion.ts, src/utils/calculations.ts, src/utils/pwaAutoUpdate.ts, src/utils/pwaRecovery.ts (+2 more)
 * - Imported by: src/AuthGateAndShell.tsx [dynamic]
 * - Note: Loaded dynamically by AuthGateAndShell. Directly linked to restAlertSounds.ts, pushNotifications.ts, pwaAutoUpdate.ts, pwaRecovery.ts, and GymDataContext.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useGymData } from '../context/GymDataContext';
import { HighlightText } from './HighlightText';
import { PWAInstallButton } from './PWAInstallButton';
import { InteractiveTiltCard } from './InteractiveTiltCard';
import { ModalPortal } from './ModalPortal';
import {
  MODAL_BACKDROP_MOTION,
  MODAL_BACKDROP_STYLE,
  MODAL_CARD_MOTION,
  MODAL_CARD_STYLE,
} from '../utils/modalMotion';
import type { DayKey, Goal, Sex, Unit } from '../types';
import {
  calculateSuggestedTargets,
  cmToFtIn,
  displayWeightNumber,
  ftInToCm,
  generateCsvExport,
  lbsToKg,
  searchExercises,
  toLocalDateKey,
} from '../utils/calculations';
import {
  AMBIENT_MOTION_EVENT,
  applyAmbientMotionToDom,
  getAmbientMotionEnabled,
  isDeleteConfirmationValid,
} from '../utils/ambientMotion';
import {
  CUSTOMIZABLE_TAB_OPTIONS,
  buildSettingsPatchForTabToggle,
  isTabVisible,
} from '../utils/tabPreferences';
import {
  SW_UPDATE_CLEARED_EVENT,
  SW_UPDATE_READY_EVENT,
  formatBuiltAtLabel,
  getCurrentAppBuiltAt,
  getCurrentAppVersion,
  hasRecentPwaUpdateHandoff,
  shouldShowSwUpdateBanner,
} from '../utils/pwaAutoUpdate';
import {
  applyLatestAppUpdate,
  checkForAppUpdate,
  clearSwUpdateReadyFlag,
  fetchLiveVersionManifest,
  type AppUpdateCheckResult,
} from '../utils/pwaRecovery';

const DAY_ORDER: Array<{ id: DayKey; name: string }> = [
  { id: 'mon', name: 'Monday' },
  { id: 'tue', name: 'Tuesday' },
  { id: 'wed', name: 'Wednesday' },
  { id: 'thu', name: 'Thursday' },
  { id: 'fri', name: 'Friday' },
  { id: 'sat', name: 'Saturday' },
  { id: 'sun', name: 'Sunday' },
];

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onReplayWelcome?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose, onReplayWelcome }) => {
  const {
    user,
    profile,
    settings,
    exercises,
    templates,
    workouts,
    foodLogs,
    waterLogs,
    sleepLogs,
    weightLogs,
    naamJapLogs,
    saveProfile,
    saveSettings,
    saveTemplate,
    exportBackupJson,
    importBackupJson,
    signOut,
    deleteAccount,
  } = useGymData();

  const unit = settings?.unit ?? 'kg';
  const [goal, setGoal] = useState<Goal>(profile?.goal ?? 'maintain');
  const [weightVal, setWeightVal] = useState<string>(
    profile?.weightKg ? String(displayWeightNumber(profile.weightKg, unit)) : ''
  );
  const fi = cmToFtIn(profile?.heightCm ?? 170);
  const [feet, setFeet] = useState<string>(profile?.heightCm ? String(fi.ft) : '');
  const [inches, setInches] = useState<string>(profile?.heightCm ? String(fi.inches) : '');
  const [age, setAge] = useState<string>(profile?.age ? String(profile.age) : '');
  const [sex, setSex] = useState<Sex>(profile?.sex ?? 'male');
  const [activityDays, setActivityDays] = useState<string>(
    profile?.activityDays !== undefined ? String(profile.activityDays) : ''
  );

  const [calTarget, setCalTarget] = useState<string>(String(settings?.calorieTarget ?? 2000));
  const [protTarget, setProtTarget] = useState<string>(String(settings?.proteinTarget ?? 100));
  const [waterTarget, setWaterTarget] = useState<string>(String(settings?.waterTargetMl ?? 2500));
  const [malaGoalInput, setMalaGoalInput] = useState<string>(
    String(settings?.naamJapTargetMalas ?? 16)
  );

  const [editingDay, setEditingDay] = useState<DayKey | null>(null);
  const [editingDayLabel, setEditingDayLabel] = useState<string>('');
  const [templateExQuery, setTemplateExQuery] = useState<string>('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [ambientMotionOn, setAmbientMotionOn] = useState<boolean>(() =>
    getAmbientMotionEnabled(user?.uid)
  );
  // Manual update check state linked to /version.json (vite.config.ts -> pwaAutoUpdate.ts -> pwaRecovery.ts).
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateCheckResult, setUpdateCheckResult] = useState<AppUpdateCheckResult | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentAppVersion = useMemo(() => getCurrentAppVersion(), []);
  const currentAppBuiltAt = useMemo(() => getCurrentAppBuiltAt(), []);

  useEffect(() => {
    const syncAmbient = () => setAmbientMotionOn(getAmbientMotionEnabled(user?.uid));
    syncAmbient();
    window.addEventListener(AMBIENT_MOTION_EVENT, syncAmbient);
    return () => window.removeEventListener(AMBIENT_MOTION_EVENT, syncAmbient);
  }, [open, user?.uid]);

  // If the background Service Worker detects an update while Settings is open, verify against
  // the post-update cooldown and live /version.json before surfacing it so already-installed
  // updates never reappear. Also clears stale 'update-available' UI on SW_UPDATE_CLEARED_EVENT.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let verifySeq = 0;

    const markSwReady = () => {
      if (hasRecentPwaUpdateHandoff()) {
        clearSwUpdateReadyFlag();
        return;
      }
      const seq = ++verifySeq;
      void fetchLiveVersionManifest(5000).then((manifest) => {
        if (cancelled || seq !== verifySeq) return;
        const shouldShow = shouldShowSwUpdateBanner({
          hasRecentHandoff: hasRecentPwaUpdateHandoff(),
          currentVersion: currentAppVersion,
          remoteVersion: manifest?.version ?? null,
        });
        if (!shouldShow) {
          clearSwUpdateReadyFlag();
          return;
        }
        setUpdateCheckResult((prev) => ({
          status: 'update-available',
          currentVersion: currentAppVersion,
          currentBuiltAt: currentAppBuiltAt,
          latestVersion: manifest?.version ?? prev?.latestVersion ?? null,
          latestBuiltAt: manifest?.builtAt ?? prev?.latestBuiltAt ?? null,
        }));
      });
    };

    const onSwCleared = () => {
      verifySeq += 1;
      setUpdateCheckResult((prev) => (prev?.status === 'update-available' ? null : prev));
    };

    if ((window as unknown as { __winterArcUpdateReady?: boolean }).__winterArcUpdateReady) {
      markSwReady();
    }
    window.addEventListener(SW_UPDATE_READY_EVENT, markSwReady);
    window.addEventListener(SW_UPDATE_CLEARED_EVENT, onSwCleared);
    return () => {
      cancelled = true;
      window.removeEventListener(SW_UPDATE_READY_EVENT, markSwReady);
      window.removeEventListener(SW_UPDATE_CLEARED_EVENT, onSwCleared);
    };
  }, [open, currentAppVersion, currentAppBuiltAt]);

  // Fetches live /version.json (via pwaRecovery.ts -> checkForAppUpdate) and updates inline status without reloading.
  const handleCheckForUpdates = async () => {
    if (checkingUpdate || applyingUpdate) return;
    setCheckingUpdate(true);
    try {
      const result = await checkForAppUpdate();
      setUpdateCheckResult(result);
    } finally {
      setCheckingUpdate(false);
    }
  };

  // Triggers the waiting Service Worker handoff or cache-busted reload via pwaRecovery.ts -> applyLatestAppUpdate.
  const handleApplyUpdate = () => {
    if (applyingUpdate) return;
    setApplyingUpdate(true);
    applyLatestAppUpdate();
  };

  useEffect(() => {
    if (!open) {
      setDeleteDialogOpen(false);
      setDeleteConfirmText('');
      setDeleteAcknowledged(false);
      setDeleteError(null);
      setDeletingAccount(false);
    }
  }, [open]);

  const prevOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return;
    }
    if (prevOpenRef.current) return;
    prevOpenRef.current = true;
    setGoal(profile?.goal ?? 'maintain');
    setWeightVal(profile?.weightKg ? String(displayWeightNumber(profile.weightKg, unit)) : '');
    const nextFi = cmToFtIn(profile?.heightCm ?? 170);
    setFeet(profile?.heightCm ? String(nextFi.ft) : '');
    setInches(profile?.heightCm ? String(nextFi.inches) : '');
    setAge(profile?.age ? String(profile.age) : '');
    setSex(profile?.sex ?? 'male');
    setActivityDays(profile?.activityDays !== undefined ? String(profile.activityDays) : '');
    setCalTarget(String(settings?.calorieTarget ?? 2000));
    setProtTarget(String(settings?.proteinTarget ?? 100));
    setWaterTarget(String(settings?.waterTargetMl ?? 2500));
    setMalaGoalInput(String(settings?.naamJapTargetMalas ?? 16));
    setSaveFeedback(null);
    setImportStatus(null);
    setEditingDay(null);
  }, [open, profile, settings, unit]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deletingAccount) return;
      if (deleteDialogOpen) {
        setDeleteDialogOpen(false);
        setDeleteConfirmText('');
        setDeleteAcknowledged(false);
        setDeleteError(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, deleteDialogOpen, deletingAccount]);

  const computedWeightKg = useMemo(() => {
    const parsed = parseFloat(weightVal);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return profile?.weightKg || 65;
    }
    const kg = unit === 'lbs' ? lbsToKg(parsed) : parsed;
    return Math.min(400, Math.max(20, Math.round(kg * 100) / 100));
  }, [weightVal, unit, profile?.weightKg]);

  const computedHeightCm = useMemo(() => {
    const parsedFt = Number(feet);
    const parsedIn = Number(inches);
    if (!feet.trim() && !inches.trim() && profile?.heightCm) {
      return profile.heightCm;
    }
    const safeFt = Math.min(8, Math.max(3, Number.isFinite(parsedFt) ? Math.round(parsedFt) : 5));
    const safeIn = Math.min(11, Math.max(0, Number.isFinite(parsedIn) ? Math.round(parsedIn) : 0));
    return ftInToCm(safeFt, safeIn);
  }, [feet, inches, profile?.heightCm]);

  const suggested = useMemo(
    () =>
      calculateSuggestedTargets({
        heightCm: computedHeightCm,
        weightKg: computedWeightKg,
        age: Math.min(110, Math.max(10, Math.round(Number(age) || profile?.age || 25))),
        sex,
        activityDays: Math.min(7, Math.max(0, Math.round(Number(activityDays) || 0))),
        goal,
      }),
    [computedHeightCm, computedWeightKg, age, profile?.age, sex, activityDays, goal]
  );

  const handleUnitSwitch = async (nextUnit: Unit) => {
    if (nextUnit === unit) return;
    setWeightVal(String(displayWeightNumber(computedWeightKg, nextUnit)));
    await saveSettings({ unit: nextUnit });
  };

  const handleUseSuggested = async () => {
    setCalTarget(String(suggested.calories));
    setProtTarget(String(suggested.protein));
    setWaterTarget(String(suggested.waterMl));
    await saveSettings({
      calorieTarget: suggested.calories,
      proteinTarget: suggested.protein,
      waterTargetMl: suggested.waterMl,
    });
    setSaveFeedback('Updated to suggested targets');
  };

  const handleSaveTargetsAndProfile = async () => {
    const safeAge = Math.min(110, Math.max(10, Math.round(Number(age) || profile?.age || 20)));
    const safeDays = Math.min(7, Math.max(0, Math.round(Number(activityDays) || 0)));
    const safeCal = Math.min(10000, Math.max(500, Math.round(Number(calTarget) || 2000)));
    const safeProt = Math.min(600, Math.max(20, Math.round(Number(protTarget) || 100)));
    const safeWater = Math.min(12000, Math.max(500, Math.round(Number(waterTarget) || 3000)));
    const safeMalaGoal = Math.min(108, Math.max(1, Math.round(Number(malaGoalInput) || 16)));

    setWeightVal(String(displayWeightNumber(computedWeightKg, unit)));
    const clampedFi = cmToFtIn(computedHeightCm);
    setFeet(String(clampedFi.ft));
    setInches(String(clampedFi.inches));
    setAge(String(safeAge));
    setActivityDays(String(safeDays));
    setCalTarget(String(safeCal));
    setProtTarget(String(safeProt));
    setWaterTarget(String(safeWater));
    setMalaGoalInput(String(safeMalaGoal));

    if (profile) {
      await saveProfile({
        heightCm: computedHeightCm,
        weightKg: computedWeightKg,
        age: safeAge,
        sex,
        activityDays: safeDays,
        goal,
        onboarded: profile.onboarded,
        seeded: profile.seeded,
      });
    }
    await saveSettings({
      calorieTarget: safeCal,
      proteinTarget: safeProt,
      waterTargetMl: safeWater,
      ...(settings?.naamJapEnabled ? { naamJapTargetMalas: safeMalaGoal } : {}),
    });
    setSaveFeedback('Saved');
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const backup = exportBackupJson();
    downloadFile(
      JSON.stringify(backup, null, 2),
      `winterarc-backup-${toLocalDateKey()}.json`,
      'application/json'
    );
  };

  const handleExportCsv = () => {
    const csv = generateCsvExport({
      workouts: Object.values(workouts),
      foodLogs: Object.values(foodLogs),
      waterLogs: Object.values(waterLogs),
      sleep: Object.values(sleepLogs),
      weights: Object.values(weightLogs),
      naamJapLogs: Object.values(naamJapLogs),
    });
    downloadFile(
      csv,
      `winterarc-export-${toLocalDateKey()}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await importBackupJson(parsed);
      setImportStatus('Backup imported.');
    } catch {
      setImportStatus('Could not import file. Make sure it is a valid WinterArc JSON backup.');
    } finally {
      e.target.value = '';
    }
  };

  const visibleExercises = useMemo(
    () => exercises.filter((ex) => !ex.hidden),
    [exercises]
  );
  const filteredTemplateExercises = useMemo(
    () => searchExercises(visibleExercises, templateExQuery).slice(0, 12),
    [visibleExercises, templateExQuery]
  );
  const exerciseNameById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e.name])),
    [exercises]
  );

  const canConfirmDelete =
    deleteAcknowledged && isDeleteConfirmationValid(deleteConfirmText) && !deletingAccount;

  const handleOpenDeleteDialog = () => {
    setDeleteConfirmText('');
    setDeleteAcknowledged(false);
    setDeleteError(null);
    setDeleteDialogOpen(true);
  };

  const handleCloseDeleteDialog = () => {
    if (deletingAccount) return;
    setDeleteDialogOpen(false);
    setDeleteConfirmText('');
    setDeleteAcknowledged(false);
    setDeleteError(null);
  };

  const handleConfirmDeleteAccount = async () => {
    if (!canConfirmDelete) return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setDeleteDialogOpen(false);
      onClose();
    } catch (err) {
      setDeleteError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not delete account data right now. Please try again.'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            style={MODAL_BACKDROP_STYLE}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
            onClick={() => {
              if (!deletingAccount && !deleteDialogOpen) onClose();
            }}
          >
            <motion.div
              {...MODAL_CARD_MOTION}
              style={MODAL_CARD_STYLE}
              className="w-full max-w-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <InteractiveTiltCard
                size="large"
                role="dialog"
                aria-modal="true"
                aria-label="Settings"
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] max-h-[90vh] flex flex-col shadow-2xl"
              >
                <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-lg font-semibold">Settings</h2>
            <p className="text-xs text-[var(--muted)]">{user?.email || 'Local preview'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* App Updates — placed at the top of Settings (moved from bottom above Install/Sign Out) so users can check without scrolling.
            Linked to /version.json via vite.config.ts -> pwaAutoUpdate.ts -> pwaRecovery.ts (checkForAppUpdate / applyLatestAppUpdate). */}
        <section className="space-y-3 pb-4 border-b border-[var(--border)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-sm font-semibold">App updates</h3>
              {/* Use break-words (not break-all) so build timestamps never split mid-time (e.g. "9:3 / 0 AM"). */}
              <p className="text-xs text-[var(--muted)] tabular-nums break-words">
                Current version: <span className="font-medium text-[var(--text)]">{currentAppVersion}</span>
                {formatBuiltAtLabel(currentAppBuiltAt) ? ` · ${formatBuiltAtLabel(currentAppBuiltAt)}` : ''}
              </p>
            </div>
            <button
              type="button"
              disabled={checkingUpdate || applyingUpdate}
              onClick={handleCheckForUpdates}
              className="h-10 px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                strokeWidth={1.7}
              />
              <span>{checkingUpdate ? 'Checking…' : 'Check for updates'}</span>
            </button>
          </div>

          {updateCheckResult?.status === 'up-to-date' && (
            <div
              role="status"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.8} />
              <div className="space-y-0.5 min-w-0">
                <p className="font-medium text-[var(--text)]">No updates available</p>
                <p className="text-[var(--muted)] tabular-nums break-words">
                  You&apos;re on the latest version ({updateCheckResult.latestVersion ?? currentAppVersion}).
                </p>
              </div>
            </div>
          )}

          {updateCheckResult?.status === 'update-available' && (
            <div
              role="status"
              className="rounded-xl border border-[var(--accent-ink)]/50 bg-[var(--bg)] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold text-[var(--text)]">New update available</p>
                <p className="text-[var(--muted)] tabular-nums break-words">
                  {updateCheckResult.latestVersion
                    ? `Installed: ${updateCheckResult.currentVersion} → Latest: ${updateCheckResult.latestVersion}`
                    : 'A newer deployment is ready to install.'}
                  {formatBuiltAtLabel(updateCheckResult.latestBuiltAt)
                    ? ` · ${formatBuiltAtLabel(updateCheckResult.latestBuiltAt)}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={applyingUpdate}
                onClick={handleApplyUpdate}
                className="h-9 px-3.5 rounded-xl accent-fill text-[var(--accent-fg)] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70 shrink-0"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.8} />
                <span>{applyingUpdate ? 'Updating…' : 'Update to latest'}</span>
              </button>
            </div>
          )}

          {updateCheckResult?.status === 'error' && (
            <p role="status" className="text-xs text-[#B5523B]">
              {updateCheckResult.message || 'Could not check for updates right now.'}
            </p>
          )}
        </section>

        {/* Units */}
        <section className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">Weight unit</div>
            <div className="text-xs text-[var(--muted)]">
              Weights always save in kg internally and convert for display
            </div>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border)] p-1 bg-[var(--bg)]">
            {(['kg', 'lbs'] as Unit[]).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => handleUnitSwitch(u)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  unit === u
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--muted)]'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </section>

        {/* Ambient Animations / Low-GPU Mode Toggle */}
        <section className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border)]">
          <div>
            <div className="text-sm font-medium">Ambient animations</div>
            <div className="text-xs text-[var(--muted)]">
              Turn off idle floating motion, continuous water waves, and extra glow layers to drop idle GPU usage on integrated graphics
            </div>
          </div>
          <div className="inline-flex rounded-xl border border-[var(--border)] p-1 bg-[var(--bg)] shrink-0">
            {[
              { label: 'Off', value: false },
              { label: 'On', value: true },
            ].map((opt) => {
              const active = ambientMotionOn === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setAmbientMotionOn(opt.value);
                    applyAmbientMotionToDom(opt.value, true, user?.uid);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Replay Welcome Reveal (pure visual transition — zero data/settings changes) */}
        {onReplayWelcome && (
          <section className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border)]">
            <div>
              <div className="text-sm font-medium">Welcome animation</div>
              <div className="text-xs text-[var(--muted)]">
                Replay the dashboard reveal transition without changing any of your data
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayWelcome();
              }}
              aria-label="Replay welcome animation"
              className="glow-btn h-9 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--text)] inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[var(--accent-ink)]" strokeWidth={1.8} />
              <span>Replay welcome</span>
            </button>
          </section>
        )}

        {/* Visible Tabs Customization */}
        <section className="space-y-3 pt-2 border-t border-[var(--border)]">
          <div>
            <h3 className="text-sm font-semibold">Visible tabs</h3>
            <p className="text-xs text-[var(--muted)]">
              Choose which trackers appear in your navigation bar and Dashboard. Dashboard and
              Workout stay on, and hiding a tab never deletes your logged data.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] divide-y divide-[var(--border)] overflow-hidden">
            {CUSTOMIZABLE_TAB_OPTIONS.map((opt) => {
              const enabled = isTabVisible(settings, opt.id);
              return (
                <div
                  key={opt.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text)]">{opt.label}</div>
                    <div className="text-[11px] text-[var(--muted)] truncate">
                      {opt.description}
                    </div>
                  </div>
                  <div className="inline-flex rounded-xl border border-[var(--border)] p-0.5 bg-[var(--surface)] shrink-0">
                    {[
                      { label: 'Off', value: false },
                      { label: 'On', value: true },
                    ].map((choice) => {
                      const active = enabled === choice.value;
                      return (
                        <button
                          key={choice.label}
                          type="button"
                          aria-pressed={active}
                          aria-label={`${opt.label} tab ${choice.label}`}
                          onClick={() =>
                            saveSettings(
                              buildSettingsPatchForTabToggle(
                                settings,
                                opt.id,
                                choice.value,
                                settings?.naamJapTargetMalas
                              )
                            )
                          }
                          className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {choice.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {settings?.naamJapEnabled && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                <label htmlFor="set-mala-goal" className="text-xs text-[var(--muted)]">
                  Daily mala goal (default 16)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="set-mala-goal"
                    type="number"
                    min={1}
                    max={108}
                    value={malaGoalInput}
                    onChange={(e) => setMalaGoalInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const parsed = Math.min(108, Math.max(1, Math.round(Number(malaGoalInput) || 16)));
                        setMalaGoalInput(String(parsed));
                        saveSettings({ naamJapTargetMalas: parsed });
                      }
                    }}
                    onBlur={() => {
                      const parsed = Math.min(108, Math.max(1, Math.round(Number(malaGoalInput) || 16)));
                      setMalaGoalInput(String(parsed));
                      saveSettings({ naamJapTargetMalas: parsed });
                    }}
                    className="w-16 h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs tabular-nums text-center"
                  />
                  <span className="text-xs text-[var(--muted)]">malas/day</span>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text)]">
                      Brahma Muhurat (5–6 AM)
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      Daily wake-up check-in, streaks, and chant timer inside Naam Jap
                    </div>
                  </div>
                  <div className="inline-flex rounded-xl border border-[var(--border)] p-0.5 bg-[var(--surface)] shrink-0">
                    {[
                      { label: 'Off', value: false },
                      { label: 'On', value: true },
                    ].map((opt) => {
                      const active = Boolean(settings?.brahmaMuhuratEnabled) === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          aria-pressed={active}
                          aria-label={`Brahma Muhurat ${opt.label}`}
                          onClick={() =>
                            saveSettings({
                              brahmaMuhuratEnabled: opt.value,
                              ...(opt.value && !settings?.brahmaMuhuratMinutes
                                ? { brahmaMuhuratMinutes: 60 }
                                : {}),
                            })
                          }
                          className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'text-[var(--muted)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {settings?.brahmaMuhuratEnabled && (
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
                    <span className="text-xs text-[var(--muted)]">Default session timer</span>
                    <div className="inline-flex rounded-lg border border-[var(--border)] p-0.5 bg-[var(--surface)]">
                      {([30, 45, 60] as const).map((mins) => {
                        const active = (settings?.brahmaMuhuratMinutes ?? 60) === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            aria-pressed={active}
                            onClick={() => saveSettings({ brahmaMuhuratMinutes: mins })}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                              active
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'text-[var(--muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            {mins}m
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Body Stats & Goal */}
        <section className="space-y-3 pt-2 border-t border-[var(--border)]">
          <h3 className="text-sm font-semibold">Body stats &amp; goal</h3>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'muscle_gain', label: 'Muscle gain' },
                { id: 'maintain', label: 'Maintain' },
                { id: 'fat_loss', label: 'Fat loss' },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGoal(g.id)}
                className={`h-10 rounded-xl border text-xs font-medium cursor-pointer ${
                  goal === g.id
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border)] bg-[var(--bg)]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label htmlFor="set-wt" className="block text-xs text-[var(--muted)] mb-1">
                Weight ({unit})
              </label>
              <input
                id="set-wt"
                type="number"
                step="0.1"
                value={weightVal}
                onChange={(e) => setWeightVal(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="set-ft" className="block text-xs text-[var(--muted)] mb-1">
                Height (ft)
              </label>
              <input
                id="set-ft"
                type="number"
                value={feet}
                onChange={(e) => setFeet(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="set-in" className="block text-xs text-[var(--muted)] mb-1">
                Height (in)
              </label>
              <input
                id="set-in"
                type="number"
                value={inches}
                onChange={(e) => setInches(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="set-age" className="block text-xs text-[var(--muted)] mb-1">
                Age
              </label>
              <input
                id="set-age"
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="set-days" className="block text-xs text-[var(--muted)] mb-1">
                Days / wk
              </label>
              <input
                id="set-days"
                type="number"
                min={0}
                max={7}
                value={activityDays}
                onChange={(e) => setActivityDays(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(['male', 'female'] as Sex[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSex(s)}
                className={`h-9 px-3 rounded-xl border text-xs font-medium capitalize cursor-pointer ${
                  sex === s
                    ? 'border-[var(--accent)] bg-[var(--bg)] text-[var(--text)]'
                    : 'border-[var(--border)] text-[var(--muted)]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </section>

        {/* Suggested & Editable Targets */}
        <section className="space-y-3 pt-2 border-t border-[var(--border)]">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-[var(--muted)]">Mifflin-St Jeor suggestion</div>
              <div className="text-xs font-medium tabular-nums mt-0.5">
                {suggested.calories} kcal · {suggested.protein} g protein · {suggested.waterMl} ml water
              </div>
            </div>
            <button
              type="button"
              onClick={handleUseSuggested}
              className="h-9 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
            >
              Use these
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="t-cal" className="block text-xs text-[var(--muted)] mb-1">
                Calories (kcal)
              </label>
              <input
                id="t-cal"
                type="number"
                value={calTarget}
                onChange={(e) => setCalTarget(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="t-prot" className="block text-xs text-[var(--muted)] mb-1">
                Protein (g)
              </label>
              <input
                id="t-prot"
                type="number"
                value={protTarget}
                onChange={(e) => setProtTarget(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="t-water" className="block text-xs text-[var(--muted)] mb-1">
                Water (ml)
              </label>
              <input
                id="t-water"
                type="number"
                step="100"
                value={waterTarget}
                onChange={(e) => setWaterTarget(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSaveTargetsAndProfile}
              className="h-10 px-4 rounded-xl accent-fill text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
            >
              Save stats &amp; targets
            </button>
            {saveFeedback && (
              <span className="text-xs font-medium text-[#6B7F4E]">{saveFeedback}</span>
            )}
          </div>
        </section>

        {/* Editable Weekly Plan */}
        <section className="space-y-3 pt-2 border-t border-[var(--border)]">
          <h3 className="text-sm font-semibold">Weekly plan</h3>
          <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]">
            {DAY_ORDER.map((day) => {
              const tpl = templates[day.id];
              const isEditing = editingDay === day.id;
              return (
                <div key={day.id} className="p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold">{day.name}</span>
                      <span className="text-xs text-[var(--muted)] ml-2">
                        {tpl?.isRest ? 'Rest' : tpl?.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          if (tpl) {
                            const nextLabel =
                              editingDayLabel.trim() || (tpl.isRest ? 'Rest' : 'Workout');
                            if (nextLabel !== tpl.label) {
                              saveTemplate({ ...tpl, label: nextLabel });
                            }
                          }
                          setEditingDay(null);
                        } else {
                          setEditingDay(day.id);
                          setEditingDayLabel(tpl?.label ?? '');
                          setTemplateExQuery('');
                        }
                      }}
                      className="text-xs text-[var(--accent-ink)] font-medium cursor-pointer shrink-0"
                    >
                      {isEditing ? 'Done' : 'Edit'}
                    </button>
                  </div>

                  {isEditing && tpl && (
                    <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label={`${day.name} label`}
                          value={editingDayLabel}
                          onChange={(e) => setEditingDayLabel(e.target.value)}
                          onBlur={() => {
                            const nextLabel = editingDayLabel.trim() || (tpl.isRest ? 'Rest' : 'Workout');
                            setEditingDayLabel(nextLabel);
                            if (nextLabel !== tpl.label) {
                              saveTemplate({ ...tpl, label: nextLabel });
                            }
                          }}
                          className="flex-1 h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs"
                        />
                        <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tpl.isRest}
                            onChange={(e) => {
                              const nextLabel = e.target.checked
                                ? 'Rest'
                                : tpl.label === 'Rest'
                                ? 'Workout'
                                : tpl.label;
                              setEditingDayLabel(nextLabel);
                              saveTemplate({
                                ...tpl,
                                isRest: e.target.checked,
                                label: nextLabel,
                              });
                            }}
                          />
                          <span>Rest day</span>
                        </label>
                      </div>

                      {!tpl.isRest && (
                        <>
                          <div className="space-y-1">
                            {tpl.exerciseIds.map((exId, idx) => (
                              <div
                                key={`${exId}-${idx}`}
                                className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-[var(--bg)]"
                              >
                                <span>{exerciseNameById.get(exId) || exId}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    saveTemplate({
                                      ...tpl,
                                      exerciseIds: tpl.exerciseIds.filter((_, i) => i !== idx),
                                    })
                                  }
                                  aria-label={`Remove ${exerciseNameById.get(exId) || exId} from ${day.name}`}
                                  className="text-[var(--muted)] hover:text-[#B5523B] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="space-y-2">
                            <div className="relative">
                              <Search
                                className="w-3.5 h-3.5 text-[var(--muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                strokeWidth={1.6}
                              />
                              <input
                                type="text"
                                inputMode="search"
                                autoComplete="off"
                                spellCheck={false}
                                aria-label={`Search exercises to add to ${day.name}`}
                                placeholder="Search exercises to add..."
                                value={templateExQuery}
                                onChange={(e) => setTemplateExQuery(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key !== 'Enter') return;
                                  e.preventDefault();
                                  const first = filteredTemplateExercises[0];
                                  if (!first) return;
                                  saveTemplate({
                                    ...tpl,
                                    exerciseIds: [...tpl.exerciseIds, first.id],
                                  });
                                  setTemplateExQuery('');
                                }}
                                className="w-full h-9 pl-8 pr-8 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs"
                              />
                              {templateExQuery && (
                                <button
                                  type="button"
                                  onClick={() => setTemplateExQuery('')}
                                  aria-label={`Clear ${day.name} exercise search`}
                                  className="h-7 w-7 rounded-md flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                                >
                                  <X className="w-3 h-3" strokeWidth={1.8} />
                                </button>
                              )}
                            </div>

                            {templateExQuery.trim() && (
                              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] divide-y divide-[var(--border)] max-h-44 overflow-y-auto">
                                {filteredTemplateExercises.length === 0 ? (
                                  <div className="px-3 py-2.5 text-xs text-[var(--muted)]">
                                    No exercises match &ldquo;{templateExQuery.trim()}&rdquo;
                                  </div>
                                ) : (
                                  filteredTemplateExercises.map((ex) => (
                                    <button
                                      key={ex.id}
                                      type="button"
                                      onClick={() => {
                                        saveTemplate({
                                          ...tpl,
                                          exerciseIds: [...tpl.exerciseIds, ex.id],
                                        });
                                        setTemplateExQuery('');
                                      }}
                                      className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[var(--surface)] transition-colors cursor-pointer"
                                    >
                                      <div className="min-w-0">
                                        <div className="text-xs font-medium truncate">
                                          <HighlightText text={ex.name} query={templateExQuery} />
                                        </div>
                                        <div className="text-[11px] text-[var(--muted)] truncate">
                                          {ex.category} · {ex.type}
                                        </div>
                                      </div>
                                      <Plus className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" strokeWidth={1.7} />
                                    </button>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Backup & Restore */}
        <section className="space-y-3 pt-2 border-t border-[var(--border)]">
          <h3 className="text-sm font-semibold">Backup &amp; Export</h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="h-10 px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-10 px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
            />
          </div>
          {importStatus && <p className="text-xs text-[var(--muted)]">{importStatus}</p>}
        </section>

        {/* Moved "App updates" section to the top of Settings (directly under the header, above Weight unit) so users don't have to scroll down to check for updates. */}

        {/* Install PWA & Sign Out */}
        <section className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="settings" />
          </div>

          <button
            type="button"
            onClick={signOut}
            className="h-10 px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[#B5523B] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Sign out</span>
          </button>
        </section>

        {/* Danger Zone */}
        <section className="space-y-3 pt-4 border-t border-[#B5523B]/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#B5523B]/35 bg-[#B5523B]/8 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#B5523B]">
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>Danger zone</span>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                Permanently erase all profile, workout, food, water, sleep, weight, and Naam Jap
                data for this account. Signing in again with this Google ID will start fresh as a
                brand-new account.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenDeleteDialog}
              className="h-10 px-3.5 rounded-xl border border-[#B5523B]/55 bg-[#B5523B]/15 hover:bg-[#B5523B]/25 text-xs font-semibold text-[#B5523B] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>Delete this account</span>
            </button>
          </div>
        </section>
                </div>
              </InteractiveTiltCard>
            </motion.div>

          {/* Multi-step Account Deletion Safety Confirmation */}
          <AnimatePresence>
            {deleteDialogOpen && (
              <motion.div
                {...MODAL_BACKDROP_MOTION}
                style={MODAL_BACKDROP_STYLE}
                className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseDeleteDialog();
                }}
              >
                <motion.div
                  {...MODAL_CARD_MOTION}
                  style={MODAL_CARD_STYLE}
                  className="w-full max-w-md"
                  onClick={(e) => e.stopPropagation()}
                >
                  <InteractiveTiltCard
                    size="compact"
                    sheenColor="#B5523B"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="delete-account-title"
                    aria-describedby="delete-account-desc"
                    className="rounded-2xl border border-[#B5523B]/45 bg-[var(--surface)] p-5 sm:p-6 shadow-2xl"
                  >
                    <div className="relative z-10 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-xl bg-[#B5523B]/15 border border-[#B5523B]/35 text-[#B5523B] flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" strokeWidth={1.7} />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <h3 id="delete-account-title" className="text-base font-semibold">
                        Delete this account permanently?
                      </h3>
                      <p id="delete-account-desc" className="text-xs text-[var(--muted)] leading-relaxed">
                        This permanently deletes all saved data for{' '}
                        <span className="font-medium text-[var(--text)]">
                          {user?.email || 'this account'}
                        </span>
                        —including your profile, workouts, templates, meals, water logs, sleep,
                        weight history, Naam Jap logs, and preferences. Signing in again will start
                        completely fresh from onboarding.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
                    <span className="text-[11px] text-[var(--muted)]">
                      Want a copy before deleting?
                    </span>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      disabled={deletingAccount}
                      className="text-xs font-medium text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
                      <span>Export JSON</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="flex items-start gap-2.5 text-xs text-[var(--text)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={deleteAcknowledged}
                        disabled={deletingAccount}
                        onChange={(e) => setDeleteAcknowledged(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[var(--border)] accent-[#B5523B] cursor-pointer shrink-0"
                      />
                      <span className="leading-relaxed">
                        I understand this permanently deletes all my account data and cannot be
                        undone.
                      </span>
                    </label>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="delete-account-confirm-input"
                        className="block text-xs font-medium text-[var(--muted)]"
                      >
                        Type <span className="font-mono font-semibold text-[#B5523B]">DELETE</span>{' '}
                        to confirm
                      </label>
                      <input
                        id="delete-account-confirm-input"
                        type="text"
                        value={deleteConfirmText}
                        disabled={deletingAccount}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder="DELETE"
                        autoComplete="off"
                        spellCheck={false}
                        className="w-full h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm font-mono tracking-wide focus:outline-none focus:border-[#B5523B]"
                      />
                    </div>
                  </div>

                  {deleteError && (
                    <p
                      role="alert"
                      className="text-xs text-[#B5523B] bg-[#B5523B]/10 border border-[#B5523B]/30 rounded-xl px-3 py-2"
                    >
                      {deleteError}
                    </p>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCloseDeleteDialog}
                      disabled={deletingAccount}
                      className="h-10 px-4 rounded-xl border border-[var(--border)] text-xs font-medium hover:border-[var(--accent)] cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteAccount}
                      disabled={!canConfirmDelete}
                      className="h-10 px-4 rounded-xl bg-[#B5523B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.7} />
                      <span>
                        {deletingAccount ? 'Deleting account…' : 'Permanently delete account'}
                      </span>
                    </button>
                  </div>
                    </div>
                  </InteractiveTiltCard>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
};
