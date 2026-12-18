export { usePracticeQuiz } from './hooks/usePracticeQuiz';
export { QuizDock } from './components/QuizDock';
export { solveQuizOverlay } from './services/quizOverlaySolver';
export {
  cellKey,
  getDailyReviewCells,
  loadHeatmap,
  recordAttempt,
  saveHeatmap,
} from './utils/heatmapStorage';
export {
  generateEarToFretboardQuestion,
  generateFindNoteQuestion,
  generateGuideToneDrillQuestion,
  generateIntervalHuntQuestion,
  generateNameNoteQuestion,
  generateOctaveHuntQuestion,
} from './utils/questionGenerator';
export {
  QUIZ_LEVELS,
  type EarToFretboardOptions,
  type EarToFretboardQuestion,
  type FindNoteQuestion,
  type GuideToneDrillOptions,
  type GuideToneDrillQuestion,
  type HeatmapData,
  type IntervalHuntOptions,
  type IntervalHuntQuestion,
  type NameNoteQuestion,
  type OctaveHuntQuestion,
  type QuizFeedback,
  type QuizFretPreset,
  type QuizLevelId,
  type QuizQuestion,
  type QuizSettings,
  type SessionStats,
} from './types';
