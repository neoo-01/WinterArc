# WinterArc Architecture & Code-Cleaning Guide

This document maps all **97 runtime files** and **38 unit-test files** (135 total source files) ahead of the code-cleaning and efficiency pass. Every runtime file also carries an `@file` architectural header comment documenting its role, verified `Imports` / `Imported by` edges (including dynamic lazy chunks and `server.ts`), linked tests, invariants, and cleanup flags.

---

## 1. High-Level Runtime Architecture

```text
index.html
  └─ src/main.tsx
       ├─ src/index.css (side-effect import — Tailwind v4 + CSS vars + GPU keyframes)
       ├─ src/utils/themeBootstrap.ts (sync pre-mount dark/accent/gradient hydration)
       ├─ src/utils/pwaAutoUpdate.ts (prompt-mode SW update handoff)
       ├─ src/utils/pwaRecovery.ts (stale-cache crash recovery)
       └─ src/App.tsx
            ├─ src/components/ErrorBoundary.tsx
            ├─ src/context/GymDataContext.tsx  ◄──► src/firebase.ts (named Firestore DB)
            │    ├─ src/data/defaultExercises.ts
            │    ├─ src/data/defaultFoods.ts
            │    └─ src/utils/previewAuth.ts (localhost/dev-only synthetic demo mode)
            └─ src/AuthGateAndShell.tsx (auth gate, onboarding flow, nav shell)
                 ├─ Eager: DashboardTab, AuthAndOnboarding, WinterArcIntro,
                 │         WelcomeRevealStage, ThemeOnboardingModal, TabSetupModal,
                 │         AmbientMotionOptInModal, ScrollNavButtons
                 └─ Lazy dynamic imports (9 chunks):
                      WorkoutTab, FoodTab, WaterTab, NaamJapTab, BodyTab,
                      ConsistencyTab, CustomizeTab, MilestonesTab, SettingsModal

server.ts (Express + Vite dev middleware + Web Push scheduler)
  ├─ imports src/utils/pwaAutoUpdate.ts (getStaticCacheControl, shouldServeSpaFallback)
  └─ sends VAPID Web Push ──► public/push-sw.js (loaded via vite.config.ts importScripts)
```

---

## 2. Highest Fan-In Core Hubs

| File | Prod Importers | Test Importers | Role |
| --- | ---: | ---: | --- |
| `src/types.ts` | 41 | 13 | Central persisted schema & UI unions (`firestore.rules` mirror) |
| `src/utils/calculations.ts` | 28 | 4 | Local `YYYY-MM-DD` date keys, volume/PR math, TDEE targets, rename cascades |
| `src/components/ModalPortal.tsx` | 14 | 0 | `document.body` portal preventing transform/overflow clipping |
| `src/context/GymDataContext.tsx` | 14 | 0 | Auth, Firestore real-time sync, debounced writes, sanitizers, backup/restore |
| `src/utils/modalMotion.ts` | 14 | 1 | Shared Motion spring & easing tokens |
| `src/components/InteractiveTiltCard.tsx` | 12 | 0 | Shared 3D tilt/spotlight card wrapper |
| `src/utils/dayTransition.ts` | 8 | 1 | Direction-aware date slide math |
| `src/components/DateBar.tsx` | 6 | 0 | Shared day switcher bar (hosts `Wrapped` button in `rightSlot`) |
| `src/components/DayTransitionStage.tsx` | 6 | 0 | Slide wrapper paired with `DateBar` |
| `src/utils/ambientMotion.ts` | 6 | 1 | Per-user ambient particle preference + event bus |
| `src/utils/pwaAutoUpdate.ts` | 6 (+`server.ts`) | 1 | Safe `prompt`-mode SW update + HTTP cache/SPA fallback policy |
| `src/utils/touchPointer.ts` | 6 | 2 | Single-finger touch reducer & drag/tilt pointer helpers |
| `src/utils/trainingInsights.ts` | 6 | 1 | Muscle volume (`WEEKLY_SET_TARGETS`), strength standards, Wrapped summaries |
| `src/utils/tabPreferences.ts` | 5 | 1 | Optional/hidden tab sanitization & mobile bottom-dock grid class |
| `src/utils/themePalette.ts` | 5 | 1 | Accent, gradient, Naam Jap glow, and UI glow preset resolvers |

---

## 3. Critical Invariants (DO NOT BREAK During Cleanup)

1. **`firestore.rules` `hasOnly()` matching**: Every persisted document shape in `src/types.ts` and every `sanitize*` / write payload in `src/context/GymDataContext.tsx` must match `firestore.rules` verbatim. Do not remove/rename persisted fields without updating `firestore.rules` in lockstep.
2. **`server.ts` uses `src/utils/pwaAutoUpdate.ts`**: `getStaticCacheControl` and `shouldServeSpaFallback` are **actively imported by `server.ts`** — do NOT flag or remove them as unused client exports.
3. **9 lazy-loaded chunks in `src/AuthGateAndShell.tsx`**: `WorkoutTab`, `FoodTab`, `WaterTab`, `NaamJapTab`, `BodyTab`, `ConsistencyTab`, `CustomizeTab`, `MilestonesTab`, and `SettingsModal` are imported via dynamic `import(...)`. They are NOT orphans.
4. **Side-effect CSS import**: `src/index.css` is imported via `import './index.css'` in `src/main.tsx` (active, NOT an orphan).
5. **Workbox `push-sw.js` link**: `public/push-sw.js` is wired via `workbox.importScripts: ['/push-sw.js']` in `vite.config.ts` and triggered by `server.ts` Web Push routes.
6. **`prompt`-mode SW updates**: Keep `skipWaiting: false` / prompt mode in `vite.config.ts` and `pwaAutoUpdate.ts` so active workouts never auto-reload mid-set.
7. **Consistency tab stationary arrows**: In `src/components/ConsistencyTab.tsx`, the `< [Month w-[114px]] [Year w-[74px]] >` stepper MUST stay before the `<h1>` heading with fixed select widths so prev/next arrows never shift across month name lengths.
8. **Dashboard `Wrapped` button alignment & mobile stats**: Keep `DateBar`'s ISO date hidden below `sm:` so `Wrapped` shares the row with `Today` on 390px screens, and keep `WrappedModal`'s proportional stat grid so values like `8.5k kg` never truncate.
9. **Milestones rework scope**: Keep `PR timeline`, `Workout history`, and duplicate `Recent breakthroughs` removed; preserve hover/touch animated `ProgressionSparkline` and `computeMuscleGroupVolume` comments.
10. **Workout card & timer UX**: Do not re-add the removed per-exercise "Done" button in `WorkoutExerciseCard.tsx`, and keep persistent wall-clock timestamps in `src/utils/sessionTimer.ts`.
11. **Preview auth guard**: `src/utils/previewAuth.ts` synthetic demo mode (`?autostart=preview&fresh=1`) must remain strictly localhost/dev-only.
12. **Comment rule**: Every future code change/addition must include clear comments explaining what it is, why it exists, and what it links to.

---

## 4. Code-Cleaning & Efficiency Status (Phases 1–4 Completed)

### Completed Removals (Phases 1–3)
- **Orphan component deleted**: `src/components/NaamJapOptInModal.tsx` (superseded by `src/components/TabSetupModal.tsx`).
- **Unused CSS rule deleted**: `.nj-arc-smooth` in `src/index.css`.
- **Truly unused exports deleted**:
  - `src/utils/pwaAutoUpdate.ts`: `PWA_INTRO_RELOAD_WINDOW_MS`, `isIntroUpdateWindowOpen` *(kept `getStaticCacheControl` & `shouldServeSpaFallback` for `server.ts`, and `closeIntroUpdateWindow` for `WinterArcIntro.tsx`)*
  - `src/utils/restTimer.ts`: `resolveDragPresetIndex`
  - `src/utils/sessionKeepAlive.ts`: `clearStoredResumeSession`
  - `src/utils/touchPointer.ts`: `emitSyntheticTouchPointer` (+ dead `syntheticActive` flag)
  - `src/utils/workoutSessions.ts`: `isMultiSessionDay`
  - `src/utils/workspaceCache.ts`: `getLastSignedInUid`
- **Removed-feature helpers deleted (with their dead test blocks)**:
  - `src/utils/calculations.ts`: `YearMonthLineSummary`, `buildYearConsistencyLines` *(kept `getLastTimeForExercise` & `isSetPR` intentionally as reference oracles for `calculations.test.ts`)*
  - `src/utils/trainingInsights.ts`: `ALL_CATEGORIES`, `computeMuscleRecovery`, `computeSplitConsistency`, `buildPRTimelineByMonth`, `searchWorkoutHistory`
  - `src/utils/pwaAutoUpdate.ts`: `shouldTriggerIntroUpdateReload`
  - `src/utils/restTimer.ts`: `formatPresetLabel`
  - `src/utils/themeBootstrap.ts`: `buildDefaultSignInThemeSnapshot`
  - `src/utils/waterPhysics.ts`: `computeFluidBaseY`
- **Unused `package.json` deps removed**: `@google/genai`, `dotenv` *(kept `@types/web-push` for `server.ts` and `react-is` as Recharts peer dep)*.
- **Bundle splitting added in `vite.config.ts`**: Separated `vendor-firebase`, `vendor-recharts`, `vendor-motion`, `vendor-icons`, and `vendor-react` so app updates never invalidate heavy third-party caches.

### Completed Low-GPU / Minimal CPU+GPU Hardening (Phase 4)
Fixes the issue where turning animations OFF still consumed heavy GPU on discrete laptops (e.g. RTX 4050) and mobile phones:
- **`src/AuthGateAndShell.tsx`**: Switched `<MotionConfig reducedMotion="user">` to `<MotionConfig reducedMotion={ambientMotionOn ? 'user' : 'always'}>` so Framer/Motion springs, tab transitions, and modal animations stop completely in low-GPU mode.
- **`src/index.css` (`html[data-ambient-motion="off"]`)**:
  - Stops all CSS animations (`nj-*`, `wa-*`, `bm-sun-*`, `water-aura-breathe`, `winterarc-intro-bar`, `wa-exercise-focus-pulse`, `wa-anim-*`, `animate-spin/pulse/bounce/ping`).
  - Disables all `backdrop-filter` readbacks via `[class*="backdrop-blur"]` and `.wa-frost-card` (including `backdrop-blur-xs` tooltips in `MilestonesTab.tsx`).
  - Releases all permanent compositor layer promotions (`[class*="will-change"]`, `[data-tilt-card]`, `.wa-reveal-sheen`).
  - Strips CSS blur/brightness filters (`.wa-snow-crest` / `.wa-snow-mist` linked from `WinterFrostCap.tsx`, `.nj-aura-soft` hover, `.glow-btn-primary:hover`).
  - Hides decorative overlays (`.nj-ember`, `.wa-reveal-sheen`, `.wa-touch-contact-ripple`, `.wa-cta-shine::before`, `.wa-frost-condensation`, `[data-tilt-sheen]`, and `::after` glow pseudo-elements).
  - Flattens multi-pass `box-shadow`s, hover/press 3D transforms, and transitions so scrolling and text display stay crisp with minimal GPU rasterization.
- **`src/components/InteractiveTiltCard.tsx`**: Removed permanent `willChange: 'transform'` / `backfaceVisibility: 'hidden'` from every card at rest (promotes only during active tilt); reacts to `AMBIENT_MOTION_EVENT`, strips inline transforms, skips `subscribeTouchPointer`, and omits sheen/frost overlay DOM nodes when suppressed.
- **`src/components/WelcomeAmbientCanvas.tsx`**: In low-GPU / reduced-motion mode, stops RAF, hides `<canvas>`, shrinks its backing bitmap to `1×1` to release full-viewport VRAM texture, and skips pointer/touch/theme-observer work.
- **`src/components/SignInTouchHint.tsx`**: Blocks/cancels the continuous 60–120Hz glide RAF loop whenever low-GPU mode or reduced motion is active (`AMBIENT_MOTION_EVENT`).
- **`src/components/AuthAndOnboarding.tsx`**: Gates viewport pointer parallax RAF & touch handling on `getAmbientMotionEnabled()` + `AMBIENT_MOTION_EVENT`, clearing inline transforms immediately when toggled off.
- **`src/components/SacredMalaOrb.tsx`**: Subscribes to `AMBIENT_MOTION_EVENT` so low-GPU mode stops the spring RAF loop and snaps the ring/pearls directly to their target state.
- **`src/components/WaterTab.tsx`**: Immediately cancels idle RAF inside `syncTheme` when low-GPU mode is toggled off while settled, and pauses continuous wave phase drift when `ambientMotionEnabled` is `false` (still smoothly animates explicit Add/Undo impulses before halting at 0% idle).
- **`src/utils/touchPointer.ts`**: Skips per-touch `document.elementFromPoint()` layout hit-tests and hover broadcasts when `data-ambient-motion="off"` (native `PointerEvent`s still drive dragging/reordering/timers).
- **`src/components/CustomizeTab.tsx`**: Removed permanent `will-change-transform` from the theme and radius segmented-control sliding pills.
- **`src/components/WinterFrostCap.tsx`**: Documented link between inline blur filters and `src/index.css`'s `html[data-ambient-motion="off"]` `filter: none !important` override.

### Completed Deep RAM, CPU & GPU Optimization Pass
Measured directly via Chromium CDP profiling (`Performance.getMetrics`, `HeapProfiler.collectGarbage`, DOM/listener counts):
- **Eliminated `recharts` + `react-is` completely (`src/components/BodyTab.tsx`, `package.json`, `vite.config.ts`)**:
  - Replaced the single Recharts `<LineChart>` with a lightweight, zero-dependency interactive SVG `WeightTrendChart` (hover/touch crosshair + tooltip, Motion curve reveal that honors low-GPU mode).
  - Removes the **868.5 KB** `vendor-recharts` chunk, eliminates **~857 permanently retained `JSEventListeners`** on every visit to `Body`, and lowers JS heap usage.
- **`src/components/WelcomeAmbientCanvas.tsx`**: Lazy-allocates the 5 offscreen sprite canvases and 112-particle array ONLY when ambient motion is enabled; releases both (`visuals = null`, `particles = []`, `1×1` hidden canvas) when low-GPU mode is active.
- **`src/components/SignInTouchHint.tsx`**: Skips registering global touch/pointer/keyboard listeners and launch timers completely when low-GPU mode is active.
- **`src/components/WaterTab.tsx`**: Treats low-GPU mode identically to reduced motion on mount, date change, and Add/Undo — snaps cleanly in 1 frame with 0 bubbles and eliminates the **127 DOM mutations / 44 layouts / 44 style recalcs** previously triggered on tab open.
- **`src/index.css`**:
  - Scoped `scrollbar-width: none` / `::-webkit-scrollbar` away from universal `*` onto actual container tags (`html, body, main, section, aside, nav, div, ul, ol, .no-scrollbar`) to reduce style matching across 1,500+ SVG/text nodes.
  - Under `html[data-ambient-motion="off"]`, neutralized ALL Tailwind `[class*="shadow-"]` utilities and flattened `background-image: none !important` on `body, #root, .surface-card, [data-welcome-landing="true"]` for pure flat 2D rendering.
- **`src/context/GymDataContext.tsx`**: Raised `writeCachedWorkspace` debounce from `800ms` to `2500ms` so rapid workout/water/mala logging avoids repeated full-workspace `JSON.stringify` CPU & GC spikes on phones.

### Intentionally Kept (Zero-Regression Safety)
- **Internal-only exports**: Constants/helpers used inside their own module (e.g. `KG_TO_LBS`, `DEFAULT_REST_SECONDS`, `MODAL_EASE_OUT`, `HIDEABLE_CORE_TABS`, `DEFAULT_BARBELL_KG`) are active runtime code — **do not delete**.
- **Reference oracles & schema tests**: `getLastTimeForExercise` / `isSetPR` (`calculations.ts`) and `VALID_*_PRESETS` (`themePalette.ts`) remain covered by unit tests validating production behavior.
- **Large stateful modules NOT structurally rewritten in Phase 4**: `WorkoutTab.tsx`, `GymDataContext.tsx`, and `calculations.ts` were intentionally kept intact to avoid logical regressions; `WorkoutExerciseCard.tsx` (`SortableExerciseCard`) is already wrapped in `React.memo`.

---

## 5. Large Modules (Future Optional Decomposition Only)

Only split these if a specific feature becomes hard to maintain (not needed for runtime efficiency):
- `src/components/WorkoutTab.tsx` (~3,120L)
- `src/context/GymDataContext.tsx` (~2,808L before comments)
- `src/utils/calculations.ts` (~1,923L)
- `src/components/WorkoutExerciseCard.tsx` (~1,551L)
- `src/components/WorkoutRestTimer.tsx` (~1,329L)
- `src/components/MilestonesTab.tsx` (~1,287L)
- `src/components/SettingsModal.tsx` (~1,260L)
- `src/components/WaterTab.tsx` (~1,241L)
- `src/utils/search.ts` (~1,194L)
- `src/components/FoodTab.tsx` (~1,188L)
- `src/index.css` (~1,275L)
- `src/AuthGateAndShell.tsx` (~1,109L)
- `src/components/ConsistencyTab.tsx` (~1,062L)
- `src/components/NaamJapTab.tsx` (~1,060L)
- `src/utils/trainingInsights.ts` (~1,048L)

---

## 6. Verification Commands

Run these after every cleanup edit to confirm zero regressions:
```bash
npx --yes tsx --test src/utils/*.test.ts   # unit tests (191 tests across utils suites)
npx eslint .                               # 0 errors, 0 warnings
npm run build                              # production Vite + PWA bundle
npx tsc --noEmit                           # strict TypeScript type-check
```
*(Local visual preview without Firestore: `http://localhost:3000/?autostart=preview&fresh=1`.)*

---

## 7. Pre-Push Verification & Compositor Cleanup (Pass 3)

- **`src/components/AuthAndOnboarding.tsx`**: Tagged the fixed full-viewport masked sky-wash gradient container (`bgOrbRef`) with `data-welcome-sky="true"`.
- **`src/index.css` (`html[data-ambient-motion="off"]`)**:
  - Hidden `[data-welcome-sky="true"]`, `.nj-aura-soft`, `.nj-aura-breathe`, and `.nj-shadow-breathe` (`display: none !important`) so low-GPU mode drops the 3 full-viewport Sign-In gradient layers, the full-screen `mask-image` alpha buffer, and the Dashboard/NaamJap radial gradient auras.
  - Added `[style*="box-shadow"]` to the flat-shadow rule so inline swatch/orb glow shadows in `CustomizeTab`, `ThemeOnboardingModal`, `SacredMalaOrb`, and `NaamSelectionModal` are stripped in low-GPU mode.
- **Console warning note**: The single warning `"You have Reduced Motion enabled on your device. Animations may not appear as expected."` comes strictly from Motion's dev bundle (`node_modules/motion/dist/motion.dev.js:7053`) reacting to `<MotionConfig reducedMotion="always">`. Verified absent from production `dist/assets/`.

---

## 8. Manual Update Check (`Settings -> Check for updates`) & Duplicate Pop-Up Fix

- **`vite.config.ts`**: Computes a unique `YYYYMMDD-<hash>` stamp per production build (and a matching stable label during dev), injects `__APP_VERSION__` and `__APP_BUILT_AT__`, emits `dist/version.json`, serves `/version.json` with `no-store` in dev middleware, and ignores `**/version.json` in Workbox precaching so stale SW caches never mask a new deploy.
- **`src/vite-env.d.ts`**: Declares `__APP_VERSION__` and `__APP_BUILT_AT__`.
- **`src/utils/pwaAutoUpdate.ts`**: Adds `'/version.json'` to `NO_STORE_FILES` (enforced by `server.ts`), shared event constants `SW_UPDATE_READY_EVENT` / `SW_UPDATE_CLEARED_EVENT`, pure helpers `parseVersionManifest`, `compareAppVersions`, `shouldShowSwUpdateBanner`, `getCurrentAppVersion`, `getCurrentAppBuiltAt`, and `formatBuiltAtLabel` (covered in `src/utils/pwaAutoUpdate.test.ts`).
- **`src/utils/pwaRecovery.ts`**:
  - Adds `clearSwUpdateReadyFlag()` (resets `__winterArcUpdateReady` and emits `SW_UPDATE_CLEARED_EVENT`) and `fetchLiveVersionManifest()` (shared `no-store` fetch for `/version.json?t=<now>`).
  - Fixes `checkForAppUpdate()` so a matching live `/version.json` always clears stale `__winterArcUpdateReady` flags and returns `'up-to-date'` instead of letting a stale waiting SW force `'update-available'`.
  - Updates `applyLatestAppUpdate()` to stamp `markReloadingForPwaUpdate()` before invoking `__winterArcApplyUpdate()` or reloading, reused by both `SettingsModal` and the dashboard banner in `AuthGateAndShell`.
- **`src/main.tsx`, `src/AuthGateAndShell.tsx`, `src/components/SettingsModal.tsx`**:
  - Gate all Service Worker update banners behind `hasRecentPwaUpdateHandoff()` and live `/version.json` verification via `shouldShowSwUpdateBanner()`, and listen for `SW_UPDATE_CLEARED_EVENT` to immediately dismiss stale banners. This stops the exact same **"New update ready"** pop-up from reappearing on the dashboard after the user already finished updating.
  - Moved the **App updates** section to the **top** of `SettingsModal.tsx` (directly under the Settings header, above `Weight unit`) so users do not need to scroll to check for updates.

---

## 9. Scroll-to-Top & Scroll-to-Bottom Capsule (Mobile + Desktop)

- **`src/components/ScrollNavButtons.tsx`**: Removed the `hidden md:flex` restriction and the mobile-only `ArrowUp` button so the unified Top + Bottom floating capsule (`Scroll to top` + `Scroll to bottom`) now renders on both mobile phones and desktop whenever a page (such as a long Workout session) is scrollable. Kept the capsule background solid and dimmed only the inner icon when disabled so underlying card text never bleeds through. Links to `state.scrollable`, `state.atTop`, `state.atBottom`, and `scrollToPos()`.
- **`src/components/ScrollNavButtons.tsx` + `src/index.css` (stuck-blue ripple fix)**: Previously `html[data-ambient-motion="off"] .wa-anim-dock-ripple { animation: none !important; }` (and the same rule in `prefers-reduced-motion: reduce`) stopped the click ripple from fading to `opacity: 0`, leaving a permanently stuck solid `bg-[var(--accent)]` circle on Next (`→`), Previous (`←`), and Add (`+`). Fixed by setting base `opacity: 0`, hiding `.wa-anim-dock-ripple` when motion is disabled, skipping ripple mounting when `isDockMotionDisabled()` is true, and auto-unmounting each ripple after 420ms via `triggerDockRipple()`.

## 10. Unified Weight-Volume & Wrapped Card Fixes
- **`src/utils/calculations.ts`**: Added single-source-of-truth helpers `resolveEffectiveStageWeightKg()`, `calculateStageVolumeKg()`, `formatCompactVolume()`, `getDaysInYear()`, and `getElapsedDaysInYear()`.
  - Timed isometric holds (`logMode === 'timed'`, where `reps` stores seconds) and cardio now contribute `0` lifting volume while still counting as `1` working set when logged.
  - Plate-loaded sets with missing/zero `weightKg` recover `min(1000, round2(perSideKg * 2 + barWeightKg))`; positive finite `weightKg` is always trusted.
  - `calculateWorkoutSummary()` sanitizes non-finite/negative inputs and keeps 2-decimal precision (`* 100 / 100`) so `1.25 kg` plates never drift.
  - `generateCsvExport()` uses `resolveEffectiveStageWeightKg()` and recomputes empty-workout rows with `calculateWorkoutSummary()` so stale stored totals are never exported.
  - `formatCompactVolume()` handles rounding boundaries (`999.9 -> 1.0k`, `999,999 -> 1M`, `1,250,000 -> 1.25M`) and non-finite/negative inputs.
- **`src/utils/workoutSummary.ts`**: Guarded non-finite/negative values in `formatSummaryVolume()` and aligned multi-session total rounding to 2 decimals.
- **`src/utils/trainingInsights.ts`**: Updated `computeMuscleGroupVolume()` to reuse `getExerciseLogMode()` + `calculateStageVolumeKg()` (excluding timed holds from `volumeKg`) and clamp cardio metrics `>= 0`. Updated `computeWorkoutComparison()` volume delta and `computeWrappedSummary()` `totalVolumeKg` to 2-decimal precision, guarded sparse/null `sessions` entries, and clamped cardio duration `>= 0`. Added shared `formatWrappedPeriodSubtitle()` (leap-year `365/366` and current-year YTD aware, singular/plural working sets).
- **`src/context/GymDataContext.tsx`**: Replaced hardcoded fabricated demo workout totals in `createDemoSeed()` (previously summing `11,950 kg` vs true `8,480 kg`) using `makeDemoWorkout()` -> `calculateWorkoutSummary()`. Updated `saveWorkout()` to always recompute `totalSets` and `totalVolumeKg` from sanitized exercises/sessions so stale or caller-supplied totals cannot persist to Firestore or demo state.
- **UI & ShareCard consistency**:
  - `src/components/WrappedModal.tsx` & `src/utils/shareCard.ts`: Removed duplicate local compact-tonnage formatters in favor of `formatCompactVolume()`, replaced hardcoded `/ 365` with `formatWrappedPeriodSubtitle()`, and ensured `MOST TRAINED` displays `set`/`sets` units on both modal and exported PNG posters.
  - `src/components/DashboardTab.tsx`, `src/components/ConsistencyTab.tsx`, and `src/components/WorkoutTab.tsx`: Switched displayed day/multi-session/past-workout totals from stale stored `workout.totalSets`/`totalVolumeKg` to live `getDaySessions()` / `calculateWorkoutSummary()` aggregates formatted with `formatSummaryVolume()` (omitting `0 kg` clutter on bodyweight/cardio/timed days where inline).
  - `src/components/MilestonesInsightsSection.tsx`: Switched weekly muscle-group and exercise volumes to `formatSummaryVolume()` for comma-separated formatting.

## 11. Site-Wide Copy & Clutter Cleanup
- Removed wordy, poetic, and redundant AI-style subtitles, helper blurbs, and empty-state paragraphs while keeping every interactive control, safety warning, and accessibility label intact across:
  - Onboarding & sign-in: `AuthAndOnboarding.tsx`, `ThemeOnboardingModal.tsx`, `AmbientMotionOptInModal.tsx`, `TabSetupModal.tsx`, `NaamSelectionModal.tsx`, `SignInTouchHint.tsx`, `PWAInstallButton.tsx`.
  - Appearance & settings: `CustomizeTab.tsx`, `src/utils/themePalette.ts`, `SettingsModal.tsx`.
  - Feature tabs & modals: `FoodTab.tsx`, `BodyTab.tsx`, `MilestonesTab.tsx`, `MilestonesInsightsSection.tsx`, `PinnedFocusLiftsCard.tsx`, `WorkoutTab.tsx`, `WorkoutExerciseCard.tsx`, `PastePlanModal.tsx`, `ShareCardModal.tsx`, `WrappedModal.tsx`, and `src/utils/shareCard.ts`.

## 12. Grand Animated Wrapped Story Reveal & New Year Celebrations
- **Volume formatting helpers (`src/utils/calculations.ts`)**: `formatWrappedVolume()` always outputs **exact full Indian-grouped numbers** (`1,42,300 kg`, `8,480 kg`, `1,25,00,000 kg` — never `lakh`, `cr`, or `k`), with `formatExactVolume()` kept as a semantic alias and `formatCompactVolume()` preserved untouched for non-Wrapped callers/tests.
- **Period strength growth & Best PRs (`src/utils/trainingInsights.ts`)**: Extended `WrappedSummary` with:
  - `muscleGrowth`: Per-muscle Start → Best improvement (requires ≥ 2 logged days and positive gain inside the period; includes `startMonthLabel`, e.g. `Dec`, clarifying that baselines reflect the earliest logged workout in the database rather than fabricating missing history).
  - `topPRs`: Up to 5 unique PR breakthroughs achieved during the period (deduped by `exerciseId`).
- **Pure logic module (`src/utils/wrappedStory.ts` + `src/utils/wrappedStory.test.ts`)**:
  - Seasonal helpers: `isNewYearSeason()` (Dec/Jan), `getFeaturedWrappedYear()`, `getWrappedTriggerLabel()` (`"2026 Wrapped"` in Dec/Jan), and `isFestiveWrapped()` (Year scope during Dec/Jan).
  - Launch & pacing helpers: `shouldPlayWrappedStory()` (skips straight to static Summary in low-GPU mode, OS reduced motion, or 0-workout periods), `getStoryBeatIds(hasGrowth)`, `getBeatDurationMs()` (~10s pacing on data slides; `7000ms` festive / `5500ms` calm opener; `9000ms` streak), `getBeatIndex()`, `getNextBeat()`, `getPrevBeat()`, `interpolateCountValue()`, and `formatCountUpVolume()`.
  - Deterministic seeded celebration & mood generators: `generateCelebrationParticles()`, `generateFireworkBursts()`, `generateTwinkleSparks()`, `generateCannonParticles()` (bottom-left/right finale arcs), `generateStreakEmbers()` (rising halo embers), and `getBeatAuroraPalette()` (per-beat living mesh-gradient hues).
- **Presentation components**:
  - `src/components/WrappedCelebrationBackdrop.tsx`: GPU-composited per-beat drifting mesh-aurora orbs, subtle static SVG film grain, twinkling background sparks, two-wave opener fireworks, falling confetti ribbons, and bottom-left/right corner confetti cannons on the `muscles` PR finale. Pinned to `z-0` so particles always stay strictly behind the `z-10` story stage and `z-20` controls, and returns `null` when disabled.
  - `src/components/WrappedStoryStage.tsx`: Full-screen animated story reveal (`opener` → `rhythm` → `volume` → `streak` → optional `growth` → `muscles` → `summary`) using real `WrappedSummary` metrics and **Best Streak only**.
    - **Tap-and-hold pause**: Holding anywhere on the stage for `≥ 180ms` pauses playback and gently fades top/bottom UI chrome (`opacity-15`) for clean viewing/screenshots; releasing resumes without skipping the slide.
    - **Opener (`2026 → 2027`)**: Glowing gold comet head draws the diagonal strike-through across `2026`, `2026` softly dissolves upward, and `2027` lands inside expanding `.wa-wrapped-shockwave` rings (static rotated wrapper keeps Motion transforms from overriding `-6deg`).
    - **Livelier beats**: Top segmented bars stay strictly synced via `syncAllProgressBars()` in `useLayoutEffect`; Rhythm peak bar sports a bright top cap; Volume sweeps a `.wa-wrapped-shimmer` light gleam after count-up completes; Streak ring rises soft gold embers; Strength Growth renders animated climb track bars with glowing tip dot, `(Month)` baseline label, popping `+X kg` badge, and glass `InteractiveTiltCard` surfaces; Finale wraps `Best PRs` in a glass `InteractiveTiltCard` above corner cannons.
- **Updated files**:
  - `src/AuthGateAndShell.tsx`: Forwards live `lowGpuMotion={welcomeRevealLowGpu || !ambientMotionOn}` to `DashboardTab` so toggling ambient animations off immediately switches the Dashboard trigger and Wrapped into static low-GPU mode.
  - `src/components/WrappedModal.tsx`: Reuses `InteractiveTiltCard` (`size="large"`, gold sheen in festive mode, disabled in low-GPU mode) around the Summary dialog, drops the redundant subtotal beneath exact `formatWrappedVolume()`, widens the Volume column for long numbers, and displays `(${g.startMonthLabel})` on Strength Growth rows.
  - `src/components/DashboardTab.tsx`: Adds an interactive pointer-follow champagne-gold sheen (`.wa-wrapped-trigger-sheen` driven by `--gx`/`--gy`/`--gs-opacity`) on the festive `2026 Wrapped` button when `!lowGpuMotion` (skipped on touch and low-GPU mode; keeps `"Wrapped"` below `sm:` for 390px alignment).
  - `src/utils/shareCard.ts`: Widens the Volume column + adjusts font scale for full exact digits and includes `(${g.startMonthLabel})` on Strength Growth rows.
  - `src/index.css`: Adds compositor-only `@keyframes` (`.wa-wrapped-aurora-orb`, `.wa-wrapped-grain`, `.wa-wrapped-cannon`, `.wa-wrapped-ember`, `.wa-wrapped-shimmer`, `.wa-wrapped-shockwave`, `.wa-wrapped-comet-glow`, `.wa-wrapped-trigger-sheen`), pauses ambient loops under `html.page-hidden`, and cleanly disables/hides decorative layers under `html[data-ambient-motion="off"]` and `@media (prefers-reduced-motion: reduce)`.
