import { describe, expect, it } from 'vitest';
import { NUM_FRETS, OPEN_MIDI } from '@/shared';
import type {
  ChordQuality,
  ColorToneLayer,
  PentatonicBox,
  PitchClass,
  TriadInversion,
  TriadStringSet,
  VoicingGroup,
} from '@/shared';
import {
  COLOR_TONE_INTERVALS,
  TRIAD_STRING_SET_INDICES,
  getCagedInstances,
  getExtendedPentatonicPositions,
  getLinkedBoxesPositions,
  getMidi,
  getNoteNameWithOctave,
  getPentatonicBoxPositions,
  getPitchClass,
  getTriadInstances,
  getVoicingInstance,
  solveFretboardOverlay,
  solveJamOverlay,
} from '..';

const ALL_KEYS: PitchClass[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const QUALITY_INTERVALS: Record<ChordQuality, number[]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
};

describe('Standard tuning & MIDI', () => {
  it('matches standard EADGBE open MIDI and 12th fret octaves', () => {
    expect(OPEN_MIDI).toEqual([40, 45, 50, 55, 59, 64]);
    expect(getNoteNameWithOctave(getMidi(0, 0))).toBe('E2');
    expect(getNoteNameWithOctave(getMidi(5, 0))).toBe('E4');
    for (let s = 0; s < 6; s++) {
      expect(getMidi(s, 12)).toBe(OPEN_MIDI[s] + 12);
      expect(getPitchClass(s, 12)).toBe(getPitchClass(s, 0));
    }
  });
});

describe('CAGED Major & Minor templates across all 12 keys', () => {
  it('produces valid chord tones and frets in [0..20] for every Major CAGED instance', () => {
    for (const root of ALL_KEYS) {
      const instances = getCagedInstances(root, 'major');
      expect(instances.length).toBeGreaterThanOrEqual(5);
      for (const inst of instances) {
        const intervals = new Set<number>();
        inst.frets.forEach((f, s) => {
          if (f === null) return;
          expect(f).toBeGreaterThanOrEqual(0);
          expect(f).toBeLessThanOrEqual(NUM_FRETS);
          const diff = (getPitchClass(s, f) - root + 12) % 12;
          expect([0, 4, 7]).toContain(diff);
          intervals.add(diff);
        });
        expect(intervals.has(0)).toBe(true);
        expect(intervals.has(4)).toBe(true);
        expect(intervals.has(7)).toBe(true);
      }
    }
  });

  it('produces valid chord tones and frets in [0..20] for every Minor CAGED instance', () => {
    for (const root of ALL_KEYS) {
      const instances = getCagedInstances(root, 'minor');
      expect(instances.length).toBeGreaterThanOrEqual(5);
      for (const inst of instances) {
        const intervals = new Set<number>();
        inst.frets.forEach((f, s) => {
          if (f === null) return;
          expect(f).toBeGreaterThanOrEqual(0);
          expect(f).toBeLessThanOrEqual(NUM_FRETS);
          const diff = (getPitchClass(s, f) - root + 12) % 12;
          expect([0, 3, 7]).toContain(diff);
          intervals.add(diff);
        });
        expect(intervals.has(0)).toBe(true);
        expect(intervals.has(3)).toBe(true);
        expect(intervals.has(7)).toBe(true);
      }
    }
  });
});

describe('6-string, 5-string, 4-string, Drop-2 & Triad voicings across all 12 keys', () => {
  const groups: VoicingGroup[] = [
    '6-string',
    '5-string',
    '4-string',
    '4-string-drop2',
  ];
  const qualities: ChordQuality[] = ['major', 'minor', '7', 'maj7', 'm7'];

  it('produces strictly valid chord tones within [0..20] for all voicing groups', () => {
    for (const group of groups) {
      for (const root of ALL_KEYS) {
        for (const quality of qualities) {
          const voicing = getVoicingInstance(group, root, quality);
          const allowed = QUALITY_INTERVALS[quality];
          const found = new Set<number>();
          voicing.frets.forEach((f, s) => {
            if (f === null) return;
            expect(f).toBeGreaterThanOrEqual(0);
            expect(f).toBeLessThanOrEqual(NUM_FRETS);
            const diff = (getPitchClass(s, f) - root + 12) % 12;
            expect(allowed).toContain(diff);
            found.add(diff);
          });
          // Must contain Root and 3rd/b3rd (and 7th when 7th chord)
          expect(found.has(0)).toBe(true);
          expect(found.has(allowed[1])).toBe(true);
          if (allowed.length === 4) {
            expect(found.has(allowed[3])).toBe(true);
          }
        }
      }
    }
  });

  it('produces valid 3-string triads across all 3 string sets, 3 inversions and 12 keys', () => {
    const stringSets: TriadStringSet[] = ['3-2-1', '4-3-2', '5-4-3'];
    const inversions: TriadInversion[] = [0, 1, 2];

    for (const stringSet of stringSets) {
      const expectedStrings = TRIAD_STRING_SET_INDICES[stringSet];
      for (const root of ALL_KEYS) {
        for (const quality of ['major', 'minor'] as const) {
          for (const inv of inversions) {
            const voicing = getVoicingInstance('3-string-triad', root, quality, inv, stringSet);
            const allowed = QUALITY_INTERVALS[quality];
            const found = new Set<number>();
            const activeStrings: number[] = [];
            voicing.frets.forEach((f, s) => {
              if (f === null) return;
              activeStrings.push(s);
              expect(expectedStrings).toContain(s);
              expect(f).toBeGreaterThanOrEqual(0);
              expect(f).toBeLessThanOrEqual(NUM_FRETS);
              const diff = (getPitchClass(s, f) - root + 12) % 12;
              expect(allowed).toContain(diff);
              found.add(diff);
            });
            expect(activeStrings).toEqual([...expectedStrings]);
            expect(found.size).toBe(3);
          }

          const allInvs = getTriadInstances(root, quality, stringSet, 'ALL');
          expect(allInvs).toHaveLength(3);
        }
      }
    }
  });
});

describe('Pentatonic 5 Boxes, Linked Boxes & Extended Diagonal across all 12 keys', () => {
  const boxes: PentatonicBox[] = [1, 2, 3, 4, 5];

  it('verifies every Minor Pentatonic box has 2 notes per string and exact intervals [0,3,5,7,10]', () => {
    for (const root of ALL_KEYS) {
      for (const box of boxes) {
        const positions = getPentatonicBoxPositions(root, 'minor', box);
        expect(positions).toHaveLength(12);
        for (const pos of positions) {
          expect(pos.fret).toBeGreaterThanOrEqual(0);
          expect(pos.fret).toBeLessThanOrEqual(NUM_FRETS);
          const diff = (getPitchClass(pos.stringIndex, pos.fret) - root + 12) % 12;
          expect([0, 3, 5, 7, 10]).toContain(diff);
        }
      }
    }
  });

  it('verifies Major Pentatonic boxes match [0,2,4,7,9]', () => {
    for (const root of ALL_KEYS) {
      for (const box of boxes) {
        const positions = getPentatonicBoxPositions(root, 'major', box);
        expect(positions).toHaveLength(12);
        for (const pos of positions) {
          expect(pos.fret).toBeGreaterThanOrEqual(0);
          expect(pos.fret).toBeLessThanOrEqual(NUM_FRETS);
          const diff = (getPitchClass(pos.stringIndex, pos.fret) - root + 12) % 12;
          expect([0, 2, 4, 7, 9]).toContain(diff);
        }
      }
    }
  });

  it('verifies Extended Diagonal and Linked Box pairs stay in [0..20] with valid intervals', () => {
    const pairs = ['1+2', '2+3', '3+4', '4+5', '5+1'] as const;
    for (const root of ALL_KEYS) {
      const ext = getExtendedPentatonicPositions(root, 'minor');
      expect(ext.length).toBe(14);
      for (const pos of ext) {
        expect(pos.fret).toBeGreaterThanOrEqual(0);
        expect(pos.fret).toBeLessThanOrEqual(NUM_FRETS);
        const diff = (getPitchClass(pos.stringIndex, pos.fret) - root + 12) % 12;
        expect([0, 3, 5, 7, 10]).toContain(diff);
      }
      for (const pair of pairs) {
        const linked = getLinkedBoxesPositions(root, 'minor', pair);
        expect(linked.length).toBeGreaterThanOrEqual(18);
        const frets = linked.map((p) => p.fret);
        expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(6);
        const slideCount = linked.filter((p) => p.isSlide).length;
        expect(slideCount).toBe(6);
        for (const pos of linked) {
          expect(pos.fret).toBeGreaterThanOrEqual(0);
          expect(pos.fret).toBeLessThanOrEqual(NUM_FRETS);
          const diff = (getPitchClass(pos.stringIndex, pos.fret) - root + 12) % 12;
          expect([0, 3, 5, 7, 10]).toContain(diff);
        }
      }
    }
  });

  it('solves overlay cleanly for all 5 learning stages', () => {
    const baseState = {
      rootPc: 9 as PitchClass,
      quality: 'minor' as const,
      accidentalMode: 'sharp' as const,
      labelMode: 'note' as const,
      cameraPreset: 'pov' as const,
      fretRange: '0-5' as const,
      naturalsOnly: true,
      showOctaveLinks: true,
      voicingGroup: '6-string' as const,
      triadInversion: 0 as const,
      cagedSelection: 'ALL' as const,
      pentatonicMode: 'minor' as const,
      pentatonicBox: 1 as const,
      showCagedOnPenta: true,
      combinedMode: 'extended' as const,
      showChordTonesInCombined: true,
      hudHidden: false,
    };

    for (const stage of ['naturals', 'octaves', 'voicings', 'caged-penta', 'combined'] as const) {
      const overlay = solveFretboardOverlay({ ...baseState, stage });
      expect(overlay.markers.length).toBeGreaterThan(0);
    }
  });

  it('appends color tones without overwriting core pentatonic markers', () => {
    const layers: Exclude<ColorToneLayer, 'none'>[] = ['blues', 'aeolian', 'dorian', 'mixolydian'];
    for (const colorTones of layers) {
      const overlay = solveFretboardOverlay({
        stage: 'caged-penta',
        rootPc: 9,
        quality: 'minor',
        accidentalMode: 'sharp',
        labelMode: 'interval',
        cameraPreset: 'pov',
        fretRange: '0-12',
        naturalsOnly: false,
        showOctaveLinks: false,
        voicingGroup: '6-string',
        triadInversion: 0,
        triadStringSet: '3-2-1',
        cagedSelection: 'ALL',
        pentatonicMode: colorTones === 'mixolydian' ? 'major' : 'minor',
        pentatonicBox: 1,
        showCagedOnPenta: false,
        combinedMode: 'extended',
        showChordTonesInCombined: false,
        colorTones,
        hudHidden: false,
      });

      const colorMarkers = overlay.markers.filter((m) => m.role === 'color');
      expect(colorMarkers.length).toBeGreaterThan(0);
      const allowedColorDiffs = COLOR_TONE_INTERVALS[colorTones];
      for (const m of colorMarkers) {
        const diff = (m.pitchClass - 9 + 12) % 12;
        expect(allowedColorDiffs).toContain(diff);
      }
    }
  });

  it('solves dynamic jam overlay with position lock, ghost scale & out-of-key chord tones', () => {
    // Key Bm (11), active chord F#7 (rootPc 6, 3rd = A# = pc 10) locked in frets 6..9
    const overlay = solveJamOverlay({
      keyRootPc: 11,
      scaleMode: 'minor',
      colorTones: 'blues',
      activeChord: { rootPc: 6, quality: '7' },
      fretWindow: [6, 9],
      accidentalMode: 'sharp',
    });

    expect(overlay.markers.length).toBeGreaterThan(0);
    for (const m of overlay.markers) {
      expect(m.fret).toBeGreaterThanOrEqual(6);
      expect(m.fret).toBeLessThanOrEqual(9);
    }

    const activeChordMarkers = overlay.markers.filter(
      (m) => !m.isGhost && (m.role === 'root' || m.role === 'chord'),
    );
    expect(activeChordMarkers.some((m) => m.pitchClass === 10 && m.intervalLabel === '3')).toBe(
      true,
    );

    const ghostMarkers = overlay.markers.filter((m) => m.isGhost);
    expect(ghostMarkers.length).toBeGreaterThan(0);
  });
});
