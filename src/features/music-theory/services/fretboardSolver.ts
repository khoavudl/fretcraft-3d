import { NUM_FRETS, NUM_STRINGS } from '@/shared';
import type {
  AccidentalMode,
  ChordQuality,
  ColorToneLayer,
  FretboardOverlay,
  LearningState,
  NoteMarker,
  PentatonicScaleMode,
  PitchClass,
} from '@/shared';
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
  MAJOR_PENTATONIC_INTERVALS,
  MINOR_PENTATONIC_INTERVALS,
  PENTATONIC_BOX_CAGED_MAP,
  getExtendedPentatonicPositions,
  getLinkedBoxesPositions,
  getPentatonicAllPositions,
  getPentatonicBoxPositions,
} from '../utils/pentatonic';
import {
  TRIAD_STRING_SET_INDICES,
  getTriadInstances,
  getVoicingInstance,
} from '../utils/voicings';

export const COLOR_TONE_INTERVALS: Record<ColorToneLayer, readonly number[]> = {
  none: [],
  blues: [6],
  aeolian: [2, 8],
  dorian: [2, 9],
  mixolydian: [5, 10],
};

const CHORD_QUALITY_INTERVALS: Record<ChordQuality, readonly number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
};

export interface ActiveChordTarget {
  rootPc: PitchClass;
  quality: ChordQuality;
}

export interface JamOverlayParams {
  keyRootPc: PitchClass;
  scaleMode: PentatonicScaleMode;
  colorTones?: ColorToneLayer;
  activeChord?: ActiveChordTarget | null;
  fretWindow?: [number, number] | null;
  accidentalMode?: AccidentalMode;
}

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

function appendColorTones(
  markers: NoteMarker[],
  rootPc: PitchClass,
  accidentalMode: AccidentalMode,
  colorTones: ColorToneLayer | undefined,
  minFret: number,
  maxFret: number,
): void {
  if (!colorTones || colorTones === 'none') return;
  const intervals = new Set(COLOR_TONE_INTERVALS[colorTones]);
  if (intervals.size === 0) return;

  const occupied = new Set(markers.map((m) => `${m.stringIndex}:${m.fret}`));
  const low = Math.max(0, minFret);
  const high = Math.min(NUM_FRETS, maxFret);

  for (let s = 0; s < NUM_STRINGS; s++) {
    for (let f = low; f <= high; f++) {
      const key = `${s}:${f}`;
      if (occupied.has(key)) continue;
      const pc = getPitchClass(s, f);
      const diff = (((pc - rootPc) % 12) + 12) % 12;
      if (intervals.has(diff)) {
        markers.push(makeMarker(s, f, rootPc, accidentalMode, 'color'));
        occupied.add(key);
      }
    }
  }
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
    if (state.voicingGroup === '3-string-triad') {
      const stringSet = state.triadStringSet ?? '3-2-1';
      const activeSet = new Set(TRIAD_STRING_SET_INDICES[stringSet]);
      for (let s = 0; s < NUM_STRINGS; s++) {
        if (!activeSet.has(s)) mutedStrings.push(s);
      }
      const instances = getTriadInstances(
        state.rootPc,
        state.quality,
        stringSet,
        state.triadInversion,
      );
      const seen = new Set<string>();
      for (const inst of instances) {
        for (let s = 0; s < NUM_STRINGS; s++) {
          const f = inst.frets[s];
          if (f === null) continue;
          const key = `${s}:${f}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const pc = getPitchClass(s, f);
          const role = pc === state.rootPc ? 'root' : 'chord';
          const finger = state.triadInversion === 'ALL' ? undefined : inst.fingers[s] ?? undefined;
          markers.push(makeMarker(s, f, state.rootPc, state.accidentalMode, role, { finger }));
        }
        if (inst.barre) {
          barres.push(inst.barre);
        }
      }
      return { markers, mutedStrings, barres };
    }

    const voicing = getVoicingInstance(
      state.voicingGroup,
      state.rootPc,
      state.quality,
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
      appendColorTones(
        markers,
        state.rootPc,
        state.accidentalMode,
        state.colorTones,
        0,
        NUM_FRETS,
      );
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
    const minBoxFret = Math.min(...boxFrets);
    const maxBoxFret = Math.max(...boxFrets);
    const boxCenter = (minBoxFret + maxBoxFret) / 2;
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
    appendColorTones(
      markers,
      state.rootPc,
      state.accidentalMode,
      state.colorTones,
      minBoxFret,
      maxBoxFret,
    );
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

  if (positions.length > 0) {
    const posFrets = positions.map((p) => p.fret);
    appendColorTones(
      markers,
      state.rootPc,
      state.accidentalMode,
      state.colorTones,
      Math.min(...posFrets),
      Math.max(...posFrets),
    );
  }

  return { markers, mutedStrings, barres };
}

export function solveJamOverlay(params: JamOverlayParams): FretboardOverlay {
  const {
    keyRootPc,
    scaleMode,
    colorTones = 'none',
    activeChord = null,
    fretWindow = null,
    accidentalMode = 'sharp',
  } = params;

  const minFret = fretWindow ? Math.max(0, Math.min(fretWindow[0], fretWindow[1])) : 0;
  const maxFret = fretWindow
    ? Math.min(NUM_FRETS, Math.max(fretWindow[0], fretWindow[1]))
    : NUM_FRETS;

  const pentaIntervals = new Set(
    scaleMode === 'minor' ? MINOR_PENTATONIC_INTERVALS : MAJOR_PENTATONIC_INTERVALS,
  );
  const colorIntervals = new Set(COLOR_TONE_INTERVALS[colorTones]);
  const chordIntervals = activeChord
    ? new Set(CHORD_QUALITY_INTERVALS[activeChord.quality])
    : null;

  const markers: NoteMarker[] = [];

  for (let s = 0; s < NUM_STRINGS; s++) {
    for (let f = minFret; f <= maxFret; f++) {
      const pc = getPitchClass(s, f);
      if (activeChord && chordIntervals) {
        const chordDiff = (((pc - activeChord.rootPc) % 12) + 12) % 12;
        if (chordIntervals.has(chordDiff)) {
          const role: NoteMarker['role'] = pc === activeChord.rootPc ? 'root' : 'chord';
          markers.push(makeMarker(s, f, activeChord.rootPc, accidentalMode, role));
          continue;
        }
      }

      const keyDiff = (((pc - keyRootPc) % 12) + 12) % 12;
      if (pentaIntervals.has(keyDiff)) {
        const role: NoteMarker['role'] = activeChord
          ? 'scale'
          : pc === keyRootPc
            ? 'root'
            : 'scale';
        const marker = makeMarker(s, f, keyRootPc, accidentalMode, role);
        if (activeChord) marker.isGhost = true;
        markers.push(marker);
        continue;
      }

      if (colorIntervals.has(keyDiff)) {
        const marker = makeMarker(s, f, keyRootPc, accidentalMode, 'color');
        if (activeChord) marker.isGhost = true;
        markers.push(marker);
      }
    }
  }

  return { markers, mutedStrings: [], barres: [] };
}
