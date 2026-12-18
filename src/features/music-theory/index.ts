export {
  SHARP_NAMES,
  FLAT_NAMES,
  getMidi,
  getPitchClass,
  getNoteName,
  getNoteNameWithOctave,
  getIntervalLabel,
  isNaturalPitchClass,
  findAllPositionsOfPitchClass,
  buildOctaveLinks,
} from './utils/notes';
export {
  CAGED_COLORS,
  CAGED_ORDER,
  getCagedInstances,
  type CagedInstance,
} from './utils/caged';
export {
  TRIAD_STRING_SET_INDICES,
  getVoicingInstance,
  getTriadInstances,
  type VoicingInstance,
} from './utils/voicings';
export {
  MINOR_PENTATONIC_INTERVALS,
  MAJOR_PENTATONIC_INTERVALS,
  PENTATONIC_BOX_CAGED_MAP,
  getRelativeMinorRoot,
  getPentatonicBoxPositions,
  getPentatonicAllPositions,
  getExtendedPentatonicPositions,
  getLinkedBoxesPositions,
} from './utils/pentatonic';
export { CURRICULUM_STAGES, getTheoryTip, type StageDefinition } from './utils/curriculum';
export {
  COLOR_TONE_INTERVALS,
  solveFretboardOverlay,
  solveJamOverlay,
  type ActiveChordTarget,
  type JamOverlayParams,
} from './services/fretboardSolver';
