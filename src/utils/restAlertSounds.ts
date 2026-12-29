/**
 * @file src/utils/restAlertSounds.ts
 * Preset catalog and Web Audio tone-sequence synthesizer for audible rest timer completion alerts (audible over music).
 *
 * Links:
 * - Imports: none
 * - Imported by: src/components/WorkoutRestTimer.tsx
 * - Tests: src/utils/restAlertSounds.test.ts
 * - Note: Selected in SettingsModal and played by WorkoutRestTimer.
 */
export type RestSoundPreset = 'buzzer' | 'double_beep' | 'bell' | 'triple_pulse';

export interface RestSoundOption {
  id: RestSoundPreset;
  label: string;
  shortLabel: string;
}

export const DEFAULT_REST_SOUND_PRESET: RestSoundPreset = 'buzzer';

export const REST_SOUND_OPTIONS: readonly RestSoundOption[] = [
  { id: 'buzzer', label: 'Gym buzzer', shortLabel: 'Buzzer' },
  { id: 'double_beep', label: 'Double beep', shortLabel: 'Beep' },
  { id: 'bell', label: 'Boxing bell', shortLabel: 'Bell' },
  { id: 'triple_pulse', label: 'Triple pulse', shortLabel: 'Pulse' },
] as const;

export function isRestSoundPreset(value: unknown): value is RestSoundPreset {
  return (
    value === 'buzzer' ||
    value === 'double_beep' ||
    value === 'bell' ||
    value === 'triple_pulse'
  );
}

export function resolveRestSoundPreset(value: unknown): RestSoundPreset {
  return isRestSoundPreset(value) ? value : DEFAULT_REST_SOUND_PRESET;
}

export interface ToneSegment {
  type: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  startOffset: number;
  duration: number;
  gain: number;
}

/**
 * Pure schedule definitions engineered to cut through background music clearly
 * without harsh clipping when routed through a dynamics compressor.
 */
export function getRestSoundSegments(preset: RestSoundPreset): ToneSegment[] {
  switch (preset) {
    case 'buzzer':
      // Classic gym dual-tone sawtooth horn bursts
      return [
        { type: 'sawtooth', freqStart: 440, startOffset: 0, duration: 0.16, gain: 0.34 },
        { type: 'square', freqStart: 554.37, startOffset: 0, duration: 0.16, gain: 0.24 },
        { type: 'sawtooth', freqStart: 440, startOffset: 0.22, duration: 0.16, gain: 0.36 },
        { type: 'square', freqStart: 554.37, startOffset: 0.22, duration: 0.16, gain: 0.26 },
        { type: 'sawtooth', freqStart: 587.33, startOffset: 0.46, duration: 0.34, gain: 0.38 },
        { type: 'square', freqStart: 880, startOffset: 0.46, duration: 0.34, gain: 0.2 },
      ];
    case 'double_beep':
      // Crisp high-visibility sports stopwatch beep pairs
      return [
        { type: 'square', freqStart: 2093, startOffset: 0, duration: 0.085, gain: 0.3 },
        { type: 'square', freqStart: 2093, startOffset: 0.12, duration: 0.085, gain: 0.3 },
        { type: 'square', freqStart: 2093, startOffset: 0.34, duration: 0.085, gain: 0.32 },
        { type: 'square', freqStart: 2637, startOffset: 0.46, duration: 0.18, gain: 0.34 },
      ];
    case 'bell':
      // Bright boxing ring bell harmonics (two distinct strikes)
      return [
        { type: 'triangle', freqStart: 1046.5, startOffset: 0, duration: 0.55, gain: 0.52 },
        { type: 'sine', freqStart: 2489, startOffset: 0, duration: 0.45, gain: 0.32 },
        { type: 'square', freqStart: 1568, startOffset: 0, duration: 0.16, gain: 0.18 },
        { type: 'triangle', freqStart: 1046.5, startOffset: 0.36, duration: 0.65, gain: 0.54 },
        { type: 'sine', freqStart: 2489, startOffset: 0.36, duration: 0.5, gain: 0.34 },
        { type: 'square', freqStart: 1568, startOffset: 0.36, duration: 0.18, gain: 0.2 },
      ];
    case 'triple_pulse':
    default:
      // Punchy ascending triad chime with bright overtone
      return [
        { type: 'triangle', freqStart: 880, startOffset: 0, duration: 0.18, gain: 0.48 },
        { type: 'sawtooth', freqStart: 1760, startOffset: 0, duration: 0.14, gain: 0.18 },
        { type: 'triangle', freqStart: 1174.66, startOffset: 0.2, duration: 0.18, gain: 0.5 },
        { type: 'sawtooth', freqStart: 2349.32, startOffset: 0.2, duration: 0.14, gain: 0.2 },
        { type: 'triangle', freqStart: 1567.98, startOffset: 0.4, duration: 0.42, gain: 0.54 },
        { type: 'sawtooth', freqStart: 3135.96, startOffset: 0.4, duration: 0.32, gain: 0.18 },
      ];
  }
}

export function playRestAlertSound(ctx: AudioContext, preset: RestSoundPreset): void {
  const schedule = () => {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, now);

    // Route through a compressor so alerts stay loud over gym music without digital clipping
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, now);
      comp.knee.setValueAtTime(10, now);
      comp.ratio.setValueAtTime(8, now);
      comp.attack.setValueAtTime(0.003, now);
      comp.release.setValueAtTime(0.12, now);
      masterGain.connect(comp);
      comp.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    const segments = getRestSoundSegments(preset);
    for (const seg of segments) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = seg.type;
      const t0 = now + seg.startOffset;
      osc.frequency.setValueAtTime(seg.freqStart, t0);
      if (seg.freqEnd !== undefined) {
        osc.frequency.linearRampToValueAtTime(seg.freqEnd, t0 + seg.duration);
      }
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(Math.max(0.01, seg.gain), t0 + 0.012);
      env.gain.setValueAtTime(Math.max(0.01, seg.gain), t0 + Math.max(0.02, seg.duration * 0.72));
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + seg.duration);
      osc.connect(env);
      env.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + seg.duration + 0.03);
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(schedule).catch(() => {});
  } else {
    schedule();
  }
}
