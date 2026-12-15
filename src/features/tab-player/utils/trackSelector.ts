import { getNoteName } from '@/features/music-theory';
import type { PitchClass } from '@/shared';
import type { TabTrackInfo } from '../types';

const STANDARD_HIGH_TO_LOW = [64, 59, 55, 50, 45, 40];
const DROP_D_HIGH_TO_LOW = [64, 59, 55, 50, 45, 38];
const EB_HIGH_TO_LOW = [63, 58, 54, 49, 44, 39];

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function formatTuning(tuningHighToLow: readonly number[], capo: number = 0): string {
  let label: string;
  if (tuningHighToLow.length === 0) {
    label = 'Chuẩn E-A-D-G-B-E';
  } else if (arraysEqual(tuningHighToLow, STANDARD_HIGH_TO_LOW)) {
    label = 'Chuẩn E-A-D-G-B-E';
  } else if (arraysEqual(tuningHighToLow, DROP_D_HIGH_TO_LOW)) {
    label = 'Drop D (D-A-D-G-B-E)';
  } else if (arraysEqual(tuningHighToLow, EB_HIGH_TO_LOW)) {
    label = 'Eb Standard (1/2 cung)';
  } else {
    // Display low-to-high like guitarists read tunings
    const lowToHigh = [...tuningHighToLow]
      .reverse()
      .map((midi) => getNoteName((((midi % 12) + 12) % 12) as PitchClass, 'sharp'));
    label = lowToHigh.join('-');
  }

  return capo > 0 ? `${label} · Capo ${capo}` : label;
}

export function pickDefaultGuitarTrack(tracks: readonly TabTrackInfo[]): number {
  if (tracks.length === 0) return 0;

  const nonPercussion = tracks.filter((t) => !t.isPercussion);
  if (nonPercussion.length === 0) return tracks[0].index;

  const sixStringGuitars = nonPercussion.filter(
    (t) => t.stringCount === 6 && !/\bbass\b/i.test(t.name),
  );
  if (sixStringGuitars.length > 0) {
    const acousticOrLead = sixStringGuitars.find((t) =>
      /(acoustic|steel|nylon|lead|guitar)/i.test(t.name),
    );
    return (acousticOrLead ?? sixStringGuitars[0]).index;
  }

  const anyGuitar = nonPercussion.find(
    (t) => t.stringCount >= 5 && !/\bbass\b/i.test(t.name),
  );
  return (anyGuitar ?? nonPercussion[0]).index;
}
