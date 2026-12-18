import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BACKING_LOOP_PRESETS,
  BackingLoopEngine,
  clampBackingBpm,
  computeBackingTick,
  getBackingPreset,
  type BackingTickEvent,
} from '..';

describe('BackingLoop presets & scheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('defines all 11 required progression presets with valid BPM and chords', () => {
    const ids = BACKING_LOOP_PRESETS.map((p) => p.id);
    expect(ids).toEqual([
      'drone-am',
      'am-f',
      'am-f-c-g',
      'c-f-g',
      'blues-12bar-a',
      'am-d-dorian',
      'a-g-d-mixo',
      'hotel-ca',
      'ballad-bm',
      'rock-d-c-g',
      'ballad-bm-story',
    ]);

    for (const preset of BACKING_LOOP_PRESETS) {
      expect(preset.chords.length).toBeGreaterThan(0);
      expect(preset.defaultBpm).toBeGreaterThanOrEqual(60);
      expect(preset.defaultBpm).toBeLessThanOrEqual(120);
    }
    expect(getBackingPreset('blues-12bar-a').chords).toHaveLength(12);
    expect(getBackingPreset('hotel-ca').chords.map((c) => c.label)).toEqual([
      'Bm',
      'F#7',
      'A',
      'E',
      'G',
      'D',
      'Em',
      'F#7',
    ]);
  });

  it('computes count-in beats and chord progression bar transitions accurately', () => {
    const preset = getBackingPreset('am-f');
    const c0 = computeBackingTick(preset, 0, 4);
    expect(c0.isCountIn).toBe(true);
    expect(c0.beatInBar).toBe(0);
    expect(c0.currentChord.label).toBe('Am');
    expect(c0.nextChord.label).toBe('F');

    const b0 = computeBackingTick(preset, 4, 4);
    expect(b0.isCountIn).toBe(false);
    expect(b0.barIndex).toBe(0);
    expect(b0.beatInBar).toBe(0);
    expect(b0.currentChord.label).toBe('Am');
    expect(b0.nextChord.label).toBe('F');

    const b1 = computeBackingTick(preset, 8, 4);
    expect(b1.isCountIn).toBe(false);
    expect(b1.barIndex).toBe(1);
    expect(b1.beatInBar).toBe(0);
    expect(b1.currentChord.label).toBe('F');
    expect(b1.nextChord.label).toBe('Am');
  });

  it('runs count-in, advances bars on timer ticks, clamps BPM and stops cleanly', () => {
    vi.useFakeTimers();
    const engine = new BackingLoopEngine();
    const ticks: BackingTickEvent[] = [];

    expect(clampBackingBpm(40)).toBe(60);
    expect(clampBackingBpm(150)).toBe(120);

    engine.start({
      presetId: 'am-f',
      bpm: 60, // 1000ms per beat
      countIn: true,
      style: 'strum',
      onTick: (ev) => ticks.push(ev),
    });

    expect(engine.isPlaying()).toBe(true);
    expect(ticks).toHaveLength(1);
    expect(ticks[0].isCountIn).toBe(true);

    vi.advanceTimersByTime(3000);
    expect(ticks).toHaveLength(4);
    expect(ticks.every((t) => t.isCountIn)).toBe(true);

    // Beat 4 -> first bar beat 0 (Am -> F)
    vi.advanceTimersByTime(1000);
    expect(ticks).toHaveLength(5);
    expect(ticks[4].isCountIn).toBe(false);
    expect(ticks[4].barIndex).toBe(0);
    expect(ticks[4].currentChord.label).toBe('Am');

    // Advance 4 beats -> bar 1 (F -> Am)
    vi.advanceTimersByTime(4000);
    expect(ticks[8].barIndex).toBe(1);
    expect(ticks[8].currentChord.label).toBe('F');
    expect(ticks[8].nextChord.label).toBe('Am');

    engine.setBpm(180);
    expect(engine.getBpm()).toBe(120);

    engine.stop();
    expect(engine.isPlaying()).toBe(false);
    const countBefore = ticks.length;
    vi.advanceTimersByTime(5000);
    expect(ticks).toHaveLength(countBefore);
  });
});
