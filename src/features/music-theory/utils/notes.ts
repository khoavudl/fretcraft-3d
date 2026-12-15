import { NUM_FRETS, NUM_STRINGS, OPEN_MIDI } from '@/shared';
import type { AccidentalMode, OctaveLink, PitchClass } from '@/shared';

export const SHARP_NAMES: readonly string[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

export const FLAT_NAMES: readonly string[] = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

export const NATURAL_PITCH_CLASSES = new Set<PitchClass>([0, 2, 4, 5, 7, 9, 11]);

export const INTERVAL_LABELS: readonly string[] = [
  'R',
  'b2',
  '2',
  'b3',
  '3',
  '4',
  'b5',
  '5',
  'b6',
  '6',
  'b7',
  '7',
];

export function getMidi(stringIndex: number, fret: number): number {
  return OPEN_MIDI[stringIndex] + fret;
}

export function getPitchClass(stringIndex: number, fret: number): PitchClass {
  return (getMidi(stringIndex, fret) % 12) as PitchClass;
}

export function getNoteName(pc: PitchClass, accidental: AccidentalMode = 'sharp'): string {
  const idx = ((pc % 12) + 12) % 12;
  return accidental === 'flat' ? FLAT_NAMES[idx] : SHARP_NAMES[idx];
}

export function getNoteNameWithOctave(
  midi: number,
  accidental: AccidentalMode = 'sharp',
): string {
  const octave = Math.floor(midi / 12) - 1;
  const pc = (((midi % 12) + 12) % 12) as PitchClass;
  return `${getNoteName(pc, accidental)}${octave}`;
}

export function getIntervalLabel(pc: PitchClass, rootPc: PitchClass): string {
  const diff = (((pc - rootPc) % 12) + 12) % 12;
  return INTERVAL_LABELS[diff];
}

export function isNaturalPitchClass(pc: PitchClass): boolean {
  return NATURAL_PITCH_CLASSES.has(pc);
}

export interface FretPosition {
  stringIndex: number;
  fret: number;
}

export function findAllPositionsOfPitchClass(
  pc: PitchClass,
  maxFret: number = NUM_FRETS,
): FretPosition[] {
  const result: FretPosition[] = [];
  for (let s = 0; s < NUM_STRINGS; s++) {
    for (let f = 0; f <= maxFret; f++) {
      if (getPitchClass(s, f) === pc) {
        result.push({ stringIndex: s, fret: f });
      }
    }
  }
  return result;
}

/**
 * Builds standard CAGED octave geometric links between positions of the same pitch class.
 */
export function buildOctaveLinks(positions: FretPosition[]): OctaveLink[] {
  const key = (s: number, f: number) => `${s}:${f}`;
  const posSet = new Set(positions.map((p) => key(p.stringIndex, p.fret)));
  const links: OctaveLink[] = [];

  for (const { stringIndex: s, fret: f } of positions) {
    const candidates: Array<[number, number]> = [];
    if (s === 0) {
      candidates.push([2, f + 2], [3, f - 3], [5, f]);
    } else if (s === 1) {
      candidates.push([3, f + 2], [4, f - 2]);
    } else if (s === 2) {
      candidates.push([4, f + 3]);
    } else if (s === 3) {
      candidates.push([5, f + 3]);
    }
    for (const [ts, tf] of candidates) {
      if (tf >= 0 && posSet.has(key(ts, tf))) {
        links.push({ from: [s, f], to: [ts, tf] });
      }
    }
  }
  return links;
}
