import { NUM_FRETS, NUM_STRINGS } from '@/shared';
import type { FretboardOverlay, LearningState, NoteMarker, PitchClass } from '@/shared';
import { CAGED_COLORS, getCagedInstances } from '../utils/caged';
import {
  buildOctaveLinks,
  findAllPositionsOfPitchClass,
  getIntervalLabel,
  getMidi,
  getNoteName,
  getPitchClass,
  isNaturalPitchClass,
} from '../utils/notes';
import {
  PENTATONIC_BOX_CAGED_MAP,
  getExtendedPentatonicPositions,
  getLinkedBoxesPositions,
  getPentatonicAllPositions,
  getPentatonicBoxPositions,
} from '../utils/pentatonic';
import { getVoicingInstance } from '../utils/voicings';

function fretLimitFromPreset(preset: LearningState['fretRange']): number {
  if (preset === '0-5') return 5;
  if (preset === '0-12') return 12;
  return NUM_FRETS;
}

function makeMarker(
  stringIndex: number,
  fret: number,
  rootPc: PitchClass,
  accidentalMode: LearningState['accidentalMode'],
  role: NoteMarker['role'],
  options?: { finger?: number; groupColor?: string; isSlideTarget?: boolean },
): NoteMarker {
  const midi = getMidi(stringIndex, fret);
  const pitchClass = getPitchClass(stringIndex, fret);
  return {
    stringIndex,
    fret,
    midi,
    pitchClass,
    noteName: getNoteName(pitchClass, accidentalMode),
    intervalLabel: getIntervalLabel(pitchClass, rootPc),
    finger: options?.finger,
    role,
    groupColor: options?.groupColor,
    isSlideTarget: options?.isSlideTarget,
  };
}

export function solveFretboardOverlay(state: LearningState): FretboardOverlay {
  const markers: NoteMarker[] = [];
  const mutedStrings: number[] = [];
  const barres: FretboardOverlay['barres'] = [];

  if (state.stage === 'naturals') {
    const maxFret = fretLimitFromPreset(state.fretRange);
    for (let s = 0; s < NUM_STRINGS; s++) {
      for (let f = 0; f <= maxFret; f++) {
        const pc = getPitchClass(s, f);
        const natural = isNaturalPitchClass(pc);
        if (state.naturalsOnly && !natural) continue;
        const role = pc === state.rootPc ? 'root' : natural ? 'natural' : 'scale';
        markers.push(makeMarker(s, f, state.rootPc, state.accidentalMode, role));
      }
    }
    return { markers, mutedStrings, barres };
  }

  if (state.stage === 'octaves') {
    const positions = findAllPositionsOfPitchClass(state.rootPc, NUM_FRETS);
    for (const pos of positions) {
      markers.push(
        makeMarker(pos.stringIndex, pos.fret, state.rootPc, state.accidentalMode, 'root'),
      );
    }
    const octaveLinks = state.showOctaveLinks ? buildOctaveLinks(positions) : undefined;
    return { markers, mutedStrings, barres, octaveLinks };
  }

  if (state.stage === 'voicings') {
    const voicing = getVoicingInstance(
      state.voicingGroup,
      state.rootPc,
      state.quality,
      state.triadInversion,
    );
    for (let s = 0; s < NUM_STRINGS; s++) {
      const f = voicing.frets[s];
      if (f === null) {
        mutedStrings.push(s);
        continue;
      }
      const pc = getPitchClass(s, f);
      const role = pc === state.rootPc ? 'root' : 'chord';
      const finger = voicing.fingers[s] ?? undefined;
      markers.push(makeMarker(s, f, state.rootPc, state.accidentalMode, role, { finger }));
    }
    if (voicing.barre) {
      barres.push(voicing.barre);
    }
    return { markers, mutedStrings, barres };
  }

  if (state.stage === 'caged-penta') {
    const chordQuality = state.pentatonicMode === 'minor' ? 'minor' : 'major';

    if (state.pentatonicBox === 'ALL') {
      const positions = getPentatonicAllPositions(
        state.rootPc,
        state.pentatonicMode,
        NUM_FRETS,
      );
      for (const pos of positions) {
        const pc = getPitchClass(pos.stringIndex, pos.fret);
        const role = pc === state.rootPc ? 'root' : 'scale';
        markers.push(
          makeMarker(pos.stringIndex, pos.fret, state.rootPc, state.accidentalMode, role),
        );
      }

      if (state.showCagedOnPenta) {
        const caged = getCagedInstances(state.rootPc, chordQuality);
        const chordColorMap = new Map<string, { color: string; finger?: number }>();
        for (const inst of caged) {
          const color = CAGED_COLORS[inst.letter];
          for (let s = 0; s < NUM_STRINGS; s++) {
            const f = inst.frets[s];
            if (f !== null) {
              chordColorMap.set(`${s}:${f}`, {
                color,
                finger: inst.fingers[s] ?? undefined,
              });
            }
          }
        }
        for (const m of markers) {
          const hit = chordColorMap.get(`${m.stringIndex}:${m.fret}`);
          if (hit) {
            if (m.role !== 'root') m.role = 'chord';
            m.groupColor = hit.color;
            m.finger = hit.finger;
          }
        }
      }
      return { markers, mutedStrings, barres };
    }

    const boxPositions = getPentatonicBoxPositions(
      state.rootPc,
      state.pentatonicMode,
      state.pentatonicBox,
    );
    const boxMap = PENTATONIC_BOX_CAGED_MAP[state.pentatonicBox];
    const targetLetter =
      state.pentatonicMode === 'minor' ? boxMap.minorShape : boxMap.majorShape;
    const cagedInstances = state.showCagedOnPenta
      ? getCagedInstances(state.rootPc, chordQuality, targetLetter)
      : [];

    // Pick CAGED instance closest to box fret center
    const boxFrets = boxPositions.map((p) => p.fret);
    const boxCenter = (Math.min(...boxFrets) + Math.max(...boxFrets)) / 2;
    const bestCaged = cagedInstances.sort(
      (a, b) =>
        Math.abs((a.minFret + a.maxFret) / 2 - boxCenter) -
        Math.abs((b.minFret + b.maxFret) / 2 - boxCenter),
    )[0];

    const cagedPosMap = new Map<string, number | undefined>();
    if (bestCaged) {
      for (let s = 0; s < NUM_STRINGS; s++) {
        const f = bestCaged.frets[s];
        if (f !== null) {
          cagedPosMap.set(`${s}:${f}`, bestCaged.fingers[s] ?? undefined);
        }
      }
      if (bestCaged.barre) {
        barres.push(bestCaged.barre);
      }
    }

    for (const pos of boxPositions) {
      const pc = getPitchClass(pos.stringIndex, pos.fret);
      const isChordTone = cagedPosMap.has(`${pos.stringIndex}:${pos.fret}`);
      const role: NoteMarker['role'] =
        pc === state.rootPc ? 'root' : isChordTone ? 'chord' : 'scale';
      markers.push(
        makeMarker(pos.stringIndex, pos.fret, state.rootPc, state.accidentalMode, role, {
          finger: cagedPosMap.get(`${pos.stringIndex}:${pos.fret}`),
        }),
      );
    }
    return { markers, mutedStrings, barres };
  }

  // Stage 5: combined
  const positions =
    state.combinedMode === 'extended'
      ? getExtendedPentatonicPositions(state.rootPc, state.pentatonicMode)
      : getLinkedBoxesPositions(state.rootPc, state.pentatonicMode, state.combinedMode);

  const chordQuality = state.pentatonicMode === 'minor' ? 'minor' : 'major';
  const chordToneSet = new Set<string>();
  if (state.showChordTonesInCombined) {
    const caged = getCagedInstances(state.rootPc, chordQuality);
    for (const inst of caged) {
      for (let s = 0; s < NUM_STRINGS; s++) {
        const f = inst.frets[s];
        if (f !== null) chordToneSet.add(`${s}:${f}`);
      }
    }
  }

  for (const pos of positions) {
    const pc = getPitchClass(pos.stringIndex, pos.fret);
    let role: NoteMarker['role'] = 'scale';
    if (pc === state.rootPc) {
      role = 'root';
    } else if (pos.isSlide) {
      role = 'slide';
    } else if (chordToneSet.has(`${pos.stringIndex}:${pos.fret}`)) {
      role = 'chord';
    }
    markers.push(
      makeMarker(pos.stringIndex, pos.fret, state.rootPc, state.accidentalMode, role, {
        isSlideTarget: pos.isSlide,
      }),
    );
  }

  return { markers, mutedStrings, barres };
}
