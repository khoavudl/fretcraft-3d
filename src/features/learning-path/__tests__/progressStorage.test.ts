import { describe, expect, it } from 'vitest';
import {
  ALL_LESSONS,
  CURRICULUM_UNITS,
  completeLesson,
  createInitialProgress,
  getPathSummary,
  passUnitSkipTest,
} from '..';

describe('Curriculum 7 Units · 26 Lessons & Progress Storage', () => {
  it('defines exactly 7 units and 26 unique lessons', () => {
    expect(CURRICULUM_UNITS).toHaveLength(7);
    expect(ALL_LESSONS).toHaveLength(26);

    const ids = new Set(ALL_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(26);

    for (const unit of CURRICULUM_UNITS) {
      expect(unit.lessons.length).toBeGreaterThanOrEqual(3);
      expect(unit.skipTestDrill).toBeDefined();
      for (const lesson of unit.lessons) {
        expect(lesson.concept).toBeDefined();
        expect(lesson.drill).toBeDefined();
        expect(lesson.jam).toBeDefined();
      }
    }
  });

  it('unlocks lessons sequentially on pass and does not unlock on fail', () => {
    let state = createInitialProgress();
    expect(state.records['1.1'].status).toBe('active');
    expect(state.records['1.2'].status).toBe('locked');

    state = completeLesson(state, '1.1', 0.5, 2500, false);
    expect(state.records['1.1'].status).toBe('active');
    expect(state.records['1.2'].status).toBe('locked');

    state = completeLesson(state, '1.1', 0.9, 1400, true);
    expect(state.records['1.1'].status).toBe('completed');
    expect(state.records['1.1'].bestAccuracy).toBe(0.9);
    expect(state.records['1.1'].bestAvgMs).toBe(1400);
    expect(state.records['1.2'].status).toBe('active');

    const summary = getPathSummary(state);
    expect(summary.completedCount).toBe(1);
    expect(summary.totalCount).toBe(26);
    expect(summary.activeLessonId).toBe('1.2');
  });

  it('marks unit completed and unlocks next unit on passing skip test', () => {
    let state = createInitialProgress();
    state = passUnitSkipTest(state, 1);

    expect(state.records['1.1'].status).toBe('completed');
    expect(state.records['1.2'].status).toBe('completed');
    expect(state.records['1.3'].status).toBe('completed');
    expect(state.records['2.1'].status).toBe('active');
    expect(getPathSummary(state).completedCount).toBe(3);
  });
});
