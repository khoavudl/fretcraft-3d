import {
  MAJOR_PENTATONIC_INTERVALS,
  MINOR_PENTATONIC_INTERVALS,
  findAllPositionsOfPitchClass,
  getIntervalLabel,
  getNoteName,
  getPitchClass,
  isNaturalPitchClass,
} from '@/features/music-theory';
import { NUM_FRETS, NUM_STRINGS } from '@/shared';
import type { ChordQuality, PitchClass } from '@/shared';
import type {
  EarToFretboardOptions,
  EarToFretboardQuestion,
  FindNoteQuestion,
  GuideToneDrillOptions,
  GuideToneDrillQuestion,
  HeatmapData,
  IntervalHuntOptions,
  IntervalHuntQuestion,
  NameNoteQuestion,
  OctaveHuntQuestion,
  QuizFretPreset,
  QuizSettings,
} from '../types';
import { cellKey, getCellWeight } from './heatmapStorage';

export function getFretBounds(preset: QuizFretPreset): [number, number] {
  switch (preset) {
    case '0-5':
      return [0, 5];
    case '0-12':
      return [0, 12];
    case '5-12':
      return [5, 12];
    case '0-20':
      return [0, 20];
  }
}

interface CandidateCell {
  stringIndex: number;
  fret: number;
  weight: number;
}

function collectEligibleCells(
  settings: QuizSettings,
  heatmap: HeatmapData,
  prevKey?: string,
): CandidateCell[] {
  const [minFret, maxFret] = getFretBounds(settings.fretPreset);
  const strings = settings.enabledStrings.length > 0 ? settings.enabledStrings : [0, 1];
  const all: CandidateCell[] = [];

  for (const s of strings) {
    for (let f = minFret; f <= maxFret; f++) {
      const pc = getPitchClass(s, f);
      if (settings.naturalsOnly && !isNaturalPitchClass(pc)) continue;
      const key = cellKey(s, f);
      all.push({
        stringIndex: s,
        fret: f,
        weight: getCellWeight(heatmap[key]),
      });
    }
  }

  if (all.length > 1 && prevKey) {
    const filtered = all.filter((c) => cellKey(c.stringIndex, c.fret) !== prevKey);
    if (filtered.length > 0) return filtered;
  }
  return all;
}

function pickWeighted<T extends { weight: number }>(
  items: T[],
  rng: () => number = Math.random,
): T {
  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
  let r = rng() * totalWeight;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

export function generateFindNoteQuestion(
  settings: QuizSettings,
  heatmap: HeatmapData,
  prevKey?: string,
  rng: () => number = Math.random,
): FindNoteQuestion {
  const candidates = collectEligibleCells(settings, heatmap, prevKey);
  const chosen = pickWeighted(candidates, rng);
  const targetPc = getPitchClass(chosen.stringIndex, chosen.fret);
  return {
    kind: 'find-note',
    targetString: chosen.stringIndex,
    targetFret: chosen.fret,
    targetPc,
    targetName: getNoteName(targetPc, settings.accidentalMode),
  };
}

export function generateNameNoteQuestion(
  settings: QuizSettings,
  heatmap: HeatmapData,
  prevKey?: string,
  rng: () => number = Math.random,
): NameNoteQuestion {
  const candidates = collectEligibleCells(settings, heatmap, prevKey);
  const chosen = pickWeighted(candidates, rng);
  const targetPc = getPitchClass(chosen.stringIndex, chosen.fret);
  return {
    kind: 'name-note',
    targetString: chosen.stringIndex,
    targetFret: chosen.fret,
    targetPc,
    targetName: getNoteName(targetPc, settings.accidentalMode),
  };
}

export function generateOctaveHuntQuestion(
  settings: QuizSettings,
  heatmap: HeatmapData,
  prevPc?: PitchClass,
  rng: () => number = Math.random,
): OctaveHuntQuestion {
  const allPitchClasses: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const pool = allPitchClasses.filter((pc) => {
    if (settings.naturalsOnly && !isNaturalPitchClass(pc)) return false;
    if (prevPc !== undefined && pc === prevPc) return false;
    return true;
  });

  const choices = pool.length > 0 ? pool : ([0, 2, 4, 5, 7, 9, 11] as PitchClass[]);
  const targetPc = choices[Math.floor(rng() * choices.length)];
  const positions = findAllPositionsOfPitchClass(targetPc, 12);

  // Favor a bass-string anchor (String 6, 5, or 4) so the player hunts upward across the neck
  const bassAnchors = positions.filter((p) => p.stringIndex <= 2);
  const anchorPool = (bassAnchors.length > 0 ? bassAnchors : positions).map((p) => ({
    ...p,
    weight: getCellWeight(heatmap[cellKey(p.stringIndex, p.fret)]),
  }));
  const anchor = pickWeighted(anchorPool, rng);

  const requiredTargets = positions.filter(
    (p) => p.stringIndex !== anchor.stringIndex || p.fret !== anchor.fret,
  );
  const targetGoal = Math.min(3, requiredTargets.length);

  return {
    kind: 'octave-hunt',
    anchorString: anchor.stringIndex,
    anchorFret: anchor.fret,
    targetPc,
    targetName: getNoteName(targetPc, settings.accidentalMode),
    requiredTargets,
    targetGoal,
    foundKeys: [],
  };
}

const SEMITONE_TO_LABEL: Record<number, string> = {
  0: 'R',
  1: 'b2',
  2: '2',
  3: 'b3',
  4: '3',
  5: '4',
  6: 'b5',
  7: '5',
  8: 'b6',
  9: '6',
  10: 'b7',
  11: '7',
};

export function generateIntervalHuntQuestion(
  options: IntervalHuntOptions = {},
  rng: () => number = Math.random,
): IntervalHuntQuestion {
  const [rawLow, rawHigh] = options.fretWindow ?? [2, 10];
  const minFret = Math.max(0, Math.min(rawLow, rawHigh));
  const maxFret = Math.min(NUM_FRETS, Math.max(rawLow, rawHigh));
  const rootStrings =
    options.rootStrings && options.rootStrings.length > 0 ? options.rootStrings : [0, 1, 2];
  const intervals =
    options.intervals && options.intervals.length > 0 ? options.intervals : [3, 4, 5, 7, 10];
  const accidentalMode = options.accidentalMode ?? 'sharp';

  const rootCandidates: Array<{ stringIndex: number; fret: number }> = [];
  for (const s of rootStrings) {
    for (let f = minFret; f <= maxFret; f++) {
      const k = cellKey(s, f);
      if (options.prevKey && k === options.prevKey) continue;
      rootCandidates.push({ stringIndex: s, fret: f });
    }
  }
  const fallbackPool =
    rootCandidates.length > 0 ? rootCandidates : [{ stringIndex: 0, fret: 5 }];
  const rootPos = fallbackPool[Math.floor(rng() * fallbackPool.length)];
  const rootPc = getPitchClass(rootPos.stringIndex, rootPos.fret);

  const semitones = intervals[Math.floor(rng() * intervals.length)];
  const targetPc = (((rootPc + semitones) % 12) + 12) % 12 as PitchClass;

  const localLow = Math.max(minFret, rootPos.fret - 3);
  const localHigh = Math.min(maxFret, rootPos.fret + 4);
  const validTargets: Array<{ stringIndex: number; fret: number }> = [];
  for (let s = 0; s < NUM_STRINGS; s++) {
    for (let f = localLow; f <= localHigh; f++) {
      if (s === rootPos.stringIndex && f === rootPos.fret) continue;
      if (getPitchClass(s, f) === targetPc) {
        validTargets.push({ stringIndex: s, fret: f });
      }
    }
  }
  if (validTargets.length === 0) {
    for (let s = 0; s < NUM_STRINGS; s++) {
      for (let f = 0; f <= NUM_FRETS; f++) {
        if (s === rootPos.stringIndex && f === rootPos.fret) continue;
        if (getPitchClass(s, f) === targetPc) {
          validTargets.push({ stringIndex: s, fret: f });
        }
      }
    }
  }

  return {
    kind: 'interval-hunt',
    rootString: rootPos.stringIndex,
    rootFret: rootPos.fret,
    rootPc,
    rootName: getNoteName(rootPc, accidentalMode),
    targetIntervalSemitones: semitones,
    targetIntervalLabel: SEMITONE_TO_LABEL[semitones] ?? getIntervalLabel(targetPc, rootPc),
    targetPc,
    targetName: getNoteName(targetPc, accidentalMode),
    fretWindow: [localLow, localHigh],
    validTargets,
  };
}

export function generateEarToFretboardQuestion(
  options: EarToFretboardOptions = {},
  rng: () => number = Math.random,
): EarToFretboardQuestion {
  const keyRootPc: PitchClass = options.keyRootPc ?? 9;
  const scaleMode = options.scaleMode ?? 'minor';
  const chordQuality: ChordQuality =
    options.chordQuality ?? (scaleMode === 'minor' ? 'minor' : 'major');
  const [rawLow, rawHigh] = options.fretWindow ?? [5, 8];
  const minFret = Math.max(0, Math.min(rawLow, rawHigh));
  const maxFret = Math.min(NUM_FRETS, Math.max(rawLow, rawHigh));
  const accidentalMode = options.accidentalMode ?? 'sharp';

  const baseIntervals =
    scaleMode === 'minor' ? MINOR_PENTATONIC_INTERVALS : MAJOR_PENTATONIC_INTERVALS;
  const allowedIntervals = new Set<number>([
    ...baseIntervals,
    ...(options.extraIntervals ?? []),
  ]);

  const boxPositions: Array<{ stringIndex: number; fret: number }> = [];
  for (let s = 0; s < NUM_STRINGS; s++) {
    for (let f = minFret; f <= maxFret; f++) {
      const pc = getPitchClass(s, f);
      const diff = (((pc - keyRootPc) % 12) + 12) % 12;
      if (allowedIntervals.has(diff)) {
        boxPositions.push({ stringIndex: s, fret: f });
      }
    }
  }

  let pool = boxPositions.filter(
    (p) => !options.prevKey || cellKey(p.stringIndex, p.fret) !== options.prevKey,
  );
  if (pool.length === 0) pool = boxPositions;
  if (pool.length === 0) pool = [{ stringIndex: 3, fret: 5 }];

  const target = pool[Math.floor(rng() * pool.length)];
  const targetPc = getPitchClass(target.stringIndex, target.fret);

  return {
    kind: 'ear-to-fretboard',
    keyRootPc,
    chordQuality,
    scaleMode,
    fretWindow: [minFret, maxFret],
    targetString: target.stringIndex,
    targetFret: target.fret,
    targetPc,
    targetName: getNoteName(targetPc, accidentalMode),
    targetIntervalLabel: getIntervalLabel(targetPc, keyRootPc),
    boxPositions,
  };
}

const DEFAULT_GUIDE_CHORDS: Array<{ label: string; rootPc: PitchClass; quality: ChordQuality }> = [
  { label: 'Am', rootPc: 9, quality: 'minor' },
  { label: 'F', rootPc: 5, quality: 'major' },
  { label: 'C', rootPc: 0, quality: 'major' },
  { label: 'G', rootPc: 7, quality: 'major' },
];

export function generateGuideToneDrillQuestion(
  options: GuideToneDrillOptions = {},
  rng: () => number = Math.random,
): GuideToneDrillQuestion {
  const [rawLow, rawHigh] = options.fretWindow ?? [5, 8];
  const minFret = Math.max(0, Math.min(rawLow, rawHigh));
  const maxFret = Math.min(NUM_FRETS, Math.max(rawLow, rawHigh));
  const accidentalMode = options.accidentalMode ?? 'sharp';
  const chords = options.chords && options.chords.length > 0 ? options.chords : DEFAULT_GUIDE_CHORDS;

  let pool = chords.filter((c) => !options.prevChordLabel || c.label !== options.prevChordLabel);
  if (pool.length === 0) pool = chords;
  const chord = pool[Math.floor(rng() * pool.length)];

  const isMinorThird = chord.quality === 'minor' || chord.quality === 'm7';
  const targetIntervalSemitones: 3 | 4 = isMinorThird ? 3 : 4;
  const targetIntervalLabel: 'b3' | '3' = isMinorThird ? 'b3' : '3';
  const targetPc = (((chord.rootPc + targetIntervalSemitones) % 12) + 12) % 12 as PitchClass;

  const findTargetsInRange = (lo: number, hi: number) => {
    const out: Array<{ stringIndex: number; fret: number }> = [];
    for (let s = 0; s < NUM_STRINGS; s++) {
      for (let f = lo; f <= hi; f++) {
        if (getPitchClass(s, f) === targetPc) {
          out.push({ stringIndex: s, fret: f });
        }
      }
    }
    return out;
  };

  let usedLow = minFret;
  let usedHigh = maxFret;
  let validTargets = findTargetsInRange(usedLow, usedHigh);
  if (validTargets.length === 0) {
    usedLow = Math.max(0, minFret - 1);
    usedHigh = Math.min(NUM_FRETS, maxFret + 1);
    validTargets = findTargetsInRange(usedLow, usedHigh);
  }

  return {
    kind: 'guide-tone-drill',
    chordLabel: chord.label,
    chordRootPc: chord.rootPc,
    chordQuality: chord.quality,
    targetIntervalSemitones,
    targetIntervalLabel,
    targetPc,
    targetName: getNoteName(targetPc, accidentalMode),
    fretWindow: [usedLow, usedHigh],
    validTargets,
    timeLimitMs: options.timeLimitMs ?? 3000,
  };
}
