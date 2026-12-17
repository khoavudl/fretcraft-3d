import type { model } from '@coderline/alphatab';
import { getVoicingInstance } from '@/features/music-theory';
import { OPEN_MIDI, type ChordQuality, type PitchClass } from '@/shared';
import { resolveKeyRootPc } from './speedTrainer';

export interface MiniChordDiagram {
  /** Low E (index 0) -> High e (index 5); null = muted (×), 0 = open (○), >0 = fret */
  frets: readonly (number | null)[];
  baseFret: number;
  barre?: { fret: number; fromString: number; toString: number };
}

export interface DetectedChord {
  name: string;
  rootPc: PitchClass;
  quality: string;
  source: 'explicit' | 'detected';
  diagram: MiniChordDiagram;
}

const ROOT_NOTE_MAP: Record<string, PitchClass> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};

const DISPLAY_ROOT_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const DISPLAY_ROOT_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const OPEN_CHORD_SHAPES: Record<string, readonly (number | null)[]> = {
  '0|': [null, 3, 2, 0, 1, 0], // C
  '2|': [null, null, 0, 2, 3, 2], // D
  '4|': [0, 2, 2, 1, 0, 0], // E
  '5|': [null, null, 3, 2, 1, 1], // F (easy 4-string grip)
  '7|': [3, 2, 0, 0, 0, 3], // G
  '9|': [null, 0, 2, 2, 2, 0], // A
  '9|m': [null, 0, 2, 2, 1, 0], // Am
  '2|m': [null, null, 0, 2, 3, 1], // Dm
  '4|m': [0, 2, 2, 0, 0, 0], // Em
  '9|7': [null, 0, 2, 0, 2, 0], // A7
  '2|7': [null, null, 0, 2, 1, 2], // D7
  '4|7': [0, 2, 0, 1, 0, 0], // E7
  '7|7': [3, 2, 0, 0, 0, 1], // G7
  '0|7': [null, 3, 2, 3, 1, 0], // C7
  '11|7': [null, 2, 1, 2, 0, 2], // B7
  '9|m7': [null, 0, 2, 0, 1, 0], // Am7
  '2|m7': [null, null, 0, 2, 1, 1], // Dm7
  '4|m7': [0, 2, 0, 0, 0, 0], // Em7
  '0|maj7': [null, 3, 2, 0, 0, 0], // Cmaj7
  '5|maj7': [null, null, 3, 2, 1, 0], // Fmaj7
  '7|maj7': [3, 2, 0, 0, 0, 2], // Gmaj7
  '9|maj7': [null, 0, 2, 1, 2, 0], // Amaj7
  '2|sus2': [null, null, 0, 2, 3, 0], // Dsus2
  '2|sus4': [null, null, 0, 2, 3, 3], // Dsus4
  '9|sus2': [null, 0, 2, 2, 0, 0], // Asus2
  '9|sus4': [null, 0, 2, 2, 3, 0], // Asus4
  '4|sus4': [0, 2, 2, 2, 0, 0], // Esus4
};

function computeBaseFret(frets: readonly (number | null)[]): number {
  const fretted = frets.filter((f): f is number => f !== null && f > 0);
  if (fretted.length === 0) return 1;
  const minFret = Math.min(...frets.filter((f): f is number => f !== null && f > 0));
  const maxFret = Math.max(...fretted);
  if (maxFret <= 4) return 1;
  return minFret;
}

function normalizeQuality(raw: string): string {
  const q = raw.trim();
  if (!q || /^maj$/i.test(q)) return '';
  if (/^(m|min|-)$/i.test(q)) return 'm';
  if (/^(maj7|M7|Δ7?)$/.test(q)) return 'maj7';
  if (/^(m7|min7|-7)$/i.test(q)) return 'm7';
  if (q === '7' || /^dom7$/i.test(q)) return '7';
  if (q === '5') return '5';
  if (/^sus2$/i.test(q)) return 'sus2';
  if (/^(sus4|sus)$/i.test(q)) return 'sus4';
  if (/^(dim|°)$/i.test(q)) return 'dim';
  return q;
}

function toVoicingQuality(quality: string): ChordQuality {
  if (quality === 'm') return 'minor';
  if (quality === '7') return '7';
  if (quality === 'maj7') return 'maj7';
  if (quality === 'm7') return 'm7';
  return 'major';
}

export function parseChordName(
  rawName: string,
): { name: string; rootPc: PitchClass; quality: string } | null {
  const trimmed = rawName.trim();
  if (!trimmed) return null;

  // Strip optional slash bass (e.g. "C/G" -> parse "C", keep display name "C/G")
  const slashIdx = trimmed.indexOf('/');
  const core = (slashIdx > 0 ? trimmed.slice(0, slashIdx) : trimmed).trim();
  const match = core.match(/^([A-Ga-g])([#b]?)(.*)$/);
  if (!match) return null;

  const rootLetter = match[1].toUpperCase();
  const accidental = match[2];
  const rootKey = `${rootLetter}${accidental.toUpperCase()}`;
  const rootPc = ROOT_NOTE_MAP[rootKey];
  if (rootPc === undefined) return null;

  const quality = normalizeQuality(match[3]);
  const supported = new Set(['', 'm', '7', 'maj7', 'm7', '5', 'sus2', 'sus4', 'dim']);
  if (!supported.has(quality)) return null;

  const cleanRoot = `${rootLetter}${accidental}`;
  const displayName =
    slashIdx > 0 ? `${cleanRoot}${quality}${trimmed.slice(slashIdx)}` : `${cleanRoot}${quality}`;

  return {
    name: displayName,
    rootPc,
    quality,
  };
}

export function getChordDiagram(rootPc: PitchClass, quality: string): MiniChordDiagram {
  const openShape = OPEN_CHORD_SHAPES[`${rootPc}|${quality}`];
  if (openShape) {
    return {
      frets: openShape,
      baseFret: computeBaseFret(openShape),
    };
  }

  // Power chord (5) movable shape
  if (quality === '5') {
    const fret6 = (rootPc - 4 + 12) % 12;
    const fret5 = (rootPc - 9 + 12) % 12;
    const frets: (number | null)[] =
      fret5 <= fret6
        ? [null, fret5, fret5 + 2, fret5 + 2, null, null]
        : [fret6, fret6 + 2, fret6 + 2, null, null, null];
    return {
      frets,
      baseFret: computeBaseFret(frets),
    };
  }

  // Diminished triad movable shape
  if (quality === 'dim') {
    const shift = (rootPc - 9 + 12) % 12 || 12;
    const base = Math.min(shift, 9);
    const frets: (number | null)[] = [null, base, base + 1, base + 2, base + 1, null];
    return {
      frets,
      baseFret: computeBaseFret(frets),
    };
  }

  // Sus2 / Sus4 movable 5-string shape (refRoot = A = 9)
  if (quality === 'sus2' || quality === 'sus4') {
    const shift = (rootPc - 9 + 12) % 12;
    const frets: (number | null)[] =
      quality === 'sus2'
        ? [null, shift, shift + 2, shift + 2, shift, shift]
        : [null, shift, shift + 2, shift + 2, shift + 3, shift];
    return {
      frets,
      baseFret: computeBaseFret(frets),
      barre: shift > 0 ? { fret: shift, fromString: 1, toString: 5 } : undefined,
    };
  }

  // Standard chords (major, minor, 7, maj7, m7): choose lowest playable voicing between 6-string and 5-string
  const vq = toVoicingQuality(quality);
  const v6 = getVoicingInstance('6-string', rootPc, vq);
  const v5 = getVoicingInstance('5-string', rootPc, vq);

  const chosen = v5.shift <= v6.shift && v5.shift <= 9 ? v5 : v6.shift <= 9 ? v6 : v5;

  return {
    frets: chosen.frets,
    baseFret: computeBaseFret(chosen.frets),
    barre: chosen.barre
      ? {
          fret: chosen.barre.fret,
          fromString: chosen.barre.fromString,
          toString: chosen.barre.toString,
        }
      : undefined,
  };
}

interface ChordTemplate {
  quality: string;
  intervals: readonly number[];
  priority: number;
}

const CHORD_TEMPLATES: readonly ChordTemplate[] = [
  { quality: '', intervals: [0, 4, 7], priority: 0.35 },
  { quality: 'm', intervals: [0, 3, 7], priority: 0.35 },
  { quality: '7', intervals: [0, 4, 7, 10], priority: 0.15 },
  { quality: 'm7', intervals: [0, 3, 7, 10], priority: 0.15 },
  { quality: 'maj7', intervals: [0, 4, 7, 11], priority: 0.1 },
  { quality: '5', intervals: [0, 7], priority: 0 },
];

function getOpenMidiForStaff(stringIndex: number, tuning?: readonly number[]): number {
  if (tuning && tuning.length > 0) {
    const idx = tuning.length - 1 - stringIndex;
    if (idx >= 0 && idx < tuning.length) {
      return tuning[idx];
    }
  }
  return OPEN_MIDI[stringIndex] ?? 40;
}

function formatRootName(rootPc: PitchClass, keySignature: number): string {
  return keySignature < 0 ? DISPLAY_ROOT_FLAT[rootPc] : DISPLAY_ROOT_SHARP[rootPc];
}

function detectBarChordFromNotes(
  score: model.Score,
  barIdx: number,
  keySignature: number,
  keyRootPc: PitchClass,
): DetectedChord | null {
  const pcWeights = new Float64Array(12);
  let totalWeight = 0;
  let lowestMidi = Infinity;
  let bassPc: PitchClass | null = null;

  for (const track of score.tracks) {
    if (track.isPercussion) continue;
    for (const staff of track.staves) {
      if (staff.isPercussion) continue;
      const bar = staff.bars[barIdx];
      if (!bar) continue;
      const capo = staff.capo ?? 0;
      const tuning = staff.tuning;

      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          if (!beat.notes || beat.notes.length === 0) continue;
          const durWeight = Math.max(0.25, (beat.playbackDuration || 480) / 480);
          const downbeatBoost = beat.index === 0 ? 1.4 : 1;
          const chordBoost = beat.notes.length >= 3 ? 1.5 : 1;
          const weight = durWeight * downbeatBoost * chordBoost;

          for (const note of beat.notes) {
            if (note.isDead) continue;
            const s = note.string - 1;
            if (s < 0) continue;
            const midi = getOpenMidiForStaff(s, tuning) + note.fret + capo;
            const pc = (((midi % 12) + 12) % 12) as PitchClass;
            pcWeights[pc] += weight;
            totalWeight += weight;

            if (midi < lowestMidi) {
              lowestMidi = midi;
              bassPc = pc;
            }
          }
        }
      }
    }
  }

  if (totalWeight <= 0) return null;

  let distinctPcs = 0;
  for (let i = 0; i < 12; i++) {
    if (pcWeights[i] > 0) distinctPcs += 1;
  }
  if (distinctPcs < 2) return null;

  const majorScaleSet = new Set([0, 2, 4, 5, 7, 9, 11].map((i) => (keyRootPc + i) % 12));

  let bestScore = -Infinity;
  let bestRoot: PitchClass = 0;
  let bestQuality = '';

  for (let root = 0; root < 12; root++) {
    for (const tpl of CHORD_TEMPLATES) {
      const chordSet = new Set(tpl.intervals.map((iv) => (root + iv) % 12));
      let inChordWeight = 0;
      let outChordWeight = 0;
      let matchedTones = 0;

      for (let pc = 0; pc < 12; pc++) {
        if (pcWeights[pc] <= 0) continue;
        if (chordSet.has(pc)) {
          inChordWeight += pcWeights[pc];
          matchedTones += 1;
        } else {
          outChordWeight += pcWeights[pc];
        }
      }

      if (matchedTones < Math.min(2, tpl.intervals.length)) continue;
      if (pcWeights[root] <= 0 && bassPc !== root) continue;

      const normalizedIn = inChordWeight / totalWeight;
      const normalizedOut = outChordWeight / totalWeight;
      const coverage = matchedTones / tpl.intervals.length;

      let candidateScore = normalizedIn * 3.0 + coverage * 1.4 - normalizedOut * 2.1 + tpl.priority;

      if (bassPc === root) {
        candidateScore += 2.2;
      }
      if (majorScaleSet.has(root)) {
        candidateScore += 0.8;
      }

      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        bestRoot = root as PitchClass;
        bestQuality = tpl.quality;
      }
    }
  }

  if (bestScore < 2.2) return null;

  const rootName = formatRootName(bestRoot, keySignature);
  const name = `${rootName}${bestQuality}`;
  return {
    name,
    rootPc: bestRoot,
    quality: bestQuality,
    source: 'detected',
    diagram: getChordDiagram(bestRoot, bestQuality),
  };
}

export function detectScoreBarChords(score: model.Score): Map<number, DetectedChord> {
  const result = new Map<number, DetectedChord>();
  const barCount = score.masterBars.length;

  for (let barIdx = 0; barIdx < barCount; barIdx++) {
    // Priority 1: Explicit chord symbol authored in any non-percussion track for this bar
    let explicitChord: DetectedChord | null = null;
    for (const track of score.tracks) {
      if (track.isPercussion) continue;
      for (const staff of track.staves) {
        const bar = staff.bars[barIdx];
        if (!bar) continue;
        for (const voice of bar.voices) {
          for (const beat of voice.beats) {
            const raw = beat.chord?.name;
            if (raw) {
              const parsed = parseChordName(raw);
              if (parsed) {
                explicitChord = {
                  name: parsed.name,
                  rootPc: parsed.rootPc,
                  quality: parsed.quality,
                  source: 'explicit',
                  diagram: getChordDiagram(parsed.rootPc, parsed.quality),
                };
                break;
              }
            }
          }
          if (explicitChord) break;
        }
        if (explicitChord) break;
      }
      if (explicitChord) break;
    }

    if (explicitChord) {
      result.set(barIdx, explicitChord);
      continue;
    }

    // Priority 2: Weighted pitch-class chord inference from bar notes
    const masterBar = score.masterBars[barIdx];
    const keySig = masterBar?.keySignature ?? 0;
    const keyRootPc = masterBar
      ? resolveKeyRootPc(keySig, masterBar.keySignatureType)
      : (0 as PitchClass);
    const detected = detectBarChordFromNotes(score, barIdx, keySig, keyRootPc);
    if (detected) {
      result.set(barIdx, detected);
    }
  }

  return result;
}

export function resolveBeatChord(
  beat: model.Beat | null | undefined,
  barChords: ReadonlyMap<number, DetectedChord>,
): DetectedChord | null {
  if (!beat) return null;

  const explicitRaw = beat.chord?.name;
  if (explicitRaw) {
    const parsed = parseChordName(explicitRaw);
    if (parsed) {
      return {
        name: parsed.name,
        rootPc: parsed.rootPc,
        quality: parsed.quality,
        source: 'explicit',
        diagram: getChordDiagram(parsed.rootPc, parsed.quality),
      };
    }
  }

  const barIndex = beat.voice?.bar?.index;
  if (typeof barIndex === 'number') {
    return barChords.get(barIndex) ?? null;
  }
  return null;
}
