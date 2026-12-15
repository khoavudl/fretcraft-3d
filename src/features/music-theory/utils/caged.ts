import { NUM_FRETS } from '@/shared';
import type { BarreSpec, CagedLetter, PitchClass } from '@/shared';

export interface CagedTemplate {
  letter: CagedLetter;
  quality: 'major' | 'minor';
  refRoot: PitchClass;
  frets: readonly (number | null)[];
  openFingers: readonly (number | null)[];
  barreFingers: readonly (number | null)[];
  barreSpan?: { fromString: number; toString: number; offset: number };
}

export const CAGED_COLORS: Record<CagedLetter, string> = {
  C: '#E59A3C',
  A: '#4FA3A5',
  G: '#6D9E5B',
  E: '#D96B52',
  D: '#9B7EDE',
};

export const CAGED_ORDER: readonly CagedLetter[] = ['C', 'A', 'G', 'E', 'D'];

export const CAGED_MAJOR_TEMPLATES: readonly CagedTemplate[] = [
  {
    letter: 'C',
    quality: 'major',
    refRoot: 0,
    frets: [null, 3, 2, 0, 1, 0],
    openFingers: [null, 3, 2, 0, 1, 0],
    barreFingers: [null, 4, 3, 1, 2, 1],
    barreSpan: { fromString: 3, toString: 5, offset: 0 },
  },
  {
    letter: 'A',
    quality: 'major',
    refRoot: 9,
    frets: [null, 0, 2, 2, 2, 0],
    openFingers: [null, 0, 1, 2, 3, 0],
    barreFingers: [null, 1, 3, 3, 3, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
  {
    letter: 'G',
    quality: 'major',
    refRoot: 7,
    frets: [3, 2, 0, 0, 0, 3],
    openFingers: [3, 2, 0, 0, 0, 4],
    barreFingers: [3, 2, 1, 1, 1, 4],
    barreSpan: { fromString: 2, toString: 4, offset: 0 },
  },
  {
    letter: 'E',
    quality: 'major',
    refRoot: 4,
    frets: [0, 2, 2, 1, 0, 0],
    openFingers: [0, 2, 3, 1, 0, 0],
    barreFingers: [1, 3, 4, 2, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
  {
    letter: 'D',
    quality: 'major',
    refRoot: 2,
    frets: [null, null, 0, 2, 3, 2],
    openFingers: [null, null, 0, 1, 3, 2],
    barreFingers: [null, null, 1, 2, 4, 3],
  },
];

export const CAGED_MINOR_TEMPLATES: readonly CagedTemplate[] = [
  {
    letter: 'C',
    quality: 'minor',
    refRoot: 0,
    frets: [null, 3, 1, 0, 1, null],
    openFingers: [null, 4, 2, 0, 1, null],
    barreFingers: [null, 4, 2, 1, 3, null],
  },
  {
    letter: 'A',
    quality: 'minor',
    refRoot: 9,
    frets: [null, 0, 2, 2, 1, 0],
    openFingers: [null, 0, 2, 3, 1, 0],
    barreFingers: [null, 1, 3, 4, 2, 1],
    barreSpan: { fromString: 1, toString: 5, offset: 0 },
  },
  {
    letter: 'G',
    quality: 'minor',
    refRoot: 7,
    frets: [3, 1, 0, 0, 3, 3],
    openFingers: [3, 1, 0, 0, 4, 4],
    barreFingers: [3, 2, 1, 1, 4, 4],
    barreSpan: { fromString: 2, toString: 3, offset: 0 },
  },
  {
    letter: 'E',
    quality: 'minor',
    refRoot: 4,
    frets: [0, 2, 2, 0, 0, 0],
    openFingers: [0, 2, 3, 0, 0, 0],
    barreFingers: [1, 3, 4, 1, 1, 1],
    barreSpan: { fromString: 0, toString: 5, offset: 0 },
  },
  {
    letter: 'D',
    quality: 'minor',
    refRoot: 2,
    frets: [null, null, 0, 2, 3, 1],
    openFingers: [null, null, 0, 2, 3, 1],
    barreFingers: [null, null, 1, 3, 4, 2],
  },
];

export interface CagedInstance {
  letter: CagedLetter;
  quality: 'major' | 'minor';
  shift: number;
  frets: (number | null)[];
  fingers: (number | null)[];
  barre: BarreSpec | null;
  minFret: number;
  maxFret: number;
}

export function getCagedInstances(
  rootPc: PitchClass,
  quality: 'major' | 'minor',
  letterFilter?: CagedLetter,
  maxFretLimit: number = NUM_FRETS,
): CagedInstance[] {
  const templates = quality === 'minor' ? CAGED_MINOR_TEMPLATES : CAGED_MAJOR_TEMPLATES;
  const results: CagedInstance[] = [];

  for (const tpl of templates) {
    if (letterFilter && tpl.letter !== letterFilter) continue;
    const baseShift = ((rootPc - tpl.refRoot) % 12 + 12) % 12;

    for (const octaveOffset of [0, 12]) {
      const shift = baseShift + octaveOffset;
      const frets = tpl.frets.map((f) => (f === null ? null : f + shift));
      const activeFrets = frets.filter((f): f is number => f !== null);
      const minFret = Math.min(...activeFrets);
      const maxFret = Math.max(...activeFrets);
      if (minFret < 0 || maxFret > maxFretLimit) continue;

      const fingers = (shift === 0 ? tpl.openFingers : tpl.barreFingers).slice();
      const barre =
        shift > 0 && tpl.barreSpan
          ? {
              fret: shift + tpl.barreSpan.offset,
              fromString: tpl.barreSpan.fromString,
              toString: tpl.barreSpan.toString,
              finger: 1,
            }
          : null;

      results.push({
        letter: tpl.letter,
        quality,
        shift,
        frets,
        fingers,
        barre,
        minFret,
        maxFret,
      });
    }
  }

  results.sort((a, b) => a.minFret - b.minFret || a.maxFret - b.maxFret);
  return results;
}
