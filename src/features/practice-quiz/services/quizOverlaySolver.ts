import {
  getIntervalLabel,
  getMidi,
  getNoteName,
  getPitchClass,
} from '@/features/music-theory';
import type { FretboardOverlay, NoteMarker, OctaveLink, PitchClass } from '@/shared';
import type {
  HeatmapData,
  QuizFeedback,
  QuizQuestion,
  QuizSettings,
} from '../types';
import { classifyCellMastery } from '../utils/heatmapStorage';

function buildMarker(
  stringIndex: number,
  fret: number,
  rootPc: PitchClass,
  settings: QuizSettings,
  role: NoteMarker['role'],
  customLabel?: string,
): NoteMarker {
  const midi = getMidi(stringIndex, fret);
  const pitchClass = getPitchClass(stringIndex, fret);
  return {
    stringIndex,
    fret,
    midi,
    pitchClass,
    noteName: getNoteName(pitchClass, settings.accidentalMode),
    intervalLabel: getIntervalLabel(pitchClass, rootPc),
    role,
    customLabel,
  };
}

export function solveQuizOverlay(
  settings: QuizSettings,
  question: QuizQuestion,
  feedback: QuizFeedback,
  showHint: boolean,
  heatmap: HeatmapData,
): FretboardOverlay {
  const markers: NoteMarker[] = [];
  const octaveLinks: OctaveLink[] = [];

  if (settings.level === 'heatmap') {
    for (const [key, stat] of Object.entries(heatmap)) {
      if (stat.attempts === 0) continue;
      const [sStr, fStr] = key.split(':');
      const s = Number(sStr);
      const f = Number(fStr);
      if (Number.isNaN(s) || Number.isNaN(f)) continue;
      const role = classifyCellMastery(stat);
      const pc = getPitchClass(s, f);
      markers.push(buildMarker(s, f, pc, settings, role));
    }
    return { markers, mutedStrings: [], barres: [] };
  }

  if (settings.level === 'find-note' && question.kind === 'find-note') {
    if (showHint) {
      for (const s of settings.enabledStrings) {
        markers.push(buildMarker(s, 0, question.targetPc, settings, 'natural'));
      }
    }
    if (feedback?.type === 'correct') {
      markers.push(
        buildMarker(
          question.targetString,
          question.targetFret,
          question.targetPc,
          settings,
          'correct',
        ),
      );
    } else if (
      feedback?.type === 'wrong' &&
      feedback.stringIndex !== undefined &&
      feedback.fret !== undefined
    ) {
      markers.push(
        buildMarker(
          feedback.stringIndex,
          feedback.fret,
          question.targetPc,
          settings,
          'wrong',
        ),
      );
    }
    return { markers, mutedStrings: [], barres: [] };
  }

  if (settings.level === 'name-note' && question.kind === 'name-note') {
    const solved = feedback?.type === 'correct';
    markers.push(
      buildMarker(
        question.targetString,
        question.targetFret,
        question.targetPc,
        settings,
        solved ? 'correct' : 'prompt',
        solved ? question.targetName : '?',
      ),
    );
    return { markers, mutedStrings: [], barres: [] };
  }

  if (settings.level === 'octave-hunt' && question.kind === 'octave-hunt') {
    markers.push(
      buildMarker(
        question.anchorString,
        question.anchorFret,
        question.targetPc,
        settings,
        'root',
      ),
    );
    for (const key of question.foundKeys) {
      const [sStr, fStr] = key.split(':');
      const fs = Number(sStr);
      const ff = Number(fStr);
      markers.push(buildMarker(fs, ff, question.targetPc, settings, 'correct'));
      octaveLinks.push({
        from: [question.anchorString, question.anchorFret],
        to: [fs, ff],
      });
    }
    if (
      feedback?.type === 'wrong' &&
      feedback.stringIndex !== undefined &&
      feedback.fret !== undefined
    ) {
      markers.push(
        buildMarker(
          feedback.stringIndex,
          feedback.fret,
          question.targetPc,
          settings,
          'wrong',
        ),
      );
    }
    return { markers, mutedStrings: [], barres: [], octaveLinks };
  }

  return { markers, mutedStrings: [], barres: [] };
}
