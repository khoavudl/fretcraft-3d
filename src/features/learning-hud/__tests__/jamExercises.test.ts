import { describe, expect, it } from 'vitest';
import { JAM_EXERCISES } from '../data/jamExercises';

describe('Jam exercises guided TAB steps', () => {
  it('defines valid TAB steps within each exercise fretWindow and bar rhythm', () => {
    expect(JAM_EXERCISES).toHaveLength(11);

    for (const ex of JAM_EXERCISES) {
      expect(ex.steps.length).toBeGreaterThan(0);
      expect(ex.steps.length % ex.stepsPerBar).toBe(0);

      const [minFret, maxFret] = ex.fretWindow;
      const nonRestNotes = ex.steps.filter((s) => s.note !== null);
      expect(nonRestNotes.length).toBeGreaterThan(0);

      for (const s of nonRestNotes) {
        expect(s.note!.stringIndex).toBeGreaterThanOrEqual(0);
        expect(s.note!.stringIndex).toBeLessThanOrEqual(5);
        expect(s.note!.fret).toBeGreaterThanOrEqual(minFret);
        expect(s.note!.fret).toBeLessThanOrEqual(maxFret);
      }
    }
  });
});
