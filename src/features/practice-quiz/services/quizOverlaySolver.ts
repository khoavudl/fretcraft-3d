import {
  getIntervalLabel,
  getMidi,
  getNoteName,
  getPitchClass,
} from '@/features/music-theory';
import { NUM_STRINGS } from '@/shared';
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
  isGhost?: boolean,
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
    isGhost,
  };
}

export function solveQuizOverlay(
  settings: QuizSettings,
  question: QuizQuestion,
  feedback: QuizFeedback,
  showHint: boolean,
  heatmap: HeatmapData,
  revealAnswer: boolean = false,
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

  if (question.kind === 'find-note') {
    if (showHint) {
      for (const s of settings.enabledStrings) {
        markers.push(buildMarker(s, 0, question.targetPc, settings, 'natural'));
      }
    }
    if (feedback?.type === 'correct' || revealAnswer) {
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

  if (question.kind === 'name-note') {
    const solved = feedback?.type === 'correct' || revealAnswer;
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

  if (question.kind === 'octave-hunt') {
    markers.push(
      buildMarker(
        question.anchorString,
        question.anchorFret,
        question.targetPc,
        settings,
        'root',
      ),
    );
    const revealedKeys = new Set<string>(question.foundKeys);
    if (revealAnswer) {
      for (const t of question.requiredTargets) {
        revealedKeys.add(`${t.stringIndex}:${t.fret}`);
      }
    }
    for (const key of revealedKeys) {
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

  if (question.kind === 'interval-hunt') {
    markers.push(
      buildMarker(
        question.rootString,
        question.rootFret,
        question.rootPc,
        settings,
        'root',
        'R',
      ),
    );
    if (showHint || revealAnswer || feedback?.type === 'correct') {
      for (const t of question.validTargets) {
        markers.push(
          buildMarker(
            t.stringIndex,
            t.fret,
            question.rootPc,
            settings,
            'correct',
            question.targetIntervalLabel,
          ),
        );
      }
    } else if (
      feedback?.type === 'wrong' &&
      feedback.stringIndex !== undefined &&
      feedback.fret !== undefined
    ) {
      markers.push(
        buildMarker(
          feedback.stringIndex,
          feedback.fret,
          question.rootPc,
          settings,
          'wrong',
        ),
      );
    }
    return { markers, mutedStrings: [], barres: [] };
  }

  if (question.kind === 'ear-to-fretboard') {
    const solved = feedback?.type === 'correct' || revealAnswer;
    for (const pos of question.boxPositions) {
      const isTarget =
        pos.stringIndex === question.targetString && pos.fret === question.targetFret;
      if (isTarget && solved) continue;
      const pc = getPitchClass(pos.stringIndex, pos.fret);
      const role: NoteMarker['role'] = pc === question.keyRootPc ? 'root' : 'scale';
      markers.push(
        buildMarker(
          pos.stringIndex,
          pos.fret,
          question.keyRootPc,
          settings,
          role,
          undefined,
          true,
        ),
      );
    }
    if (solved) {
      markers.push(
        buildMarker(
          question.targetString,
          question.targetFret,
          question.keyRootPc,
          settings,
          'correct',
          question.targetIntervalLabel,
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
          question.keyRootPc,
          settings,
          'wrong',
        ),
      );
    }
    return { markers, mutedStrings: [], barres: [] };
  }

  if (question.kind === 'guide-tone-drill') {
    const [minFret, maxFret] = question.fretWindow;
    for (let s = 0; s < NUM_STRINGS; s++) {
      for (let f = minFret; f <= maxFret; f++) {
        if (getPitchClass(s, f) === question.chordRootPc) {
          markers.push(
            buildMarker(s, f, question.chordRootPc, settings, 'root', 'R', true),
          );
        }
      }
    }
    if (showHint || revealAnswer || feedback?.type === 'correct') {
      for (const t of question.validTargets) {
        markers.push(
          buildMarker(
            t.stringIndex,
            t.fret,
            question.chordRootPc,
            settings,
            'correct',
            question.targetIntervalLabel,
          ),
        );
      }
    } else if (
      feedback?.type === 'wrong' &&
      feedback.stringIndex !== undefined &&
      feedback.fret !== undefined
    ) {
      markers.push(
        buildMarker(
          feedback.stringIndex,
          feedback.fret,
          question.chordRootPc,
          settings,
          'wrong',
        ),
      );
    }
    return { markers, mutedStrings: [], barres: [] };
  }

  return { markers, mutedStrings: [], barres: [] };
}
