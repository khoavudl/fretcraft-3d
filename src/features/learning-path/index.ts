export { CURRICULUM_UNITS, ALL_LESSONS, getLessonById, getUnitById } from './data/curriculumData';
export {
  LEARNING_PATH_STORAGE_KEY,
  completeLesson,
  createInitialProgress,
  getPathSummary,
  loadLearningProgress,
  passUnitSkipTest,
  saveLearningProgress,
} from './utils/progressStorage';
export { useLearningPath } from './hooks/useLearningPath';
export { PathMapView } from './components/PathMapView';
export { LessonRunner } from './components/LessonRunner';
export type {
  LearningProgressState,
  LessonDef,
  LessonDrillConfig,
  LessonJamConfig,
  LessonRecord,
  LessonStatus,
  LessonStepKind,
  PathSummary,
  PracticeInputMode,
  UnitDef,
} from './types';
