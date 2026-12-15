import {
  findAllPositionsOfPitchClass,
  getNoteName,
  getPitchClass,
  isNaturalPitchClass,
} from '@/features/music-theory';
import type { PitchClass } from '@/shared';
import type {
  FindNoteQuestion,
  HeatmapData,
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
