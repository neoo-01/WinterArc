import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INLINE_ALERT_MOTION,
  MODAL_BACKDROP_MOTION,
  MODAL_CARD_MOTION,
  MODAL_CARD_SPRING,
  MODAL_FOCUS_AFTER_SPRING_MS,
  POPOVER_MOTION,
  SACRED_MODAL_CARD_MOTION,
  SACRED_MODAL_CARD_SPRING,
  TAB_SETTLE_REVEAL_DELAY_MS,
  resolveModalRevealDelayMs,
} from './modalMotion';

const GPU_ONLY_KEYS = new Set(['opacity', 'scale', 'y', 'x', 'transition']);

function assertGpuOnlyState(state: unknown, label: string) {
  assert.ok(state && typeof state === 'object', `${label} must be an object`);
  for (const key of Object.keys(state as Record<string, unknown>)) {
    assert.ok(
      GPU_ONLY_KEYS.has(key),
      `${label} contains non-GPU-composited property "${key}"`
    );
  }
}

test('all modal and popover presets animate GPU-composited properties only', () => {
  const presets = [
    ['MODAL_BACKDROP_MOTION', MODAL_BACKDROP_MOTION],
    ['MODAL_CARD_MOTION', MODAL_CARD_MOTION],
    ['SACRED_MODAL_CARD_MOTION', SACRED_MODAL_CARD_MOTION],
    ['POPOVER_MOTION', POPOVER_MOTION],
    ['INLINE_ALERT_MOTION', INLINE_ALERT_MOTION],
  ] as const;

  for (const [name, preset] of presets) {
    assertGpuOnlyState(preset.initial, `${name}.initial`);
    assertGpuOnlyState(preset.animate, `${name}.animate`);
    assertGpuOnlyState(preset.exit, `${name}.exit`);
  }
});

test('spring presets are damped smoothly without excessive bounce', () => {
  const springs = [MODAL_CARD_SPRING, SACRED_MODAL_CARD_SPRING];
  for (const spring of springs) {
    const s = spring as { type?: string; stiffness?: number; damping?: number; mass?: number };
    assert.equal(s.type, 'spring');
    assert.ok((s.stiffness ?? 0) >= 240 && (s.stiffness ?? 0) <= 450);
    assert.ok((s.damping ?? 0) >= 24 && (s.damping ?? 0) <= 36);
    assert.ok((s.mass ?? 0) > 0 && (s.mass ?? 0) <= 1.2);
  }
});

test('reveal delay only applies when opening after a tab transition', () => {
  assert.equal(resolveModalRevealDelayMs(false, true), 0);
  assert.equal(resolveModalRevealDelayMs(false, false), 0);
  assert.equal(resolveModalRevealDelayMs(true, false), 0);
  assert.equal(resolveModalRevealDelayMs(true, true), TAB_SETTLE_REVEAL_DELAY_MS);
  assert.ok(TAB_SETTLE_REVEAL_DELAY_MS >= 100 && TAB_SETTLE_REVEAL_DELAY_MS <= 200);
  assert.ok(MODAL_FOCUS_AFTER_SPRING_MS >= 300);
});
