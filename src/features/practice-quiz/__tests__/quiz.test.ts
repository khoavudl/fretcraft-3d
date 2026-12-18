import { describe, expect, it } from 'vitest';
import { getPitchClass, isNaturalPitchClass } from '@/features/music-theory';
import type { HeatmapData, QuizSettings } from '../types';
import {
  classifyCellMastery,
  getCellWeight,
  getDailyReviewCells,
  recordAttempt,
} from '../utils/heatmapStorage';
import {
  generateEarToFretboardQuestion,
  generateFindNoteQuestion,
  generateGuideToneDrillQuestion,
  generateIntervalHuntQuestion,
  generateNameNoteQuestion,
  generateOctaveHuntQuestion,
} from '../utils/questionGenerator';
import { solveQuizOverlay } from '../services/quizOverlaySolver';

const BASE_SETTINGS: QuizSettings = {
  level: 'find-note',
  fretPreset: '0-5',
  enabledStrings: [0, 1],
  naturalsOnly: true,
  accidentalMode: 'sharp',
};

describe('Question generator', () => {
  it('respects fretPreset, enabledStrings, and naturalsOnly in find-note and name-note', () => {
    for (let i = 0; i < 40; i++) {
      const q1 = generateFindNoteQuestion(BASE_SETTINGS, {});
      expect([0, 1]).toContain(q1.targetString);
      expect(q1.targetFret).toBeGreaterThanOrEqual(0);
      expect(q1.targetFret).toBeLessThanOrEqual(5);
      expect(isNaturalPitchClass(q1.targetPc)).toBe(true);

      const q2 = generateNameNoteQuestion(
        { ...BASE_SETTINGS, level: 'name-note', fretPreset: '5-12', enabledStrings: [2, 3] },
        {},
      );
      expect([2, 3]).toContain(q2.targetString);
      expect(q2.targetFret).toBeGreaterThanOrEqual(5);
      expect(q2.targetFret).toBeLessThanOrEqual(12);
      expect(isNaturalPitchClass(q2.targetPc)).toBe(true);
    }
  });

  it('produces octave-hunt targets matching anchor pitchClass and distinct from anchor', () => {
    for (let i = 0; i < 20; i++) {
      const q = generateOctaveHuntQuestion(
        { ...BASE_SETTINGS, level: 'octave-hunt' },
        {},
      );
      expect(q.requiredTargets.length).toBeGreaterThanOrEqual(3);
      for (const t of q.requiredTargets) {
        expect(getPitchClass(t.stringIndex, t.fret)).toBe(q.targetPc);
        expect(
          t.stringIndex !== q.anchorString || t.fret !== q.anchorFret,
        ).toBe(true);
      }
    }
  });
});

describe('Heatmap mastery & spaced repetition weights', () => {
  it('prioritizes weak cells over mastered cells', () => {
    let data: HeatmapData = {};
    data = recordAttempt(data, 0, 1, false, 4200);
    data = recordAttempt(data, 1, 3, true, 1200);
    data = recordAttempt(data, 1, 3, true, 1400);

    expect(classifyCellMastery(data['0:1'])).toBe('heat-weak');
    expect(classifyCellMastery(data['1:3'])).toBe('heat-good');
    expect(getCellWeight(data['0:1'])).toBeGreaterThan(getCellWeight(data['1:3']));
  });
});

describe('Quiz overlay solver', () => {
  it('hides target in find-note, shows ? in name-note, links octaves, and renders heatmap', () => {
    const qFind = generateFindNoteQuestion(BASE_SETTINGS, {});
    const hiddenOverlay = solveQuizOverlay(BASE_SETTINGS, qFind, null, false, {});
    expect(hiddenOverlay.markers).toHaveLength(0);

    const wrongOverlay = solveQuizOverlay(
      BASE_SETTINGS,
      qFind,
      { type: 'wrong', message: 'Sai', stringIndex: 0, fret: 2 },
      false,
      {},
    );
    expect(wrongOverlay.markers).toHaveLength(1);
    expect(wrongOverlay.markers[0].role).toBe('wrong');

    const nameSettings: QuizSettings = { ...BASE_SETTINGS, level: 'name-note' };
    const qName = generateNameNoteQuestion(nameSettings, {});
    const promptOverlay = solveQuizOverlay(nameSettings, qName, null, false, {});
    expect(promptOverlay.markers).toHaveLength(1);
    expect(promptOverlay.markers[0].customLabel).toBe('?');
    expect(promptOverlay.markers[0].role).toBe('prompt');

    const octSettings: QuizSettings = { ...BASE_SETTINGS, level: 'octave-hunt' };
    const qOct = generateOctaveHuntQuestion(octSettings, {});
    const firstTarget = qOct.requiredTargets[0];
    qOct.foundKeys.push(`${firstTarget.stringIndex}:${firstTarget.fret}`);
    const octOverlay = solveQuizOverlay(octSettings, qOct, null, false, {});
    expect(octOverlay.markers).toHaveLength(2);
    expect(octOverlay.octaveLinks).toHaveLength(1);

    let heatmap: HeatmapData = {};
    heatmap = recordAttempt(heatmap, 0, 3, true, 1100);
    const heatOverlay = solveQuizOverlay(
      { ...BASE_SETTINGS, level: 'heatmap' },
      qFind,
      null,
      false,
      heatmap,
    );
    expect(heatOverlay.markers).toHaveLength(1);
    expect(heatOverlay.markers[0].role).toBe('heat-good');
  });

  it('generates and solves overlays for interval-hunt, ear-to-fretboard, guide-tone-drill & daily review', () => {
    const qInt = generateIntervalHuntQuestion({
      fretWindow: [4, 9],
      rootStrings: [0, 1],
      intervals: [3, 4, 7],
    });
    expect(qInt.validTargets.length).toBeGreaterThan(0);
    for (const t of qInt.validTargets) {
      expect(getPitchClass(t.stringIndex, t.fret)).toBe(qInt.targetPc);
    }
    const intOverlayHidden = solveQuizOverlay(BASE_SETTINGS, qInt, null, false, {}, false);
    expect(intOverlayHidden.markers).toHaveLength(1);
    expect(intOverlayHidden.markers[0].role).toBe('root');
    const intOverlayRevealed = solveQuizOverlay(BASE_SETTINGS, qInt, null, false, {}, true);
    expect(intOverlayRevealed.markers.length).toBe(1 + qInt.validTargets.length);

    const qEar = generateEarToFretboardQuestion({
      keyRootPc: 9,
      scaleMode: 'minor',
      fretWindow: [5, 8],
    });
    expect(qEar.targetFret).toBeGreaterThanOrEqual(5);
    expect(qEar.targetFret).toBeLessThanOrEqual(8);
    const earRevealed = solveQuizOverlay(BASE_SETTINGS, qEar, null, false, {}, true);
    expect(earRevealed.markers.some((m) => m.role === 'correct')).toBe(true);

    const qGuide = generateGuideToneDrillQuestion({
      fretWindow: [5, 8],
      chords: [{ label: 'F#7', rootPc: 6, quality: '7' }],
    });
    expect(qGuide.targetIntervalLabel).toBe('3');
    expect(qGuide.targetPc).toBe(10); // A#
    expect(qGuide.validTargets.length).toBeGreaterThan(0);
    const guideRevealed = solveQuizOverlay(BASE_SETTINGS, qGuide, null, false, {}, true);
    expect(guideRevealed.markers.some((m) => m.role === 'correct')).toBe(true);

    let hm: HeatmapData = {};
    hm = recordAttempt(hm, 0, 5, false, 4500, 100);
    hm = recordAttempt(hm, 1, 7, true, 1100, 200);
    const review = getDailyReviewCells(hm, 7);
    expect(review).toHaveLength(7);
    expect(review[0]).toEqual({ stringIndex: 0, fret: 5 });
  });
});
