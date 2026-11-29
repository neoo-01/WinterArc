import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WELCOME_REVEAL_DELAYS,
  getKpiRevealDelay,
  getRevealDurationMs,
  getShellChromeRevealMotion,
  getTileRevealMotion,
  resolveActiveOnboardingStep,
} from './welcomeFlow';

test('onboarding steps flow sequentially: naam_jap -> theme -> ambient_motion -> none', () => {
  // Not ready yet
  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: false,
      naamJapPrompted: false,
      themeOnboardingDone: false,
      ambientMotionPrompted: false,
    }),
    'none'
  );

  // Step 2: Naam Jap opt-in
  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: false,
      themeOnboardingDone: false,
      ambientMotionPrompted: false,
    }),
    'naam_jap'
  );

  // Step 3: Theme customization pop-up
  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: true,
      themeOnboardingDone: false,
      ambientMotionPrompted: false,
    }),
    'theme'
  );

  // Step 4: GPU / ambient motion prompt
  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: true,
      themeOnboardingDone: true,
      ambientMotionPrompted: false,
    }),
    'ambient_motion'
  );

  // Completed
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

test('returning users who finished onboarding earlier are never interrupted by the new Theme modal', () => {
  assert.equal(
    resolveActiveOnboardingStep({
      isShellEligible: true,
      naamJapPrompted: true,
      themeOnboardingDone: false,
      ambientMotionPrompted: true,
    }),
    'none'
  );
});

test('tile reveal delays cascade strictly in top-to-bottom visual order before ready morph', () => {
  const kpi0 = getKpiRevealDelay(0);
  const kpi1 = getKpiRevealDelay(1);
  const kpi2 = getKpiRevealDelay(2);
  const kpi3 = getKpiRevealDelay(3);

  assert.ok(WELCOME_REVEAL_DELAYS.shell < WELCOME_REVEAL_DELAYS.dateBar);
  assert.ok(WELCOME_REVEAL_DELAYS.dateBar < WELCOME_REVEAL_DELAYS.hero);
  assert.ok(WELCOME_REVEAL_DELAYS.hero < kpi0);
  assert.ok(kpi0 < kpi1 && kpi1 < kpi2 && kpi2 < kpi3);
  assert.ok(kpi3 < WELCOME_REVEAL_DELAYS.weekStrip);
  assert.ok(WELCOME_REVEAL_DELAYS.weekStrip < WELCOME_REVEAL_DELAYS.naamJapCard);
  assert.ok(WELCOME_REVEAL_DELAYS.naamJapCard < WELCOME_REVEAL_DELAYS.footer);

  const withNaam = getRevealDurationMs(true);
  const withoutNaam = getRevealDurationMs(false);
  assert.ok(withNaam.readyMorphMs > WELCOME_REVEAL_DELAYS.footer * 1000);
  assert.ok(withNaam.finishClearMs > withNaam.readyMorphMs + 1000);
  assert.ok(withoutNaam.readyMorphMs < withNaam.readyMorphMs);
});

test('tile and shell reveal motion builders stay inactive when idle and honor low-GPU mode', () => {
  const idleTile = getTileRevealMotion(false, 0.4, false);
  assert.equal(idleTile.initial, false);

  const activeFull = getTileRevealMotion(true, 0.5, false);
  assert.deepEqual(activeFull.initial, { opacity: 0, y: 20, scale: 0.96 });
  assert.equal((activeFull.transition as { type?: string }).type, 'spring');

  const activeLowGpu = getTileRevealMotion(true, 0.5, true);
  assert.deepEqual(activeLowGpu.initial, { opacity: 0, y: 12, scale: 1 });
  assert.equal((activeLowGpu.transition as { type?: string }).type, undefined);

  const chromeX = getShellChromeRevealMotion(true, 'x', -18, false);
  assert.deepEqual(chromeX.initial, { opacity: 0, x: -18 });
});
