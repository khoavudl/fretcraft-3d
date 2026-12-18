import { ALL_LESSONS, CURRICULUM_UNITS, getUnitById } from '../data/curriculumData';
import type {
  LearningProgressState,
  LessonRecord,
  PathSummary,
  PracticeInputMode,
} from '../types';

export const LEARNING_PATH_STORAGE_KEY = 'fretcraft3d_learning_path_v1';

export function createInitialProgress(): LearningProgressState {
  const records: Record<string, LessonRecord> = {};
  ALL_LESSONS.forEach((lesson, idx) => {
    records[lesson.id] = {
      status: idx === 0 ? 'active' : 'locked',
      bestAccuracy: 0,
      bestAvgMs: null,
      attempts: 0,
    };
  });
  return {
    records,
    inputMode: 'screen',
    handsFreeSeconds: 3,
  };
}

function sanitizeProgress(raw: unknown): LearningProgressState {
  const fallback = createInitialProgress();
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Partial<LearningProgressState>;

  const inputMode: PracticeInputMode =
    src.inputMode === 'real-guitar' || src.inputMode === 'mic'
      ? src.inputMode
      : 'screen';
  const handsFreeSeconds =
    typeof src.handsFreeSeconds === 'number' && Number.isFinite(src.handsFreeSeconds)
      ? Math.max(2, Math.min(5, Math.round(src.handsFreeSeconds)))
      : 3;

  const records: Record<string, LessonRecord> = { ...fallback.records };
  if (src.records && typeof src.records === 'object') {
    for (const lesson of ALL_LESSONS) {
      const rec = src.records[lesson.id];
      if (!rec || typeof rec !== 'object') continue;
      const status =
        rec.status === 'completed' || rec.status === 'active' || rec.status === 'locked'
          ? rec.status
          : records[lesson.id].status;
      records[lesson.id] = {
        status,
        bestAccuracy: typeof rec.bestAccuracy === 'number' ? rec.bestAccuracy : 0,
        bestAvgMs: typeof rec.bestAvgMs === 'number' ? rec.bestAvgMs : null,
        attempts: typeof rec.attempts === 'number' ? rec.attempts : 0,
        lastCompletedAt:
          typeof rec.lastCompletedAt === 'number' ? rec.lastCompletedAt : undefined,
      };
    }
  }

  // Ensure at least one lesson is active if none are active and not all are completed
  const hasActive = ALL_LESSONS.some((l) => records[l.id].status === 'active');
  if (!hasActive) {
    const firstNonCompleted = ALL_LESSONS.find((l) => records[l.id].status !== 'completed');
    if (firstNonCompleted) {
      records[firstNonCompleted.id] = {
        ...records[firstNonCompleted.id],
        status: 'active',
      };
    }
  }

  return { records, inputMode, handsFreeSeconds };
}

export function loadLearningProgress(): LearningProgressState {
  if (typeof window === 'undefined') return createInitialProgress();
  try {
    const raw = window.localStorage.getItem(LEARNING_PATH_STORAGE_KEY);
    if (!raw) return createInitialProgress();
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return createInitialProgress();
  }
}

export function saveLearningProgress(state: LearningProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LEARNING_PATH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function completeLesson(
  state: LearningProgressState,
  lessonId: string,
  accuracy: number,
  avgMs: number | null,
  passed: boolean,
  now: number = Date.now(),
): LearningProgressState {
  const idx = ALL_LESSONS.findIndex((l) => l.id === lessonId);
  if (idx === -1) return state;

  const prev = state.records[lessonId] ?? {
    status: 'active' as const,
    bestAccuracy: 0,
    bestAvgMs: null,
    attempts: 0,
  };

  const nextRecords: Record<string, LessonRecord> = {
    ...state.records,
    [lessonId]: {
      status: passed ? 'completed' : prev.status === 'completed' ? 'completed' : 'active',
      bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
      bestAvgMs:
        avgMs === null
          ? prev.bestAvgMs
          : prev.bestAvgMs === null
            ? Math.round(avgMs)
            : Math.min(prev.bestAvgMs, Math.round(avgMs)),
      attempts: prev.attempts + 1,
      lastCompletedAt: passed ? now : prev.lastCompletedAt,
    },
  };

  if (passed && idx + 1 < ALL_LESSONS.length) {
    const nextLesson = ALL_LESSONS[idx + 1];
    const nextRec = nextRecords[nextLesson.id];
    if (!nextRec || nextRec.status === 'locked') {
      nextRecords[nextLesson.id] = {
        status: 'active',
        bestAccuracy: nextRec?.bestAccuracy ?? 0,
        bestAvgMs: nextRec?.bestAvgMs ?? null,
        attempts: nextRec?.attempts ?? 0,
        lastCompletedAt: nextRec?.lastCompletedAt,
      };
    }
  }

  return {
    ...state,
    records: nextRecords,
  };
}

export function passUnitSkipTest(
  state: LearningProgressState,
  unitId: number,
  now: number = Date.now(),
): LearningProgressState {
  const unit = getUnitById(unitId);
  if (!unit) return state;

  const nextRecords: Record<string, LessonRecord> = { ...state.records };
  for (const lesson of unit.lessons) {
    const prev = nextRecords[lesson.id];
    nextRecords[lesson.id] = {
      status: 'completed',
      bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, 0.85),
      bestAvgMs: prev?.bestAvgMs ?? null,
      attempts: (prev?.attempts ?? 0) + 1,
      lastCompletedAt: prev?.lastCompletedAt ?? now,
    };
  }

  const nextUnit = CURRICULUM_UNITS.find((u) => u.id === unitId + 1);
  if (nextUnit && nextUnit.lessons.length > 0) {
    const firstNext = nextUnit.lessons[0];
    const prevNext = nextRecords[firstNext.id];
    if (!prevNext || prevNext.status === 'locked') {
      nextRecords[firstNext.id] = {
        status: 'active',
        bestAccuracy: prevNext?.bestAccuracy ?? 0,
        bestAvgMs: prevNext?.bestAvgMs ?? null,
        attempts: prevNext?.attempts ?? 0,
        lastCompletedAt: prevNext?.lastCompletedAt,
      };
    }
  }

  return {
    ...state,
    records: nextRecords,
  };
}

export function getPathSummary(state: LearningProgressState): PathSummary {
  const totalCount = ALL_LESSONS.length;
  let completedCount = 0;
  let activeLessonId = ALL_LESSONS[0]?.id ?? '1.1';

  for (const lesson of ALL_LESSONS) {
    const rec = state.records[lesson.id];
    if (rec?.status === 'completed') {
      completedCount += 1;
    } else if (rec?.status === 'active') {
      activeLessonId = lesson.id;
    }
  }

  return {
    completedCount,
    totalCount,
    percent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
    activeLessonId,
  };
}
