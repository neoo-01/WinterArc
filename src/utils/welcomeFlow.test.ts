import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WELCOME_REVEAL_DELAYS,
  getKpiRevealDelay,
  getNavItemRevealDelay,
  getRevealTimelineMs,
  getShellChromeRevealMotion,
  getSubItemRevealMotion,
  getTileRevealMotion,
  getWeekDayRevealDelay,
  resolveActiveOnboardingStep,
  shouldSealWorkspaceBehindOnboarding,
} from './welcomeFlow';

test('onboarding steps flow sequentially: naam_jap -> theme -> ambient_motion -> none', () => {
  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: false,
      naamJapPrompted: false,
      themeOnboardingDone: false,
      ambientMotionPrompted: false,
    }),
    'none'
  );

  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: false,
      themeOnboardingDone: false,
      ambientMotionPrompted: false,
    }),
    'naam_jap'
  );

  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: true,
      themeOnboardingDone: false,
      ambientMotionPrompted: false,
    }),
    'theme'
  );

  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: true,
      themeOnboardingDone: true,
      ambientMotionPrompted: false,
    }),
    'ambient_motion'
  );

  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: true,
      themeOnboardingDone: true,
      ambientMotionPrompted: true,
    }),
    'none'
  );
});

test('returning users who finished onboarding earlier are never interrupted and workspace is unsealed', () => {
  const step = resolveActiveOnboardingStep({
    isShellEligible: true,
    naamJapPrompted: true,
    themeOnboardingDone: false,
    ambientMotionPrompted: true,
  });
  assert.equal(step, 'none');
  assert.equal(shouldSealWorkspaceBehindOnboarding(step), false);
});

test('workspace stays sealed behind Steps 2, 3, and 4 so the Dashboard is never spoiled early', () => {
  assert.equal(shouldSealWorkspaceBehindOnboarding('naam_jap'), true);
  assert.equal(shouldSealWorkspaceBehindOnboarding('theme'), true);
  assert.equal(shouldSealWorkspaceBehindOnboarding('ambient_motion'), true);
  assert.equal(shouldSealWorkspaceBehindOnboarding('none'), false);
});

test('grand 3-beat reveal timeline and tile delays cascade strictly in visual order', () => {
  const kpi0 = getKpiRevealDelay(0);
  const kpi1 = getKpiRevealDelay(1);
  const kpi2 = getKpiRevealDelay(2);
  const kpi3 = getKpiRevealDelay(3);

  assert.ok(WELCOME_REVEAL_DELAYS.sidebar < WELCOME_REVEAL_DELAYS.header);
  assert.ok(WELCOME_REVEAL_DELAYS.header < WELCOME_REVEAL_DELAYS.dateBar);
  assert.ok(WELCOME_REVEAL_DELAYS.dateBar < WELCOME_REVEAL_DELAYS.hero);
  assert.ok(WELCOME_REVEAL_DELAYS.hero < kpi0);
  assert.ok(kpi0 < kpi1 && kpi1 < kpi2 && kpi2 < kpi3);
  assert.ok(kpi3 < WELCOME_REVEAL_DELAYS.weekStrip);
  assert.ok(WELCOME_REVEAL_DELAYS.weekStrip < WELCOME_REVEAL_DELAYS.naamJapCard);
  assert.ok(WELCOME_REVEAL_DELAYS.naamJapCard < WELCOME_REVEAL_DELAYS.footer);

  assert.ok(getNavItemRevealDelay(0) < getNavItemRevealDelay(3));
  assert.ok(getWeekDayRevealDelay(0) < getWeekDayRevealDelay(6));

  const fullTimeline = getRevealTimelineMs(true, false);
  const lowGpuTimeline = getRevealTimelineMs(false, true);

  assert.ok(fullTimeline.curtainLiftMs >= 2000, 'full reveal curtain should breathe for at least 2s');
  assert.ok(fullTimeline.readyMorphMs > fullTimeline.curtainLiftMs + WELCOME_REVEAL_DELAYS.footer * 1000);
  assert.ok(fullTimeline.finishClearMs >= fullTimeline.readyMorphMs + 1800);
  assert.ok(lowGpuTimeline.curtainLiftMs < fullTimeline.curtainLiftMs);
});

test('tile, shell, and sub-item motion builders stay inactive when idle and honor low-GPU mode', () => {
  const idleTile = getTileRevealMotion(false, 0.3, false);
  assert.equal(idleTile.initial, false);

  const springTile = getTileRevealMotion(true, 0.3, false);
  assert.equal((springTile.transition as { type?: string }).type, 'spring');

  const lowGpuTile = getTileRevealMotion(true, 0.3, true);
  assert.equal((lowGpuTile.transition as { type?: string }).type, undefined);
  assert.ok(typeof (lowGpuTile.transition as { duration?: number }).duration === 'number');

  const idleShell = getShellChromeRevealMotion(false, 'x', -40, false);
  assert.equal(idleShell.initial, false);

  const idleSub = getSubItemRevealMotion(false, 0.2, false);
  assert.equal(idleSub.initial, false);
});
