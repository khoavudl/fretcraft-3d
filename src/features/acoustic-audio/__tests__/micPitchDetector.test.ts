import { describe, expect, it } from 'vitest';
import {
  PitchStabilityTracker,
  detectPitchYin,
  type YinPitchResult,
} from '..';

function synthesizeSine(freq: number, sampleRate: number, length: number, amp = 0.4): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return buf;
}

describe('YIN monophonic pitch detector & stability window', () => {
  const sampleRate = 44100;
  const fftSize = 2048;

  it('detects standard guitar string pitches accurately within 15 cents', () => {
    const cases: Array<{ freq: number; expectedMidi: number; expectedPc: number }> = [
      { freq: 82.41, expectedMidi: 40, expectedPc: 4 }, // E2
      { freq: 110.0, expectedMidi: 45, expectedPc: 9 }, // A2
      { freq: 146.83, expectedMidi: 50, expectedPc: 2 }, // D3
      { freq: 196.0, expectedMidi: 55, expectedPc: 7 }, // G3
      { freq: 329.63, expectedMidi: 64, expectedPc: 4 }, // E4
      { freq: 440.0, expectedMidi: 69, expectedPc: 9 }, // A4
    ];

    for (const c of cases) {
      const buf = synthesizeSine(c.freq, sampleRate, fftSize);
      const res = detectPitchYin(buf, sampleRate);
      expect(res).not.toBeNull();
      expect(res!.roundedMidi).toBe(c.expectedMidi);
      expect(res!.pitchClass).toBe(c.expectedPc);
      expect(Math.abs(res!.cents)).toBeLessThanOrEqual(15);
    }
  });

  it('gates out silence and low-amplitude background noise via RMS threshold', () => {
    const silence = new Float32Array(fftSize);
    expect(detectPitchYin(silence, sampleRate)).toBeNull();

    const quietNoise = synthesizeSine(220, sampleRate, fftSize, 0.004);
    expect(detectPitchYin(quietNoise, sampleRate)).toBeNull();
  });

  it('requires stability window (~100ms) and suppresses duplicate triggers during cooldown', () => {
    const tracker = new PitchStabilityTracker(100, 650);
    const makePitch = (pc: 4 | 9): YinPitchResult => ({
      freq: pc === 9 ? 110 : 82.41,
      midi: pc === 9 ? 45 : 40,
      roundedMidi: pc === 9 ? 45 : 40,
      pitchClass: pc,
      cents: 0,
      clarity: 0.96,
      rms: 0.2,
    });

    // Transient spike < 100ms should not fire
    expect(tracker.push(makePitch(4), 0)).toBeNull();
    expect(tracker.push(makePitch(4), 60)).toBeNull();
    // Pitch jumps to A before 100ms completes
    expect(tracker.push(makePitch(9), 90)).toBeNull();
    expect(tracker.push(makePitch(9), 150)).toBeNull();
    // Stable for 100ms (90 -> 195) -> emits A
    const first = tracker.push(makePitch(9), 195);
    expect(first?.pitchClass).toBe(9);

    // Same note held during 650ms cooldown -> suppressed
    expect(tracker.push(makePitch(9), 350)).toBeNull();
    expect(tracker.push(makePitch(9), 600)).toBeNull();

    // Release string (silence), then re-pluck after cooldown -> needs fresh 100ms stability window
    expect(tracker.push(null, 800)).toBeNull();
    expect(tracker.push(makePitch(9), 900)).toBeNull();
    const second = tracker.push(makePitch(9), 1010);
    expect(second?.pitchClass).toBe(9);
  });
});
