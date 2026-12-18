import { NUM_FRETS, NUM_STRINGS } from '@/shared';
import type { CagedLetter, PentatonicBox, PentatonicScaleMode, PitchClass } from '@/shared';

export const MINOR_PENTATONIC_INTERVALS: readonly number[] = [0, 3, 5, 7, 10];
export const MAJOR_PENTATONIC_INTERVALS: readonly number[] = [0, 2, 4, 7, 9];

/**
 * Relative offsets from the Minor Root anchor fret on String 6 (Low E).
 * Ordered string 6 (index 0) -> string 1 (index 5).
 */
export const PENTATONIC_BOX_OFFSETS: Record<PentatonicBox, readonly [number, number][]> = {
  1: [
    [0, 3],
    [0, 2],
    [0, 2],
    [0, 2],
    [0, 3],
    [0, 3],
  ],
  2: [
    [3, 5],
    [2, 5],
    [2, 5],
    [2, 4],
    [3, 5],
    [3, 5],
  ],
  3: [
    [5, 7],
    [5, 7],
    [5, 7],
    [4, 7],
    [5, 8],
    [5, 7],
  ],
  4: [
    [7, 10],
    [7, 10],
    [7, 9],
    [7, 9],
    [8, 10],
    [7, 10],
  ],
  5: [
    [-2, 0],
    [-2, 0],
    [-3, 0],
    [-3, 0],
    [-2, 0],
    [-2, 0],
  ],
};

export const PENTATONIC_BOX_CAGED_MAP: Record<
  PentatonicBox,
  { minorShape: CagedLetter; majorShape: CagedLetter; label: string }
> = {
  1: { minorShape: 'E', majorShape: 'G', label: 'Box 1 (Em / G)' },
  2: { minorShape: 'D', majorShape: 'E', label: 'Box 2 (Dm / E)' },
  3: { minorShape: 'C', majorShape: 'D', label: 'Box 3 (Cm / D)' },
  4: { minorShape: 'A', majorShape: 'C', label: 'Box 4 (Am / C)' },
  5: { minorShape: 'G', majorShape: 'A', label: 'Box 5 (Gm / A)' },
};

export interface PentatonicPosition {
  stringIndex: number;
  fret: number;
  isSlide?: boolean;
}

export function getRelativeMinorRoot(
  rootPc: PitchClass,
  mode: PentatonicScaleMode,
): PitchClass {
  return mode === 'minor' ? rootPc : (((rootPc + 9) % 12) as PitchClass);
}

/**
 * Finds the best anchor fret (minor root on string 6) so every fret in the offset bounds fits in [0, 20].
 */
function resolveAnchorForOffsets(
  minorRootPc: PitchClass,
  minOffset: number,
  maxOffset: number,
): number {
  const baseAnchor = ((minorRootPc - 4) % 12 + 12) % 12;
  const candidates = [baseAnchor, baseAnchor + 12, baseAnchor - 12];
  for (const anchor of candidates) {
    if (anchor + minOffset >= 0 && anchor + maxOffset <= NUM_FRETS) {
      return anchor;
    }
  }
  return baseAnchor;
}

export function getPentatonicBoxPositions(
  rootPc: PitchClass,
  mode: PentatonicScaleMode,
  box: PentatonicBox,
): PentatonicPosition[] {
  const minorRoot = getRelativeMinorRoot(rootPc, mode);
  const offsets = PENTATONIC_BOX_OFFSETS[box];
  const minOffset = Math.min(...offsets.flat());
  const maxOffset = Math.max(...offsets.flat());
  const anchor = resolveAnchorForOffsets(minorRoot, minOffset, maxOffset);

  const positions: PentatonicPosition[] = [];
  for (let s = 0; s < NUM_STRINGS; s++) {
    for (const off of offsets[s]) {
      positions.push({ stringIndex: s, fret: anchor + off });
    }
  }
  return positions;
}

export function getPentatonicAllPositions(
  rootPc: PitchClass,
  mode: PentatonicScaleMode,
  maxFret: number = NUM_FRETS,
): PentatonicPosition[] {
  const minorRoot = getRelativeMinorRoot(rootPc, mode);
  const allowedIntervals = new Set(MINOR_PENTATONIC_INTERVALS);
  const positions: PentatonicPosition[] = [];
  const openMidi = [40, 45, 50, 55, 59, 64];

  for (let s = 0; s < NUM_STRINGS; s++) {
    for (let f = 0; f <= maxFret; f++) {
      const pc = (openMidi[s] + f) % 12;
      const diff = ((pc - minorRoot) % 12 + 12) % 12;
      if (allowedIntervals.has(diff)) {
        positions.push({ stringIndex: s, fret: f });
      }
    }
  }
  return positions;
}

/**
 * Diagonal / Extended Pentatonic sweeping across Box 5 -> Box 1 -> Box 2 with slide cues.
 */
export function getExtendedPentatonicPositions(
  rootPc: PitchClass,
  mode: PentatonicScaleMode,
): PentatonicPosition[] {
  const minorRoot = getRelativeMinorRoot(rootPc, mode);
  const pattern: readonly Array<{ off: number; slide?: boolean }>[] = [
    [{ off: -2 }, { off: 0 }, { off: 3, slide: true }],
    [{ off: 0 }, { off: 2 }],
    [{ off: 0 }, { off: 2 }],
    [{ off: 0 }, { off: 2 }, { off: 4, slide: true }],
    [{ off: 3 }, { off: 5 }],
    [{ off: 3 }, { off: 5 }],
  ];
  const anchor = resolveAnchorForOffsets(minorRoot, -2, 5);
  const positions: PentatonicPosition[] = [];
  for (let s = 0; s < NUM_STRINGS; s++) {
    for (const item of pattern[s]) {
      positions.push({
        stringIndex: s,
        fret: anchor + item.off,
        isSlide: item.slide,
      });
    }
  }
  return positions;
}

/**
 * Connects two adjacent boxes in a single contiguous neck window.
 */
export function getLinkedBoxesPositions(
  rootPc: PitchClass,
  mode: PentatonicScaleMode,
  pair: '1+2' | '2+3' | '3+4' | '4+5' | '5+1',
): PentatonicPosition[] {
  const minorRoot = getRelativeMinorRoot(rootPc, mode);
  const [b1, b2] = pair.split('+').map(Number) as [PentatonicBox, PentatonicBox];

  // For 5+1, Box 5 [-3..0] sits directly below Box 1 [0..3].
  // For 4+5, Box 4 [7..10] connects upward to Box 5 shifted +12 [9..12].
  const rawOffsets1 = PENTATONIC_BOX_OFFSETS[b1];
  const rawOffsets2: readonly [number, number][] =
    pair === '4+5'
      ? PENTATONIC_BOX_OFFSETS[b2].map(([a, b]) => [a + 12, b + 12] as [number, number])
      : PENTATONIC_BOX_OFFSETS[b2];

  const allOffsets = [...rawOffsets1.flat(), ...rawOffsets2.flat()];
  const minOff = Math.min(...allOffsets);
  const maxOff = Math.max(...allOffsets);
  const anchor = resolveAnchorForOffsets(minorRoot, minOff, maxOff);

  const seen = new Set<string>();
  const positions: PentatonicPosition[] = [];

  for (let s = 0; s < NUM_STRINGS; s++) {
    const merged = [...rawOffsets1[s], ...rawOffsets2[s]].sort((a, b) => a - b);
    for (const off of merged) {
      const fret = anchor + off;
      const key = `${s}:${fret}`;
      if (fret >= 0 && fret <= NUM_FRETS && !seen.has(key)) {
        seen.add(key);
        const isOverlap = rawOffsets1[s].includes(off) && rawOffsets2[s].includes(off);
        positions.push({ stringIndex: s, fret, isSlide: isOverlap });
      }
    }
  }
  return positions;
}
