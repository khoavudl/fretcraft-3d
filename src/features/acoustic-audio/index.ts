export { acousticSynth, type PluckEvent } from './services/acousticSynth';
export {
  ElectricLeadSynthEngine,
  electricLeadSynth,
  type ElectricLeadOptions,
} from './services/electricLeadSynth';
export {
  RhythmSectionSynth,
  rhythmSectionSynth,
} from './services/rhythmSectionSynth';
export {
  BACKING_LOOP_PRESETS,
  BackingLoopEngine,
  backingLoop,
  clampBackingBpm,
  computeBackingTick,
  getBackingPreset,
  type BackingChordStep,
  type BackingLoopPreset,
  type BackingLoopPresetId,
  type BackingLoopStartOptions,
  type BackingLoopStyle,
  type BackingTickEvent,
} from './services/backingLoop';
export {
  MicPitchDetector,
  PitchStabilityTracker,
  computeRms,
  detectPitchYin,
  freqToMidi,
  micPitchDetector,
  midiToPitchClass,
  type MicPitchStartOptions,
  type YinOptions,
  type YinPitchResult,
} from './services/micPitchDetector';
