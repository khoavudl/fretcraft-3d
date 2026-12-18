import type { BackingLoopPresetId, BackingLoopStyle } from '@/features/acoustic-audio';
import type {
  QuizFretPreset,
  QuizLevelId,
} from '@/features/practice-quiz';
import type {
  ChordQuality,
  ColorToneLayer,
  LearningState,
  PentatonicScaleMode,
  PitchClass,
} from '@/shared';

export type PracticeInputMode = 'screen' | 'real-guitar' | 'mic';

export type LessonStepKind = 'concept' | 'drill' | 'constraint-jam' | 'summary';

export type LessonStatus = 'locked' | 'active' | 'completed';

export interface LessonConceptConfig {
  title: string;
  summary: string;
  ruleHighlight: string;
  overlayState: Partial<LearningState>;
  fretWindow: [number, number];
}

export interface LessonDrillConfig {
  kind: Exclude<QuizLevelId, 'heatmap'>;
  questionCount: number;
  passAccuracy: number; // 0..1
  maxAvgMs?: number;
  fretPreset: QuizFretPreset;
  enabledStrings: number[];
  naturalsOnly: boolean;
  intervals?: number[];
  fretWindow?: [number, number];
  keyRootPc?: PitchClass;
  scaleMode?: PentatonicScaleMode;
  extraIntervals?: number[];
  chords?: Array<{ label: string; rootPc: PitchClass; quality: ChordQuality }>;
  timeLimitMs?: number;
  instruction: string;
}

export interface LessonJamConfig {
  presetId: BackingLoopPresetId;
  bpm: number;
  style: BackingLoopStyle;
  keyRootPc: PitchClass;
  scaleMode: PentatonicScaleMode;
  colorTones: ColorToneLayer;
  fretWindow: [number, number] | null;
  constraintText: string;
  targetBars: number;
}

export interface LessonDef {
  id: string;
  unitId: number;
  order: number;
  title: string;
  subtitle: string;
  concept: LessonConceptConfig;
  drill: LessonDrillConfig;
  jam: LessonJamConfig;
}

export interface UnitDef {
  id: number;
  title: string;
  subtitle: string;
  lessons: readonly LessonDef[];
  skipTestTitle: string;
  skipTestDrill: LessonDrillConfig;
}

export interface LessonRecord {
  status: LessonStatus;
  bestAccuracy: number;
  bestAvgMs: number | null;
  attempts: number;
  lastCompletedAt?: number;
}

export interface LearningProgressState {
  records: Record<string, LessonRecord>;
  inputMode: PracticeInputMode;
  handsFreeSeconds: number;
}

export interface PathSummary {
  completedCount: number;
  totalCount: number;
  percent: number;
  activeLessonId: string;
}
