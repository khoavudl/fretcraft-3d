export type AppMode = 'tab' | 'path' | 'jam' | 'lookup';

export type NoteTechnique =
  | 'normal'
  | 'bend'
  | 'slide'
  | 'hammer'
  | 'pull'
  | 'vibrato'
  | 'dead'
  | 'palm-mute'
  | 'harmonic';

export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type AccidentalMode = 'sharp' | 'flat';

export type LabelMode = 'note' | 'interval' | 'finger';

export type CameraPreset = 'pov' | 'front' | 'studio';

export type LearningStageId = 'naturals' | 'octaves' | 'voicings' | 'caged-penta' | 'combined';

export type CagedLetter = 'C' | 'A' | 'G' | 'E' | 'D';

export type ChordQuality = 'major' | 'minor' | '7' | 'maj7' | 'm7';

export type VoicingGroup =
  | '6-string'
  | '5-string'
  | '4-string'
  | '4-string-drop2'
  | '3-string-triad';

export type TriadInversion = 0 | 1 | 2;

export type TriadStringSet = '3-2-1' | '4-3-2' | '5-4-3';

export type TriadInversionSelection = TriadInversion | 'ALL';

export type ColorToneLayer = 'none' | 'blues' | 'aeolian' | 'dorian' | 'mixolydian';

export type PentatonicBox = 1 | 2 | 3 | 4 | 5;

export type PentatonicScaleMode = 'minor' | 'major';

export type CombinedMode = 'extended' | '1+2' | '2+3' | '3+4' | '4+5' | '5+1';

export type FretRangePreset = '0-5' | '0-12' | '0-20';

export type MarkerRole =
  | 'root'
  | 'chord'
  | 'scale'
  | 'color'
  | 'slide'
  | 'natural'
  | 'prompt'
  | 'correct'
  | 'wrong'
  | 'heat-good'
  | 'heat-mid'
  | 'heat-weak';

export interface NoteMarker {
  stringIndex: number;
  fret: number;
  midi: number;
  pitchClass: PitchClass;
  noteName: string;
  intervalLabel: string;
  finger?: number;
  role: MarkerRole;
  groupColor?: string;
  isSlideTarget?: boolean;
  customLabel?: string;
  isGhost?: boolean;
  technique?: NoteTechnique;
  bendSemitones?: number;
}

export interface TechniqueArc {
  from: [number, number];
  to: [number, number];
  kind: 'slide' | 'hammer' | 'pull';
}

export interface BarreSpec {
  fret: number;
  fromString: number;
  toString: number;
  finger: number;
}

export interface OctaveLink {
  from: [number, number];
  to: [number, number];
}

export interface FretboardOverlay {
  markers: NoteMarker[];
  mutedStrings: number[];
  barres: BarreSpec[];
  octaveLinks?: OctaveLink[];
  techniqueArcs?: TechniqueArc[];
}

export interface LearningState {
  stage: LearningStageId;
  rootPc: PitchClass;
  quality: ChordQuality;
  accidentalMode: AccidentalMode;
  labelMode: LabelMode;
  cameraPreset: CameraPreset;
  fretRange: FretRangePreset;
  naturalsOnly: boolean;
  showOctaveLinks: boolean;
  voicingGroup: VoicingGroup;
  triadInversion: TriadInversionSelection;
  triadStringSet?: TriadStringSet;
  cagedSelection: 'ALL' | CagedLetter;
  pentatonicMode: PentatonicScaleMode;
  pentatonicBox: 'ALL' | PentatonicBox;
  showCagedOnPenta: boolean;
  combinedMode: CombinedMode;
  showChordTonesInCombined: boolean;
  colorTones?: ColorToneLayer;
  hudHidden: boolean;
}

export type TabNoteLabelMode = 'note' | 'fret';

export type TabLookaheadMode = 'single' | 'phrase';

export type TabLayoutMode = 'page' | 'strip';

export interface BendPointNorm {
  t: number;
  semitones: number;
}

export interface ActiveTabNote {
  stringIndex: number;
  fret: number;
  noteName: string;
  technique: NoteTechnique;
  bendPoints?: BendPointNorm[];
  slideToFret?: number;
  hammerPullFromFret?: number;
  hammerPullToFret?: number;
  hammerPullKind?: 'hammer' | 'pull';
  vibrato?: boolean;
  isDead?: boolean;
  isPalmMute?: boolean;
  isLetRing?: boolean;
  isRoot?: boolean;
}

export interface UpcomingTabNote {
  stringIndex: number;
  fret: number;
  noteName: string;
  stepIndex?: number;
}

export interface TabBeatVfxPayload {
  beatId: number;
  durationMs: number;
  activeNotes: ActiveTabNote[];
  upcomingNotes: UpcomingTabNote[];
}

export interface PluckedNoteInfo {
  stringIndex: number;
  fret: number;
  midi: number;
  noteNameWithOctave: string;
  noteName: string;
  intervalLabel: string;
}
