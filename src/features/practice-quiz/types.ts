import type { AccidentalMode, PitchClass } from '@/shared';

export type QuizLevelId = 'find-note' | 'name-note' | 'octave-hunt' | 'heatmap';

export type QuizFretPreset = '0-5' | '0-12' | '5-12' | '0-20';

export interface CellStat {
  attempts: number;
  correct: number;
  avgMs: number;
  lastSeen: number;
}

export type HeatmapData = Record<string, CellStat>;

export interface QuizSettings {
  level: QuizLevelId;
  fretPreset: QuizFretPreset;
  enabledStrings: number[];
  naturalsOnly: boolean;
  accidentalMode: AccidentalMode;
}

export interface FindNoteQuestion {
  kind: 'find-note';
  targetString: number;
  targetFret: number;
  targetPc: PitchClass;
  targetName: string;
}

export interface NameNoteQuestion {
  kind: 'name-note';
  targetString: number;
  targetFret: number;
  targetPc: PitchClass;
  targetName: string;
}

export interface OctaveHuntQuestion {
  kind: 'octave-hunt';
  anchorString: number;
  anchorFret: number;
  targetPc: PitchClass;
  targetName: string;
  requiredTargets: Array<{ stringIndex: number; fret: number }>;
  targetGoal: number;
  foundKeys: string[];
}

export type QuizQuestion = FindNoteQuestion | NameNoteQuestion | OctaveHuntQuestion;

export type QuizFeedback = {
  type: 'correct' | 'wrong';
  message: string;
  stringIndex?: number;
  fret?: number;
} | null;

export interface SessionStats {
  total: number;
  correct: number;
  streak: number;
  bestStreak: number;
  totalReactionMs: number;
}

export interface QuizLevelDef {
  id: QuizLevelId;
  stepNumber: number;
  shortTitle: string;
  description: string;
}

export const QUIZ_LEVELS: readonly QuizLevelDef[] = [
  {
    id: 'find-note',
    stepNumber: 1,
    shortTitle: 'Tìm phím',
    description: 'Đọc tên nốt và dây được yêu cầu rồi bấm đúng ô phím trên cần đàn.',
  },
  {
    id: 'name-note',
    stepNumber: 2,
    shortTitle: 'Đọc nốt',
    description: 'Nhìn vị trí sáng (?) và nghe cao độ để gọi đúng tên nốt (hoặc gõ A–G).',
  },
  {
    id: 'octave-hunt',
    stepNumber: 3,
    shortTitle: 'Quãng 8',
    description: 'Từ 1 nốt gốc sáng sẵn, tìm các vị trí cùng tên ở dây khác.',
  },
  {
    id: 'heatmap',
    stepNumber: 4,
    shortTitle: 'Bản đồ yếu',
    description: 'Xem lại những ô phím hay bấm nhầm hoặc phản xạ chậm.',
  },
];
