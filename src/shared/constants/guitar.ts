export const NUM_STRINGS = 6;
export const NUM_FRETS = 20;
export const BODY_JOIN_FRET = 14;
/** 648mm (25.5" dreadnought scale) in 100mm scene units */
export const SCALE_LENGTH = 6.48;

/**
 * Standard tuning MIDI note numbers:
 * index 0 = String 6 (Low E2 = 40)
 * index 1 = String 5 (A2 = 45)
 * index 2 = String 4 (D3 = 50)
 * index 3 = String 3 (G3 = 55)
 * index 4 = String 2 (B3 = 59)
 * index 5 = String 1 (High E4 = 64)
 */
export const OPEN_MIDI: readonly number[] = [40, 45, 50, 55, 59, 64];

/** Human-readable string labels ordered from index 0 (String 6) to index 5 (String 1) */
export const STRING_LABELS: readonly string[] = ['6 (E)', '5 (A)', '4 (D)', '3 (G)', '2 (B)', '1 (e)'];

/** Visual string radii in scene units (indices 0..3 phosphor-bronze wound, 4..5 plain steel) */
export const STRING_GAUGES: readonly number[] = [0.0135, 0.011, 0.0088, 0.0068, 0.0046, 0.0034];

export const INLAY_FRETS: readonly number[] = [3, 5, 7, 9, 12, 15, 17];
export const DOUBLE_INLAY_FRETS: readonly number[] = [12];

export const NUT_HALF_WIDTH = 0.215;
export const FRET20_HALF_WIDTH = 0.27;
export const NUT_STRING_HALF_SPREAD = 0.175;
export const FRET20_STRING_HALF_SPREAD = 0.228;

export function fretDistanceFromNut(fret: number): number {
  if (fret <= 0) return 0;
  return SCALE_LENGTH * (1 - Math.pow(2, -fret / 12));
}

export const FRETBOARD_LENGTH = fretDistanceFromNut(NUM_FRETS);
export const NECK_X_OFFSET = FRETBOARD_LENGTH / 2;

export function fretX(fret: number): number {
  return fretDistanceFromNut(fret) - NECK_X_OFFSET;
}

export function bridgeX(): number {
  return SCALE_LENGTH - NECK_X_OFFSET;
}

export function fretCellCenterX(fret: number): number {
  if (fret <= 0) {
    return fretX(0) - 0.11;
  }
  return (fretX(fret - 1) + fretX(fret)) / 2;
}

export function fretboardHalfWidthAtX(x: number): number {
  const t = (x - fretX(0)) / FRETBOARD_LENGTH;
  return NUT_HALF_WIDTH + t * (FRET20_HALF_WIDTH - NUT_HALF_WIDTH);
}

/**
 * Computes Z coordinate for a string at horizontal position x.
 * CRITICAL: stringIndex 0 (Low E, String 6) sits at +halfSpread (closest to player in POV, side-dot side);
 * stringIndex 5 (High e, String 1) sits at -halfSpread (far side in POV, top in Front/TAB view).
 */
export function stringZ(stringIndex: number, x: number): number {
  const t = (x - fretX(0)) / FRETBOARD_LENGTH;
  const halfSpread =
    NUT_STRING_HALF_SPREAD + t * (FRET20_STRING_HALF_SPREAD - NUT_STRING_HALF_SPREAD);
  const normalized = 1 - (2 * stringIndex) / (NUM_STRINGS - 1);
  return normalized * halfSpread;
}
