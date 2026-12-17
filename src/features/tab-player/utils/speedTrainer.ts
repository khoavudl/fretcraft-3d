import type { PitchClass } from '@/shared';

/**
 * Advances Speed Trainer tempo cleanly by `step` (rounded to 2 decimals) capped at `target`.
 */
export function computeNextTrainerSpeed(
  current: number,
  target: number = 1.0,
  step: number = 0.05,
): number {
  const next = Math.round((current + step) * 100) / 100;
  return Math.min(target, next);
}

/**
 * Resolves alphaTab KeySignature (-7..+7 fifths) + KeySignatureType (0=Major, 1=Minor) to PitchClass (0..11).
 */
export function resolveKeyRootPc(
  keySignature: number,
  keySignatureType: number = 0,
): PitchClass {
  const majorPc = (((keySignature * 7) % 12) + 12) % 12;
  if (keySignatureType === 1) {
    return ((majorPc + 9) % 12) as PitchClass;
  }
  return majorPc as PitchClass;
}

/**
 * Normalizes two tick anchors (A, B) into a valid AlphaTab playback range,
 * swapping if B < A and enforcing at least `minSpanTicks`.
 */
export function buildAbPlaybackRange(
  tickA: number,
  tickB: number,
  minSpanTicks: number = 480,
): { startTick: number; endTick: number } {
  const safeA = Math.max(0, Math.round(tickA));
  const safeB = Math.max(0, Math.round(tickB));
  const startTick = Math.min(safeA, safeB);
  const rawEnd = Math.max(safeA, safeB);
  return {
    startTick,
    endTick: Math.max(startTick + Math.max(1, minSpanTicks), rawEnd),
  };
}
