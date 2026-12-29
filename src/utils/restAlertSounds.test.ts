import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REST_SOUND_PRESET,
  REST_SOUND_OPTIONS,
  getRestSoundSegments,
  isRestSoundPreset,
  resolveRestSoundPreset,
} from './restAlertSounds';

test('all rest sound options validate and produce non-empty loud tone schedules', () => {
  assert.equal(REST_SOUND_OPTIONS.length, 4);
  for (const opt of REST_SOUND_OPTIONS) {
    assert.equal(isRestSoundPreset(opt.id), true);
    const segments = getRestSoundSegments(opt.id);
    assert.ok(segments.length >= 3, `${opt.id} should have multiple audible tones`);
    for (const seg of segments) {
      assert.ok(seg.freqStart >= 200 && seg.freqStart <= 4000);
      assert.ok(seg.duration > 0);
      assert.ok(seg.gain >= 0.15);
    }
  }
  assert.equal(resolveRestSoundPreset('unknown'), DEFAULT_REST_SOUND_PRESET);
  assert.equal(resolveRestSoundPreset('bell'), 'bell');
});
